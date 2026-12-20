import test from 'node:test'
import assert from 'node:assert/strict'
import { createTrip, advance } from './trip.js'

test('Pause freezes the road, signals, lamps and surrounding cars', () => {
  const drive = createTrip()
  for (let n = 0; n < 500 && !drive.blink; n++) advance(drive, 0.2)
  assert.equal(drive.blink, 1)
  drive.paused = true
  const paused = structuredClone(drive)
  advance(drive, 7)
  assert.deepEqual(drive, paused)
})

test('The right foot lifts, crosses to brake, then returns to accelerate', (t) => {
  t.mock.method(Math, 'random', () => 0.2) // first speed check just after the ramp
  const d = createTrip()
  const dt = 1 / 60
  const modes = []
  let peakThrottle = 0
  let peakBrake = 0
  let checkedPause = false
  for (let i = 0; i < 16 * 60; i++) {
    const { throttle, brake, foot } = d
    advance(d, dt)
    assert.ok(Math.abs(d.throttle - throttle) < 0.08)
    assert.ok(Math.abs(d.brake - brake) < 0.15)
    assert.ok(Math.abs(d.foot - foot) < 0.11)
    const mode = d.throttle ? 'gas' : d.brake ? 'brake' : 'lift'
    if (modes.at(-1) !== mode) modes.push(mode)
    peakThrottle = Math.max(peakThrottle, d.throttle)
    peakBrake = Math.max(peakBrake, d.brake)
    if (d.foot > 0 && d.foot < 1 && !checkedPause) {
      d.paused = true
      const frozen = structuredClone(d)
      advance(d, 2)
      assert.deepEqual(d, frozen)
      d.paused = false
      checkedPause = true
    }
  }
  assert.ok(checkedPause)
  assert.deepEqual(modes, ['gas', 'lift', 'brake', 'lift', 'gas'])
  assert.ok(peakThrottle > 0.7 && peakBrake > 0.6)
  assert.ok(d.throttle > 0 && d.throttle < 0.3 && Math.round(d.mph) === 50)
})

test('Pearl signals before moving, clears the slower vehicle, brakes and recovers', (t) => {
  let seed = 0x2022
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  })
  const times = new Set()
  for (const dt of [0.25, 0.1, 1 / 24, 1 / 60, 1 / 120]) {
    const d = createTrip()
    let leftAt, rightAt, target, recovery
    let passes = 0, recoveries = 0
    while (d.elapsed < 240) {
      const { mph, offset, distance } = d
      advance(d, dt)
      assert.ok(d.distance >= distance && d.mph >= 0 && d.mph <= 50.001)
      assert.equal(d.braking, d.mph < mph - 1e-6)
      assert.equal(d.braking, d.brake > 0)
      assert.ok(d.throttle >= 0 && d.throttle <= 1 && d.brake >= 0 && d.brake <= 1)
      assert.ok(d.foot >= 0 && d.foot <= 1)
      if (d.throttle) assert.equal(d.foot, 0)
      if (d.brake) assert.equal(d.foot, 1)
      if (d.load > 0) assert.ok(d.throttle > 0)
      if (d.braking) recovery = true
      if (recovery && d.mph >= 49.99) {
        recovery = false
        recoveries++
      }
      if (d.blink === 1 && !target) {
        target = d.pass.target
        assert.ok(target.x < 0)
        leftAt = d.elapsed
        if (!passes) times.add(leftAt)
      }
      if (d.blink === -1 && !rightAt) {
        assert.ok(target.x >= 13)
        rightAt = d.elapsed
      }
      if (d.offset > offset) assert.ok(d.elapsed - leftAt > 0.9)
      if (d.offset < offset) assert.ok(d.elapsed - rightAt > 0.9)
      if (target && !d.pass) {
        assert.equal(d.offset, 0)
        assert.ok(rightAt && target.x > 20)
        target = rightAt = null
        passes++
      }
      for (const car of d.spots)
        assert.ok(Math.abs(car.z - d.offset) > 2.15 || Math.abs(car.x) > 9)
    }
    assert.ok(passes > 2 && recoveries > 2)
  }
  assert.ok(times.size > 1)
})
