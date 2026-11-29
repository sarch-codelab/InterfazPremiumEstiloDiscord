import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  actions,
  getState,
  mergeRemote,
  setBackendSession,
  setMyRoleForSpace,
  setRemoteUserId,
} from './store';

/**
 * Canales: lo que se ve tiene que ser lo que hay.
 *
 * El fallo real era que renombrar y borrar **solo cambiaban la pantalla**:
 * recargabas y el canal seguía llamándose igual, o volvía a aparecer. Y un
 * miembro sin permisos podía borrar un canal de la vista aunque la base tuviera
 * la última palabra. Aquí se fija que, sin permiso, no pasa nada; con permiso,
 * se escribe en la base.
 */

const backend = vi.hoisted(() => ({
  rename: vi.fn(async (_input: { channelId: string; name: string }) => ({ ok: true as const, data: true })),
  remove: vi.fn(async (_id: string) => ({ ok: true as const, data: true })),
  create: vi.fn(async (input: { spaceId: string; name: string; kind: 'text' | 'voice' }) => ({
    ok: true as const,
    data: {
      id: `remoto-${input.name}`,
      spaceId: input.spaceId,
      name: input.name,
      kind: input.kind,
      position: 1,
      topic: null,
      category: null,
    },
  })),
}));

vi.mock('../lib/backend', async () => {
  const actual = await vi.importActual<typeof import('../lib/backend')>('../lib/backend');
  return {
    ...actual,
    createChannelRemote: backend.create,
    renameChannelRemote: backend.rename,
    deleteChannelRemote: backend.remove,
  };
});

vi.mock('../lib/sync', async () => {
  const actual = await vi.importActual<typeof import('../lib/sync')>('../lib/sync');
  return { ...actual, pushMessage: vi.fn(async () => ({ ok: true })) };
});

vi.mock('../lib/supabaseClient', async () => {
  const actual = await vi.importActual<typeof import('../lib/supabaseClient')>('../lib/supabaseClient');
  return { ...actual, isBackendConfigured: () => true };
});

/**
 * El store solo escribe en la base si sabe que hay sesión. Se fija aquí en vez
 * de simular un login entero: lo que se prueba es la puerta, no el login.
 */
vi.mock('../lib/profile', async () => {
  const actual = await vi.importActual<typeof import('../lib/profile')>('../lib/profile');
  return { ...actual, fetchProfile: vi.fn(async () => null) };
});

/** Un espacio tal y como lo deja la sincronización con la base. */
function withRemoteSpace(): string {
  mergeRemote({
    servers: [
      {
        id: 'esp-remoto',
        name: 'Mi espacio',
        slug: 'mi-espacio',
        icon: 'M',
        accent: '#7C3AED',
        isPublic: false,
        ownerId: 'u-otro',
        description: null,
      },
    ],
    channels: {
      'esp-remoto': [
        {
          id: 'canal-1',
          spaceId: 'esp-remoto',
          name: 'general',
          kind: 'text',
          position: 1,
          topic: null,
          category: null,
        },
      ],
    },
  });
  return 'esp-remoto';
}

const spy = vi.spyOn(window, 'confirm').mockReturnValue(true);

beforeEach(() => {
  actions.resetAll({ demo: true });
  setBackendSession(true);
  setRemoteUserId('u-yo');
  backend.rename.mockClear();
  backend.remove.mockClear();
  spy.mockClear();
});

afterEach(() => {
  setBackendSession(false);
  setRemoteUserId(null);
});

describe('canales: renombrar y borrar', () => {
  it('sin rol de gestión no renombra ni borra, y no toca la base', () => {
    const spaceId = withRemoteSpace();
    setMyRoleForSpace(spaceId, 'member');

    expect(actions.renameChannel(spaceId, 'canal-1', 'otro-nombre')).toBe(false);
    expect(actions.deleteChannel(spaceId, 'canal-1')).toBe(false);

    expect(getState().servers[0].channels[0].name).toBe('general');
    expect(getState().servers[0].channels).toHaveLength(1);
    expect(backend.rename).not.toHaveBeenCalled();
    expect(backend.remove).not.toHaveBeenCalled();
  });

  it('un admin renombra y el cambio se guarda en la base', async () => {
    const spaceId = withRemoteSpace();
    setMyRoleForSpace(spaceId, 'admin');

    expect(actions.renameChannel(spaceId, 'canal-1', 'Anuncios Generales')).toBe(true);
    expect(getState().servers[0].channels[0].name).toBe('anuncios-generales');

    await vi.waitFor(() => expect(backend.rename).toHaveBeenCalledWith({ channelId: 'canal-1', name: 'anuncios-generales' }));
  });

  it('si la base rechaza el nombre, se deshace en pantalla', async () => {
    const spaceId = withRemoteSpace();
    setMyRoleForSpace(spaceId, 'admin');
    backend.rename.mockResolvedValueOnce({ ok: true, data: false });

    actions.renameChannel(spaceId, 'canal-1', 'no-permitido');

    await vi.waitFor(() => expect(getState().servers[0].channels[0].name).toBe('general'));
  });

  it('al borrar, el canal desaparece y se borra en la base', async () => {
    const spaceId = withRemoteSpace();
    setMyRoleForSpace(spaceId, 'owner');

    expect(actions.deleteChannel(spaceId, 'canal-1')).toBe(true);
    expect(getState().servers[0].channels).toHaveLength(0);

    await vi.waitFor(() => expect(backend.remove).toHaveBeenCalledWith('canal-1'));
  });

  it('si la base no deja borrar, el canal vuelve con sus mensajes', async () => {
    const spaceId = withRemoteSpace();
    setMyRoleForSpace(spaceId, 'admin');
    mergeRemote({
      messages: {
        'canal-1': [
          {
            id: 'm-1',
            conversationId: 'canal-1',
            authorId: 'u-otro',
            authorName: 'Otra',
            content: 'hola',
            createdAt: Date.now(),
            editedAt: null,
            reactions: [],
          },
        ],
      },
    });
    backend.remove.mockResolvedValueOnce({ ok: false, error: 'denegado' } as never);

    actions.deleteChannel(spaceId, 'canal-1');
    expect(getState().servers[0].channels).toHaveLength(0);

    await vi.waitFor(() => expect(getState().servers[0].channels).toHaveLength(1));
    expect(getState().servers[0].channels[0].id).toBe('canal-1');
    expect(getState().messages['canal-1']?.[0]?.content).toBe('hola');
  });
});
