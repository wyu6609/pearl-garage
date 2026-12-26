import assert from 'node:assert/strict'
import test from 'node:test'
import config from '../vite.config.js'
import { slugs } from './routes.js'

test('Pages preloads only the static graph of each viewer, once per hashed file', () => {
  const plugin = config.plugins.find((item) => item.name === 'garage-pages')
  const page = `<head>
    <script type="module" src="./assets/app.js"></script>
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
  chunk('app', 'main.jsx', ['engine'], ['a1', 'road'])
  chunk('engine', 'three.js')
  chunk('a1', 'scene.js', ['app', 'engine', 'shared'], ['b2', 'road'])
  chunk('shared', 'common.js', ['a1'])
  chunk('b2', 'model/exploded.js', ['shared', 'parts'])
  chunk('parts', 'parts.js')
  chunk('road', 'drive/world.js')

  plugin.generateBundle.handler.call({
    emitFile(file) { bundle[file.fileName] = file },
  }, {}, bundle)
  for (const [route, slug] of Object.entries(slugs)) {
    const html = bundle[(slug ? slug + '/' : '') + 'index.html'].source
    const links = [...html.matchAll(/rel="modulepreload" crossorigin href="([^"]+)"/g)]
    const expected = ['engine']
    if (route === 'overview' || route === 'exploded') expected.push('a1', 'shared')
    if (route === 'exploded') expected.push('b2', 'parts')
    assert.deepEqual(links.map((match) => match[1]),
      expected.map((name) => (slug ? '../' : './') + asset(name)), route)
  }
})
