import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from './App';
import { __setSessionForTests } from './lib/backend';
import { actions } from './store/store';

/**
 * El gate, con la app real montada.
 *
 * Los tests de auth.test.tsx cubren la pantalla; este fija la regla dura:
 * sin sesión no se entra por ninguna ruta, y con sesión sí se entra.
 */
describe('acceso obligatorio', () => {
  beforeEach(() => {
    localStorage.clear();
    // El gate se prueba con datos de ejemplo para poder ver la app detrás.
    actions.resetAll({ demo: true });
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

/**
 * La queja del usuario fue directa: "¿por qué se están usando datos ficticios?".
 * Esta prueba fija la respuesta para siempre: una cuenta recién creada no ve
 * amigos, servidores ni mensajes que no haya creado ella.
 */
describe('arranque sin datos inventados', () => {
  beforeEach(() => {
    localStorage.clear();
    // Sin `demo`: así arranca producción de verdad.
    actions.resetAll();
    window.location.hash = '#/';
  });

  it('una cuenta nueva ve el estado vacío, no amigos ni servidores falsos', async () => {
    __setSessionForTests({
      id: 'nuevo',
      email: 'nuevo@ryvak.gg',
      displayName: 'Nuevo',
      handle: 'nuevo',
      avatarUrl: null,
    });

    render(<App />);

    // No hay lista de conversaciones inventadas ni canales de ejemplo.
    expect(await screen.findByText(/tu cuenta está vacía/i)).toBeDefined();
    expect(screen.queryByText('AlexDev')).toBeNull();
    expect(screen.queryByText('SaraDesign')).toBeNull();
    expect(screen.queryByText('JohnDoe')).toBeNull();
  });
});
