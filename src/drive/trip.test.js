import test from 'node:test'
import assert from 'node:assert/strict'
import { createTrip, advance, coastToStop } from './trip.js'

test('Park brakes to rest over the visible clock and keeps traffic moving', () => {
  for (const frames of [11, 66, 165]) {
    const d = createTrip()
    advance(d, 8)
    const { speed, distance, elapsed } = d
    const opposing = d.lanes[1][0]
    const dt = 2.75 / frames
    let appliedBrake = false
    for (let i = 1; i <= frames; i++) {
      const oldSpeed = d.speed,
        oldDistance = d.distance,
        oldTravel = opposing.travel
      coastToStop(d, dt, i / frames, speed)
      assert.ok(d.speed < oldSpeed && d.speed >= 0 && d.braking)
      assert.ok(d.distance > oldDistance && opposing.travel < oldTravel)
      assert.equal(d.mph, d.speed / 0.44704)
      assert.ok(!d.throttle || !d.brake)
      if (d.brake) {
        appliedBrake = true
        assert.equal(d.foot, 1)
      }
    }
    assert.ok(appliedBrake)
    assert.equal(d.speed, 0)
    assert.equal(d.throttle, 0)
    assert.ok(Math.abs(d.elapsed - elapsed - 2.75) < 1e-8)
    assert.ok(Math.abs(d.distance - distance - (speed * 2.75) / 2) < 1e-8)
  }
})

test('Park interrupts a pass without jumping lanes, flashing or being rear-ended', () => {
  const d = createTrip()
  for (let i = 0; i < 1000 && d.offset < 2; i++) advance(d, 0.1)
  assert.ok(d.pass && d.yaw > 0 && d.signal === 1)
  const { offset, speed } = d
  const follower = d.lanes[0][0]
  follower.origin += 19 - follower.x
  follower.x = 19
  for (let i = 1; i <= 165; i++) {
    const yaw = d.yaw
    coastToStop(d, 1 / 60, i / 165, speed)
    assert.equal(d.offset, offset)
    assert.ok(d.yaw >= 0 && d.yaw <= yaw)
    assert.equal(d.blink, 0)
    assert.equal(d.signal, 0)
    assert.equal(d.pass, null)
    assert.ok(follower.x >= 10)
  }
  assert.equal(d.yaw, 0)
})

test('Park never advances paused time or starts a stationary car', () => {
  const d = createTrip()
  coastToStop(d, 0.1, 0.1 / 2.75, 0)
  assert.equal(d.distance, 0)
  assert.equal(d.mph, 0)
  assert.equal(d.braking, false)
  advance(d, 3)
  d.paused = true
  const frozen = structuredClone(d)
  coastToStop(d, 10, 1, d.speed)
  assert.deepEqual(d, frozen)
  d.paused = false
  coastToStop(d, 0.1, 0.1 / 2.75, d.speed)
  assert.ok(d.speed < frozen.speed && d.distance > frozen.distance)
  assert.equal(d.elapsed, frozen.elapsed + 0.1)
})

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
  assert.ok(d.throttle > 0 && d.throttle < 0.3 && Math.round(d.mph) === 60)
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
    let passes = 0,
      recoveries = 0
    while (d.elapsed < 240) {
      const { mph, offset, distance } = d
      advance(d, dt)
      assert.ok(d.distance >= distance && d.mph >= 0 && d.mph <= 80.001)
      assert.equal(d.braking, d.mph < mph - 1e-6)
      assert.equal(d.braking, d.brake > 0)
      assert.ok(d.throttle >= 0 && d.throttle <= 1 && d.brake >= 0 && d.brake <= 1)
      assert.ok(d.foot >= 0 && d.foot <= 1)
      if (d.throttle) assert.equal(d.foot, 0)
      if (d.brake) assert.equal(d.foot, 1)
      if (d.load > 0) assert.ok(d.throttle > 0)
      if (d.braking) recovery = true
      if (recovery && d.mph >= 59.99) {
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
        assert.ok(car.y > 4 || Math.abs(car.z - d.offset) > 2.15 || Math.abs(car.x) > 9)
    }
    assert.ok(passes > 2 && recoveries > 2)
  }
  assert.ok(times.size > 1)
})

test('Highway speed averages near 60 with occasional 75 and rarer 80 mph overtakes', (t) => {
  let seed = 154
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  })
  let moderate = 0,
    fast = 0,
    above = 0,
    miles = 0,
    seconds = 0
  for (let run = 0; run < 6; run++) {
    const d = createTrip()
    advance(d, 7.5)
    const start = d.distance
    let peak = 0
    for (let frame = 0; frame < 3600; frame++) {
      const before = d.speed
      advance(d, 0.1)
      assert.ok(d.mph <= 80.001 && Math.abs(d.speed - before) < 0.5)
      if (d.mph > 63) above += 0.1
      if (d.mph > 65) peak = Math.max(peak, Math.round(d.mph))
      else if (peak) {
        if (peak === 75) moderate++
        if (peak === 80) fast++
        peak = 0
      }
    }
    miles += (d.distance - start) / 1609.344
    seconds += d.elapsed - 7.5
  }
  assert.ok(Math.abs((miles * 3600) / seconds - 60) < 2)
  assert.ok(above / seconds < 0.22 && moderate > fast && fast > 0)
})
