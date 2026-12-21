import assert from 'node:assert/strict'
import test from 'node:test'
import { createFreeDrive, stepFreeDrive } from './freeDrive.js'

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
