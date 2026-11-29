import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import App from './App';
import { actions, getState, mergeRemote, setRemoteUserId } from './store/store';
import { resetSocialForTests } from './store/social';

/**
 * Lo que salió de comparar con Discord:
 *
 *  - tu propio mensaje se pintaba como "Desconocido" (tu usuario ya no está
 *    bajo `me` cuando hay sesión, y el mensaje guardado sí lleva `me`),
 *  - la barra lateral solo tenía dos bloques fijos en vez de categorías,
 *  - la lista de miembros decía "Miembros — 1" y no dibujaba a nadie.
 */
beforeEach(() => {
  localStorage.clear();
  actions.resetAll({ demo: true });
  resetSocialForTests({ demo: true });
  window.location.hash = '#/';
  setRemoteUserId(null);
});

describe('categorías en la barra lateral', () => {
  it('los canales se agrupan por categoría y no en dos bloques fijos', async () => {
    window.location.hash = '#/c/srv-code/code-1';
    render(<App />);
    await screen.findByLabelText('Navegación principal');

    // Los bloques nuevos existen con el nombre de la categoría.
    await waitFor(() => {
      expect(screen.queryByText('Canales de texto')).toBeNull();
    });
    // El demo no tiene categorías: todo cae en "Sin categoría".
    expect(await screen.findByText('Sin categoría')).toBeInTheDocument();
  });

  it('una categoría se puede plegar sin afectar a las demás', async () => {
    window.location.hash = '#/c/srv-code/code-1';
    render(<App />);
    await screen.findByLabelText('Navegación principal');

    const header = await screen.findByRole('button', { name: /Sin categoría/i });
    expect(header).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('la lista de miembros no se contradice', () => {
  it('si dice que hay un miembro, lo dibuja (nunca "Miembros — 1" vacío)', async () => {
    // Con sesión tu usuario vive bajo tu uuid; el perfil local lo respalda.
    setRemoteUserId('uuid-real');
    actions.updateProfile({ name: 'Sarch', handle: 'sarch', avatar: null });
    window.location.hash = '#/c/srv-code/code-1';

    render(<App />);
    await screen.findByLabelText('Navegación principal');

    const list = await screen.findByLabelText('Lista de miembros');
    // La cabecera y el contenido deben coincidir.
    const header = within(list).getByText(/Miembros — \d+/);
    const count = Number(header.textContent!.match(/— (\d+)/)?.[1] ?? '0');

    if (count > 0) {
      expect(within(list).getAllByRole('button', { name: /Ver el perfil de/ }).length).toBeGreaterThan(0);
    }

    setRemoteUserId(null);
  });
});

describe('tus mensajes no salen como Desconocido', () => {
  /**
   * En la captura, el mensaje propio salía como "Desconocido". Causa: al pasar
   * tu usuario a guardarse bajo tu uuid, `users['me']` dejaba de existir, pero
   * los mensajes ya guardados en la base siguen llevando `authorId: 'me'`.
   */
  it('un mensaje con autor "me" se resuelve con tu perfil', async () => {
    actions.resetAll({ demo: true });
    setRemoteUserId('uuid-real');
    actions.updateProfile({ name: 'Sarch', handle: 'sarch', avatar: null });

    // Mensaje tal y como está en la base: autor 'me'.
    actions.sendMessage('code-1', 'Hola');
    window.location.hash = '#/c/srv-code/code-1';

    render(<App />);
    await screen.findByLabelText('Navegación principal');

    expect(await screen.findByText('Hola')).toBeInTheDocument();
    // Tu nombre, no "Desconocido".
    expect(screen.queryByText('Desconocido')).toBeNull();
    expect(screen.getAllByText('Sarch').length).toBeGreaterThan(0);

    setRemoteUserId(null);
  });
});

describe('el caso de la captura: perfil bajo "me" y mensaje con uuid', () => {
  /**
   * Reproduce el orden real del arranque: el perfil se aplica antes de que la
   * sesión diga el uuid. El mensaje que llega de la base trae tu uuid como
   * autor, así que hay que resolverlo a tu usuario aunque todavía esté
   * guardado bajo `me`. Sin esto: «Desconocido» con tu nombre abajo, en tu
   * tarjeta.
   */
  it('un mensaje con tu uuid se resuelve a tu nombre, no como Desconocido', async () => {
    actions.resetAll({ demo: true });
    // 1) Llega el perfil, todavía sin uuid (así arranca de verdad).
    actions.updateProfile({ name: 'elsanchezok', handle: 'david.asphaltro9', avatar: null });
    expect(getState().users['me']).toBeDefined();

    // 2) Llegan los mensajes de la base con tu uuid como autor.
    mergeRemote({
      messages: {
        'code-1': [
          {
            id: 'm-uuid',
            conversationId: 'code-1',
            authorId: 'uuid-mio',
            authorName: 'elsanchezok',
            content: 'Mensaje real',
            createdAt: Date.now(),
            editedAt: null,
            reactions: [],
          },
        ],
      },
    });

    // 3) Y ahora sí se conoce la sesión.
    setRemoteUserId('uuid-mio');

    window.location.hash = '#/c/srv-code/code-1';
    render(<App />);
    await screen.findByLabelText('Navegación principal');

    await waitFor(() => expect(screen.getByText('Mensaje real')).toBeInTheDocument());
    expect(screen.queryByText('Desconocido')).toBeNull();
    expect(screen.getAllByText('elsanchezok').length).toBeGreaterThan(0);

    setRemoteUserId(null);
  });
});
