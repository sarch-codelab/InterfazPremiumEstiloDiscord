import { defineConfig } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'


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
  },
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
    },
  },

  // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
  assetsInclude: ['**/*.svg', '**/*.csv'],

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
