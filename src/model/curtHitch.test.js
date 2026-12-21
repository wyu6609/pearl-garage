import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { makeKit, batchParts } from './parts.js'
import { addCurtHitch, hitchMotion } from './curtHitch.js'

function hit(objects, origin, direction) {
  const ray = new Raycaster(new Vector3(...origin), new Vector3(...direction))
  return ray.intersectObjects(objects, false).length > 0
}

test('the CURT opening and Yakima cross pin remain clear after batching', () => {
  const kit = makeKit()
  addCurtHitch(kit)
  const { children } = batchParts(kit.body)
  assert.ok(children.length < 9)
  for (const mesh of children) {
    for (const piece of mesh.geometry.userData.pieces) {
      assert.equal(hitchMotion(piece.assembly, 1).section, 'hitch')
    }
  }
  for (const s of [-1, 1]) {
    for (const d of [0, 0.0253, 0.0255]) {
      assert.equal(hit(children, [2.32, 0.232, s * d], [-1, 0, 0]), d > 0.0254)
      assert.equal(hit(children, [2.32, 0.232 + s * d, 0], [-1, 0, 0]), d > 0.0254)
    }
    for (const d of [0, 0.0079, 0.009]) {
      assert.equal(hit(children, [2.173, 0.232 + s * d, 0.1], [0, 0, -1]), d > 0.00825)
    }
  }
})

test('the four mounting bores align with the rails and release their washers and screws outboard', () => {
  const kit = makeKit()
  addCurtHitch(kit)
  const meshes = (id) => kit.body.children.filter((m) => m.userData.assembly === id)
  assert.equal(meshes('curtWasher').length, 4)
  for (const x of [1.753, 2.048]) {
    assert.ok(!hit(meshes('curtBracket'), [x, 0.485, 0.7], [0, 0, -1]))
    assert.ok(hit(meshes('curtBracket'), [x + 0.01, 0.485, 0.7], [0, 0, -1]))
    for (const s of [-1, 1]) {
      assert.ok(hit(meshes('curtBolt'), [x, 0.485, 0], [0, 0, s]))
      const offset = (id) => hitchMotion(id, s).offset[2] * s
      assert.ok(offset('curtBracket') < offset('curtWasher'))
      assert.ok(offset('curtWasher') < offset('curtBolt'))
    }
  }
  assert.equal(hitchMotion('outlet', -1), null)
})
