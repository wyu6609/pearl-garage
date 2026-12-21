import assert from 'node:assert/strict'
import test from 'node:test'
import { parkedCars } from './practiceCourse.js'
import { advanceFreeDrive, beginFreePark, createFreeDrive, stepFreeDrive } from './freeDrive.js'

const near = (v, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(v - expected) < tolerance, `${v} versus ${expected}`)

test('forward travel continues beyond the studio, with proportional speed and coasting', () => {
  const car = createFreeDrive()
  stepFreeDrive(car, 6, 0.25)
  near(car.speed, (43 * 0.44704) / 4)
  stepFreeDrive(car, 100, 1)
  near(car.speed, 43 * 0.44704)
  assert.ok(car.x < -1800)
  near(car.x, -car.distance)
  near(car.z, 0)
  stepFreeDrive(car, 0.2)
  assert.ok(car.speed > 0 && car.speed < 43 * 0.44704)
  assert.equal(car.brake, false)
  stepFreeDrive(car, 11)
  assert.equal(car.speed, 0)
})

test('holding the opposite control brakes, pauses, then drives backwards', () => {
  const car = createFreeDrive()
  stepFreeDrive(car, 2, 1)
  stepFreeDrive(car, 0.2, -1)
  assert.ok(car.brake && !car.reverse && car.speed > 0 && !car.throttle)
  for (let i = 0; i < 120 && car.speed > 0; i++) stepFreeDrive(car, 1 / 60, -1)
  const stop = car.distance
  stepFreeDrive(car, 0.1, -1)
  assert.equal(car.speed, 0)
  assert.equal(car.distance, stop)
  stepFreeDrive(car, 3, -1)
  assert.ok(!car.brake && car.reverse && car.distance < stop)
  near(car.speed, -12 * 0.44704)
  stepFreeDrive(car, 1.5, 1)
  assert.ok(!car.reverse && car.speed > 0)
})

test('braking starts on input and stops consistently from cruising speed in D and R', () => {
  for (const hz of [30, 60, 144]) {
    for (const [mph, metres] of [
      [-12, 1.71],
      [10, 1.2],
      [30, 10.17],
      [43, 20.67],
    ]) {
      const car = { ...createFreeDrive(), x: 300 }
      const direction = Math.sign(mph)
      const drive = mph / (mph > 0 ? 43 : 12)
      for (let i = 0; i < 9 * hz; i++) advanceFreeDrive(car, 1 / hz, drive)
      near(car.speed, mph * 0.44704)
      const start = car.distance
      for (let i = 0; car.speed && i < 3 * hz; i++) {
        advanceFreeDrive(car, 1 / hz, -direction)
        assert.ok(car.brake && direction * car.speed >= 0)
        if (!i) assert.ok(direction * car.longitudinalG < -0.25)
      }
      assert.equal(car.speed, 0)
      near(direction * (car.distance - start), metres, 0.05)
    }
  }
})

test('partial stick braking has a proportional response between coasting and full braking', () => {
  const speeds = [0, -0.25, -0.5, -0.75, -1].map((input) => {
    const car = { ...createFreeDrive(), speed: 14, throttle: 1 }
    return stepFreeDrive(car, 0.5, input).speed
  })
  for (let i = 1; i < speeds.length; i++) assert.ok(speeds[i] < speeds[i - 1] - 0.6)
})

test('the right foot releases, crosses and presses each pedal through a reversal', () => {
  const car = stepFreeDrive(createFreeDrive(), 1, 1)
  let crossedToBrake = false
  let heldBrake = false
  let crossedBack = false
  for (let i = 0; i < 150; i++) {
    const { foot, throttle, brakePressure } = car
    stepFreeDrive(car, 1 / 60, -0.6)
    assert.ok(Math.abs(car.foot - foot) < 0.18)
    assert.ok(Math.abs(car.throttle - throttle) <= 0.401)
    assert.ok(Math.abs(car.brakePressure - brakePressure) <= 0.27)
    if (car.throttle) assert.equal(car.foot, 0)
    if (car.brakePressure) assert.equal(car.foot, 1)
    if (car.foot > 0 && car.foot < 1) {
      if (car.brake) crossedToBrake = true
      else {
        assert.ok(car.reverse && !car.speed)
        crossedBack = true
      }
    }
    if (!car.speed && car.brake) {
      near(car.brakePressure, 0.6)
      heldBrake = true
    }
  }
  assert.ok(crossedToBrake && heldBrake && crossedBack)
  assert.ok(car.reverse && car.speed < 0 && !car.brake)
  near(car.throttle, 0.6, 0.001)
  stepFreeDrive(car, 0.3)
  assert.equal(car.throttle, 0)
  assert.equal(car.brakePressure, 0)
})

