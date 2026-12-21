import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Ray, Vector3 } from 'three'
import { addTripCargo } from './tripCargo.js'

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
      assert.ok(cat.min.x > -0.25 && cat.max.x < 0.25)
      assert.ok(cat.min.y >= -0.002 && cat.max.y < 0.273)
      assert.ok(cat.min.z > -0.203 && cat.max.z < 0.203)
      const ray = new Ray(target.center.clone().add(new Vector3(1, 0, 0)), new Vector3(-1, 0, 0))
      assert.equal(cargo.pick(ray), i)
    }
  }
  assert.equal(cargo.pick(new Ray(new Vector3(3, 1, 1), new Vector3(-1, 0, 0))), -1)
})
