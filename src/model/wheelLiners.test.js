import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { steeringAngle } from '../vehicleDynamics.js'
import { makeKit, batchParts } from './parts.js'
import { addWheelLiners } from './wheelLiners.js'
import { chassisMotion } from './chassis.js'

const kit = makeKit()
addWheelLiners(kit)
const liners = batchParts(kit.body).children
const sides = [-1, 1]
const axles = [-1.345, 1.345]

test('front and rear wheelhouses occlude the view through the arches, with a relief for each axle', () => {
  for (const side of sides)
    for (const x of axles) {
      const ray = new Raycaster(new Vector3(), new Vector3(0, 0, -side), 0, 1)
      function covered(dx, y) {
        ray.ray.origin.set(x + dx, y, side)
        return ray.intersectObjects(liners).length > 0
      }
      for (const sign of sides)
        for (const [dx, y] of [
          [0.407, 0.315],
          [0.395, 0.48],
          [0.312, 0.62],
          [0.216, 0.739],
          [0.11, 0.804],
          [0, 0.786],
        ]) {
          assert.ok(covered(dx * sign, y), [x, side, sign, dx, y].join(','))
        }
      assert.ok(!covered(0, 0.364))
    }
})

test('each piece stays under the fender, clearing the tire at straight ahead and full steering lock', () => {
  for (const mesh of liners) {
    const positions = mesh.geometry.attributes.position
    let start = 0
    for (const { end, assembly } of mesh.geometry.userData.pieces) {
      assert.equal(assembly, 'wheelLiner')
      const p = new Vector3(),
        center = new Vector3()
      for (let i = start; i < end; i++) {
        p.fromBufferAttribute(positions, i)
        center.add(p)
        const x = Math.sign(p.x) * 1.345,
          side = Math.sign(p.z)
        assert.ok(Math.abs(p.z) < 0.8 && p.y >= 0.238 && p.y < 0.846)
        const steer = x < 0 ? steeringAngle(0, -1) : 0
        for (const sign of [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]) {
          const a = steer * sign
          const turn = Math.atan2(Math.sin(a), Math.cos(a) - ((side * 0.805) / 2.69) * Math.sin(a))
          const dx = p.x - x,
            dz = p.z - side * 0.805
          const u = dx * Math.cos(turn) - dz * Math.sin(turn)
          const w = dx * Math.sin(turn) + dz * Math.cos(turn)
          assert.ok(
            Math.abs(w) > 0.114 || Math.hypot(u, p.y - 0.364) > 0.365,
            [p.x, p.y, p.z, a].join(','),
          )
        }
      }
      center.divideScalar(end - start)
      assert.notEqual(chassisMotion('chassisLiner', Math.sign(center.z), center).offset[0], 0)
      start = end
    }
    assert.equal(start, positions.count)
  }
})
