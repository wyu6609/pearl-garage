import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceFreeDrive, createFreeDrive } from './freeDrive.js'
import {
  advanceCrashTest,
  contactTime,
  createCrashTest,
  seekCrashTest,
  finish,
  createLabPreview,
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

test('the three-count holds the car before the launch reaches 50 mph at the wall', () => {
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
  assert.equal(impact.speed, 50 * 0.44704)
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

test('The impact picker settles without starting a countdown or moving the car', () => {
  const test = createLabPreview(1)
  advanceCrashTest(test, 0.65)
  assert.ok(test.arrival > 0 && test.arrival < 1)
  advanceCrashTest(test, 90)
  assert.equal(test.arrival, 1)
  assert.equal(test.phase, 'ready')
  assert.equal(test.speed, 0)
  assert.equal(test.elapsed, 0)
})

test('Paused frame stepping, backwards seeking and resuming all share the same clock', () => {
  for (const side of [1, -1, 0]) {
    const run = createCrashTest(1, side)
    advanceCrashTest(run, contactTime)
    assert.equal(run.speed, 50 * 0.44704)
    run.paused = true
    const frozen = { ...run }
    advanceCrashTest(run, 2.8)
    assert.deepEqual(run, frozen)
    seekCrashTest(run, contactTime + 1 / 60)
    assert.ok(Math.abs(run.impactTime - 1 / 1200) < 1e-12)
    seekCrashTest(run, finish + 1)
    assert.equal(run.phase, 'result')
    assert.equal(run.speed, 0)
    seekCrashTest(run, contactTime)
    assert.deepEqual(run, frozen)
    seekCrashTest(run, contactTime + 0.4)
    run.paused = false
    advanceCrashTest(run, 0.8)
    const play = createCrashTest(1, side)
    advanceCrashTest(play, contactTime + 0.4 + 0.8)
    assert.deepEqual(run, play)
  }
})

test('Every launch reaches the selected mph at first contact and stops within the extended hall', () => {
  for (const mph of [5, 12, 33, 50, 75, 106, 150]) {
    for (const side of [-1, 0, 1]) {
      const t = createCrashTest(1, side, mph)
      assert.equal(t.mph, mph)
      assert.equal(t.speed, 0)
      assert.ok(t.towStart < 100)
      seekCrashTest(t, contactTime)
      assert.ok(Math.abs(t.speed - mph * 0.44704) < 1e-8)
      if (side) assert.ok(Math.abs(t.strikerZ - side * 3.24) < 1e-10)
      else assert.equal(t.x, nose)
      seekCrashTest(t, t.finish)
      assert.equal(t.phase, 'result')
      assert.equal(t.speed, 0)
      if (side) {
        assert.equal(t.lateralSpeed, 0)
        assert.ok(t.shift < 105)
      } else {
        assert.ok(t.crush > 0 && t.crush <= t.peakCrush)
      }
      seekCrashTest(t, contactTime - 0.04)
      assert.ok(t.speed > 0 && t.speed < mph * 0.44704)
    }
  }
})

test('Speed settings keep invalid inputs out of the simulation and preserve 50 mph defaults', () => {
  assert.equal(createCrashTest(1, 1, 0).mph, 5)
  assert.equal(createCrashTest(1, 0, 500).mph, 150)
  assert.equal(createCrashTest(1, 0, 84.75).mph, 85)
  assert.equal(createCrashTest(1, 0, NaN).mph, 50)
  assert.equal(createLabPreview(1, 92).mph, 92)
})

test('The crush stroke and permanent shortening grow at every speed with no barrier overshoot', () => {
  let lastPeak = 0,
    lastRest = 0
  for (let mph = 5; mph <= 150; mph++) {
    const run = createCrashTest(1, 0, mph)
    seekCrashTest(run, contactTime + 20 * run.pulse)
    assert.ok(Math.abs(run.crush - run.peakCrush) < 1e-8)
    assert.ok(Math.abs(run.x + run.crush - nose) < 1e-8)
    assert.ok(run.crush > lastPeak)
    lastPeak = run.crush
    seekCrashTest(run, run.finish)
    assert.ok(run.crush < lastPeak && run.crush > lastRest)
    assert.ok(run.x + run.crush > nose)
    lastRest = run.crush
  }
  assert.ok(Math.abs(lastPeak - 1.63) < 1e-8 && lastRest > 1.55)
})
