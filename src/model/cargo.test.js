import test from 'node:test'
import assert from 'node:assert/strict'
import { createPanels } from '../inspection.js'
import { bikeOuting, aboardAt } from '../ride.js'
import { rackDuration } from '../rack.js'
import { introRackTilt, panelPose, returnPan } from '../drive/entrance.js'

function garage(t, reduced = false) {
  let now = 0
  t.mock.method(performance, 'now', () => now)
  globalThis.window = { matchMedia: () => ({ matches: reduced }) }
  t.after(() => {
    delete globalThis.window
  })
  const rack = bikeOuting({ azimuth: 0, elevation: 0, zoom: 1 })
  const sounds = []
  const panels = createPanels(
    (...cue) => sounds.push(cue),
    () => rack.rackState,
  )
  function step(ms) {
    now += ms
    panels.step(now)
    rack.step(ms * 0.001, !!(panels.positions.hatch || panels.rackTilt), false)
    if (panels.positions.hatch && rack.time) assert.equal(panels.rackTilt, 1)
  }
  return { rack, panels, step, sounds }
}

test('instant fitting cancels a moving liftgate and tilt without disturbing other panels', (t) => {
  const { rack, panels, step } = garage(t)
  rack.toggle(true)
  panels.set('hatch', true)
  panels.set('hood', true)
  step(1400)
  assert.ok(panels.positions.hatch > 0)
  panels.closeImmediately(['hatch'])
  step(2000)
  assert.equal(panels.rackTilt, 0)
  assert.equal(panels.positions.hatch, 0)
  assert.equal(panels.targets.hatch, false)
  assert.equal(panels.positions.hood, 1)
})

test('Trunk tilts the mounted rack first, then the liftgate moves with its sound cue', (t) => {
  const { rack, panels, step, sounds } = garage(t)
  rack.toggle(true)
  panels.set('hatch', true)
  step(475)
  assert.equal(panels.rackTilt, 0.5)
  assert.ok(!panels.positions.hatch)
  assert.equal(sounds.length, 0)
  step(475)
  assert.equal(panels.rackTilt, 1)
  assert.deepEqual(sounds[0], ['hatch', true, 1.65, 0])
  step(1650)
  assert.equal(panels.positions.hatch, 1)
  panels.set('hatch', false)
  step(1550)
  assert.equal(panels.positions.hatch, 0)
  assert.equal(panels.rackTilt, 1)
  step(950)
  assert.equal(panels.rackTilt, 0)
  assert.equal(rack.passenger, aboardAt)
  assert.equal(rack.time, rackDuration)
  assert.ok(rack.active)
})

test('rapid reversals and a removal request never lift a loaded mast through the hatch', (t) => {
  const { rack, panels, step } = garage(t)
  rack.toggle(true)
  for (const span of [450, 110, 1750, 340, 1650]) {
    panels.set('hatch', !panels.targets.hatch)
    for (let i = 0; i < span; i += 10) step(10)
  }
  assert.equal(panels.positions.hatch, 1)
  panels.set('hatch', false)
  rack.toggle(false)
  for (let i = 0; i < 249; i++) {
    step(10)
    assert.equal(rack.time, rackDuration)
    assert.equal(rack.passenger, aboardAt)
  }
  step(1200)
  assert.equal(panels.rackTilt, 0)
  assert.ok(rack.time < rackDuration)
})

test('the liftgate waits for fitting, and an empty hitch needs no tilt delay', (t) => {
  const { rack, panels, step } = garage(t)
  panels.set('hatch', true)
  step(825)
  assert.equal(panels.positions.hatch, 0.5)
  panels.set('hatch', false)
  step(800)
  rack.toggle(false)
  step(2500)
  panels.set('hatch', true)
  for (let i = 0; i < 91; i++) step(100)
  assert.equal(panels.rackTilt, 0)
  assert.equal(panels.positions.hatch, 0)
  step(16)
  assert.equal(rack.passenger, aboardAt)
  step(16)
  step(2700)
  assert.equal(panels.positions.hatch, 1)
  assert.equal(panels.rackTilt, 1)
  assert.equal(rack.time, rackDuration)
})

test('reduced motion resolves both liftgate stages on one frame', (t) => {
  const { rack, panels, step } = garage(t, true)
  rack.toggle(true)
  for (const target of [true, false]) {
    panels.set('hatch', target)
    step(1)
    assert.equal(panels.positions.hatch, Number(target))
    assert.equal(panels.rackTilt, Number(target))
    assert.equal(rack.passenger, aboardAt)
  }
})

test('Drive and Park keep a loaded rack tilted for the full liftgate swing', () => {
  for (const parking of [false, true]) {
    for (let i = 0; i <= 100; i++) {
      const time = ((parking ? -returnPan : 1.7) * i) / 100
      const intro = { time, initial: { hatch: 1 }, rackTilt: 1, parking }
      const tilt = introRackTilt(intro)
      if (panelPose(intro).hatch) assert.equal(tilt, 1)
      if (i === 100) assert.equal(tilt, Number(parking))
    }
  }
})
