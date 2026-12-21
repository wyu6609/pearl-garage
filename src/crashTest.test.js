import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceFreeDrive, createFreeDrive } from './freeDrive.js'
import {
  advanceCrashTest,
  contactTime,
  createCrashTest,
  enteringLab,
  labApproach,
  labEntry,
  maxCrush,
  nose,
  towStart,
} from './crashTest.js'

function at(elapsed) {
  const t = createCrashTest(1)
  advanceCrashTest(t, elapsed)
  return t
}

test('the approach starts a run from the open end only, at different frame rates', () => {
  for (const hz of [10, 30, 120]) {
    const car = { ...createFreeDrive(), ...labApproach }
    assert.ok(!enteringLab(car))
    for (let i = 0; i < 5 * hz && !enteringLab(car); i++) advanceFreeDrive(car, 1 / hz, 1)
    assert.ok(enteringLab(car))
    assert.equal(car.hits.length, 0)
    for (const override of [
      { speed: -3 },
      { parking: {} },
      { yaw: Math.PI },
      { z: labEntry.z + 3.1 },
      { x: labEntry.x - 8 },
    ])
      assert.ok(!enteringLab({ ...car, ...override }))
  }
})

test('the building stops off-target approaches and leaves the launch lane clear', () => {
  for (const offset of [-3.6, 3.6]) {
    const car = { ...createFreeDrive(), ...labApproach, z: labEntry.z + offset }
    for (let i = 0; i < 240 && !car.hits.length; i++) {
      advanceFreeDrive(car, 1 / 60, 1)
      assert.ok(!enteringLab(car))
    }
    assert.ok(car.hits.length && car.x > labEntry.x + 2)
  }
})

test('the three-count holds the car before the launch reaches 35 mph at the wall', () => {
  for (const i of [0, 1, 2]) {
    const t = at(i + 0.9)
    assert.equal(t.phase, 'countdown')
    assert.equal(t.count, 3 - i)
    assert.equal(t.x, towStart)
    assert.equal(t.speed, 0)
  }
  assert.equal(at(3).phase, 'launch')
  const impact = at(contactTime)
  assert.equal(impact.phase, 'impact')
  assert.equal(impact.speed, 35 * 0.44704)
  assert.equal(impact.x, nose)
  assert.equal(impact.crush, 0)
  assert.equal(impact.rate, 0.05)
  assert.ok(Math.abs(at(contactTime + 2).impactTime - 0.1) < 1e-9)
  assert.equal(at(contactTime + 4).rate, 0.25)
  assert.equal(at(contactTime + 6.2).rate, 1)
})

test('the nose stops at the wall, rebounds and resets with an identical timeline', () => {
  for (const hz of [12, 24, 60, 120]) {
    const t = createCrashTest(2)
    let peak = 0,
      rebound = false
    for (let i = 0; i < 15 * hz; i++) {
      advanceCrashTest(t, 1 / hz)
      assert.ok(t.x + t.crush >= nose - 1e-9)
      assert.ok(Math.abs(at(t.elapsed).x - t.x) < 1e-9)
      peak = Math.max(peak, t.crush)
      rebound ||= t.speed < 0
    }
    assert.ok(rebound && Math.abs(maxCrush - peak) < 0.002)
    assert.equal(t.phase, 'result')
    assert.ok(t.speed === 0 && t.crush < peak && t.crush > 0.5)
    assert.equal(createCrashTest(3).crush, 0)
  }
})
