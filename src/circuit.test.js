import assert from 'node:assert/strict'
import test from 'node:test'
import { CatmullRomCurve3, Vector3 } from 'three'
import { circuitPath, gates, lot, lotCars } from './circuit.js'
import { createFreeDrive } from './freeDrive.js'
import { moveOnCourse } from './practiceCourse.js'

// Sweep Pearl and the loaded rack down the actual guides, allowing for the
// minimum 4.75 m turning radius in freeDrive.js. Check both sides of the seam.
function follow(points, loop) {
  const curve = new CatmullRomCurve3(
    points.map(([x, z]) => new Vector3(x, 0, z)),
    loop,
  )
  curve.arcLengthDivisions = 1400
  const car = { ...createFreeDrive(), x: points[0][0], z: points[0][1], bikes: true }
  const heading = (t) => {
    const tangent = curve.getTangentAt(t)
    return Math.atan2(tangent.z, -tangent.x)
  }
  car.yaw = heading(0)
  const steps = Math.ceil(curve.getLength() / 0.16)
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const { x, z } = curve.getPointAt(t)
    const delta = heading(t) - car.yaw
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
    const length = Math.hypot(x - car.x, z - car.z)
    assert.ok(Math.abs(turn) <= length / 4.75, 'Unreachable bend at ' + x + ', ' + z)
    moveOnCourse(car, x - car.x, z - car.z, turn, length, length / 4)
    assert.equal(car.impact, null)
  }
}

test('the circuit starts on the grid and completes a full lap without contact', () => {
  assert.deepEqual(circuitPath[0], [0, 0])
  assert.deepEqual(circuitPath[1][1], 0)
  follow(circuitPath, true)
})

test('the precision lane clears every pair of cones even with bikes fitted', () => {
  follow(gates, false)
})

test('both perpendicular rows have open bays and a clear approach aisle', () => {
  for (const side of [-1, 1]) {
    const row = lotCars.filter((car) => Math.sign(car.z - lot.z) === side)
    assert.ok(row.length > 1 && row.length < lot.bays)
    for (const car of row) {
      assert.equal(Math.abs(car.yaw), Math.PI / 2)
      assert.ok(Math.abs(car.z - lot.z) - car.length / 2 > lot.aisle / 2)
    }
  }
  const span = (lot.bays * lot.pitch) / 2
  follow(
    [
      [lot.x + span, lot.z],
      [lot.x - span, lot.z],
    ],
    false,
  )
})
