import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { addSpareTools } from './spareTools.js'

const pieces = { spareHolder: [], spareJack: [], spareBag: [] }
addSpareTools((section, label, geometry, color, offset, metalness, roughness) => {
  pieces[section].push({ label, geometry, offset, metalness, roughness })
})

test('Spare tools fit the wheel recess and side channel in their stowed positions', () => {
  const rollSpace = new T.Box3().setFromCenterAndSize(
    new T.Vector3(1.638, 0.69, -0.383),
    new T.Vector3(0.42, 0.044, 0.042),
  )
  for (const [section, parts] of Object.entries(pieces)) {
    const batches = new Set()
    for (const { label, geometry, offset, metalness, roughness } of parts) {
      batches.add([label, metalness, roughness].join('|'))
      assert.deepEqual(offset, [0, 0, 0])
      const { position, normal } = geometry.attributes
      assert.ok(normal.array.every(Number.isFinite))
      const point = new T.Vector3()
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i)
        if (section === 'spareBag') assert.ok(rollSpace.containsPoint(point))
        else {
          assert.ok(point.y >= 0.647 && point.y <= 0.73)
          assert.ok(Math.hypot(point.x - 1.638, point.z) <= 0.188)
        }
      }
    }
    assert.equal(batches.size, 1, section)
  }
})

test('Tray has open relief for all four scissor pivots and spindle, with supports between arms', () => {
  const surface = (parts) => {
    const meshes = parts.map(({ geometry }) => new T.Mesh(geometry))
    return (x, z) =>
      new T.Raycaster(new T.Vector3(1.638 + x, 0.8, z), new T.Vector3(0, -1, 0)).intersectObjects(
        meshes,
      )[0]?.point.y
  }
  const tray = surface(pieces.spareHolder)
  const jack = surface(pieces.spareJack)
  for (const [x, z] of [
    [0, 0],
    [-0.086, 0],
    [0.086, 0],
    [0, -0.121],
    [0, 0.121],
  ]) {
    assert.ok(tray(x, z) > 0.648 && tray(x, z) < 0.661)
    assert.ok(jack(x, z) > 0.69)
  }
  for (const x of [-0.04, 0.04]) {
    assert.ok(tray(x, 0) > 0.68)
    assert.equal(jack(x, 0), undefined)
  }
})
