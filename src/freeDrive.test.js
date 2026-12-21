import assert from 'node:assert/strict'
import test from 'node:test'
import { beginFreePark, createFreeDrive, stepFreeDrive } from './freeDrive.js'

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
    const car = createFreeDrive()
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
