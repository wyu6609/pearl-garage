import test from 'node:test'
import assert from 'node:assert/strict'
import { animationLanguage, animationRoute, parseRoute, routePath, slugs } from './routes.js'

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

test('animation links select the correct audio track and retain the garage asset root', () => {
  for (const base of ['/', '/pearl-garage/', '/preview/pearl-garage/']) {
    for (const [lang, code] of [['en', 'en'], ['zh', 'zh'], ['hi', 'hi'], ['bn-BD', 'bn']]) {
      const route = 'animation-' + lang
      assert.equal(animationRoute(lang), route)
      assert.equal(animationRoute(code), route)
      assert.equal(animationLanguage(route), lang)
      assert.equal(routePath(route, base), base + 'animation/' + code + '/')
      const url = new URL('https://example.org' + base + 'animation/' + code + '/?debug=1')
      assert.deepEqual(parseRoute(url), { base, route })
    }
    for (const [slug, route] of [['animation', 'animation-en'], ['animation/bn-BD', 'animation-bn-BD']]) {
      for (const end of ['', '/', '/index.html']) {
        assert.deepEqual(parseRoute({ pathname: base + slug + end }), { base, route })
      }
      assert.deepEqual(parseRoute({ pathname: base, hash: '#' + slug }), { base, route })
    }
  }
  assert.equal(animationRoute(), 'animation-en')
  assert.equal(animationRoute('unavailable'), 'animation-en')
  assert.equal(animationLanguage('animation-unavailable'), undefined)
  assert.equal(animationLanguage('overview'), undefined)
  assert.equal(parseRoute({ pathname: '/preanimation/en/' }).route, 'overview')
})
