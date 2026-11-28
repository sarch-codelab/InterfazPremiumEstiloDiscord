import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';
import { actions } from './store/store';
import { resetSocialForTests } from './store/social';
import { looksLikeUrl } from './lib/profile';

/**
 * Lo que se reportó con captura delante:
 *
 *  - El engranaje de la cabecera del servidor abría **Mi Cuenta** (tu foto, tu
 *    banner), no los ajustes del espacio.
 *  - No había ningún sitio desde el que invitar: el menú contextual del canal
 *    lo tenía escondido y la barra de servidores no respondía al clic derecho.
 *  - Y el clic derecho, en general, era el del navegador («Ver código fuente»,
 *    «Inspeccionar») en vez de uno de RYVAK.
 */
beforeEach(() => {
  localStorage.clear();
  actions.resetAll({ demo: true });
  resetSocialForTests({ demo: true });
  window.location.hash = '#/';
  vi.restoreAllMocks();
});

async function openServer() {
  render(<App />);
  const rail = await screen.findByLabelText('Navegación principal');
  fireEvent.click(within(rail).getByRole('button', { name: /Servidor Gaming/ }));
  // El canal del servidor se resuelve después de montar la barra: se espera al
  // botón del engranaje, que vive en esa cabecera.
  await screen.findByRole('button', { name: 'Ajustes del servidor' });
  return rail;
}

describe('ajustes del servidor', () => {
  // El primer caso abre el servidor y espera al engranaje: es el más lento.

  it('el engranaje del servidor abre los ajustes DEL SERVIDOR, no los personales', async () => {
    await openServer();
    fireEvent.click(screen.getByRole('button', { name: 'Ajustes del servidor' }));

    const dialog = await screen.findByRole('dialog', { name: /Ajustes de Gaming/i });
    // Lo que se ve es del espacio: nombre, rol y descripción.
    expect(within(dialog).getByText(/Tu rol:/i)).toBeDefined();
    expect(within(dialog).getByRole('button', { name: /^Guardar$/ })).toBeDefined();
    // Y NO es el panel de la cuenta, que era el fallo.
    expect(within(dialog).queryByText(/Mi Cuenta/i)).toBeNull();
    expect(within(dialog).queryByText(/Contraseña/i)).toBeNull();
  });

  it('desde ahí se puede invitar: la pestaña de invitaciones existe y se explica', async () => {
    await openServer();
    fireEvent.click(screen.getByRole('button', { name: 'Ajustes del servidor' }));
    const dialog = await screen.findByRole('dialog', { name: /Ajustes de Gaming/i });

    fireEvent.click(within(dialog).getByRole('button', { name: /^Invitaciones$/ }));
    // En modo local (sin sesión) se dice por qué no hay enlaces en vez de
    // enseñar un botón que no puede funcionar.
    expect(
      within(dialog).getByText(/espacio local de prueba: no tiene invitaciones/i),
    ).toBeDefined();
  });

  it('el clic derecho sobre un servidor abre el menú de RYVAK con invitar', async () => {
    const rail = await openServer();
    const server = within(rail).getByRole('button', { name: /Servidor Gaming/ });

    fireEvent.contextMenu(server);
    const menu = await screen.findByRole('menu', { name: /Acciones de Gaming/i });
    expect(within(menu).getByRole('menuitem', { name: /Crear invitación/i })).toBeDefined();
    expect(within(menu).getByRole('menuitem', { name: /Ajustes del servidor/i })).toBeDefined();
    // Lo del navegador no aparece: nada de «Ver código fuente».
    expect(menu.textContent ?? '').not.toMatch(/ver código fuente|inspeccionar/i);
  });

  it('el clic derecho en cualquier parte abre el menú de RYVAK, no el del navegador', async () => {
    render(<App />);
    await screen.findByRole('navigation', { name: 'Navegación principal' });

    // Un hueco de la interfaz sin menú propio (el fondo del rail).
    const rail = screen.getByLabelText('Navegación principal');
    fireEvent.contextMenu(rail);

    const menu = await screen.findByRole('menu', { name: /Menú de RYVAK/i });
    expect(within(menu).getByRole('menuitem', { name: /Ajustes/i })).toBeDefined();

    // Y el de Ajustes de verdad abre los ajustes (evento que escucha App).
    fireEvent.click(within(menu).getByRole('menuitem', { name: /Ajustes/i }));
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(await screen.findByRole('dialog')).toBeDefined();
  });

  it('dentro de un input no se secuestra el menú nativo de pegar', async () => {
    await openServer();

    // El cuadro de mensaje: un input real, con su menú nativo de pegar y
    // deshacer. Ahí no se sustituye nada.
    const search = await screen.findByPlaceholderText(/Enviar mensaje a/i);
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    search.dispatchEvent(event);
    // No se cancela: el usuario conserva «Pegar» y el corrector.
    expect(event.defaultPrevented).toBe(false);
  });
});

describe('banner por enlace', () => {
  it('reconoce un enlace pegado y rechaza texto suelto', () => {
    expect(looksLikeUrl('https://pin.it/1WFJhGyD4')).toBe(true);
    expect(looksLikeUrl('https://media.tenor.com/abc/original.gif')).toBe(true);
    expect(looksLikeUrl('mi banner favorito')).toBe(false);
    expect(looksLikeUrl('javascript:alert(1)')).toBe(false);
  });

  it('el campo del enlace está en Mi Cuenta, junto al banner', async () => {
    render(<App />);
    await screen.findByRole('navigation', { name: 'Navegación principal' });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir configuración' }));
    const dialog = await screen.findByRole('dialog');

    const field = within(dialog).getByLabelText(/pega el enlace de una imagen/i);
    expect(field).toBeDefined();
    expect(within(dialog).getByRole('button', { name: /Usar enlace/i })).toBeDefined();
  });

  it('si el enlace es basura, se avisa sin llamar al servidor', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<App />);
    await screen.findByRole('navigation', { name: 'Navegación principal' });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir configuración' }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText(/pega el enlace de una imagen/i), {
      target: { value: 'no es un enlace' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /Usar enlace/i }));

    expect(await within(dialog).findByRole('alert')).toBeDefined();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
