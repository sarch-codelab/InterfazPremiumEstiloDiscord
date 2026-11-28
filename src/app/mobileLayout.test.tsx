/**
 * Layout de móvil: la lista **reemplaza** al contenido, no lo empuja.
 *
 * Este archivo existe por una captura de pantalla real: en un teléfono se veían
 * a la vez el rail, la lista de canales y el chat, con el chat reducido a una
 * columna de ~200 px donde «Enter para enviar · Shift+Enter» se partía letra a
 * letra. Y el rail de servidores ni siquiera aparecía.
 *
 * jsdom no calcula layout, así que se comprueba lo que sí es observable: qué
 * paneles están en el DOM y cuáles ocultos. Es exactamente la decisión que
 * estaba mal.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';
import { actions } from './store/store';

/**
 * Simula un móvil.
 *
 * `isMobile` NO se decide por `innerWidth`: el componente usa
 * `matchMedia('(max-width: 1023px)')`. Y el mock del setup devuelve siempre
 * `matches: false`, así que la app se montaba en modo escritorio y las
 * aserciones fallaban sin que el código estuviera mal.
 */
function setViewport(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
  const isNarrow = width < 1024;
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      // Solo la media query de móvil debe coincidir.
      matches: query.includes('max-width') ? isNarrow : false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

describe('layout de móvil', () => {
  beforeEach(() => {
    // El ancho tiene que estar puesto ANTES de montar: `isMobile` se decide
    // con `matchMedia` en el primer efecto.
    setViewport(390);
    localStorage.clear();
    actions.resetAll({ demo: true });
    window.location.hash = '#/c/srv-code/code-1';
  });

  it('el rail de servidores está siempre visible, también con la lista abierta', async () => {
    render(<App />);

    // El rail existe antes de abrir la lista…
    await waitFor(() => expect(screen.getByLabelText('Navegación principal')).toBeDefined());

    // La barra inferior es lo que da acceso a la lista en móvil; hay que
    // esperar a que la app acabe de arrancar (splash + sesión).
    const toggle = await screen.findByLabelText('Abrir lista');
    fireEvent.click(toggle);

    // …y sigue existiendo después. Antes se desmontaba, y en el móvil no había
    // forma de cambiar de servidor.
    expect(screen.getByLabelText('Navegación principal')).toBeDefined();
  });

  it('con la lista abierta el contenido se oculta en vez de quedar aplastado', async () => {
    render(<App />);
    await screen.findByLabelText('Abrir lista');
    const main = document.getElementById('main-content');
    expect(main).toBeTruthy();
    // Con la lista cerrada, el contenido está visible.
    expect(main?.className ?? '').not.toContain('hidden');

    fireEvent.click(screen.getByLabelText('Abrir lista'));

    await waitFor(() => {
      expect(document.getElementById('main-content')?.className ?? '').toContain('hidden');
    });
  });

  it('la lista ocupa el ancho restante y no desborda a 100vw', async () => {
    render(<App />);
    fireEvent.click(await screen.findByLabelText('Abrir lista'));

    await waitFor(() => {
      // `flex-1` = ocupa lo que queda; antes era `calc(100vw - 56px)`, que
      // sumaba el rail por encima y desbordaba la pantalla.
      const list = document.querySelector('.flex-1.min-w-0.h-full');
      expect(list).toBeTruthy();
      expect(list?.getAttribute('style') ?? '').not.toContain('100vw');
    });
  });

  it('la ayuda del teclado no se muestra en móvil', async () => {
    render(<App />);
    // En escritorio existe; en móvil sobra y se parte en una tira ilegible.
    await waitFor(() => expect(screen.getByLabelText(/mensaje para/i)).toBeDefined());
    const hint = screen.queryByText(/para enviar/);
    // El texto puede existir en el DOM, pero su contenedor lleva `hidden sm:block`.
    if (hint) {
      expect(hint.className).toContain('hidden');
      expect(hint.className).toContain('sm:block');
    }
  });
});
