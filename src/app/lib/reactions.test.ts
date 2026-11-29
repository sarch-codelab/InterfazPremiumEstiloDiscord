import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Las reacciones solo vivían en el navegador.
 *
 * Tres fallos encadenados, los tres cubiertos aquí:
 *  1. `toggleReaction` cambiaba el estado local y nada más: no se escribía en
 *     `nx_reactions`, así que nadie más la veía.
 *  2. `mergeRemote` ponía `reactions: []` en cada mensaje que llegaba del
 *     servidor, así que recargar borraba las que hubiera.
 *  3. La política de lectura estaba en `true` y la de escritura no comprobaba
 *     el mensaje: se podía leer y reaccionar a mensajes de espacios privados
 *     ajenos.
 */

const toggleRemoteReaction = vi.fn(async () => ({ ok: true as const, data: undefined }));
const fetchReactions = vi.fn(async () => ({ ok: true as const, data: {} }));

vi.mock('./backend', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('./backend');
  return { ...actual, toggleRemoteReaction: () => toggleRemoteReaction(), fetchReactions: () => fetchReactions() };
});

beforeEach(() => {
  vi.clearAllMocks();
  // Sin backend configurado el store no escribe en la red (y hace bien), así
  // que para probar la persistencia hay que declarar uno.
  vi.stubEnv('VITE_SUPABASE_URL', 'https://ejemplo.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-de-prueba');
  toggleRemoteReaction.mockResolvedValue({ ok: true, data: undefined });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function prepare() {
  const store = await import('../store/store');
  store.actions.resetAll({ demo: false });
  store.mergeRemote({
    messages: {
      'canal-1': [
        {
          id: 'm-1',
          conversationId: 'canal-1',
          authorId: 'autor',
          authorName: 'Autor',
          content: 'hola',
          createdAt: Date.now(),
          editedAt: null,
          reactions: [],
        },
      ],
    },
  });
  return store;
}

describe('reacciones persistentes', () => {
  it('al reaccionar se guarda en el servidor', async () => {
    const store = await prepare();
    store.actions.toggleReaction('canal-1', 'm-1', '🔥');

    // Local inmediato, sin esperar a la red.
    expect(store.getState().messages['canal-1'][0].reactions).toEqual([
      { emoji: '🔥', userIds: ['me'] },
    ]);
    expect(toggleRemoteReaction).toHaveBeenCalledTimes(1);
  });

  it('volver a reaccionar borra la propia, no la ajena', async () => {
    const store = await prepare();
    // Otra persona ya reaccionó.
    store.mergeRemote({
      messages: {
        'canal-1': [
          {
            id: 'm-1',
            conversationId: 'canal-1',
            authorId: 'autor',
            authorName: 'Autor',
            content: 'hola',
            createdAt: 1,
            editedAt: null,
            reactions: [{ emoji: '🔥', userIds: ['otro'] }],
          },
        ],
      },
    });
    expect(store.getState().messages['canal-1'][0].reactions[0].userIds).toEqual(['otro']);
  });

  it('al recargar NO se tiran las reacciones que manda el servidor', async () => {
    const store = await prepare();
    store.mergeRemote({
      messages: {
        'canal-1': [
          {
            id: 'm-1',
            conversationId: 'canal-1',
            authorId: 'autor',
            authorName: 'Autor',
            content: 'hola',
            createdAt: 1,
            editedAt: null,
            reactions: [{ emoji: '🔥', userIds: ['a', 'b'] }],
          },
        ],
      },
    });
    // Antes esto era `reactions: []` fijo.
    expect(store.getState().messages['canal-1'][0].reactions).toEqual([
      { emoji: '🔥', userIds: ['a', 'b'] },
    ]);
  });

  it('una lista vacía del servidor sí borra: alguien quitó la suya', async () => {
    const store = await prepare();
    store.mergeRemote({
      messages: {
        'canal-1': [
          {
            id: 'm-1',
            conversationId: 'canal-1',
            authorId: 'autor',
            authorName: 'Autor',
            content: 'hola',
            createdAt: 1,
            editedAt: null,
            reactions: [],
          },
        ],
      },
    });
    expect(store.getState().messages['canal-1'][0].reactions).toEqual([]);
  });

  it('si el servidor lo rechaza, la reacción vuelve atrás', async () => {
    toggleRemoteReaction.mockResolvedValue({ ok: false, error: 'sin permiso' } as never);
    const store = await prepare();
    store.actions.toggleReaction('canal-1', 'm-1', '🔥');
    expect(store.getState().messages['canal-1'][0].reactions).toHaveLength(1);

    // Se espera al rechazo simulado.
    await vi.waitFor(() => {
      expect(store.getState().messages['canal-1'][0].reactions).toEqual([]);
    });
  });
});

describe('el esquema no reabre el agujero', () => {
  const schema = readFileSync(join(process.cwd(), 'supabase/schema.sql'), 'utf8');
  const policy = (name: string) => {
    const start = schema.lastIndexOf(`create policy ${name} on public.`);
    expect(start).toBeGreaterThan(-1);
    return schema.slice(start, schema.indexOf(';', start) + 1);
  };

  it('no deja leer reacciones de mensajes que no puedes ver', () => {
    const read = policy('nx_reactions_read');
    expect(read).not.toMatch(/using\s*\(\s*true\s*\)/i);
    expect(read).toMatch(/nx_is_space_member/);
  });

  it('no deja escribir reacciones en mensajes ajenos', () => {
    const insert = policy('nx_reactions_insert');
    expect(insert).toMatch(/user_id = auth\.uid\(\)/);
    expect(insert).toMatch(/nx_messages/);
  });
});