test('steering pivots rolling tires without rotating a stationary vehicle', () => {
  const car = createFreeDrive()
  stepFreeDrive(car, 2, 0, 1)
  assert.ok(car.steer < 0)
  near(car.distance, 0)
  near(car.yaw, 0)
  stepFreeDrive(car, 1.4, 1, 1)
  assert.ok(car.z < 0 && car.yaw < 0 && car.roll > 0)
  stepFreeDrive(car, 2)
  near(car.steer, 0)
  const reverse = stepFreeDrive(createFreeDrive(), 1, -1, 1)
  assert.ok(reverse.yaw > 0 && reverse.distance < 0)
})

test('Park completes a smooth stop along the current arc, then rests in P', () => {
  for (const direction of [-1, 1]) {
    const car = stepFreeDrive(createFreeDrive(), 7, direction, 0.8)
    const { distance, yaw, steer, speed } = car
    car.forward = direction
    car.right = 0.8
    const p = beginFreePark(car)
    assert.equal(car.forward, 0)
    assert.equal(car.right, 0)
    assert.ok(!p.stopped && p.duration >= 0.5 && p.duration <= 2.5)
    stepFreeDrive(car, p.duration / 2, -direction, -1)
    assert.equal(beginFreePark(car), p)
    assert.ok(car.brake && car.foot === 1 && car.brakePressure > 0 && !car.throttle)
    assert.equal(car.reverse, direction < 0)
    near(car.speed, speed / 2)
    assert.ok(Math.sign(car.pitch) === direction)
    assert.ok(Math.abs(car.steer) < Math.abs(steer))
    assert.ok((car.yaw - yaw) * direction < 0)
    assert.equal(p.rest, 0)
    stepFreeDrive(car, p.duration / 2, direction, 1)
    assert.ok(p.stopped && !car.reverse)
    near(p.rest, 0)
    near(car.distance, distance + (speed * p.duration) / 2)
    assert.equal(car.speed, 0)
    near(car.steer, 0)
    const { x, z } = car
    stepFreeDrive(car, 1, direction, 1)
    near(p.rest, 1)
    assert.equal(car.x, x)
    assert.equal(car.z, z)
    assert.ok(!car.brake && !car.brakePressure && !car.throttle && !car.foot)
    near(car.pitch, 0, 0.0001)
  }
})

test('Park at rest starts the camera clock immediately and unwinds the wheel', () => {
  const car = stepFreeDrive(createFreeDrive(), 1, 0, 1)
  const p = beginFreePark(car)
  assert.ok(p.stopped && p.rest === 0)
  stepFreeDrive(car, 0.15, -1, 1)
  assert.ok(car.steer < 0 && car.steer > p.initialSteer)
  stepFreeDrive(car, 0.35, -1, 1)
  near(p.rest, 0.5)
  near(car.steer, 0)
  assert.equal(car.distance, 0)
  assert.equal(car.reverse, false)
})

test('symmetric turns and steering feel stay consistent across frame rates', () => {
  function trajectory(hz, side) {
    // Isolate the mirrored paths from the asymmetric circuit barriers.
    const car = { ...createFreeDrive(), x: 200 }
    for (let i = 0; i < 7 * hz; i++) stepFreeDrive(car, 1 / hz, 0.75, i < hz ? 0 : side)
    return car
  }
  const a = trajectory(30, 1),
    b = trajectory(144, -1)
  near(a.x, b.x, 0.04)
  near(a.z, -b.z, 0.04)
  near(a.yaw, -b.yaw, 0.004)
  near(a.steer, -b.steer, 0.0001)
  near(a.speed, b.speed)
})

