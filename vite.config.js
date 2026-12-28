import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { animationLanguage, captionLanguage, pageRoutes, slugs, tourNames } from './src/routes.js'

// Link previews are read before React loads. Give each narration its own
// canonical share URL, even for clients that only look at Open Graph tags.
function sharePage(html, route) {
  const lang = animationLanguage(route)
  if (!lang) return html
  const title = 'Pearl Garage | RAV4 Hybrid 3D Tour (' + tourNames[lang] + ')'
  const description = captionLanguage(lang) === 'zh'
    ? '跟随' + tourNames[lang] + '解说，探索丰田 RAV4 混动版的曲轴、电动机和制动能量回收系统。'
    : 'Follow the crankshaft, electric motors and regenerative brakes through a narrated 3D tour of the RAV4 Hybrid.'
  return html.replaceAll('Pearl Garage | RAV4 Hybrid', title)
    .replace(/((?:name|property)="(?:og:|twitter:)?description"\s+content=")[^"]+"/g, '$1' + description + '"')
    .replace(/(property="og:url" content="[^"]+\/")/, (_, match) => match.slice(0, -1) + slugs[route] + '/"')
}

// Start fetching the viewer alongside React. Follow only static imports of
// the selected route so the garage can defer animation code until idle.
function preloadViewer(page, bundle, route) {
  const animation = animationLanguage(route)
  if (!animation && route !== 'overview' && route !== 'exploded') return page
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
  if (route === 'exploded') visit(entry('/src/model/exploded.js'))
  if (animation) {
    visit(entry('/src/animation/studio.js'))
    visit(entry('/src/animation/TourPlayer.jsx'))
  }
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
        for (const [route, slug] of pageRoutes) {
          const html = sharePage(preloadViewer(page, bundle, route), route)
          if (!slug) {
            root.source = html
            continue
          }
          const prefix = '../'.repeat(slug.split('/').length)
          const source = html.replace(/(href|src)="\.\//g, '$1="' + prefix)
          this.emitFile({ type: 'asset', fileName: slug + '/index.html', source })
        }
      },
    },
  }
}

export default defineConfig({
  base: './',
  worker: { format: 'es' },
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
