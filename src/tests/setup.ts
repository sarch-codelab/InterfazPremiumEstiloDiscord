import '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, vi } from 'vitest';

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
beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', '');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

// jsdom no implementa matchMedia ni ResizeObserver.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }),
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
});
