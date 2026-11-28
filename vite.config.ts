import { execSync } from 'node:child_process'
import { defineConfig } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'


/**
 * Identificador del build, incrustado en el bundle.
 *
 * Hace falta porque el service worker cachea y, cuando algo cambia, no hay
 * forma de saber desde dentro de la app si estás viendo lo nuevo o una copia
 * de hace una semana. Se ve en Configuración → Cuenta y Sync.
 */
function buildId(): string {
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
  try {
    const sha = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
    return `${sha} · ${stamp}`
  } catch {
    return stamp
  }
}

function figmaAssetResolver() {
  return {
    name: 'figma-asset-resolver',
    resolveId(id: string) {
      if (id.startsWith('figma:asset/')) {
        const filename = id.replace('figma:asset/', '')
        return path.resolve(__dirname, 'src/assets', filename)
      }
    },
  }
}

export default defineConfig({
  /**
   * Base en la raíz a propósito. La landing ocupa `/` y la app `/app/`, pero
   * ambas comparten los mismos assets físicos (bundle, logo, manifest, worker)
   * servidos desde la raíz del dominio.
   *
   * Si se pusiera base: '/app/', Vite reescribiría también las referencias a
   * /brand/ y /manifest.webmanifest hacia /app/, que no existen en la raíz del
   * sitio: la app abriría en blanco. Con base '/' los archivos se quedan donde
   * están y el HTML de la app en /app/ los pide donde sí están.
   */
  base: '/',
  define: {
    __BUILD_ID__: JSON.stringify(buildId()),
  },
  plugins: [
    figmaAssetResolver(),
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
  ],
  server: {
    host: true,
    port: 5173,
    // túneles externos + proxy de previsualización del sandbox (.e2b.app)
    allowedHosts: ['.ngrok-free.dev', '.loca.lt', '.trycloudflare.com', '.e2b.app'],
    proxy: {
      /**
       * El SFU se engancha aquí en desarrollo. Sin esto, la app tendría que
       * apuntar a ws://localhost:8787 y la previsualización del sandbox (que
       * va por HTTPS) bloquearía el socket por contenido mixto. Con el proxy,
       * el navegador solo ve wss:// al mismo origen y Vite lo reenvía.
       */
      '/sfu': {
        target: 'ws://127.0.0.1:8787',
        ws: true,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/sfu/, ''),
      },
    },
  },
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
    },
  },

  // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
  assetsInclude: ['**/*.svg', '**/*.csv'],

  // public/landing.html lo coloca scripts/postbuild-landing.mjs en la raiz.
  // Sin esto Vite lo copiaria a dist/landing.html y quedaria duplicado.
  publicDir: 'public',

  build: {
    rollupOptions: {
      output: {
        /**
         * Un único chunk de JS. El SDK de Supabase se carga con import()
         * diferido, y sin esta opción Rollup lo separa en su propio archivo:
         * eso rompe el `preview.html` autónomo (no hay servidor que sirva
         * "./module-XXX.js"). Con inlineDynamicImports todo viaja junto y el
         * código sigue siendo perezoso en ejecución, solo no en descarga.
         */
        inlineDynamicImports: true,
      },
    },
  },
})
