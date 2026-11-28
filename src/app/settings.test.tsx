import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';
import { resetSocialForTests } from './store/social';
import { actions } from './store/store';

/**
 * Los ajustes tenían siete categorías en el menú y solo seis se dibujaban:
 * `Texto y Chat` (índice 5) no existía en el render, así que se pulsaba y no
 * pasaba absolutamente nada. Estas pruebas recorren el menú entero para que no
 * pueda volver a haber una entrada muerta.
 */
afterEach(() => {
  // `caches` y `serviceWorker` se falsean por prueba: se quitan al terminar.
  delete (window as unknown as Record<string, unknown>).caches;
  delete (navigator as unknown as Record<string, unknown>).serviceWorker;
  vi.restoreAllMocks();
});

beforeEach(() => {
  localStorage.clear();
  actions.resetAll({ demo: true });
  resetSocialForTests({ demo: true });
  window.location.hash = '#/';
});

async function openSettings() {
  render(<App />);
  // La sesión se resuelve en un microtask: hasta entonces se ve el splash.
  await screen.findByRole('navigation', { name: 'Navegación principal' });
  fireEvent.click(screen.getByRole('button', { name: 'Abrir configuración' }));
  const dialog = await screen.findByRole('dialog');
  return within(dialog);
}

/** Botón del menú lateral de categorías (evita choques con enlaces del panel). */
function menuButton(dialog: ReturnType<typeof within>, name: RegExp) {
  const menu = dialog.getByRole('list');
  return within(menu).getByRole('button', { name });
}

describe('ajustes: todas las secciones tienen contenido', () => {
  it('"Texto y Chat" muestra contenido y no un panel vacío', async () => {
    const dialog = await openSettings();
    fireEvent.click(menuButton(dialog, /Texto y Chat/));

    expect(dialog.getByRole('heading', { name: 'Comportamiento' })).toBeInTheDocument();
    expect(dialog.getByText(/5 adjuntos/)).toBeInTheDocument();
  });

  it('ninguna categoría del menú deja el panel en blanco', async () => {
    const dialog = await openSettings();
    const menu = dialog.getByRole('list');
    const items = within(menu).getAllByRole('button');

    // Si se añade una categoría nueva al menú sin contenido, esto falla.
    expect(items.length).toBeGreaterThanOrEqual(7);

    for (const item of items) {
      fireEvent.click(item);
      const label = item.textContent?.trim() ?? '';
      const panel = document.querySelector('[data-settings-panel]');
      expect(panel, `la sección "${label}" no tiene panel`).not.toBeNull();
      expect((panel?.textContent ?? '').trim().length, `la sección "${label}" está vacía`).toBeGreaterThan(40);
    }
  });

  it('no promete atajos que no existen', async () => {
    const dialog = await openSettings();
    fireEvent.click(menuButton(dialog, /Atajos/));

    // Ctrl+K nunca estuvo implementado y ↑ no editaba nada.
    expect(dialog.queryByText('Ctrl')).toBeNull();
    expect(dialog.queryByText('Buscar (en el chat)')).toBeNull();
    expect(dialog.queryByText(/Editar el último mensaje/)).toBeNull();
    expect(dialog.getByText('Shift')).toBeInTheDocument();
  });

  it('privacidad ya no dice que los datos no salen del navegador', async () => {
    const dialog = await openSettings();
    fireEvent.click(menuButton(dialog, /Privacidad/));

    expect(dialog.queryByText(/nunca salen de tu navegador/i)).toBeNull();
    expect(dialog.getByText(/bucket privado/i)).toBeInTheDocument();
  });
});

/**
 * «¿Se publicó?». El usuario preguntó exactamente eso, y desde dentro de la app
 * no había forma de saberlo: el service worker servía la copia vieja y nada
 * distinguía «no se desplegó» de «tu navegador tiene una versión anterior».
 *
 * Estas pruebas fijan que la versión se ve y que hay una salida sin tener que
 * borrar datos del navegador a mano.
 */
describe('ajustes: versión y actualización forzada', () => {
  it('enseña el build que estás viendo', async () => {
    const dialog = await openSettings();
    fireEvent.click(menuButton(dialog, /Cuenta y Sync/));

    expect(dialog.getByRole('heading', { name: 'Versión que estás viendo' })).toBeInTheDocument();
    // El identificador lo incrusta vite; en pruebas es la cadena declarada.
    expect(dialog.getByText(__BUILD_ID__)).toBeInTheDocument();
  });

  it('«Forzar actualización» borra la caché y desregistra el worker', async () => {
    const deleted: string[] = [];
    const unregistered: string[] = [];
    Object.defineProperty(window, 'caches', {
      configurable: true,
      value: {
        keys: async () => ['ryvak-v2', 'ryvak-v3'],
        delete: async (key: string) => {
          deleted.push(key);
          return true;
        },
      },
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistrations: async () => [
          {
            unregister: async () => {
              unregistered.push('sw');
              return true;
            },
          },
        ],
      },
    });

    // jsdom no implementa la recarga: se intercepta para no ensuciar la salida.
    const reload = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, reload },
    });

    const dialog = await openSettings();
    fireEvent.click(menuButton(dialog, /Cuenta y Sync/));
    fireEvent.click(dialog.getByRole('button', { name: 'Forzar actualización' }));

    await new Promise((r) => setTimeout(r, 0));
    expect(deleted).toEqual(['ryvak-v2', 'ryvak-v3']);
    expect(unregistered).toHaveLength(1);
    expect(reload).toHaveBeenCalled();
  });
});
