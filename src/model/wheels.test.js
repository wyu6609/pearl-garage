import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { makeWheels } from '../pearlWheels.js'

test('Four SE rims share their castings and roll with silver Toyota caps and fixed calipers', () => {
  const wheels = makeWheels()
  wheels.updateMatrixWorld(true)
  const hubs = wheels.children.map((hub) => {
    const alloy = hub.getObjectByName('Black alloy')
    const cap = hub.getObjectByName('Toyota center cap and bezel')
    const brake = hub.getObjectByName('Caliper')
    assert.ok(alloy?.isMesh && cap?.isMesh && brake?.isMesh)
    assert.equal(cap.parent, alloy.parent)
    assert.ok(cap.material.color.r > 0.5 && cap.material.metalness > 0)
    return { hub, alloy, cap, brake, fixed: brake.matrixWorld.clone() }
  })
  assert.equal(hubs.length, 4)
  assert.equal(hubs.filter(({ hub }) => hub.position.z < 0).length, 2)
  const bezel = hubs[0].cap.geometry
  bezel.computeBoundingBox()
  const size = bezel.boundingBox.getSize(new Vector3())
  assert.ok(Math.abs(size.x - 0.058) < 1e-5 && Math.abs(size.y - 0.058) < 1e-5)
  assert.ok(bezel.boundingBox.max.z > 0.096)

  // A quarter turn moves the top of each wheel forward (-X) on both mirrored axles.
  wheels.userData.roll((Math.PI / 2) * 0.364)
  wheels.updateMatrixWorld(true)
  for (const { hub, alloy, cap, brake, fixed } of hubs) {
    assert.equal(alloy.geometry, hubs[0].alloy.geometry)
    assert.equal(cap.geometry, bezel)
    const side = Math.sign(hub.position.z)
    assert.ok(Math.abs(cap.parent.rotation.z - (side * Math.PI) / 2) < 1e-6)
    assert.ok(new Vector3(0, 1, 0).transformDirection(cap.matrixWorld).x < -0.999)
    assert.ok(brake.matrixWorld.equals(fixed))
  }
})

test('front tires track concentric turns, then straighten after free driving', () => {
  const wheels = makeWheels()
  const initial = wheels.children.map((h) => h.rotation.y)
  for (const angle of [0.46, -0.39, 0]) {
    wheels.userData.roll(2, angle)
    for (const [i, hub] of wheels.children.entries()) {
      const steer = hub.rotation.y - initial[i]
      if (hub.position.x > 0 || !angle) assert.equal(steer, 0)
      else {
        const center = 2.69 / Math.tan(steer) + hub.position.z
        assert.ok(Math.abs(center - 2.69 / Math.tan(angle)) < 1e-6)
      }
    }
  }
})
