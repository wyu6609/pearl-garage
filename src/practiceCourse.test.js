import assert from 'node:assert/strict'
import test from 'node:test'
import { beginFreePark, createFreeDrive, stepFreeDrive } from './freeDrive.js'
import { cones, parkedCars } from './practiceCourse.js'

const first = parkedCars[0]
const rear = first.x + first.length / 2

test('the grid stays open straight ahead and cone hits are local to a run', () => {
  const open = stepFreeDrive(createFreeDrive(), 20, 1)
  assert.ok(open.x < -200)
  assert.equal(open.impact, null)
  const cone = cones[0]
  const car = { ...createFreeDrive(), z: cone.z }
  stepFreeDrive(car, 2, 1)
  const impact = car.impact
  assert.equal(impact.kind, 'cone')
  assert.equal(impact.id, 0)
  assert.ok(car.speed > impact.speed && impact.speed > 0)
  assert.ok(impact.time > 0 && impact.time < 2)
  assert.ok(car.knockedCones.has(0))
  assert.equal(car.coneHits.get(0), impact)
  stepFreeDrive(car, 5, -1)
  assert.ok(car.reverse && car.x > cone.x)
  assert.equal(car.impact, impact)
  assert.equal(createFreeDrive().knockedCones.size, 0)
})

test('a held accelerator makes only one contact and backing clear re-arms it', () => {
  const car = { ...createFreeDrive(), z: first.z, speed: 19.2 }
  stepFreeDrive(car, 1, 1)
  const { impact, x, distance } = car
  assert.equal(impact.kind, 'car')
  assert.equal(impact.id, 0)
  assert.ok(impact.speed > 19)
  assert.ok(x - 2.322 >= rear && x - 2.322 < rear + 0.04)
  assert.equal(car.speed, 0)
  assert.ok(Math.abs(car.pitch) < 0.05)
  stepFreeDrive(car, 3, 1)
  assert.equal(car.impact, impact)
  assert.ok(Math.abs(car.distance - distance) < 0.001)
  stepFreeDrive(car, 1, -1)
  assert.ok(car.x > x + 1 && car.reverse)
  stepFreeDrive(car, 4, 1)
  assert.equal(car.speed, 0)
  assert.notEqual(car.impact, impact)
  assert.ok(car.impact.time > impact.time)
})

test('backing towards a car stops at the hatch or the ends of the loaded bikes', () => {
  for (const bikes of [false, true]) {
    const car = { ...createFreeDrive(), x: -21.2, z: first.z, bikes }
    stepFreeDrive(car, 3, -1)
    const front = first.x - first.length / 2
    const gap = front - car.x - (bikes ? 3.107 : 2.322)
    assert.ok(car.reverse && car.speed === 0)
    assert.ok(gap >= 0 && gap < 0.04)
    stepFreeDrive(car, 0.5, 1)
    assert.ok(!car.reverse && car.speed > 0)
  }
})

test('an angled approach stops at the front corner without tunneling through the side', () => {
  for (const hz of [8, 30, 60, 144]) {
    const yaw = -Math.PI / 3
    const car = {
      ...createFreeDrive(),
      yaw,
      speed: 19,
      x: first.x + 4,
      z: first.z + 4 * Math.sqrt(3),
    }
    for (let i = 0; i < hz; i++) stepFreeDrive(car, 1 / hz, 1)
    assert.equal(car.impact.id, 0)
    assert.equal(car.speed, 0)
    const corner = car.z + 2.322 * Math.sin(yaw) - 0.935 * Math.cos(yaw)
    const gap = corner - first.z - first.width / 2
    assert.ok(gap >= 0 && gap < 0.055, String(gap))
  }
})

test('the automatic parking stop cannot push the car through a parked bumper', () => {
  const car = { ...createFreeDrive(), x: rear + 3.2, z: first.z, speed: 8 }
  const park = beginFreePark(car)
  stepFreeDrive(car, 2)
  assert.ok(park.stopped && park.rest > 1)
  assert.equal(car.speed, 0)
  assert.ok(car.x - 2.322 >= rear)
  assert.equal(car.impact.kind, 'car')
})

test('a two-lock reverse maneuver fits in the first marked parallel space', () => {
  // Stage beside the front parked vehicle. Turn towards the curb, then
  // countersteer while braking, using the same digital inputs as the viewer.
  const car = { ...createFreeDrive(), x: parkedCars[1].x - 0.2, z: first.z + 2.8 }
  stepFreeDrive(car, 0.4, 0, 1)
  stepFreeDrive(car, 1.5, -1, 1)
  stepFreeDrive(car, 0.35, -1, -1)
  for (let i = 0; i < 120 && car.speed < 0; i++) stepFreeDrive(car, 1 / 120, 1, -1)
  assert.equal(car.speed, 0)
  assert.equal(car.impact, null)
  assert.ok(Math.abs(car.yaw) < 0.05)
  assert.ok(Math.abs(car.z - first.z) < 0.22)
  assert.ok(car.x + 2.322 < first.x - first.length / 2)
  assert.ok(car.x - 2.322 > parkedCars[1].x + parkedCars[1].length / 2)
})
