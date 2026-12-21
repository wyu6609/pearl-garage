import assert from 'node:assert/strict'
import test from 'node:test'
import { CatmullRomCurve3, Vector3 } from 'three'
import { circuitPath } from './circuit.js'
import { createFreeDrive, advanceFreeDrive, stepFreeDrive, wheelbase } from './freeDrive.js'

const cruise = () => ({ ...createFreeDrive(), x: 200, z: 200, speed: 19.22272 })

test('parking lock traces a 36.1 ft outside front wheel circle in both directions', () => {
  for (const direction of [-1, 1]) {
    const car = stepFreeDrive(createFreeDrive(), 3, direction * 0.15, -1)
    const rearRadius = car.speed / car.yawRate
    const outsideDiameter = 2 * Math.hypot(wheelbase, rearRadius + 0.805)
    assert.ok(Math.abs(outsideDiameter / 0.3048 - 36.1) < 0.01)
  }
})

test('steering takes effect within 100 ms and unwinds promptly at road and parking speeds', () => {
  for (const [mph, minRate] of [
    [10, 0.91],
    [20, 0.285],
    [43, 0.24],
  ]) {
    const car = { ...cruise(), speed: mph * 0.44704 }
    stepFreeDrive(car, 0.1, mph / 43, -1)
    assert.ok(car.yawRate > minRate)
    stepFreeDrive(car, 0.9, mph / 43, -1)
    const fullRate = car.yawRate
    stepFreeDrive(car, 0.3, mph / 43, 0)
    assert.ok(Math.abs(car.yawRate) < 0.1 * fullRate)
    stepFreeDrive(car, 0.2, mph / 43, 1)
    assert.ok(car.yawRate < -minRate)
  }
})

test('yaw builds under load, tire saturation limits steering, and unwinding restores grip', () => {
  const car = stepFreeDrive(cruise(), 0.05, 1, -1)
  const initial = car.yawRate
  assert.ok(initial > 0 && initial < 0.15)
  stepFreeDrive(car, 1, 1, -1)
  const rollingRate = (car.speed * Math.tan(car.steer)) / wheelbase
  assert.ok(initial < car.yawRate && car.yawRate < rollingRate * 0.6)
  assert.ok(car.lateralG > 0.6 && car.lateralG <= 0.8)
  assert.ok(car.slip > 0.6 && car.slip <= 1)
  stepFreeDrive(car, 2, 1, 0)
  assert.ok(Math.abs(car.yawRate) < 0.005 && Math.abs(car.lateralSpeed) < 0.01)
  assert.ok(car.slip < 0.01 && Math.abs(car.lateralG) < 0.01)
})

test('braking takes grip from cornering without letting the rear spin out', () => {
  const car = stepFreeDrive(cruise(), 2, 1, 1)
  assert.ok(car.lateralG < -0.65)
  for (let i = 0; i < 90; i++) {
    stepFreeDrive(car, 1 / 60, -1, 1)
    assert.ok(Math.hypot(car.lateralG / 0.8, car.longitudinalG / 0.96) <= 1.001)
    assert.ok(Math.abs(car.lateralSpeed) < 2.5)
  }
  assert.ok(car.longitudinalG < -0.9 && Math.abs(car.lateralG) < 0.25)
})

test('parking and reverse keep the rolling constraint without tire scrub', () => {
  for (const forward of [-1, 0.2]) {
    const car = stepFreeDrive(createFreeDrive(), 3, forward, 0.8)
    assert.equal(car.slip, 0)
    assert.ok(Math.abs(car.yawRate - (car.speed * Math.tan(car.steer)) / wheelbase) < 1e-6)
  }
})

test('a full Free Drive lap is possible using only accelerator, brake, and steering inputs', () => {
  const loop = new CatmullRomCurve3(
    circuitPath.map(([x, z]) => new Vector3(x, 0, z)),
    true,
  )
  loop.arcLengthDivisions = 1400
  const count = 2 * Math.round(loop.getLength())
  const path = loop.getSpacedPoints(count)
  const at = (i) => path[i % count]
  const car = createFreeDrive()
  const gap = (p) => Math.hypot(p.x - car.x, p.z - car.z)
  let point = 0,
    peak = 0,
    braked = false
  for (let frame = 0; frame < 60 * 60 && point < count; frame++) {
    // Follow a target 0.9 s up the road. Brake before the first corner.
    while (gap(at(point + 1)) < gap(at(point))) point++
    const ahead = at(point + Math.round(2 * Math.max(4, 0.9 * car.speed)))
    const lateral = (ahead.x - car.x) * Math.sin(car.yaw) + (ahead.z - car.z) * Math.cos(car.yaw)
    const target = point / 2 < 59 ? 19.23 : 10.5
    const drive = car.speed > target + 0.3 ? -1 : target / 19.23
    advanceFreeDrive(car, 1 / 60, drive, (-2.1 * lateral) / gap(ahead))
    peak = Math.max(peak, car.speed)
    braked ||= car.brake
    assert.ok(gap(at(point)) < 1.3)
    assert.equal(car.impact, null)
  }
  assert.equal(point, count)
  assert.ok(peak > 19 && braked)
})

test('a fast slalom reverses yaw within 110 ms without changing the grip limit', () => {
  for (const sign of [-1, 1]) {
    const car = stepFreeDrive(cruise(), 1, 1, sign)
    assert.ok(car.yawRate * sign < 0)
    stepFreeDrive(car, 0.11, 1, -sign)
    assert.ok(car.yawRate * sign > 0)
    assert.ok(Math.abs(car.lateralG) <= 0.8)
  }
})
