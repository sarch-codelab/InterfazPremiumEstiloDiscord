import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __setSessionForTests } from './backend';

/**
 * «Entré con Discord y estoy dentro de un espacio que no es mío».
 *
 * La política de lectura de `nx_spaces` deja ver los espacios públicos
 * (`is_public`). En producción hay uno, de otra cuenta, y la pantalla de la
 * captura era exactamente eso: su nombre, sus cinco canales y un chat vacío.
 * `fetchSpaces` debe devolver solo donde eres miembro o dueño, y **nada** si no
 * sabe quién eres. Aquí se simula el cliente de Supabase para fijarlo.
 */

const spaces = [
  {
    id: 'ajeno',
    name: 'Mi espacio',
    slug: 'mi-espacio',
    icon: 'M',
    accent: null,
    is_public: true,
    owner_id: 'sarch',
  },
  {
    id: 'mio',
    name: 'El mío',
    slug: 'el-mio',
    icon: 'E',
    accent: null,
    is_public: false,
    owner_id: 'yo',
  },
];

const state = {
  session: { id: 'yo' } as { id: string } | null,
  members: [{ space_id: 'mio' }] as { space_id: string }[],
};

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (table: string) => {
      // `select().order()` para espacios; `select().eq()` para miembros.
      const chain = {
        select: () => chain,
        order: async () => ({ data: table === 'nx_spaces' ? spaces : [], error: null }),
        eq: async () => ({ data: table === 'nx_members' ? state.members : [], error: null }),
      };
      return chain;
    },
    auth: { getSession: async () => ({ data: { session: null } }) },
  }),
}));

const YO = {
  id: 'yo',
  email: 'yo@ejemplo.gg',
  displayName: 'Yo',
  handle: 'yo',
  avatarUrl: null,
};

beforeEach(() => {
  // El cliente real exige URL con forma de supabase.co; no se sale a la red
  // porque el SDK está simulado arriba.
  vi.stubEnv('VITE_SUPABASE_URL', 'https://ejemplo.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-de-prueba');
  __setSessionForTests(YO);
});

afterEach(() => {
  state.session = { id: 'yo' };
  state.members = [{ space_id: 'mio' }];
  __setSessionForTests(YO);
});

describe('los espacios que ves son los tuyos', () => {
  it('no enseña el espacio público de otra cuenta', async () => {
    const { fetchSpaces } = await import('./backend');
    const result = await fetchSpaces();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.map((s) => s.id)).toEqual(['mio']);
  });

  it('incluye el que posees aunque no haya fila de miembro', async () => {
    state.members = [];
    const { fetchSpaces } = await import('./backend');
    const result = await fetchSpaces();
    expect(result.ok && result.data.map((s) => s.id)).toEqual(['mio']);
  });

  it('sin sesión no devuelve ninguno', async () => {
    __setSessionForTests(null);
    const { fetchSpaces } = await import('./backend');
    const result = await fetchSpaces();
    expect(result.ok && result.data).toEqual([]);
  });
});
