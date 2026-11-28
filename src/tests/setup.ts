import '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, vi } from 'vitest';
import { __setSessionForTests } from '../app/lib/backend';

/**
 * Aislamiento de red.
 *
 * Con el backend ya configurado en `.env`, Vite inyecta `VITE_SUPABASE_*` en
 * los tests y la app creería que hay backend: llamaría a Supabase de verdad y
 * además rompería las pruebas que verifican el modo local.
 *
 * Los tests que necesitan backend lo declaran con `vi.stubEnv` y una URL de
 * ejemplo (`https://ejemplo.supabase.co`), nunca el proyecto real.
 */

/**
 * Sesión simulada.
 *
 * El acceso está cerrado: sin sesión solo se ve el login. Cualquier test que
 * monte la app necesita una, así que se pone aquí una vez en lugar de repetir
 * el truco en cada archivo. Los tests del login la quitan a propósito.
 */
export const TEST_USER = {
  id: 'test-user',
  email: 'jugador@ryvak.gg',
  displayName: 'Jugador de Prueba',
  handle: 'jugador',
  avatarUrl: null,
};

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', '');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
  __setSessionForTests(TEST_USER);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

/**
 * `matchMedia` con resultado coherente con el ancho.
 *
 * Antes devolvía siempre `matches: false`, así que en jsdom la app se creía
 * siempre de escritorio. Para las pruebas de móvil eso es un problema: es
 * imposible simular un teléfono y las pruebas fallan por el mock, no por el
 * código. Ahora la media query de móvil responde según `innerWidth`.
 *
 * jsdom no implementa matchMedia ni ResizeObserver.
 */
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  configurable: true,
  value: (query: string) => {
    const narrow = window.innerWidth < 1024;
    return {
      matches: query.includes('max-width') ? narrow : !narrow && query.includes('min-width'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    };
  },
});

/**
 * Ancho de ventana configurable.
 *
 * jsdom fija `innerWidth` en 1024 y muchas veces no se deja redefinir, así que
 * las pruebas de móvil no podían simular un teléfono: la app se montaba en modo
 * escritorio y las aserciones fallaban sin que el código estuviera mal.
 *
 * Se deja un valor por defecto de escritorio y cada prueba de móvil lo cambia
 * antes de montar.
 */
Object.defineProperty(window, 'innerWidth', {
  configurable: true,
  writable: true,
  value: 1280,
});

// jsdom no implementa scrollIntoView
Element.prototype.scrollIntoView = function scrollIntoView() {
  /* no-op en tests */
};

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;

afterEach(() => {
  localStorage.clear();
  __setSessionForTests(null);
});
