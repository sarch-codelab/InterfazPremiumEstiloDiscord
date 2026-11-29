import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Lo que faltaba para que el chat estuviera completo:
 *
 *  - el historial se cortaba en 50 mensajes y no había forma de pedir más,
 *  - una reacción ajena no llegaba hasta recargar,
 *  - no se sabía si el otro estaba escribiendo,
 *  - no se podía buscar en los mensajes.
 */

const fetchMessages = vi.fn(async () => ({ ok: true as const, data: [] as never[] }));
const toggleRemoteReaction = vi.fn(async () => ({ ok: true as const, data: undefined }));

vi.mock('./backend', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('./backend');
  return {
    ...actual,
    fetchMessages: (...args: unknown[]) => fetchMessages(...(args as [])),
    toggleRemoteReaction: () => toggleRemoteReaction(),
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('VITE_SUPABASE_URL', 'https://ejemplo.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-de-prueba');
});

function remoteMessage(id: string, createdAt: number) {
  return {
    id,
    conversationId: 'canal-1',
    authorId: 'otro',
    authorName: 'Otra',
    content: `mensaje ${id}`,
    createdAt,
    editedAt: null,
    reactions: [],
  };
}

describe('historial completo', () => {
  it('pide a la base los mensajes de antes del más antiguo y los antepone', async () => {
    const store = await import('../store/store');
    store.actions.resetAll({ demo: false });
    store.mergeRemote({
      messages: { 'canal-1': [remoteMessage('m-60', 60_000), remoteMessage('m-61', 61_000)] },
    });

    fetchMessages.mockResolvedValue({
      ok: true,
      data: [remoteMessage('m-58', 58_000), remoteMessage('m-59', 59_000)],
    } as never);

    const added = await store.actions.loadOlderMessages('canal-1');

    expect(added).toBe(2);
    // El `before` que se manda es el más antiguo que ya había.
    expect(fetchMessages).toHaveBeenCalledWith('canal-1', 50, 60_000);
    const ids = store.getState().messages['canal-1'].map((m) => m.id);
    expect(ids[0]).toBe('m-58');
    expect(ids).toContain('m-61');
  });

  it('no duplica lo que ya estaba cargado', async () => {
    const store = await import('../store/store');
    store.actions.resetAll({ demo: false });
    store.mergeRemote({ messages: { 'canal-1': [remoteMessage('m-60', 60_000)] } });

    // La base devuelve el que ya está (pasa al paginar por fecha).
    fetchMessages.mockResolvedValue({ ok: true, data: [remoteMessage('m-60', 60_000)] } as never);
    expect(await store.actions.loadOlderMessages('canal-1')).toBe(0);
    expect(store.getState().messages['canal-1']).toHaveLength(1);
  });

  it('si ya no hay más, devuelve 0 para que la interfaz pare', async () => {
    const store = await import('../store/store');
    store.actions.resetAll({ demo: false });
    store.mergeRemote({ messages: { 'canal-1': [remoteMessage('m-1', 1000)] } });
    fetchMessages.mockResolvedValue({ ok: true, data: [] } as never);
    expect(await store.actions.loadOlderMessages('canal-1')).toBe(0);
  });
});

describe('una reacción ajena llega sin recargar', () => {
  it('se aplica al mensaje y no se duplica si llega dos veces', async () => {
    const store = await import('../store/store');
    store.actions.resetAll({ demo: false });
    store.mergeRemote({ messages: { 'canal-1': [remoteMessage('m-1', 1000)] } });

    store.mergeLiveReaction('m-1', '🔥', 'uuid-otro', true);
    store.mergeLiveReaction('m-1', '🔥', 'uuid-otro', true);

    expect(store.getState().messages['canal-1'][0].reactions).toEqual([
      { emoji: '🔥', userIds: ['uuid-otro'] },
    ]);

    store.mergeLiveReaction('m-1', '🔥', 'uuid-otro', false);
    expect(store.getState().messages['canal-1'][0].reactions).toEqual([]);
  });

  it('una reacción a un mensaje que no está cargado no rompe nada', async () => {
    const store = await import('../store/store');
    store.actions.resetAll({ demo: false });
    store.mergeRemote({ messages: { 'canal-1': [remoteMessage('m-1', 1000)] } });
    store.mergeLiveReaction('no-existe', '🔥', 'uuid-otro', true);
    expect(store.getState().messages['canal-1'][0].reactions).toEqual([]);
  });
});

