import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, PerspectiveCamera, Vector3 } from 'three'
import { addRearLamps, smokedOptics } from './rearLamps.js'
import { makeKit, batchParts } from './parts.js'
import { makeExploded } from './exploded.js'

function lamps() {
  const kit = makeKit()
  kit.side = () => 0.87
  kit.rear = (y, z) => 2.23 - 0.08 * Math.abs(z / 0.87) ** 3
  const optics = smokedOptics(kit.m)
  addRearLamps(kit, optics)
  return { kit, optics }
}

test('only the inner lamps and reversing lenses rise with the liftgate', () => {
  const { kit, optics } = lamps()
  for (const mesh of kit.body.children) {
    const { panel, assembly } = mesh.userData
    assert.equal(assembly, panel === 'hatch' ? 'liftgateLamp' : 'quarterLamp')
    if (mesh.material === optics.reverse) assert.equal(panel, 'hatch')
    if (mesh.material.userData.turnSide) assert.equal(panel, undefined)
  }
  assert.ok(optics.guide.userData.brakeIntensity > optics.guide.userData.runningIntensity)
  assert.equal(optics.reverse.userData.emitters.length, 8)
  for (const side of [-1, 1]) assert.equal(kit.m.turn[side].userData.emitters.length, 1)
  batchParts(kit.body)
  const gate = kit.body.getObjectByName('hatch')
  const lens = gate.getObjectByProperty('isMesh', true)
  const body = kit.body.children.find((m) => m.isMesh)
  const before = (m) => new Box3().setFromObject(m, true)
  const fixed = before(body),
    moving = before(lens)
  gate.rotation.z = -1.1
  gate.updateMatrixWorld(true)
  assert.ok(fixed.equals(before(body)))
  assert.ok(!moving.equals(before(lens)))
})

test('each rear light has two rigid, selectable assemblies at every level of separation', () => {
  const { kit } = lamps()
  const view = makeExploded(batchParts(kit.body).children, new Group())
  const camera = new PerspectiveCamera(18, 1.55)
  const point = new Vector3()
  for (const side of [-1, 1]) {
    const section = side === 1 ? 'rearLampLeft' : 'rearLampRight'
    for (const amount of [0, 0.35, 1, 0]) {
      view.frame(camera, side * 2.51, 0.24, 1, { mode: section, amount })
      view.root.updateMatrixWorld(true)
      camera.updateMatrixWorld()
      const offsets = new Map()
      const sizes = new Map()
      for (const mesh of view.root.children.filter((m) => m.visible)) {
        assert.equal(mesh.name, section)
        for (const piece of mesh.userData.ranges) {
          const { bounds, first, end, name, offset } = piece
          assert.equal(Math.sign(bounds.min.z), side)
          if (!offsets.has(name)) offsets.set(name, offset)
          assert.deepEqual(offset, offsets.get(name))
          sizes.set(name, (sizes.get(name) || 0) + end - first)
          const travel = new Vector3(...offset).multiplyScalar(amount)
          const position = mesh.geometry.attributes.position
          for (let i = first; i < end; i++) {
            const start = new Vector3().fromBufferAttribute(position, i)
            assert.ok(mesh.getVertexPosition(i, point).sub(start).distanceTo(travel) < 1e-6)
          }
        }
      }
      assert.equal(offsets.size, 2)
      assert.equal(new Set([...offsets.values()].map((offset) => offset.join('/'))).size, 2)
      const picked = new Set()
      for (const x of [-0.64, -0.43, -0.2, 0.2, 0.43, 0.64]) {
        const name = view.pick(camera, x, 0)
        if (!name) continue
        picked.add(name)
        const highlight = view.root.children.find((m) => m.visible && !m.userData.ranges)
        assert.equal(highlight.geometry.attributes.position.count, sizes.get(name))
      }
      assert.equal(picked.size, 2)
    }
  }
})

test('liftgate inspection carries both inner lamps and leaves both quarter lamps behind', () => {
  const { kit } = lamps()
  const view = makeExploded(batchParts(kit.body).children, new Group())
  const camera = new PerspectiveCamera(18, 1.55)
  for (const amount of [0, 0.5, 1]) {
    view.frame(camera, 2.18, 0.27, 1, { mode: 'liftgate', amount })
    const names = view.root.children
      .filter((m) => m.visible && m.name.startsWith('rearLamp'))
      .flatMap((m) => m.userData.ranges.map((p) => p.name))
    assert.deepEqual(
      new Set(names),
      new Set(['Left liftgate lamp · Reverse', 'Right liftgate lamp · Reverse']),
    )
  }
})
