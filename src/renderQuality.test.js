import test from 'node:test'
import assert from 'node:assert/strict'
import { renderProfile, resolution } from './renderQuality.js'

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
