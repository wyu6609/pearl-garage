import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Group } from 'three'
import { guardLift, makeGuardLift } from './guardLift.js'
import { sportLift } from './sportPackage.js'
import { trailLift } from './trailWheels.js'

test('four guard fitting platforms keep the tires supported throughout lift and removal', () => {
  const lift = makeGuardLift()
  const body = new Group()
  body.add(lift.root)
  lift.update(1, sportLift)
  assert.equal(lift.root.children.length, 0)
  assert.equal(guardLift(0.08), 0.55)
  assert.equal(guardLift(0.91), 0.55)
  for (const ride of [0, sportLift, trailLift]) {
    for (const p of [0, 0.01, 0.04, 0.08, 0.91, 0.965, 1, 0.965, 0.91, 0.08, 0.04, 0.01, 0]) {
      lift.update(p, ride)
      assert.equal(lift.root.visible, p > 0 && p < 1)
      if (!lift.root.visible) continue
      const height = guardLift(p)
      body.position.y = height + ride
      body.updateMatrixWorld(true)
      assert.equal(lift.root.children.length, 4)
      for (const corner of lift.root.children) {
        const bounds = new Box3().setFromObject(corner, true)
        assert.ok(Math.abs(bounds.min.y) < 1e-6)
        assert.ok(Math.abs(bounds.max.y - height) < 1e-6)
        assert.equal(Math.abs(corner.position.x), 1.345)
      }
    }
  }
  const shared = new Set()
  lift.update(0.5, 0, true)
  assert.deepEqual(lift.root.children.slice(4).map(m => [m.position.x, m.position.z]),
    [[5.12, -0.884], [5.12, 0.884]])
  lift.root.traverse(m => {
    if (m.isMesh) shared.add(m.geometry).add(m.material)
  })
  assert.equal(shared.size, 8)
  lift.update(0.5, 0, false)
  assert.equal(lift.root.children.length, 4)
  for (const item of shared) item.addEventListener('dispose', () => shared.delete(item))
  lift.dispose()
  assert.equal(shared.size, 0)
  assert.equal(body.children.length, 0)
})
