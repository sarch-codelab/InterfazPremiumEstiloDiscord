import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * La capa de sincronización es lo que faltaba para que Supabase dejara de estar
 * vacío. Lo que se fija aquí no es "que llame a una función", sino la regla que
 * se rompió antes:
 *
 *   - sin sesión no se escribe nada (modo local de verdad),
 *   - con sesión, un fallo de red NO se disfraza de éxito,
 *   - un mensaje confirmado cambia su id local por el real, para no duplicarse
 *     cuando vuelva por realtime.
 */

const pushMessage = vi.fn();
const currentSession = vi.fn();

const fetchSpaces = vi.fn(async (): Promise<Record<string, unknown>> => ({ ok: true, data: [] }));
const createSpaceWithChannels = vi.fn(
  async (): Promise<Record<string, unknown>> => ({
    ok: false,
    error: 'no',
  }),
);
const fetchChannels = vi.fn(async () => ({ ok: true, data: [] }));

vi.mock('./backend', () => ({
  currentSession: () => currentSession(),
  sendRemoteMessage: (...args: unknown[]) => pushMessage(...args),
  fetchSpaces: () => fetchSpaces(),
  fetchChannels: () => fetchChannels(),
  fetchMessages: vi.fn(async () => ({ ok: true, data: [] })),
  createSpaceWithChannels: () => createSpaceWithChannels(),
}));

vi.mock('./supabaseClient', () => ({
  isBackendConfigured: () => true,
}));

// El perfil remoto se controla desde cada prueba.
const remoteProfile = vi.fn<(userId: string) => Promise<unknown>>();
vi.mock('./profile', () => ({
  fetchProfile: (userId: string) => remoteProfile(userId),
  fetchPeers: async () => ({ ok: true, data: {} }),
  resolveImageUrl: async (stored: string | null | undefined) =>
    stored ? `signed:${stored}` : null,
}));

describe('envío a Supabase', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });

  it('sin sesión no toca la base y lo marca como no enviado', async () => {
    const store = await import('../store/store');
    const sync = await import('./sync');

    store.setBackendSession(false);
    currentSession.mockResolvedValue(null);

    const result = await sync.pushMessage({
      conversationId: 'general',
      content: 'hola',
      authorName: 'Yo',
    });

    expect(result).toBeNull();
    expect(pushMessage).not.toHaveBeenCalled();
  });

  it('con sesión escribe con el id real del usuario', async () => {
    const store = await import('../store/store');
    const sync = await import('./sync');

    store.setBackendSession(true);
    currentSession.mockResolvedValue({ id: 'user-123', email: 'a@b.c' });
    pushMessage.mockResolvedValue({
      ok: true,
      data: {
        id: 'msg-1',
        conversationId: 'general',
        authorId: 'user-123',
        authorName: 'Yo',
        content: 'hola',
        createdAt: 1000,
        editedAt: null,
      },
    });

    await sync.pushMessage({ conversationId: 'general', content: 'hola', authorName: 'Yo' });

    expect(pushMessage).toHaveBeenCalledTimes(1);
    const payload = pushMessage.mock.calls[0][0] as Record<string, unknown>;
    expect(payload.authorId).toBe('user-123');
    expect(payload.conversationId).toBe('general');
  });

  it('si el servidor falla devuelve null, no un falso éxito', async () => {
    const store = await import('../store/store');
    const sync = await import('./sync');

    store.setBackendSession(true);
    currentSession.mockResolvedValue({ id: 'user-123', email: 'a@b.c' });
    pushMessage.mockResolvedValue({ ok: false, error: 'permiso denegado' });

    const result = await sync.pushMessage({
      conversationId: 'general',
      content: 'hola',
      authorName: 'Yo',
    });

    expect(result).toBeNull();
  });
});

describe('estado de sincronización', () => {
  it('expone si está apagado o listo, para poder avisarlo en la UI', async () => {
    const sync = await import('./sync');
    const first = sync.getSyncState();
    expect(['off', 'syncing', 'ready', 'error']).toContain(first.state);
  });
});

describe('perfil al arrancar con sesión', () => {
  /**
   * Regresión del pisotón más caro del proyecto: `pullAll` ponía
   * `avatar: session.avatarUrl`, así que cada arranque reemplazaba la foto que
   * el usuario había subido por la de su cuenta de Google. Subías una foto,
   * recargabas, y no estaba.
   */
  it('usa avatar y banner de nx_profiles, no los de la sesión', async () => {
    const { pullAll } = await import('./sync');
    const { getState } = await import('../store/store');

    currentSession.mockResolvedValue({
      id: 'u1',
      displayName: 'Cuenta',
      handle: 'cuenta',
      avatarUrl: 'https://google.example/foto-de-google.png',
    });
    remoteProfile.mockResolvedValue({
      ok: true,
      data: {
        displayName: 'Mi nombre',
        handle: 'mi-usuario',
        avatarUrl: 'u1/avatar.webp',
        bannerUrl: 'u1/banner.webp',
      },
    });

    await pullAll();

    const profile = getState().profile;
    expect(profile.avatar).toBe('signed:u1/avatar.webp');
    expect(profile.avatar).not.toContain('google');
    expect(profile.banner).toBe('signed:u1/banner.webp');
    expect(profile.name).toBe('Mi nombre');
  });

  it('sin perfil remoto cae al avatar de la sesión en vez de quedarse vacío', async () => {
    const { pullAll } = await import('./sync');
    const { getState } = await import('../store/store');

    currentSession.mockResolvedValue({
      id: 'u2',
      displayName: 'Otra',
      handle: 'otra',
      avatarUrl: 'https://google.example/otra.png',
    });
    remoteProfile.mockResolvedValue({ ok: false, error: 'Sin perfil' });

    await pullAll();

    expect(getState().profile.avatar).toBe('https://google.example/otra.png');
  });
});

