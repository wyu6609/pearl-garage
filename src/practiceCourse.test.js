import assert from 'node:assert/strict'
import test from 'node:test'
import { beginFreePark, createFreeDrive, stepFreeDrive } from './freeDrive.js'
import { circuitBarriers, circuitCones, lotCars } from './circuit.js'
import { cones, parkedCars, moveOnCourse } from './practiceCourse.js'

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
  const car = { ...createFreeDrive(), x: parkedCars[1].x + 0.4, z: first.z + 2.8 }
  stepFreeDrive(car, 0.4, 0, 1)
  stepFreeDrive(car, 1.53, -1, 1)
  stepFreeDrive(car, 0.47, -1, -1)
  for (let i = 0; i < 120 && car.speed < 0; i++) stepFreeDrive(car, 1 / 120, 1, -1)
  assert.equal(car.speed, 0)
  assert.equal(car.impact, null)
  assert.ok(Math.abs(car.yaw) < 0.05)
  assert.ok(Math.abs(car.z - first.z) < 0.22)
  assert.ok(car.x + 2.322 < first.x - first.length / 2)
  assert.ok(car.x - 2.322 > parkedCars[1].x + parkedCars[1].length / 2)
})

test('new gate cones retain their IDs and do not mark the car as damaged', () => {
  assert.equal(parkedCars.length, 4)
  const target = circuitCones[0]
  const car = { ...createFreeDrive(), x: target.x + 3, z: target.z, speed: 9 }
  stepFreeDrive(car, 0.15, 1)
  assert.equal(car.impact.id, cones.indexOf(target))
  assert.equal(car.impact.kind, 'cone')
  assert.equal(car.hits.length, 0)
})

test('perpendicular bays stop both bumpers and re-arm after leaving the obstacle', () => {
  const target = lotCars[0]
  for (const direction of [-1, 1]) {
    const car = {
      ...createFreeDrive(),
      x: target.x,
      z: target.z - 7,
      yaw: (direction * Math.PI) / 2,
      speed: direction > 0 ? 18 : -5,
    }
    stepFreeDrive(car, 1, direction)
    assert.equal(car.speed, 0)
    assert.equal(car.impact.id, parkedCars.length)
    assert.equal(car.impact.barrier, false)
    assert.equal(car.hits.length, 1)
    const hit = car.hits[0]
    assert.equal(hit.localX, -direction * 2.34)
    assert.ok(Math.abs(hit.localZ) < 1e-6)
    assert.equal(hit.normalZ, -1)
    assert.equal(hit.side, false)
    assert.ok(Math.abs(target.z - target.length / 2 - (car.z + 2.34)) < 0.001)
    stepFreeDrive(car, 1, -direction)
    assert.ok(car.z < hit.z - 0.5)
    assert.equal(car.contact, -1)
  }
})

test('the swept body cannot tunnel through a thin, angled wall on a long update', () => {
  const wall = circuitBarriers[6]
  const nx = Math.sin(wall.yaw),
    nz = Math.cos(wall.yaw)
  const car = {
    ...createFreeDrive(),
    x: wall.x + nx * 7,
    z: wall.z + nz * 7,
    yaw: wall.yaw - Math.PI / 2,
    speed: 18,
  }
  assert.ok(moveOnCourse(car, -nx * 18, -nz * 18, 0, 18, 1))
  const [hit] = car.hits
  assert.equal(car.impact.barrier, true)
  assert.equal(car.impact.kind, 'car')
  assert.ok(Math.abs(hit.speed - 18) < 1e-6)
  assert.ok(Math.abs(hit.normalX - nx) < 1e-6 && Math.abs(hit.normalZ - nz) < 1e-6)
  const clearance = (hit.x - wall.x) * nx + (hit.z - wall.z) * nz - wall.width / 2 - 2.34
  assert.ok(clearance >= 0 && clearance < 0.001)
})

test('a glancing blow slides across linked barrier joints without snagging or repeated dents', () => {
  const wall = circuitBarriers[2]
  for (const hz of [8, 30, 144]) {
    const yaw = 1.2
    const car = { ...createFreeDrive(), x: wall.x + 2.85, z: wall.z - 5, yaw, speed: 18 }
    for (let i = 0; i < hz / 2; i++) {
      stepFreeDrive(car, 1 / hz, 1)
      const corner = car.x - 2.34 * Math.cos(car.yaw) - 0.955 * Math.sin(car.yaw)
      assert.ok(corner >= wall.x + wall.width / 2)
    }
    assert.equal(car.hits.length, 1)
    const hit = car.hits[0]
    assert.ok(hit.side && hit.speed > 5 && hit.speed < 7)
    assert.ok(hit.localZ < 0 && hit.tangentialSpeed > 16)
    assert.ok(car.z > hit.z + 3 && car.speed > 8 && car.speed < 12)
    assert.ok(Math.abs(car.pitch) < 0.05)
  }
})
