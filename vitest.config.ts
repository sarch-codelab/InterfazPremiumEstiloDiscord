import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  /**
   * Mismo identificador que inyecta `vite.config.ts` en el build real.
   * Sin esto, cualquier componente que lo pinte revienta en pruebas.
   */
  define: {
    __BUILD_ID__: JSON.stringify('pruebas'),
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/tests/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
