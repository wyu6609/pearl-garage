import test from 'node:test'
import assert from 'node:assert/strict'
import { renderProfile, resolution } from './renderQuality.js'

const phoneHints = {
  mobile: true, iphone: true, dpr: 3, shortSide: 440, cores: 4, maxTextureSize: 8192,
}

test('Auto weighs high-density phone capabilities without trusting a core count alone', () => {
  for (const cores of [2, 4, 6, undefined]) {
    const phone = renderProfile({ ...phoneHints, cores })
    assert.equal(phone.tier, 'High')
    assert.equal(phone.antialias, false)
    assert.equal(renderProfile({ ...phoneHints, cores }, 'Low').tier, 'Low')
  }
  assert.equal(renderProfile({ ...phoneHints, memory: 3 }).tier, 'Low')
  assert.equal(renderProfile({ ...phoneHints, maxTextureSize: 4096 }).tier, 'Low')
  assert.equal(renderProfile({ ...phoneHints, shortSide: 375 }).tier, 'Medium')
  assert.equal(renderProfile({ ...phoneHints, iphone: false }).tier, 'Low')
  assert.equal(renderProfile({ ...phoneHints, iphone: false, cores: 8, memory: 8 }).tier, 'High')
  assert.equal(renderProfile({ mobile: true, dpr: 2, cores: 8, memory: 3, maxTextureSize: 8192 }).tier, 'Low')
})

test('High on a dense phone keeps the sharper canvas in Park alone', () => {
  const profile = renderProfile(phoneHints, 'High')
  const park = resolution(profile, true)
  const inspect = resolution(profile)
  const road = resolution(profile)
  assert.equal(park(440, 484, 0), 3)
  assert.equal(park(440, 484, 0, false, true), 3)
  for (let i = 0; i < 60; i++) park(440, 484, 0.05, false, true)
  assert.equal(park(440, 484, 0.05, false, true), 2)
  assert.equal(park(440, 484, 0.05, false, true, false), 3)
  assert.equal(park(440, 484, 0), 3)
  for (let i = 0; i < 600; i++) park(440, 484, 1 / 30, false, true)
  assert.equal(park(440, 484, 1 / 30, false, true), 3)
  for (const [w, h] of [[440, 956], [956, 440], [1024, 1366]]) {
    for (const adaptive of [false, true]) {
      const dpr = park(w, h, 0.05, false, true, adaptive)
      assert.ok(w * h * dpr ** 2 <= 2000001)
    }
  }
  assert.equal(inspect(440, 756, 0), 1.5)
  assert.equal(road(440, 956, 0, true), 1.5)
})

test('High auto-rotation never drops below the normal phone limit on Auto or capped devices', () => {
  for (const profile of [
    renderProfile(phoneHints),
    renderProfile({ ...phoneHints, memory: 3 }, 'High'),
    renderProfile({ ...phoneHints, maxTextureSize: 4096 }, 'High'),
  ]) {
    const size = resolution(profile, true)
    assert.equal(size(440, 484, 0), 1.5)
    for (let i = 0; i < 75; i++) assert.equal(size(440, 484, 0.06, false, true), 1.5)
  }
})

test('overrides keep the hardware recommendation and safe phone ceiling', () => {
  const phone = { dpr: 3, mobile: true, cores: 8, memory: 3 }
  for (const tier of ['Low', 'Medium', 'High']) {
    const p = renderProfile(phone, tier)
    assert.equal(p.recommended, 'Low')
    assert.equal(p.tier, tier)
    assert.equal(p.ceiling, 1.5)
    assert.equal(p.antialias, false)
  }
  assert.equal(renderProfile(phone, 'unknown').tier, 'Low')
  assert.equal(renderProfile({ cores: 12, memory: 8 }, 'Low').recommended, 'High')
})

test('Park motion has a first-frame budget, a sustained floor, and a sharp final frame', () => {
  for (const [tier, first] of [['Low', 0.9], ['Medium', 1.2], ['High', 1.5]]) {
    const size = resolution(renderProfile({ dpr: 2, mobile: true }, tier))
    const orbit = (dt, adaptive) => size(360, 331, dt, false, true, adaptive)
    assert.equal(orbit(0), first)
    for (let i = 0; i < 17; i++) assert.equal(orbit(0.05), first)
    const slow = orbit(0.05)
    assert.ok(slow < first && slow >= 0.75)
    assert.equal(orbit(0), slow)
    assert.equal(orbit(0.1, false), 1.5)
    assert.equal(size(360, 331, 0), 1.5)
    assert.equal(orbit(0.03), slow)
    for (let i = 0; i < 480; i++) orbit(1 / 60)
    assert.equal(orbit(0.03), first)
  }
})

test('mobile caps, desktop caps and resource limits do not depend on a model name', () => {
  const high = renderProfile({ dpr: 3, mobile: false, cores: 8, memory: 8 })
  const ios = renderProfile({ dpr: 3, mobile: true })
  const low = renderProfile({ dpr: 2, mobile: true, memory: 3, cores: 8 })
  assert.equal(high.tier, 'High')
  assert.equal(high.ceiling, 2)
  assert.equal(high.antialias, true)
  assert.equal(ios.tier, 'Medium')
  assert.equal(ios.ceiling, 1.5)
  assert.equal(ios.antialias, false)
  assert.equal(low.tier, 'Low')
  assert.equal(low.antialias, false)
  assert.equal(low.mirrorScale ** 2, 0.25)
  assert.ok(low.particles < ios.particles)
  assert.equal(renderProfile({ mobile: false, dpr: 1 }).ceiling, 1)
  assert.equal(renderProfile({ mobile: true, cores: 4 }).tier, 'Low')
  assert.equal(renderProfile({ mobile: false, maxTextureSize: 4096 }).tier, 'Low')
})

test('resolution follows the pixel budget and sustained frame times independently per mode', () => {
  const profile = renderProfile({ mobile: true, dpr: 3, memory: 4 })
  const garage = resolution(profile), road = resolution(profile)
  const draw = (dt) => garage(360, 640, dt)
  const initial = draw(0)
  assert.equal(draw(0.15), initial)
  for (let i = 0; i < 16; i++) assert.equal(draw(0.05), initial)
  assert.equal(draw(0), initial)
  for (let i = 0; i < 60; i++) draw(0.05)
  assert.ok(draw(0.03) < initial)
  for (let i = 0; i < 30; i++) assert.equal(draw(0), initial)
  assert.ok(draw(0.03) < initial)
  assert.equal(road(360, 640, 0, true), initial)
  for (let i = 0; i < 750; i++) draw(1 / 60)
  assert.equal(draw(0.03), initial)
  const area = 2560 * 1600
  assert.ok(garage(2560, 1600, 0) ** 2 * area <= profile.pixels + 1)
})
