import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { addHeadlamps, headlampMotion } from './headlamps.js'
import { batchParts, makeKit } from './parts.js'
import { makeExploded } from './exploded.js'

test('both lamps separate into mirrored, individually selectable optical and electrical assemblies', () => {
  const kit = makeKit()
  kit.front = (h, z) => -2.16 + 0.16 * (z / 0.82) ** 3.6
  kit.side = () => 0.91
  addHeadlamps(kit)
  const names = new Set()
  for (const mesh of kit.body.children) {
    const id = mesh.userData.assembly
    const { offset, name } = headlampMotion(id, 1)
    names.add(name)
    const [x, y, z] = offset
    assert.deepEqual(headlampMotion(id, -1).offset, [x, y, -z])
  }
  assert.equal(names.size, 16)
  assert.equal(headlampMotion('nose', 1), null)
  batchParts(kit.body)
  const view = makeExploded(kit.body.children, new Group())
  const camera = new PerspectiveCamera(18, 1.6)
  for (const side of [-1, 1]) {
    const mode = side > 0 ? 'lampLeft' : 'lampRight'
    for (const amount of [1, 0.43, 0]) {
      view.frame(camera, side * 1.27, 0.54, 1, { mode, amount })
      camera.updateMatrixWorld()
      const visible = view.root.children.filter((m) => m.visible)
      const parts = new Set()
      for (const mesh of visible) {
        assert.equal(mesh.name, mode)
        for (const part of mesh.userData.ranges) {
          assert.equal(Math.sign(part.bounds.min.z), side)
          const p = part.bounds.getCenter(new Vector3())
          p.addScaledVector(new Vector3(...part.offset), amount).project(camera)
          assert.ok(p.toArray().every((value) => Math.abs(value) <= 1))
          parts.add(part.name)
        }
      }
      assert.deepEqual(parts, names)
      const optic = visible.find((m) => m.material.name === 'pearl-projector')
      assert.equal(optic.material.userData.pupils.length, 2)
      assert.ok(visible.find((m) => m.material.name === 'pearl-lens-cover').material.transparent)
      const index = optic.userData.ranges[0].first
      const original = new Vector3().fromBufferAttribute(optic.geometry.attributes.position, index)
      const delta = optic.getVertexPosition(index, new Vector3()).sub(original)
      const motion = new Vector3(...headlampMotion('lampOptic', side).offset)
      assert.ok(delta.distanceTo(motion.multiplyScalar(amount)) < 1e-6)
    }
  }
})
