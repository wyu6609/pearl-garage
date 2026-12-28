import assert from 'node:assert/strict'
import test from 'node:test'
import config from '../vite.config.js'
import { pageRoutes } from './routes.js'

test('Pages preloads only the static graph of each viewer, once per hashed file', () => {
  const plugin = config.plugins.find((item) => item.name === 'garage-pages')
  const page = `<head>
    <script type="module" src="./assets/app.js"></script>
    <link rel="icon" href="./icons/pearl.ico">
    <link rel="modulepreload" crossorigin href="./assets/engine.js">
  </head>`
  const bundle = { 'index.html': { type: 'asset', source: page } }
  const asset = (name) => 'assets/' + name + '.js'
  function chunk(name, source, imports = [], dynamicImports = []) {
    const fileName = asset(name)
    bundle[fileName] = {
      type: 'chunk', fileName, facadeModuleId: null, moduleIds: ['/project/src/' + source],
      imports: imports.map(asset), dynamicImports: dynamicImports.map(asset),
    }
  }
  chunk('app', 'main.jsx', ['engine'], ['a1', 'road', 'studio', 'player'])
  chunk('engine', 'three.js')
  chunk('a1', 'scene.js', ['app', 'engine', 'shared'], ['b2', 'road'])
  chunk('shared', 'common.js', ['a1'])
  chunk('b2', 'model/exploded.js', ['shared', 'parts'])
  chunk('parts', 'parts.js')
  chunk('road', 'drive/world.js')
  chunk('studio', 'animation/studio.js', ['b2', 'shared'], ['road'])
  chunk('player', 'animation/TourPlayer.jsx', ['app', 'timeline'])
  chunk('timeline', 'animation/timeline.js')

  plugin.generateBundle.handler.call({
    emitFile(file) { bundle[file.fileName] = file },
  }, {}, bundle)
  for (const slug of ['animation', 'animation/en', 'animation/zh', 'animation/cmn', 'animation/hi', 'animation/bn', 'animation/bn-BD']) {
    assert.ok(bundle[slug + '/index.html'], slug)
  }
  for (const [route, slug] of pageRoutes) {
    const html = bundle[(slug ? slug + '/' : '') + 'index.html'].source
    const links = [...html.matchAll(/rel="modulepreload" crossorigin href="([^"]+)"/g)]
    const prefix = slug.includes('/') ? '../../' : slug ? '../' : './'
    assert.ok(html.includes('src="' + prefix + 'assets/app.js"'), slug)
    assert.ok(html.includes('href="' + prefix + 'icons/pearl.ico"'), slug)
    const expected = ['engine']
    const animation = route.startsWith('animation-')
    if (route === 'overview' || route === 'exploded' || animation) expected.push('a1', 'shared')
    if (route === 'exploded') expected.push('b2', 'parts')
    if (animation) expected.push('studio', 'b2', 'parts', 'player', 'timeline')
    assert.deepEqual(links.map((match) => match[1]),
      expected.map((name) => prefix + asset(name)), slug)
  }
})
