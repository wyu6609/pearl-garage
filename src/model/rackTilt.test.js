import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Vector3 } from 'three'
import { panels } from '../inspection.js'
import { rackDuration } from '../rack.js'
import { makeBikeRack } from './bikeRack.js'

test('the loaded mast rocks on its lower pin without moving the hitch or releasing either bike', () => {
  const body = new Group()
  const pose = makeBikeRack(body)
  const [rack, ...bikes] = body.children
  const tongue = rack.getObjectByName('Fixed hitch tongue')
  const mast = rack.getObjectByName('Tilting mast')
  const arms = rack.getObjectByName('Folding support arms')
  const straps = arms.children.filter((part) => part.isGroup)
  const pin = new Vector3(2.54, 0.292, 0)
  const axle = new Vector3(0, 0, 1)
  assert.equal(bikes.length, 2)
  pose(rackDuration)
  body.updateMatrixWorld(true)
  const fixed = tongue.matrixWorld.clone()
  for (const fraction of [0, 0.25, 0.5, 0.75, 1, 0.5, 0]) {
    pose(rackDuration, fraction)
    body.updateMatrixWorld(true)
    assert.ok(tongue.matrixWorld.equals(fixed))
    assert.ok(mast.getWorldPosition(new Vector3()).distanceTo(pin) < 1e-6)
    const angle = (-48 * Math.PI * fraction) / 180
    const expected = new Vector3(0, 1.281 - pin.y, 0).applyAxisAngle(axle, angle).add(pin)
    assert.ok(arms.getWorldPosition(new Vector3()).distanceTo(expected) < 1e-6)
    for (const [i, bike] of bikes.entries()) {
      const strap = straps[i]
      assert.ok(bike.visible && strap.visible && strap.scale.y === 1)
      const saddle = strap.localToWorld(new Vector3(0, 0.019, i ? 0.041 : -0.041))
      assert.ok(bike.getWorldPosition(new Vector3()).distanceTo(saddle) < 1e-6)
      const up = new Vector3(0, 1, 0).transformDirection(bike.matrixWorld)
      assert.ok(up.distanceTo(new Vector3(0, 1, 0).applyAxisAngle(axle, angle)) < 1e-6)
      assert.ok(new Box3().setFromObject(bike, true).min.y > 0.12)
    }
  }
})

test('the tilted rack and bikes clear the full liftgate sweep', () => {
  const body = new Group()
  const pose = makeBikeRack(body)
  pose(rackDuration, 1)
  body.updateMatrixWorld(true)
  const hinge = new Vector3(...panels.hatch.pivot)
  const mast = body.getObjectByName('Tilting mast')
  const normal = new Vector3(1, 0, 0).transformDirection(mast.matrixWorld)
  // The outermost liftgate vertex is 0.97833 m from its transverse axis.
  // One separating plane covers the whole swing, including between frames.
  const point = new Vector3()
  let nearest = Infinity
  body.traverseVisible((mesh) => {
    if (!mesh.isMesh) return
    const vertices = mesh.geometry.attributes.position
    for (let i = 0; i < vertices.count; i++) {
      point.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld)
      nearest = Math.min(nearest, point.sub(hinge).dot(normal))
    }
  })
  assert.ok(Number.isFinite(nearest) && nearest > 0.98)
})
