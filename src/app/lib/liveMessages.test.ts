import { beforeEach, describe, expect, it, vi } from 'vitest';
import { actions, getState, setRemoteUserId } from '../store/store';
import { OWN_USER_ID } from '../store/seed';

/**
 * El agujero: `subscribeToConversation` existía en `backend.ts` y **no se
 * llamaba desde ningún sitio**. Un mensaje de otra persona no aparecía hasta
 * recargar. Y encima apuntaba a la tabla `messages`, que no existe.
 *
 * Estas pruebas fijan lo que tiene que pasar cuando llega un mensaje en vivo:
 * aparecer en pantalla, sonar sólo si es de otro, y no sonar si lo estás
 * mirando.
 */
const handlers = vi.hoisted(() => ({
  inserted: [] as { conversationId: string; authorId: string; content: string; id: string; createdAt: number }[],
}));

const sound = vi.hoisted(() => ({ play: vi.fn(async () => true) }));

vi.mock('./backend', () => ({
  subscribeToConversation: vi.fn(async (_id: string, h: Record<string, (m: unknown) => void>) => {
    handlers.inserted.push({ conversationId: '', } as never);
    // Guarda los handlers para dispararlos desde la prueba.
    (globalThis as unknown as Record<string, unknown>).__handlers = h;
    return () => undefined;
  }),
  // El canal de «escribiendo» va aparte: aquí solo se comprueba que se abre y
  // que su cierre se guarda para el `stopLiveMessages`.
  subscribeToTyping: vi.fn(async () => () => undefined),
  broadcastTyping: vi.fn(async () => undefined),
  broadcastTypingStop: vi.fn(async () => undefined),
  stopTypingChannels: vi.fn(async () => undefined),
}));

vi.mock('./notificationSound', () => ({
  playMessageSound: sound.play,
}));

vi.mock('./supabaseClient', () => ({
  isBackendConfigured: () => true,
  getClient: async () => null,
}));

let api: typeof import('./liveMessages');

beforeEach(async () => {
  localStorage.clear();
  sound.play.mockClear();
  api = await import('./liveMessages');
  api.stopLiveMessages();
  actions.resetAll({ demo: true });
});

function fire(message: { id: string; conversationId: string; authorId: string; content: string; createdAt: number }) {
  const h = (globalThis as unknown as Record<string, { onInsert: (m: unknown) => void }>).__handlers;
  h.onInsert(message);
}

describe('mensajes en vivo', () => {
  it('abre una suscripción por canal', async () => {
    await api.startLiveMessages(['gaming-1', 'gaming-2']);
    expect(api.liveSubscriptionsForTests()).toEqual(['gaming-1', 'gaming-2']);
  });

  it('no duplica la suscripción si se llama dos veces', async () => {
    await api.startLiveMessages(['gaming-1']);
    await api.startLiveMessages(['gaming-1']);
    expect(api.liveSubscriptionsForTests()).toEqual(['gaming-1']);
  });

  it('un mensaje de otra persona aparece en la conversación', async () => {
    await api.startLiveMessages(['gaming-1']);
    const before = getState().messages['gaming-1'].length;

    fire({ id: 'r1', conversationId: 'gaming-1', authorId: 'alex', content: 'hola', createdAt: Date.now() });

    const after = getState().messages['gaming-1'];
    expect(after.length).toBe(before + 1);
    expect(after.some((m) => m.id === 'r1' && m.content === 'hola')).toBe(true);
  });

  it('suena cuando llega de otra persona y no estás mirando ese canal', async () => {
    await api.startLiveMessages(['gaming-1']);
    api.setVisibleConversation('otro-canal');

    fire({ id: 'r2', conversationId: 'gaming-1', authorId: 'alex', content: 'hola', createdAt: Date.now() });

    expect(sound.play).toHaveBeenCalledTimes(1);
  });

  it('NO suena si el mensaje es tuyo', async () => {
    await api.startLiveMessages(['gaming-1']);
    api.setVisibleConversation(null);

    fire({ id: 'r3', conversationId: 'gaming-1', authorId: OWN_USER_ID, content: 'mío', createdAt: Date.now() });

    expect(sound.play).not.toHaveBeenCalled();
  });

  it('NO suena con tu uuid de cuenta tampoco', async () => {
    setRemoteUserId('uuid-real');
    await api.startLiveMessages(['gaming-1']);
    api.setVisibleConversation(null);

    fire({ id: 'r4', conversationId: 'gaming-1', authorId: 'uuid-real', content: 'mío', createdAt: Date.now() });

    expect(sound.play).not.toHaveBeenCalled();
    setRemoteUserId(null);
  });

  it('NO suena si ya estás mirando ese canal', async () => {
    await api.startLiveMessages(['gaming-1']);
    api.setVisibleConversation('gaming-1');

    fire({ id: 'r5', conversationId: 'gaming-1', authorId: 'alex', content: 'hola', createdAt: Date.now() });

    expect(sound.play).not.toHaveBeenCalled();
  });

  it('no duplica el mensaje si ya estaba', async () => {
    await api.startLiveMessages(['gaming-1']);
    const message = { id: 'r6', conversationId: 'gaming-1', authorId: 'alex', content: 'x', createdAt: Date.now() };
    fire(message);
    fire(message);

    const rows = getState().messages['gaming-1'].filter((m) => m.id === 'r6');
    expect(rows).toHaveLength(1);
  });

  it('no inventa conversaciones que no existen', async () => {
    await api.startLiveMessages(['gaming-1']);
    fire({ id: 'r7', conversationId: 'inexistente', authorId: 'alex', content: 'x', createdAt: Date.now() });
    expect(getState().messages['inexistente']).toBeUndefined();
  });
});