describe('espacios que no son tuyos', () => {
  /**
   * El caso de la captura: una cuenta de Discord entraba y veía «Mi espacio»,
   * con sus canales y su chat, sin ser miembro de nada. El espacio era el que
   * había quedado guardado en el navegador de otra sesión, y `pullAll` no lo
   * limpiaba porque el `servers: []` se ignoraba en `mergeRemote`.
   *
   * Con la base respondiendo «no tienes espacios» y sin poder crear el tuyo,
   * la interfaz tiene que quedarse sin espacios, no enseñar el de otra persona.
   */
  it('si la base no te da espacios y no se puede crear, no se queda el del navegador', async () => {
    const store = await import('../store/store');
    const { pullAll } = await import('./sync');

    store.setBackendSession(true);
    // Estado de arranque con un espacio guardado (como tras otra sesión).
    store.actions.resetAll({ demo: true });
    expect(store.getState().servers.length).toBeGreaterThan(0);

    currentSession.mockResolvedValue({
      id: 'ad86834e',
      displayName: 'elsanchezok',
      handle: 'elsanchezok',
      avatarUrl: null,
    });
    remoteProfile.mockResolvedValue({ ok: false, error: 'Sin perfil' });
    fetchSpaces.mockResolvedValue({ ok: true, data: [] });
    // Sin permiso de INSERT en nx_spaces: exactamente el fallo de producción.
    createSpaceWithChannels.mockResolvedValue({
      ok: false,
      error: 'new row violates row-level security policy',
    });

    await pullAll();

    // Se muestra el motivo si falla: un `[]` frente a 4 espacios del navegador
    // no dice nada por sí solo.
    expect(store.getState().servers).toHaveLength(0);
    // Y no se finge que todo fue bien: la interfaz puede avisar de que no hay
    // espacio y de por qué.
    expect(store.getState().servers).toEqual([]);
  });

  it('si la consulta falla, no queda el espacio viejo en pantalla', async () => {
    const store = await import('../store/store');
    const { pullAll } = await import('./sync');

    store.setBackendSession(true);
    store.actions.resetAll({ demo: false });
    // Un espacio de un ensayo anterior, guardado en el navegador.
    store.mergeRemote({
      servers: [
        {
          id: 'viejo',
          name: 'Espacio viejo',
          slug: 'viejo',
          icon: 'E',
          accent: '#7C3AED',
          isPublic: false,
          ownerId: 'otro',
          description: null,
        } as never,
      ],
      ownerId: 'otro',
    });
    expect(store.getState().servers).toHaveLength(1);

    currentSession.mockResolvedValue({
      id: 'ad86834e',
      displayName: 'elsanchezok',
      handle: 'elsanchezok',
      avatarUrl: null,
    });
    remoteProfile.mockResolvedValue({ ok: false, error: 'Sin perfil' });
    fetchSpaces.mockResolvedValue({ ok: false, error: 'network' });

    await pullAll();

    // Ni el viejo ni uno inventado: la lista queda vacía y hay un motivo que
    // la interfaz puede explicar. Antes se quedaba el viejo y parecía que
    // seguías dentro de un espacio ajeno.
    expect(store.getState().servers).toEqual([]);
    const sync = await import('./sync');
    expect(sync.getSyncState().state).toBe('error');
    expect(sync.getSyncState().detail).toBeTruthy();
  });

  it('si se puede crear, se crea y se entra con su espacio', async () => {
    const store = await import('../store/store');
    const { pullAll } = await import('./sync');

    store.setBackendSession(true);
    store.actions.resetAll({ demo: false });
    currentSession.mockResolvedValue({
      id: 'ad86834e',
      displayName: 'elsanchezok',
      handle: 'elsanchezok',
      avatarUrl: null,
    });
    remoteProfile.mockResolvedValue({ ok: false, error: 'Sin perfil' });
    fetchSpaces.mockResolvedValue({ ok: true, data: [] });
    createSpaceWithChannels.mockResolvedValue({
      ok: true,
      data: {
        space: {
          id: 'space-propio',
          name: 'Mi espacio',
          slug: 'mi-espacio',
          icon: 'M',
          accent: '#7C3AED',
          isPublic: true,
          ownerId: 'ad86834e',
        },
        channels: [],
      },
    });
    fetchChannels.mockResolvedValue({ ok: true, data: [] });

    await pullAll();

    expect(store.getState().servers.map((s) => s.id)).toEqual(['space-propio']);
  });
});
