import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';
import { actions } from './store/store';
import { resetSocialForTests } from './store/social';

/**
 * El indicador del servidor seleccionado parecía un cuadrado pegado a un icono
 * circular. La causa era `rounded-r-full`: redondea sólo el lado derecho y,
 * como la barra va pegada al borde izquierdo de la pantalla, el otro lado
 * quedaba plano. Estas pruebas fijan que sea una pastilla y que la altura
 * acompañe al icono activo (que se vuelve cuadrado redondeado).
 */
beforeEach(() => {
  localStorage.clear();
  actions.resetAll({ demo: true });
  resetSocialForTests({ demo: true });
  window.location.hash = '#/';
});

describe('indicador del rail de servidores', () => {
  it('el servidor activo tiene una pastilla redondeada por los dos lados, no una barra recta', async () => {
    render(<App />);
    const rail = await screen.findByLabelText('Navegación principal');

    // El demo trae "Gaming" como primer servidor. Se abre para activarlo.
    const server = within(rail).getByRole('button', { name: /Servidor Gaming/ });
    fireEvent.click(server);

    const indicator = server.parentElement?.querySelector('[aria-hidden="true"]');
    expect(indicator).not.toBeNull();

    const classes = indicator!.className;
    // Pastilla completa: nunca "rounded-r-full", que deja el lado izquierdo recto.
    expect(classes).toContain('rounded-full');
    expect(classes).not.toContain('rounded-r-full');
    // Separado del borde: pegado a él, un redondeo de 3 px no se ve.
    expect(classes).toContain('left-1.5');
  });
});
