import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';
import { actions, getState } from './store/store';

/**
 * Pruebas de flujo completo: montan la app real y ejercitan los caminos que
 * antes estaban rotos (envío en canales, navegación entre servidores,
 * reacciones, edición/borrado, creación de canales y persistencia).
 */

function renderAt(hash: string) {
  window.location.hash = hash;
  return render(<App />);
}

describe('flujos de la aplicación', () => {
  beforeEach(() => {
    localStorage.clear();
    actions.resetAll({ demo: true });
    window.location.hash = '#/';
  });

  it('envía mensajes en un canal y los persiste en el estado', async () => {
    renderAt('#/c/srv-code/code-1');
    const input = (await screen.findByLabelText(/mensaje para general/i)) as HTMLTextAreaElement;

    fireEvent.change(input, { target: { value: 'Primer mensaje de prueba' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => expect(screen.getByText('Primer mensaje de prueba')).toBeDefined());

    const stored = getState().messages['code-1'] ?? [];
    expect(stored.some((m) => m.content === 'Primer mensaje de prueba')).toBe(true);
  });

  it('permite varias líneas con Shift+Enter sin enviar', async () => {
    renderAt('#/c/srv-code/code-1');
    const input = (await screen.findByLabelText(/mensaje para general/i)) as HTMLTextAreaElement;
    const before = (getState().messages['code-1'] ?? []).length;

    fireEvent.change(input, { target: { value: 'línea 1' } });
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });

    expect((getState().messages['code-1'] ?? []).length).toBe(before);
    expect(input.value).toBe('línea 1');
  });

  it('cada servidor muestra sus propios canales', async () => {
    renderAt('#/c/srv-code/code-1');
    await screen.findByRole('log');
    // El servidor Code tiene "resources"
    expect(screen.getByRole('button', { name: /resources/i })).toBeDefined();

    actions.setActiveServer('srv-gaming');
    window.location.hash = '#/c/srv-gaming/gaming-1';
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'general' })).toBeDefined();
    });
    // Gaming tiene "lfg" y no tiene "resources"
    expect(screen.getByRole('button', { name: /lfg/i })).toBeDefined();
    expect(screen.queryByRole('button', { name: /^resources$/i })).toBeNull();
  });

  it('reacciona a un mensaje con el botón rápido', async () => {
    renderAt('#/c/srv-code/code-1');
    await screen.findByRole('log');

    const botones = screen.getAllByRole('button', { name: /reaccionar 👍/i });
    expect(botones.length).toBeGreaterThan(0);
    fireEvent.click(botones[0]);

    const msg = getState().messages['code-1']![0];
    expect(msg.reactions.some((r) => r.emoji === '👍')).toBe(true);
  });

  it('edita un mensaje propio', async () => {
    renderAt('#/c/srv-code/code-1');
    const input = (await screen.findByLabelText(/mensaje para general/i)) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: 'texto a editar' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await screen.findByText('texto a editar');

    // Menú de acciones del último mensaje propio
    const menus = screen.getAllByRole('button', { name: /más acciones del mensaje/i });
    fireEvent.click(menus[menus.length - 1]);
    const editar = await screen.findByRole('menuitem', { name: /editar mensaje/i });
    fireEvent.click(editar);

    const editor = await screen.findByLabelText(/editar mensaje/i);
    fireEvent.change(editor, { target: { value: 'texto editado ok' } });
    fireEvent.click(screen.getByRole('button', { name: /^guardar$/i }));

    await waitFor(() => expect(screen.getByText('texto editado ok')).toBeDefined());
  });

  it('crea un canal nuevo desde el diálogo', async () => {
    renderAt('#/c/srv-code/code-1');
    await screen.findByRole('log');

    const crear = screen.getByRole('button', { name: /crear canal de texto/i });
    fireEvent.click(crear);

    const nombre = await screen.findByLabelText(/nombre del canal/i);
    fireEvent.change(nombre, { target: { value: 'Mi Canal Nuevo' } });
    fireEvent.click(screen.getByRole('button', { name: /^crear canal$/i }));

    await waitFor(() => {
      const server = getState().servers.find((s) => s.id === 'srv-code')!;
      expect(server.channels.some((c) => c.name === 'mi-canal-nuevo')).toBe(true);
    });
  });

  it('navega al inicio desde la barra de servidores', async () => {
    renderAt('#/c/srv-code/code-1');
    await screen.findByRole('log');

    fireEvent.click(screen.getByRole('button', { name: /inicio — mensajes directos/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /bienvenido de nuevo/i })).toBeDefined();
    });
  });

  it('marca una DM como leída al abrirla', async () => {
    renderAt('#/dm/dm-alex');
    await screen.findByRole('log');
    await waitFor(() => {
      const s = getState();
      expect(s.readAt['dm-alex']).toBeGreaterThan(0);
    });
  });

  it('el menú contextual se abre y cierra con Escape', async () => {
    renderAt('#/c/srv-code/code-1');
    await screen.findByRole('log');

    const menus = screen.getAllByRole('button', { name: /más acciones del mensaje/i });
    fireEvent.click(menus[0]);
    expect(await screen.findByRole('menu')).toBeDefined();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  });

  it('los atajos no rompen la escritura en el composer', async () => {
    renderAt('#/c/srv-code/code-1');
    const input = (await screen.findByLabelText(/mensaje para general/i)) as HTMLTextAreaElement;
    input.focus();
    fireEvent.keyDown(input, { key: 'k' });
    expect(input.value).toBe('');
    expect(document.activeElement).toBe(input);
  });

  it('renderiza la lista de miembros con roles anunciados', async () => {
    renderAt('#/c/srv-code/code-1');
    await screen.findByRole('log');
    const aside = screen.getByRole('complementary', { name: /lista de miembros/i });
    expect(aside).toBeDefined();
    expect(within(aside).getByText(/miembros —/i)).toBeDefined();
  });

  it('el reproductor no aparece si nadie ha puesto música', async () => {
    renderAt('#/c/srv-code/code-1');
    await screen.findByRole('log');
    // Antes se montaba siempre y ocupaba una franja fija abajo en todas las
    // pantallas. Ahora solo aparece cuando alguien pide música.
    expect(screen.queryByRole('region', { name: /reproductor de música/i })).toBeNull();
  });

  it('al pulsar el icono de música aparece el reproductor con sus controles', async () => {
    renderAt('#/c/srv-code/code-1');
    await screen.findByRole('log');
    fireEvent.click(screen.getByRole('button', { name: /reproductor de música/i }));
    const player = await screen.findByRole('region', { name: /reproductor de música/i });
    expect(within(player).getByLabelText(/reproducir|pausar/i)).toBeDefined();
    expect(within(player).getByLabelText(/pista siguiente/i)).toBeDefined();
    expect(within(player).getByLabelText(/volumen/i)).toBeDefined();
    // Y se puede cerrar, que antes no había manera.
    expect(within(player).getByLabelText(/cerrar reproductor/i)).toBeDefined();
  });
});
