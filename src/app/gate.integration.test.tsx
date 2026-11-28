import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from './App';
import { __setSessionForTests } from './lib/backend';

/**
 * El gate, con la app real montada.
 *
 * Los tests de auth.test.tsx cubren la pantalla; este fija la regla dura:
 * sin sesión no se entra por ninguna ruta, y con sesión sí se entra.
 */
describe('acceso obligatorio', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '#/';
  });

  it('con sesión se entra directo a la app', async () => {
    __setSessionForTests({
      id: 'u1',
      email: 'a@b.c',
      displayName: 'Prueba',
      handle: 'prueba',
      avatarUrl: null,
    });
    render(<App />);
    expect(await screen.findByRole('navigation', { name: 'Navegación principal' })).toBeDefined();
    expect(screen.getByRole('searchbox')).toBeDefined();
  });

  it('sin sesión solo se ve el acceso, en cualquier ruta', async () => {
    __setSessionForTests(null);
    for (const hash of ['#/', '#/torneos', '#/perfil', '#/c/a/b']) {
      window.location.hash = hash;
      const { unmount } = render(<App />);
      expect(await screen.findByRole('heading', { name: /entra a ryvak/i })).toBeDefined();
      expect(screen.queryByRole('searchbox')).toBeNull();
      unmount();
    }
  });
});
