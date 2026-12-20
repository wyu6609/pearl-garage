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
