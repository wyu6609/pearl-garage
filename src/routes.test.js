import test from 'node:test'
import assert from 'node:assert/strict'
import { parseRoute, routePath, slugs } from './routes.js'

test('garage links round-trip at the host root and the Pages project root', () => {
  for (const base of ['/', '/pearl-garage/']) {
    for (const route of Object.keys(slugs)) {
      const path = routePath(route, base)
      for (const pathname of [path, path + 'index.html', path.slice(0, -1)]) {
        assert.deepEqual(parseRoute({ pathname }), { route, base })
      }
    }
  }
})

test('old dashboard links still open the right tab and preserve the project directory', () => {
  for (const route of ['overview', 'maintenance', 'health', 'recall']) {
    const url = new URL('https://example.org/pearl-garage/?v=91bd509#' + route)
    assert.deepEqual(parseRoute(url), { route, base: '/pearl-garage/' })
  }
  assert.equal(parseRoute({ pathname: '/pearl-garage/health/', hash: '#other' }).route, 'health')
})