test('latch D or R at rest, then wait for the actual right-hand shift before leaving the cabin', () => {
  for (const dt of [0.15, 1 / 30, 1 / 120]) {
    for (const direction of [-1, 1]) {
      const car = { ...createFreeDrive(), preset: 'cabin' }
      const gear = direction < 0 ? 'R' : 'D'
      const tick = (input = 0) => {
        const before = car.gear
        advanceFreeDrive(car, dt, input)
        if (before !== car.gear) {
          assert.equal(car.shift.reach, 1)
          assert.equal(car.shift.travel, { P: 0, R: 0.018, D: 0.054 }[car.gear])
        }
        assert.equal(car.reverse, car.gear === 'R')
        if (car.gear === 'P') assert.equal(car.speed, 0)
      }
      for (let i = 0; i < 2 / dt; i++) tick(direction)
      assert.ok(car.speed * direction > 0)
      for (let i = 0; i < 9 / dt; i++) tick()
      assert.equal(car.speed, 0)
      assert.equal(car.gear, gear)
      assert.equal(car.shift.reach, 0)
      const park = beginFreePark(car)
      let touched = false
      while (park.rest < park.hold) {
        tick()
        touched ||= car.shift.reach === 1
      }
      assert.ok(touched)
      assert.equal(car.gear, 'P')
      assert.equal(car.shift.reach, 0)
    }
  }
})

test('a direction change has no intermediate P, even while braking to zero', () => {
  const car = createFreeDrive()
  const seen = [car.gear]
  for (const direction of [1, -1, 1]) {
    for (let i = 0; i < 150; i++) {
      advanceFreeDrive(car, 1 / 60, direction)
      if (car.gear !== seen.at(-1)) {
        seen.push(car.gear)
        assert.equal(car.shift.reach, 1)
      }
      if (car.speed) assert.equal(car.gear, car.speed > 0 ? 'D' : 'R')
    }
  }
  assert.deepEqual(seen, ['P', 'D', 'R', 'D'])
})

test('soft taps do not dent Pearl and the damage history is bounded and local to a run', () => {
  const target = parkedCars[0]
  const x = target.x + target.length / 2 + 2.35
  const car = { ...createFreeDrive(), x, z: target.z, speed: 1 }
  stepFreeDrive(car, 0.3, 1)
  assert.equal(car.speed, 0)
  assert.ok(car.impact.speed < 2)
  assert.equal(car.hits.length, 0)
  for (let i = 0; i < 34; i++) {
    stepFreeDrive(car, 0.7, -1)
    assert.equal(car.contact, -1)
    car.speed = 5
    stepFreeDrive(car, 0.25, 1)
    assert.equal(car.speed, 0)
    assert.equal(car.hits.length, Math.min(i + 1, 32))
    assert.equal(car.hits.at(-1).time, car.impact.time)
  }
  assert.ok(car.hits.every((hit, i) => !i || hit.time > car.hits[i - 1].time))
  const fresh = createFreeDrive()
  assert.deepEqual(fresh.hits, [])
  assert.equal(fresh.contact, -1)
  assert.equal(fresh.impact, null)
})

test('brake-only input holds the service brake without selecting the opposite gear', () => {
  for (const direction of [-1, 1]) {
    const car = { ...createFreeDrive(), x: 180 }
    for (let i = 0; i < 180; i++) advanceFreeDrive(car, 1 / 60, direction)
    assert.ok(direction * car.speed > 3)
    const gear = car.gear
    car.brakeOnly = true
    for (let i = 0; i < 180; i++) {
      advanceFreeDrive(car, 1 / 60, direction)
      assert.ok(car.brake && car.speed * direction >= 0)
      assert.equal(car.gear, gear)
    }
    assert.equal(car.speed, 0)
    assert.equal(car.brakePressure, 1)
    car.brakeOnly = false
    advanceFreeDrive(car, 1 / 60)
    assert.equal(car.brake, false)
  }
})
