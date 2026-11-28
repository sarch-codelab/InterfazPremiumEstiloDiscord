import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MembersList } from './components/MembersList';
import { resetPresenceForTests } from './lib/presence';
import { actions } from './store/store';

/**
 * La lista de miembros y el punto de conexión.
 *
 * Antes el color de cada miembro venía de un `status` fijo en los datos de
 * ejemplo: todo el mundo salía «en línea» aunque no estuviera, y no cambiaba
 * nunca. Ahora sale del canal de presencia. Lo que se fija aquí:
 *
 *  - sin sesión no se inventa nadie conectado,
 *  - tú apareces con tu nombre (no el del ejemplo),
 *  - tu propia fila dice «(tú)» aunque tengas uuid propio.
 */

vi.mock('./lib/supabaseClient', () => ({
  getClient: async () => null,
  isBackendConfigured: () => false,
}));

beforeEach(() => {
  localStorage.clear();
  resetPresenceForTests();
  actions.resetAll({ demo: false });
});

const users = {
  alex: {
    id: 'alex',
    name: 'AlexDev',
    handle: 'alexdev',
    initials: 'AD',
    status: 'online' as const,
    accent: '#9D6BFF',
  },
};

describe('lista de miembros', () => {
  it('sin presencia no se inventa a nadie conectado', () => {
    render(<MembersList users={users} />);

    /*
     * AlexDev tenía `status: 'online'` escrito en los datos de ejemplo y eso
     * ya no cuenta: sin canal de presencia no hay nadie conectado.
     */
    expect(screen.getByText((_, el) => el?.tagName === 'H3' && el.textContent === 'Conectados — 0')).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.tagName === 'H3' && el.textContent === 'Desconectados — 1')).toBeInTheDocument();
  });

  it('tú sí apareces conectado: estás mirando la página', () => {
    actions.updateProfile({ name: 'Sarch', handle: 'sarch' });
    render(<MembersList users={users} />);

    expect(screen.getByText((_, el) => el?.tagName === 'H3' && el.textContent === 'Conectados — 1')).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.tagName === 'H3' && el.textContent === 'Desconectados — 1')).toBeInTheDocument();
  });

  it('tu propia fila dice «(tú)», no el nombre del ejemplo', () => {
    actions.updateProfile({ name: 'Sarch', handle: 'sarch' });
    render(<MembersList users={users} />);

    // Sin sesión, el usuario propio es el local `me`.
    expect(
      screen.getByRole('button', { name: /ver el perfil de sarch/i }),
    ).toHaveTextContent('(tú)');
    // Y sale tu nombre real, no el sembrado.
    expect(screen.getByText('Sarch')).toBeInTheDocument();
    expect(screen.queryByText('JohnDoe')).toBeNull();
  });

  it('no duplica tu fila si ya venías en el mapa de usuarios', () => {
    actions.updateProfile({ name: 'Sarch', handle: 'sarch' });
    render(<MembersList users={users} />);

    // alex + tú = 2, no más.
    expect(
      screen.getByText((_, el) => el?.tagName === 'H2' && el.textContent === 'Miembros — 2'),
    ).toBeInTheDocument();
  });
});
