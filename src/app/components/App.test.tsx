import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import { actions } from '../store/store';

function renderApp(hash = '#/') {
  window.location.hash = hash;
  return render(<App />);
}

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
    // La app arranca por `#/auth`; aquí ya se ha decidido entrar.
    localStorage.setItem('ryvak:entry-decided', '1');
    actions.resetAll();
    window.location.hash = '#/';
  });

  it('renderiza la página de inicio', async () => {
    renderApp();
    expect(await screen.findByRole('heading', { name: /bienvenido de nuevo/i })).toBeDefined();
  });

  it('navega a un canal desde la URL y muestra el mensaje de bienvenida', async () => {
    renderApp('#/c/srv-code/code-1');
    expect(await screen.findByRole('log', { name: /mensajes de general/i })).toBeDefined();
    expect(screen.getByRole('heading', { name: 'general' })).toBeDefined();
  });

  it('envía un mensaje de verdad desde el composer', async () => {
    renderApp('#/c/srv-code/code-1');
    const input = (await screen.findByLabelText(/mensaje para general/i)) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: 'Hola desde el test' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByText('Hola desde el test')).toBeDefined();
    });
    expect(input.value).toBe('');
  });

  it('no envía mensajes vacíos', async () => {
    renderApp('#/c/srv-code/code-1');
    const input = (await screen.findByLabelText(/mensaje para general/i)) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: '    ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    const log = screen.getByRole('log');
    expect(within(log).queryByText('    ')).toBeNull();
  });

  it('abre una conversación DM por URL', async () => {
    renderApp('#/dm/dm-alex');
    expect(await screen.findByRole('heading', { name: 'AlexDev' })).toBeDefined();
    expect(screen.getByText(/¿Tuviste chance de mirar el código/i)).toBeDefined();
  });

  it('muestra el estado vacío de un canal sin mensajes', async () => {
    // "clips" (gaming-3) no tiene mensajes semilla
    renderApp('#/c/srv-gaming/gaming-3');
    expect(await screen.findByText(/Este es el inicio del canal #clips/i)).toBeDefined();
  });

  it('todos los botones de icono tienen nombre accesible', async () => {
    renderApp('#/c/srv-code/code-1');
    await screen.findByRole('log');
    const buttons = screen.getAllByRole('button');
    const sinNombre = buttons.filter(
      (b) => !b.getAttribute('aria-label') && !b.textContent?.trim() && !b.getAttribute('title'),
    );
    expect(sinNombre.length).toBe(0);
  });

  it('aplica el tema al body', async () => {
    renderApp();
    await screen.findByRole('heading', { name: /bienvenido de nuevo/i });
    actions.setTheme('gray');
    await waitFor(() => expect(document.body.getAttribute('data-theme')).toBe('gray'));
  });
});
