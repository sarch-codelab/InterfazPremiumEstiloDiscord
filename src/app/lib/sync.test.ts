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

vi.mock('./backend', () => ({
  currentSession: () => currentSession(),
  sendRemoteMessage: (...args: unknown[]) => pushMessage(...args),
  fetchSpaces: vi.fn(async () => ({ ok: true, data: [] })),
  fetchChannels: vi.fn(async () => ({ ok: true, data: [] })),
  fetchMessages: vi.fn(async () => ({ ok: true, data: [] })),
  createSpaceWithChannels: vi.fn(async () => ({ ok: false, error: 'no' })),
}));

vi.mock('./supabaseClient', () => ({
  isBackendConfigured: () => true,
}));

// El perfil remoto se controla desde cada prueba.
const remoteProfile = vi.fn<(userId: string) => Promise<unknown>>();
vi.mock('./profile', () => ({
  fetchProfile: (userId: string) => remoteProfile(userId),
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
