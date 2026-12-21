import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { makeImpactChips } from './impactChips.js'

const hit = { x: -12, z: 4, yaw: Math.PI / 2, localX: -2.27, localZ: 0.66, time: 0, speed: 19 }
const car = { x: -12, z: 4, hits: [hit], courseTime: 0 }

test('Chips stay at the impact point as the car moves, settle on the ground and fade', () => {
  const { root, update, dispose } = makeImpactChips()
  const [chips, sparks] = root.children
  update(car)
  assert.ok(chips.count > 0 && sparks.count > 0)
  const p = new T.Vector3(),
    m = new T.Matrix4()
  for (let i = 0; i < chips.count; i++) {
    chips.getMatrixAt(i, m)
    p.setFromMatrixPosition(m).add(root.position)
    assert.ok(Math.abs(p.x - 0.66) < 0.1 && Math.abs(p.z - 2.27) < 0.01)
  }
  // Check the entire rotating solid, not just the centre, through the bounce.
  for (let i = 0; i <= 60; i++) {
    update({ ...car, courseTime: i / 50 })
    for (let j = 0; j < chips.count; j++) {
      chips.getMatrixAt(j, m)
      const { position } = chips.geometry.attributes
      for (let k = 0; k < position.count; k++) {
        p.fromBufferAttribute(position, k).applyMatrix4(m)
        assert.ok(p.y >= 0)
        if (i === 60) assert.ok(p.y < 0.007)
      }
    }
  }
  assert.equal(sparks.count, 0)
  const settled = chips.instanceMatrix.array.slice()
  update({ ...car, x: -11, z: 6, courseTime: 1.75 })
  assert.deepEqual(root.position.toArray(), [11, 0, -6])
  assert.deepEqual(chips.instanceMatrix.array, settled)
  assert.ok(chips.geometry.attributes.color.getW(0) < 1)
  update({ ...car, courseTime: 2 })
  assert.equal(root.visible, false)
  dispose()
})

test('Effects are bounded, respect parking and reduced motion, and ignore taps and cones', () => {
  const { root, update, dispose } = makeImpactChips()
  const crowd = { ...car, hits: Array(32).fill({ ...hit, normalX: 0, normalZ: -1 }) }
  update({ ...crowd, parking: { blend: 0.5 } })
  assert.ok(root.visible)
  let count = 0
  for (const mesh of root.children) {
    assert.equal(mesh.layers.mask, 2)
    assert.equal(mesh.count, mesh.instanceMatrix.count)
    assert.equal(mesh.geometry.attributes.color.getW(0), 0.5)
    count += mesh.count
  }
  assert.ok(count <= 60)
  for (const state of [
    null,
    { ...car, reduced: true },
    { ...car, parking: { blend: 1 } },
    {
      ...car,
      hits: [
        { ...hit, speed: 4.9 },
        { ...hit, kind: 'cone' },
      ],
    },
  ]) {
    update(state)
    assert.equal(root.visible, false)
  }
  dispose()
})