describe('quién está escribiendo', () => {
  it('junta nombres y se olvida al caducar', async () => {
    const store = await import('../store/store');
    store.clearTypingUser('canal-1', 'a');
    store.clearTypingUser('canal-1', 'b');

    store.setTypingUser('canal-1', 'a', 'Ana', 50);
    expect(store.typingLabel('canal-1')).toBe('Ana está escribiendo');

    store.setTypingUser('canal-1', 'b', 'Luis', 50);
    expect(store.typingLabel('canal-1')).toBe('Ana y Luis están escribiendo');

    // Caduca solo: el evento de «dejó de escribir» puede perderse.
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(store.typingLabel('canal-1')).toBeNull();
  });

  it('el aviso de parar casa por nombre', async () => {
    const store = await import('../store/store');
    store.setTypingUser('canal-1', 'a', 'Ana', 5000);
    store.clearTypingByName('canal-1', 'Ana');
    expect(store.typingLabel('canal-1')).toBeNull();
  });
});

describe('búsqueda', () => {
  it('escapa % y _ para que no se busque «cualquier cosa»', async () => {
    const { likePatternForTests } = await import('./backend');
    // «100%» no debe convertirse en «100 seguido de cualquier cosa».
    expect(likePatternForTests('100%')).toBe('%100\\%%');
    expect(likePatternForTests('a_b')).toBe('%a\\_b%');
    // Y el usuario normal no se ve afectado.
    expect(likePatternForTests('raid')).toBe('%raid%');
    expect(likePatternForTests('  raid  ')).toBe('%raid%');
  });
});

describe('el aviso de escribir no se queda pegado', () => {
  it('desaparece solo aunque nadie mande el «parar»', async () => {
    const store = await import('../store/store');
    store.setTypingUser('canal-2', 'x', 'Ana', 40);
    expect(store.typingLabel('canal-2')).toBe('Ana está escribiendo');

    // Simula el barrido periódico: sin él, el texto se quedaba en pantalla
    // hasta recargar porque nadie volvía a notificar a React.
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(store.typingLabel('canal-2')).toBeNull();
  }, 5000);

  it('cerrar sesión borra todos los avisos', async () => {
    const store = await import('../store/store');
    store.setTypingUser('canal-3', 'a', 'Ana', 60_000);
    store.setTypingUser('canal-4', 'b', 'Luis', 60_000);
    store.clearAllTyping();
    expect(store.typingLabel('canal-3')).toBeNull();
    expect(store.typingLabel('canal-4')).toBeNull();
  });
});

describe('el registro del canal se respeta', () => {
  it('un mensaje que cambia en vivo no pierde sus reacciones', async () => {
    const store = await import('../store/store');
    store.actions.resetAll({ demo: false });
    store.mergeRemote({
      messages: {
        'canal-1': [{ ...remoteMessage('m-9', 9000), reactions: [{ emoji: '🔥', userIds: ['u1'] }] }],
      } as never,
    });

    // Edición del mensaje que llega por realtime sin reacciones cargadas.
    store.mergeLiveMessage('canal-1', { ...remoteMessage('m-9', 9000), content: 'editado' } as never);

    const message = store.getState().messages['canal-1'][0];
    expect(message.content).toBe('editado');
    // Antes se ponía `reactions: []` y aquí se perdían todas.
    expect(message.reactions).toEqual([{ emoji: '🔥', userIds: ['u1'] }]);
  });
});
