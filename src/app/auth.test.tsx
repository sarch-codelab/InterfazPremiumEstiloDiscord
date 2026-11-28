import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';
import { parseHash, routeToHash } from './store/router';

/**
 * Pantalla de acceso.
 *
 * Lo que se fija aquí:
 *  - `#/auth` es una ruta real, no un modal escondido en ajustes.
 *  - La primera visita pasa por ella; "volver"/"seguir en modo local" la salta
 *    y no vuelve a aparecer.
 *  - Entrar por la URL directa funciona aunque ya se haya decidido antes.
 */

function renderAt(hash: string) {
  window.location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  return render(<App />);
}

describe('ruta /auth', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '#/';
  });

  it('el router reconoce #/auth y sabe volver a ella', () => {
    expect(parseHash('#/auth')).toEqual({ name: 'auth' });
    expect(routeToHash({ name: 'auth' })).toBe('#/auth');
  });

  it('la primera visita muestra la pantalla de acceso', async () => {
    renderAt('#/');
    expect(await screen.findByRole('heading', { name: /entra a ryvak/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /continuar con discord/i })).toBeDefined();
  });

  it('abre directamente en #/auth aunque ya se haya entrado antes', async () => {
    localStorage.setItem('ryvak:entry-decided', '1');
    renderAt('#/auth');
    expect(await screen.findByRole('heading', { name: /entra a ryvak/i })).toBeDefined();
  });

  it('"volver" deja usar la app en modo local y no vuelve a interrumpir', async () => {
    renderAt('#/');
    await screen.findByRole('heading', { name: /entra a ryvak/i });

    fireEvent.click(screen.getByRole('button', { name: /volver/i }));

    // Ya se ve la app: aparece el buscador de la barra lateral.
    await waitFor(() => expect(screen.getByRole('searchbox')).toBeDefined());
    expect(localStorage.getItem('ryvak:entry-decided')).toBe('1');
  });

  it('cambia entre entrar y crear cuenta', async () => {
    renderAt('#/auth');
    await screen.findByRole('heading', { name: /entra a ryvak/i });

    fireEvent.click(screen.getByRole('button', { name: /^crear cuenta$/i }));
    expect(await screen.findByRole('heading', { name: /crea tu cuenta/i })).toBeDefined();
    // El registro pide nick además de correo.
    expect(screen.getByLabelText(/nombre de jugador/i)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /ya tengo cuenta/i }));
    expect(await screen.findByRole('heading', { name: /entra a ryvak/i })).toBeDefined();
  });

  it('sin backend explica el modo local en vez de fallar en silencio', async () => {
    renderAt('#/auth');
    await screen.findByRole('heading', { name: /entra a ryvak/i });

    expect(screen.getByText(/modo local/i)).toBeDefined();

    // El botón de Discord no lanza una petición: avisa de qué falta.
    fireEvent.click(screen.getByRole('button', { name: /continuar con discord/i }));
    expect(await screen.findByRole('alert')).toBeDefined();
  });

  it('no deja enviar con datos incompletos', async () => {
    renderAt('#/auth');
    await screen.findByRole('heading', { name: /entra a ryvak/i });

    const submit = screen.getByRole('button', { name: /^entrar$/i }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/correo/i), { target: { value: 'a@b.com' } });
    // Falta la contraseña: sigue deshabilitado.
    expect(submit.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/contraseña/i), { target: { value: 'secreta123' } });
    expect(submit.disabled).toBe(false);

    // Con datos válidos pero sin servidor, el clic explica el motivo. Un botón
    // que no hace nada al pulsarlo parece roto y no lo está.
    fireEvent.click(submit);
    expect(await screen.findByRole('alert')).toBeDefined();
    expect(screen.getByRole('alert').textContent).toMatch(/servidor/i);
  });
});
