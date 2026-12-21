import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { slugs } from './src/routes.js'

// Pages has no SPA fallback. Generate real directories with a shared set
// of hashed assets, so a bookmark or reload returns a normal 200 response.
function garagePages() {
  return {
    name: 'garage-pages',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const page = bundle['index.html'].source
        const source = page.replace(/(href|src)="\.\//g, '$1="../')
        for (const slug of Object.values(slugs)) {
          if (slug) this.emitFile({ type: 'asset', fileName: slug + '/index.html', source })
        }
      },
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), garagePages()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          // The viewer and rendering engine are both lazy, but the engine can
          // stay in cache across changes to Pearl's geometry and materials.
          if (id.includes('/node_modules/three/build/')) return 'three'
        },
      },
    },
  },
})
