import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Ray, Vector3 } from 'three'
import { addTripCargo } from './tripCargo.js'
import { makeKennels } from './kennels.js'

test('two compact carriers fit across each tier with clearance on both sides', () => {
  const { root, beds } = makeKennels()
  const shells = root.getObjectByName('Carrier shells')
  shells.geometry.computeBoundingBox()
  const size = shells.geometry.boundingBox.getSize(new Vector3())
  assert.equal(shells.count, 4)
  assert.ok(size.x < 0.52 && size.y <= 0.301 && size.z < 0.36)
  const pair = new Box3().setFromObject(shells)
  assert.ok(pair.min.z > -0.37 && pair.max.z < 0.37)
  assert.ok(Math.abs(pair.min.y - 0.75) < 0.001)
  for (const i of [0, 2]) {
    const left = beds[i].position
    const right = beds[i + 1].position
    assert.ok(left.z - right.z > size.z + 0.015)
    assert.equal(left.y, right.y)
  }
  // Top carriers step forward below the glass, with their feet on the lids.
  const upper = beds[0].position
  const lower = beds[2].position
  assert.ok(upper.x < lower.x)
  assert.ok(Math.abs(upper.y - lower.y - size.y) < 0.01)
})

test('four individual cats stay clear of their carrier walls and each gate can be selected', () => {
  const car = new Group()
  const cargo = addTripCargo(car)
  for (const panic of [0, 1]) {
    for (let i = 0; i < 4; i++) {
      const bed = car.getObjectByName('Carrier bed ' + (i + 1))
      assert.equal(bed.children.length, 1)
      assert.equal(bed.children[0].name, 'Travel cat ' + (i + 1))
      const target = cargo.update({
        time: 2.63 * i,
        mouths: Array(4).fill(panic),
        panic,
        index: i,
        focus: 1,
      })
      car.updateMatrixWorld(true)
      const cat = new Box3().setFromObject(bed, true).translate(bed.position.clone().negate())
      // The tray tapers toward the mat. Check against the narrow interior,
      // leaving the extended paws behind the curved wire door.
      assert.ok(cat.min.x > -0.222 && cat.max.x < 0.222)
      assert.ok(cat.min.y >= -0.002 && cat.max.y < 0.25)
      assert.ok(cat.min.z > -0.129 && cat.max.z < 0.129)
      const ray = new Ray(target.center.clone().add(new Vector3(1, 0, 0)), new Vector3(-1, 0, 0))
      assert.equal(cargo.pick(ray), i)
    }
  }
  // Neither the gap down the middle nor the newly exposed cargo floor
  // should select one of the former, wider gates.
  for (const y of [0.9, 1.2]) {
    for (const z of [-0.4, 0, 0.4]) {
      assert.equal(cargo.pick(new Ray(new Vector3(3, y, z), new Vector3(-1, 0, 0))), -1)
    }
  }
})
