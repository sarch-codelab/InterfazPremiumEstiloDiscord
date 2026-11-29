import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';
import { actions, getState } from './store/store';
import { resetSocialForTests } from './store/social';

/**
 * Las tres cosas que se reportaron, comprobadas pintando la app de verdad:
 *
 *  1. En móvil, la cabecera quedaba debajo de la barra de estado (zona segura).
 *  2. No se podía cambiar el nombre del servidor.
 *  3. No había forma de mandarle una solicitud a nadie.
 */
beforeEach(() => {
  localStorage.clear();
  actions.resetAll({ demo: true });
  resetSocialForTests({ demo: true });
  window.location.hash = '#/';
});

describe('móvil', () => {
  it('la cabecera reserva la zona segura del teléfono', async () => {
    render(<App />);
    const cabecera = await screen.findByRole('heading', { name: 'Inicio' });
    const fila = cabecera.closest('header');
    // Sin esto, en la webapp de iOS el título queda debajo del reloj y la isla.
    expect(fila?.className).toContain('--safe-top');
  });
});

describe('nombre del servidor', () => {
  it('se puede cambiar desde los ajustes del servidor', async () => {
    render(<App />);
    const rail = await screen.findByLabelText('Navegación principal');
    fireEvent.click(within(rail).getByRole('button', { name: /Servidor Gaming/ }));

    // Abrir los ajustes del servidor (el engranaje de su cabecera).
    await screen.findByRole('button', { name: 'Ajustes del servidor' });
    fireEvent.click(screen.getByRole('button', { name: 'Ajustes del servidor' }));

    const campo = await screen.findByLabelText('Nombre del servidor');
    fireEvent.change(campo, { target: { value: 'Clan RYVAK' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar el nombre del servidor' }));

    expect(getState().servers.find((s) => s.name === 'Clan RYVAK')).toBeTruthy();
  });
});

describe('solicitudes de amistad', () => {
  it('la barra lateral tiene una pestaña de amigos con buscador de personas', async () => {
    render(<App />);
    // Ir a Inicio, donde está la barra lateral de mensajes.
    const rail = await screen.findByLabelText('Navegación principal');
    fireEvent.click(within(rail).getByRole('button', { name: /RYVAK — Inicio/ }));

    const pestana = await screen.findByRole('button', { name: /^Amigos/ });
    fireEvent.click(pestana);

    // El buscador que antes prometía «iniciar conversación» y no hacía nada.
    expect(await screen.findByLabelText(/Buscar personas/)).toBeTruthy();
  });
});
