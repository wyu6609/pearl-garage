import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { slugs } from './src/routes.js'

// Start fetching the viewer alongside React. Follow only static imports of
// the selected route so an ordinary visit never downloads Drive or Explode.
function preloadViewer(page, bundle, inspecting) {
  const chunks = Object.values(bundle).filter((item) => item.type === 'chunk')
  const files = new Set()
  function visit(chunk) {
    if (!chunk || files.has(chunk.fileName) || page.includes(`"./${chunk.fileName}"`)) return
    files.add(chunk.fileName)
    for (const file of chunk.imports) visit(bundle[file])
  }
  // A chunk shared with a second mode may not have a facade module ID.
  const entry = (path) => chunks.find((chunk) => chunk.moduleIds.some((id) => id.endsWith(path)))
  visit(entry('/src/scene.js'))
  if (inspecting) visit(entry('/src/model/exploded.js'))
  const links = [...files].map((file) => `<link rel="modulepreload" crossorigin href="./${file}">`)
  return links.length ? page.replace('</head>', '  ' + links.join('\n    ') + '\n  </head>') : page
}

// Pages has no SPA fallback. Generate real directories with a shared set
// of hashed assets, so a bookmark or reload returns a normal 200 response.
function garagePages() {
  return {
    name: 'garage-pages',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const root = bundle['index.html']
        const page = root.source
        root.source = preloadViewer(page, bundle, false)
        for (const slug of Object.values(slugs)) {
          if (!slug) continue
          const html = slug === slugs.exploded ? preloadViewer(page, bundle, true) : page
          const source = html.replace(/(href|src)="\.\//g, '$1="../')
          this.emitFile({ type: 'asset', fileName: slug + '/index.html', source })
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
          // Reuse the engine across changes to Pearl's geometry and materials.
          if (id.includes('/node_modules/three/build/')) return 'three'
        },
      },
    },
  },
})
