import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Amigos, mensajes directos y las dos cosas que se reportaron:
 *
 *  - no había forma de mandarle una solicitud a nadie,
 *  - «cambiar el nombre del servidor» no existía.
 */

const renamed = vi.fn(async (name: string) => ({ ok: true as const, data: name }));
const searchPeople = vi.fn(async () => ({ ok: true as const, data: [] }));
const fetchFriends = vi.fn(async () => ({ ok: true as const, data: [] }));
const sendFriendRequest = vi.fn();

vi.mock('./backend', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('./backend');
  return {
    ...actual,
    renameSpace: (_id: string, name: string) => renamed(name),
    searchPeople: () => searchPeople(),
    fetchFriends: () => fetchFriends(),
    sendFriendRequest: () => sendFriendRequest(),
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('VITE_SUPABASE_URL', 'https://ejemplo.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-de-prueba');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('nombre del servidor', () => {
  it('se guarda y se recorta el espacio de sobra', async () => {
    const store = await import('../store/store');
    store.actions.signOut();
    store.actions.resetAll({ demo: false });
    store.mergeRemote({
      servers: [
        {
          id: 'espacio-1',
          name: 'Mi espacio',
          icon: 'M',
          accent: '#7C3AED',
          isRemote: true,
          channels: [],
        },
      ] as never,
    });

    // Con sesión y con rol resuelto: es el único caso en el que el cambio
    // viaja a la base (en la app el rol lo resuelve `fetchMyRole`).
    store.setBackendSession(true);
    store.setMyRoleForSpace('espacio-1', 'owner');
    const okName = await store.actions.renameServer('espacio-1', '  Clan   de   fin de semana  ');

    expect(okName).toBe(true);
    expect(store.getState().servers[0].name).toBe('Clan de fin de semana');
    expect(renamed).toHaveBeenCalledWith('Clan de fin de semana');
  });

  it('si la base lo rechaza, el nombre vuelve a como estaba', async () => {
    const store = await import('../store/store');
    store.actions.resetAll({ demo: false });
    store.mergeRemote({
      servers: [
        { id: 'espacio-2', name: 'Antes', icon: 'A', accent: '#7C3AED', isRemote: true, channels: [] },
      ] as never,
    });
    store.setBackendSession(true);

    renamed.mockResolvedValueOnce({ ok: false, error: 'sin permiso' } as never);
    const okName = await store.actions.renameServer('espacio-2', 'Después');

    expect(okName).toBe(false);
    // Lo importante: no se queda en pantalla un nombre que no se guardó.
    expect(store.getState().servers[0].name).toBe('Antes');
  });

  it('sin sesión el cambio es local y no llama a la base', async () => {
    const store = await import('../store/store');
    store.actions.signOut();
    store.actions.resetAll({ demo: false });
    store.mergeRemote({
      servers: [
        { id: 'espacio-local', name: 'Local', icon: 'L', accent: '#7C3AED', channels: [] },
      ] as never,
    });

    expect(await store.actions.renameServer('espacio-local', 'Local nuevo')).toBe(true);
    expect(store.getState().servers[0].name).toBe('Local nuevo');
    expect(renamed).not.toHaveBeenCalled();
  });

  it('un nombre de una letra no se acepta', async () => {
    const store = await import('../store/store');
    store.actions.resetAll({ demo: false });
    store.mergeRemote({
      servers: [
        { id: 'espacio-3', name: 'Uno', icon: 'U', accent: '#7C3AED', isRemote: true, channels: [] },
      ] as never,
    });
    expect(await store.actions.renameServer('espacio-3', 'X')).toBe(false);
    expect(store.getState().servers[0].name).toBe('Uno');
  });
});

describe('lista de amigos', () => {
  it('separa aceptados, recibidas y enviadas', async () => {
    const store = await import('../store/store');
    store.actions.resetAll({ demo: false });

    store.mergeRemote({
      friends: [
        { id: 'u-aceptado', name: 'Ana', handle: 'ana', image: null, accent: null, status: 'accepted', outgoing: false },
        { id: 'u-me-pidio', name: 'Luis', handle: 'luis', image: null, accent: null, status: 'pending', outgoing: false },
        { id: 'u-le-pedi', name: 'Marta', handle: 'marta', image: null, accent: null, status: 'pending', outgoing: true },
      ],
    });

    expect(store.getState().friends.map((f) => f.id)).toEqual(['u-aceptado']);
    expect(store.getState().friendRequests.map((f) => f.id)).toEqual(['u-me-pidio']);
    expect(store.getState().friendOutgoing.map((f) => f.id)).toEqual(['u-le-pedi']);
    // Y las tres personas existen como usuarios: antes salían como «desconocido».
    expect(store.getState().users['u-aceptado'].name).toBe('Ana');
    expect(store.getState().users['u-me-pidio'].handle).toBe('luis');
  });

  it('quitar al último amigo deja la lista vacía (no la conserva)', async () => {
    const store = await import('../store/store');
    store.actions.resetAll({ demo: false });
    store.mergeRemote({
      friends: [
        { id: 'u-1', name: 'Ana', handle: 'ana', image: null, accent: null, status: 'accepted', outgoing: false },
      ],
    });
    expect(store.getState().friends).toHaveLength(1);

    store.mergeRemote({ friends: [] });
    expect(store.getState().friends).toHaveLength(0);
  });
});

describe('conversación directa', () => {
  it('el id es el mismo para las dos personas', async () => {
    const store = await import('../store/store');
    store.actions.resetAll({ demo: false });
    store.setRemoteUserId('aaaaaaaa-1111-4111-8111-111111111111');

    const idA = store.actions.openDmWith({
      id: 'bbbbbbbb-2222-4222-8222-222222222222',
      name: 'B',
      handle: 'b',
      image: null,
      accent: '#7C3AED',
    });

    // Desde el otro lado, con los papeles cambiados.
    store.setRemoteUserId('bbbbbbbb-2222-4222-8222-222222222222');
    const idB = store.actions.openDmWith({
      id: 'aaaaaaaa-1111-4111-8111-111111111111',
      name: 'A',
      handle: 'a',
      image: null,
      accent: '#7C3AED',
    });

    expect(idA).toBe(idB);
    // Con «:» y no con «-»: un uuid ya lleva guiones y se partiría por la mitad.
    expect(idA).toMatch(/^dm:[0-9a-f-]{36}:[0-9a-f-]{36}$/);
  });

  it('abrir dos veces no duplica la conversación', async () => {
    const store = await import('../store/store');
    store.actions.resetAll({ demo: false });
    store.setRemoteUserId('aaaaaaaa-1111-4111-8111-111111111111');
    const amigo = {
      id: 'cccccccc-3333-4333-8333-333333333333',
      name: 'C',
      handle: 'c',
      image: null,
      accent: '#7C3AED',
    };
    store.actions.openDmWith(amigo);
    store.actions.openDmWith(amigo);
    expect(store.getState().dms).toHaveLength(1);
  });
});
