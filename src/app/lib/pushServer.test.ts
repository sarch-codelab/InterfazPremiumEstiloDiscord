/**
 * El servidor de push (`server/push.mjs`).
 *
 * Lo que se prueba aquí no es el envío (necesita red y un navegador real), sino
 * la lógica que decide **a quién** se avisa. Un error ahí significa mandar
 * mensajes de un espacio a gente que no está en él, que es el peor fallo
 * posible en un chat.
 */
import { describe, expect, it } from 'vitest';

// El módulo importa `web-push` y el cliente de Supabase, pero al importarlo no
// arranca nada: `main()` solo corre si se ejecuta directamente.
// `@ts-expect-error`: el servidor es JS sin tipos y no forma parte del build de
// la app. La prueba comprueba su comportamiento, no sus declaraciones.
// @ts-expect-error módulo JS sin declaraciones
const mod = await import('../../../server/push.mjs');

const { recipientsFor, previewOf } = mod as {
  recipientsFor: (
    message: { author_id: string; space_id: string | null; conversation_id: string },
    members: { user_id: string }[] | null,
  ) => string[];
  previewOf: (content?: string) => string;
};

describe('a quién se avisa de un mensaje de espacio', () => {
  it('avisa a los miembros menos al autor', () => {
    const result = recipientsFor(
      { author_id: 'ana', space_id: 's1', conversation_id: 'c1' },
      [{ user_id: 'ana' }, { user_id: 'beto' }, { user_id: 'caro' }],
    );
    expect(result.sort()).toEqual(['beto', 'caro']);
  });

  it('no avisa a nadie si el autor es el único miembro', () => {
    const result = recipientsFor({ author_id: 'ana', space_id: 's1', conversation_id: 'c1' }, [
      { user_id: 'ana' },
    ]);
    expect(result).toEqual([]);
  });

  it('sin miembros no inventa destinatarios', () => {
    expect(recipientsFor({ author_id: 'ana', space_id: 's1', conversation_id: 'c1' }, null)).toEqual([]);
  });
});

describe('a quién se avisa en un DM', () => {
  it('solo a la otra persona', () => {
    const result = recipientsFor(
      { author_id: 'aaaaaaaa-1', space_id: null, conversation_id: 'dm:aaaaaaaa-1:bbbbbbbb-2' },
      null,
    );
    expect(result).toEqual(['bbbbbbbb-2']);
  });

  it('aunque venga con guion bajo en vez de dos puntos', () => {
    const result = recipientsFor(
      { author_id: 'aaaaaaaa-1', space_id: null, conversation_id: 'dm_aaaaaaaa-1_bbbbbbbb-2' },
      null,
    );
    expect(result).toEqual(['bbbbbbbb-2']);
  });

  it('un conversation_id raro no genera destinatarios', () => {
    expect(recipientsFor({ author_id: 'x', space_id: null, conversation_id: 'general' }, null)).toEqual([]);
  });
});

describe('el texto de la notificación', () => {
  it('colapsa espacios y recorta a 120 caracteres', () => {
    expect(previewOf('  hola    mundo \n ')).toBe('hola mundo');
    const long = 'a'.repeat(300);
    const result = previewOf(long);
    expect(result.length).toBe(120);
    expect(result.endsWith('…')).toBe(true);
  });

  it('un mensaje vacío no produce texto roto', () => {
    expect(previewOf('')).toBe('');
  });
});
