import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { brakeMotion, makeWheels } from '../pearlWheels.js'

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

test('SE brake discs fit the rim seats, with real openings on the five-stud circle', () => {
  const wheels = makeWheels()
  wheels.updateMatrixWorld(true)
  for (const hub of wheels.children) {
    const front = hub.position.x < 0
    const side = Math.sign(hub.position.z)
    const rotor = hub.getObjectByName('Brake rotor')
    rotor.geometry.computeBoundingBox()
    const size = rotor.geometry.boundingBox.getSize(new Vector3())
    assert.ok(Math.abs(size.x - (front ? 0.305 : 0.281)) < 1e-6)
    assert.ok(Math.abs(size.z - (front ? 0.0496 : 0.0443)) < 1e-6)
    const ray = new Raycaster()
    const bore = (r, a) => {
      const start = hub.position
        .clone()
        .add(new Vector3(r * Math.sin(a), r * Math.cos(a), side * 0.1))
      ray.set(start, new Vector3(0, 0, -side))
      return ray.intersectObject(rotor, false)
    }
    assert.equal(bore(0, 0).length, 0)
    for (let i = 0; i < 5; i++) {
      const a = (2 * Math.PI * i) / 5
      assert.equal(bore(0.05715, a + Math.PI / 5).length, 0)
      assert.ok(Math.abs(bore(0.05715, a)[0].distance - 0.07) < 1e-6)
    }
  }
})

test('stationary brake details share a draw and separate into distinct service parts', () => {
  const wheels = makeWheels()
  assert.equal(brakeMotion('Black alloy', 1, true), null)
  const discs = wheels.children.map((hub) => hub.getObjectByName('Brake rotor'))
  assert.equal(discs[0].geometry, discs[1].geometry)
  assert.equal(discs[2].geometry, discs[3].geometry)
  assert.notEqual(discs[0].geometry, discs[2].geometry)
  for (const hub of wheels.children) {
    const front = hub.position.x < 0,
      side = Math.sign(hub.position.z)
    const caliper = hub.getObjectByName('Caliper')
    const pieces = caliper.geometry.userData.pieces
    const motion = (name) => brakeMotion(name, side, front).offset
    assert.equal(pieces.at(-1).end, caliper.geometry.attributes.position.count)
    assert.equal(
      pieces.some((p) => p.assembly === 'Parking brake actuator'),
      !front,
    )
    assert.ok(pieces.every((p) => p.end % 3 === 0 && motion(p.assembly).every(Number.isFinite)))
    const disc = motion('Brake rotor')[2] * side
    assert.ok(motion('Inboard brake pad')[2] * side < disc)
    assert.ok(motion('Outboard brake pad')[2] * side > disc)
    assert.ok(motion('Caliper')[0] * hub.position.x > 0)
  }
})
