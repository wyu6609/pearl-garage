import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { makeExploded } from './exploded.js'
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

test('a single rigid, selectable CURT weldment stays installed independently of the bikes', () => {
  const kit = makeKit()
  addCurtHitch(kit)
  const weld = hitchMotion('curtBeam', 1)
  const hardware = new Set(['curtBolt', 'curtWasher'])
  let vertices = 0
  for (const mesh of kit.body.children) {
    const id = mesh.userData.assembly
    if (hardware.has(id)) continue
    for (const side of [-1, 1]) assert.deepEqual(hitchMotion(id, side), weld)
    vertices += mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count
  }
  const view = makeExploded(batchParts(kit.body).children, new Group())
  const camera = new PerspectiveCamera(18, 1.6)
  const v = new Vector3()
  for (const bikes of [true, false]) {
    for (const amount of [0, 0.24, 0.55, 1, 0]) {
      view.frame(camera, -2.5, 0.25, 1, { mode: 'hitch', amount }, bikes, false)
      view.root.updateMatrixWorld(true)
      camera.updateMatrixWorld()
      let count = 0
      for (const mesh of view.root.children) {
        if (!mesh.visible || !mesh.userData.ranges) continue
        assert.equal(mesh.name, 'hitch')
        for (const p of mesh.userData.ranges) {
          // The bolts and washers remain coaxial with their mounting holes.
          assert.deepEqual(p.offset.slice(0, 2), weld.offset.slice(0, 2))
          if (p.name !== weld.name) {
            assert.match(p.name, /Frame bolt|Conical toothed washer/)
            continue
          }
          assert.deepEqual(p.offset, weld.offset)
          count += p.end - p.first
        }
      }
      assert.equal(count, vertices)
      // Pick the back face of the beam and verify that even the loops,
      // side plates and orange lettering belong to the same highlight.
      v.fromArray(weld.offset).multiplyScalar(amount).add(new Vector3(2.11075, 0.2955, 0.175))
      v.project(camera)
      assert.equal(view.pick(camera, v.x, v.y), weld.name)
      const highlight = view.root.children.find((mesh) => !mesh.userData.ranges)
      assert.equal(highlight.geometry.attributes.position.count, vertices)
    }
  }
})
