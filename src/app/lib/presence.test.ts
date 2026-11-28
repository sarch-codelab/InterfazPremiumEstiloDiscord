import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Presencia real.
 *
 * El problema que resuelve: el punto verde de la lista de miembros era fijo.
 * Decía «en línea» de gente que nunca se había conectado y no cambiaba nunca.
 *
 * Estas pruebas fijan el contrato: te anuncias con tu id, el estado que llega
 * del canal es el que se pinta, y al cerrar la pestaña se limpia (nadie queda
 * «conectado» para siempre).
 */
type Tracked = Record<string, unknown>;

const channelMock = vi.hoisted(() => {
  const state: {
    tracked: Tracked[];
    removed: number;
    handlers: Record<string, () => void>;
    statusCb: ((status: string) => void) | null;
    presenceState: Record<string, Tracked[]>;
  } = {
    tracked: [],
    removed: 0,
    handlers: {},
    statusCb: null,
    presenceState: {},
  };

  const api = {
    on(event: string, filter: Record<string, unknown>, cb: () => void) {
      state.handlers[`${event}:${String(filter.event)}`] = cb;
      return api;
    },
    subscribe(cb: (status: string) => void) {
      state.statusCb = cb;
      return api;
    },
    async track(payload: Tracked) {
      state.tracked.push(payload);
      return 'ok';
    },
    presenceState() {
      return state.presenceState;
    },
  };

  return { state, api };
});

vi.mock('./supabaseClient', () => ({
  isBackendConfigured: () => true,
  getClient: async () => ({
    channel: () => channelMock.api,
    removeChannel: async () => {
      channelMock.state.removed += 1;
      return 'ok';
    },
  }),
}));

type Api = typeof import('./presence');
let api: Api;

beforeEach(async () => {
  api = await import('./presence');
  api.resetPresenceForTests();
  channelMock.state.tracked = [];
  channelMock.state.removed = 0;
  channelMock.state.handlers = {};
  channelMock.state.statusCb = null;
  channelMock.state.presenceState = {};
});

/** Simula que el canal terminó de suscribirse. */
async function subscribed() {
  channelMock.state.statusCb?.('SUBSCRIBED');
  await Promise.resolve();
  await Promise.resolve();
}

describe('presencia', () => {
  it('se anuncia con tu id en cuanto el canal está listo', async () => {
    await api.startPresence('user-1', 'Sarch');
    await subscribed();

    expect(channelMock.state.tracked.at(-1)).toMatchObject({ user_id: 'user-1', display_name: 'Sarch' });
  });

  it('no anuncia nada antes de estar suscrito', async () => {
    await api.startPresence('user-1', 'Sarch');
    expect(channelMock.state.tracked).toHaveLength(0);
  });

  it('pinta como conectados solo a quien anuncia el canal', async () => {
    const seen: string[] = [];
    api.onPresenceChange((connected) => seen.push(...Object.keys(connected)));

    await api.startPresence('user-1', 'Sarch');
    await subscribed();

    channelMock.state.presenceState = {
      'user-1': [{ user_id: 'user-1', display_name: 'Sarch', online_at: new Date().toISOString(), status: 'online' }],
      'user-2': [{ user_id: 'user-2', display_name: 'Otra', online_at: new Date().toISOString(), status: 'online' }],
    };
    channelMock.state.handlers['presence:sync']?.();

    expect(Object.keys(api.getConnected()).sort()).toEqual(['user-1', 'user-2']);
    expect(seen).toContain('user-2');
  });

  it('respeta el estado ausente que anuncia cada pestaña', async () => {
    await api.startPresence('user-1', 'Sarch');
    await subscribed();

    channelMock.state.presenceState = {
      'user-2': [{ user_id: 'user-2', display_name: 'Otra', status: 'idle' }],
    };
    channelMock.state.handlers['presence:sync']?.();

    expect(api.getConnected()['user-2'].status).toBe('idle');
  });

  it('cambiar a ausente vuelve a anunciarse sin perder el nombre', async () => {
    await api.startPresence('user-1', 'Sarch');
    await subscribed();

    await api.setPresenceStatus('idle');

    expect(channelMock.state.tracked.at(-1)).toMatchObject({
      user_id: 'user-1',
      display_name: 'Sarch',
      status: 'idle',
    });
  });

  it('al parar, la lista se vacía y el canal se cierra', async () => {
    await api.startPresence('user-1', 'Sarch');
    await subscribed();
    channelMock.state.presenceState = { 'user-1': [{ user_id: 'user-1' }] };
    channelMock.state.handlers['presence:sync']?.();
    expect(Object.keys(api.getConnected())).toHaveLength(1);

    await api.stopPresence();

    expect(api.getConnected()).toEqual({});
    expect(channelMock.state.removed).toBeGreaterThan(0);
  });

  it('sin backend no inventa presencia', async () => {
    await api.startPresence('user-1', 'Sarch');
    // Nunca se llama a `SUBSCRIBED`, así que la lista sigue vacía.
    expect(api.getConnected()).toEqual({});
  });
});
