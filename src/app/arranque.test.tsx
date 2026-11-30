import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * La pantalla de carga fallaba de tres maneras distintas, todas vistas en el
 * navegador:
 *
 *  1. `#root` vacío hasta que React montaba: se veía un cuadro negro antes del
 *     logo (el parpadeo al abrir).
 *  2. Se pintaban **dos** pantallas superpuestas, y la de arriba tapaba a la de
 *     abajo con su propio fondo.
 *  3. El splash era un temporizador suelto de 1,4 s: si la sesión tardaba más,
 *     desaparecía y dejaba la carga vacía; si ya había sesión, se quedaba de
 *     más.
 */
describe('arranque', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('el HTML ya trae la pantalla de arranque, sin esperar a React', () => {
    const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
    const root = html.slice(html.indexOf('<div id="root">'));

    // Lo que se ve en el primer frame: el logo y la barra, no un hueco.
    expect(root).toContain('class="boot"');
    expect(root).toContain('boot-bar');
    expect(root).toContain('Cargando RYVAK');
    // Y sin animación de más si el sistema pide menos movimiento.
    expect(html).toContain('prefers-reduced-motion');
  });

  it('el HTML de arranque pesa poco: no puede retrasar el primer pintado', () => {
    const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
    // Todo en línea, sin fuentes nuevas ni imágenes extra: solo la marca.
    expect(html.length).toBeLessThan(30_000);
    expect(html).not.toContain('boot-icon.svg');
  });

  it('la pantalla de carga no se pinta dos veces con fondo opaco', async () => {
    // La rama de sesión pintaba una y `booting` otra. La segunda, sin fondo,
    // es la única forma de que no se tapen.
    const { LoadingScreen } = await import('./components/LoadingScreen');
    const { container, unmount } = render(<LoadingScreen quiet />);
    const first = container.firstElementChild as HTMLElement;
    expect(first.className).toContain('bg-transparent');
    unmount();

    const { container: c2 } = render(<LoadingScreen />);
    expect((c2.firstElementChild as HTMLElement).className).toContain('bg-(--app-bg-1)');
  });

  it('a los 8 segundos ofrece reintentar en vez de esperar para siempre', async () => {
    const { LoadingScreen } = await import('./components/LoadingScreen');
    render(<LoadingScreen />);

    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    // Se adelanta el reloj de verdad: el temporizador del componente es real.
    await new Promise((resolve) => setTimeout(resolve, 0));
    await vi.advanceTimersByTimeAsync(8000);
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
  }, 15_000);

  it('la sesión no puede colgar el arranque para siempre', async () => {
    const source = readFileSync(join(process.cwd(), 'src/app/lib/backend.ts'), 'utf8');
    const body = source.slice(source.indexOf('export async function currentSession'));
    // Un `getSession` sin límite deja el logo eterno si la red no responde.
    expect(body.slice(0, 1400)).toContain('Promise.race');
    expect(body.slice(0, 1400)).toMatch(/6000|6_000/);
  });
});
