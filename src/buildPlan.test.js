import assert from 'node:assert/strict'
import test from 'node:test'
import { applyBuild, captureBuild, isInstalling } from './buildMounts.js'
import { createBuildSequence } from './buildSequence.js'
import { planBuild } from './buildPlan.js'
import { buildPresets, normalizeBuild } from './builds.js'
import { bikeOuting } from './ride.js'
import { roofSequence } from './roofKit.js'
import { trailSequence } from './trailKit.js'

function garage(current) {
  const camera = { azimuth: 0.6, elevation: 0.17, zoom: 1.2 }
  const carrier = bikeOuting(camera)
  const roof = roofSequence(camera)
  const trail = trailSequence(camera, carrier, roof)
  const mounts = [trail, carrier, roof]
  applyBuild(current, ...mounts)
  const sequence = createBuildSequence(...mounts)
  function tick() {
    trail.step(0.15, false)
    const fitting = roof.step(0.15)
    const boarding = carrier.step(0.15, false, false)
    if (!boarding && !fitting) sequence.advance()
  }
  function complete() {
    for (let i = 0; i < 1200 && sequence.active; i++) tick()
    assert.equal(sequence.active, false)
    assert.equal(isInstalling(...mounts), false)
    return captureBuild(...mounts)
  }
  return { sequence, tick, complete, trail }
}

function play(current, target, instant) {
  const { sequence, complete } = garage(current)
  sequence.start(target, instant)
  const fitting = planBuild(current, target).some(id => id !== 'lights')
  assert.equal(sequence.active, !instant && fitting)
  assert.deepEqual(complete(), target)
}

test('skip finishes the whole selection and a second preset replaces unfinished steps', () => {
  const [original, sport, overland, weekend] = buildPresets.map(preset => preset.build)
  const { sequence, tick, complete, trail } = garage(original)
  sequence.start(overland, false)
  tick()
  assert.equal(sequence.progress, '1/7')
  assert.equal(trail.moving, 'wheels')
  sequence.start(weekend, false)
  assert.deepEqual(complete(), weekend)
  sequence.start(overland, false)
  tick()
  sequence.finish()
  assert.deepEqual(complete(), overland)
  sequence.start(sport, false)
  tick()
  sequence.start(original, true)
  assert.deepEqual(complete(), original)
})

test('plans remove outgoing gear first and use the integrated Sport to KO2 swap', () => {
  const street = normalizeBuild({ spoiler: true, sport: true, roof: 'tent', hitch: 'bikes' })
  const trail = normalizeBuild({ wheels: true, roof: 'rack', hitch: 'spare', spoiler: false })
  assert.deepEqual(planBuild(street, street), [])
  assert.deepEqual(planBuild(street, trail), ['bike', 'remove', 'spoiler', 'wheels', 'roof', 'carrier'])
  assert.deepEqual(planBuild(trail, street), ['carrier', 'roof', 'sport', 'spoiler', 'tent', 'bike'])
})

test('plans preserve stowed bikes and avoid a second toggle after automatic restoration', () => {
  const bikes = normalizeBuild({ hitch: 'bikes' })
  const spare = normalizeBuild({ hitch: 'spare' })
  const stowed = normalizeBuild({ hitch: 'spare', stowedBikes: true })
  assert.deepEqual(planBuild(bikes, stowed), ['carrier'])
  assert.deepEqual(planBuild(stowed, bikes), ['carrier'])
  assert.deepEqual(planBuild(stowed, spare), ['carrier', 'bike', 'carrier'])
  assert.deepEqual(planBuild(stowed, stowed), [])
})

test('plans retain light power only while at least one light stays fitted', () => {
  const rack = normalizeBuild({ roof: 'rack', lit: false })
  const ditch = normalizeBuild({ ditch: true, lit: false })
  const both = normalizeBuild({ roof: 'rack', ditch: true, lit: false })
  assert.deepEqual(planBuild(rack, ditch), ['roof', 'ditch', 'lights'])
  assert.deepEqual(planBuild(both, ditch), ['roof'])
  assert.deepEqual(planBuild(ditch, both), ['roof'])
  assert.deepEqual(planBuild(ditch, normalizeBuild()), ['ditch'])
})

for (const skip of [false, true]) {
  test(`preset and custom builds reach their targets with instant installs ${skip ? 'on' : 'off'}`, () => {
    const builds = [
      ...buildPresets.map(({ build }) => build),
      normalizeBuild({ hitch: 'spare', stowedBikes: true, roof: 'box', ditch: true, lit: false }),
      normalizeBuild({ spoiler: false, roof: 'rack', sport: true, lit: false }),
      normalizeBuild({ spoiler: false, roof: 'rack', ditch: true, lit: false }),
      normalizeBuild({ hitch: 'trailer', roof: 'box', wheels: true }),
      normalizeBuild({ grille: true, sport: true, roof: 'tent', lit: false }),
      normalizeBuild({ guard: true, lit: false }),
      normalizeBuild({ guard: true, grille: true, roof: 'tent', hitch: 'camper' }),
      normalizeBuild({ roof: 'tent', lit: false }),
    ]
    for (const current of builds) {
      for (const target of builds) play(current, target, skip)
    }
  })
}
