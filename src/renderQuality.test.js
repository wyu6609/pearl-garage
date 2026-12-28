import test from 'node:test'
import assert from 'node:assert/strict'
import { glassSampling } from './animation/glassCar.js'
import { renderProfile, resolution } from './renderQuality.js'

test('MSAA respects common colour/depth modes and offscreen allocation budget', () => {
  const support = (color, depth) => ({
    capabilities: { maxSamples: 8 },
    getContext: () => ({
      SRGB8_ALPHA8: 1, DEPTH_COMPONENT24: 2,
      getInternalformatParameter: (_, format) => new Int32Array(format === 1 ? color : depth)
    })
  })
  const high = glassSampling(support([8,4,2],[4,2]),4)
  assert.equal(high(440 * 956 * 9),4)
  assert.equal(high(8000000),2)
  assert.equal(glassSampling(support([4],[2]),4)(1e6),0)
  assert.equal(glassSampling(support([4],[4]),2)(2e6),4)
  assert.equal(glassSampling(support([4],[4]),4)(8e6),0)
  assert.equal(glassSampling(support([4],[4]),0)(1e6),0)
})

test('narrow players respect the GPU dimension limit independently of area', () => {
  const size = resolution(renderProfile({ mobile: false, maxTextureSize: 8192, dpr: 3 }, 'High'))
  assert.equal(size(4096, 250, 0),2)
  assert.equal(size(250, 4096, 0, false, false, false),2)
})

const phoneHints = {
  mobile: true, iphone: true, dpr: 3, shortSide: 440, cores: 4, maxTextureSize: 8192,
}

test('Auto weighs high-density phone capabilities without trusting a core count alone', () => {
  for (const cores of [2, 4, 6, undefined]) {
    const phone = renderProfile({ ...phoneHints, cores })
    assert.equal(phone.tier, 'High')
    assert.equal(phone.antialias, true)
    assert.equal(renderProfile({ ...phoneHints, cores }, 'Low').tier, 'Low')
  }
  assert.equal(renderProfile({ ...phoneHints, memory: 3 }).tier, 'Low')
  assert.equal(renderProfile({ ...phoneHints, maxTextureSize: 4096 }).tier, 'Low')
  assert.equal(renderProfile({ ...phoneHints, shortSide: 375 }).tier, 'Medium')
  assert.equal(renderProfile({ ...phoneHints, iphone: false }).tier, 'Low')
  assert.equal(renderProfile({ ...phoneHints, iphone: false, cores: 8, memory: 8 }).tier, 'High')
  assert.equal(renderProfile({ mobile: true, dpr: 2, cores: 8, memory: 3, maxTextureSize: 8192 }).tier, 'Low')
})

test('High offers native 3x on flagship phones in Park, inspect and animation, with a separate road cap', () => {
  for (const preset of ['Auto', 'High']) {
    const profile = renderProfile(phoneHints, preset)
    assert.equal(profile.ceiling, 3)
    assert.equal(profile.pixels, 8000000)
    assert.equal(profile.glassSamples, 4)
    const park = resolution(profile, true), inspect = resolution(profile)
    assert.equal(park(440, 484, 0), 3)
    assert.equal(inspect(440, 956, 0), 3)
    assert.equal(inspect(440, 956, 0, true), 1.5)
    for (let i = 0; i < 90; i++) park(440, 484, .06, false, true)
    assert.ok(park(440, 484, .06, false, true) < 3)
    assert.ok(park(440, 484, .06, false, true) >= 1.5)
    assert.equal(park(440, 484, 0, false, true, false), 3)
    for (let i = 0; i < 750; i++) park(440, 484, 1/60, false, true)
    assert.equal(park(440, 484, 0, false, true), 3)
    for (const [w,h] of [[440,956],[956,440],[2560,1600]]) {
      assert.ok(w*h*inspect(w,h,0,false,false,false)**2 <= 8000001)
    }
  }
})

test('Low protects LG K51-class hardware; Medium and High enable native AA', () => {
  const hints = { mobile:true, dpr:2.5, memory:3, cores:8, maxTextureSize:4096 }
  const low = renderProfile(hints)
  assert.equal(low.tier,'Low')
  assert.equal(low.ceiling,1)
  assert.equal(low.pixels,850000)
  assert.equal(low.antialias,false)
  assert.equal(low.glassSamples,0)
  for (const tier of ['Medium','High']) {
    const profile = renderProfile(hints,tier)
    assert.equal(profile.recommended,'Low')
    assert.equal(profile.ceiling,1.5)
    assert.equal(profile.pixels,2000000)
    assert.equal(profile.antialias,true)
    assert.equal(profile.glassSamples,2)
  }
  const medium = renderProfile(phoneHints,'Medium')
  assert.equal(medium.antialias,true)
  assert.equal(medium.glassSamples,2)
  assert.equal(medium.ceiling,1.5)
  assert.equal(medium.pixels,2000000)
  assert.equal(renderProfile({ ...phoneHints, maxTextureSize:undefined }).tier,'High')
  assert.equal(renderProfile({ mobile:false,dpr:3,memory:8,cores:8 }).ceiling,3)
})

test('Motion starts within budget, reduces after sustained slow frames and recovers', () => {
  for (const [tier, first] of [['Low',0.9],['Medium',1.2],['High',2]]) {
    const size = resolution(renderProfile({dpr:2,mobile:true},tier))
    const orbit = dt => size(360,331,dt,false,true)
    assert.equal(orbit(0),first)
    for (let i=0;i<18;i++) orbit(.05)
    const slow = orbit(.05)
    assert.ok(slow < first && slow >= .75)
    assert.equal(orbit(0),slow)
    for (let i=0;i<750;i++) orbit(1/60)
    assert.equal(orbit(0),first)
  }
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
