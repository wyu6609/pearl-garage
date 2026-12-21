import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { addRoofFasteners } from './roofFasteners.js'

const parts = new Map()
addRoofFasteners((section, name, g, color, move) => {
  if (!parts.has(name)) parts.set(name, { section, move, bounds: new Box3() })
  const part = parts.get(name)
  assert.equal(section, part.section)
  assert.deepEqual(move, part.move)
  g.computeBoundingBox()
  part.bounds.union(g.boundingBox)
  g.dispose()
})

test('both flush rails have four coaxial screw stacks anchored to the roof', () => {
  const screws = [...parts.entries()].filter(([name]) => name.endsWith('socket screw'))
  assert.equal(screws.length, 8)
  for (const [name, screw] of screws) {
    const s = name.startsWith('Left') ? 1 : -1
    const find = (suffix) => parts.get(name.replace('socket screw', suffix))
    const washer = find('washer')
    const insert = find('insert')
    const seal = find('seal')
    const centre = screw.bounds.getCenter(new Vector3())
    assert.ok(centre.z * s > 0.59 && centre.z * s < 0.61)
    for (const part of [washer, insert, seal]) {
      const p = part.bounds.getCenter(new Vector3())
      assert.ok(Math.hypot(p.x - centre.x, p.z - centre.z) < 0.0001)
    }
    for (const part of [insert, seal]) {
      assert.equal(part.section, 'roofSkin')
      assert.deepEqual(part.move, [0, 1.94, 0])
    }
    for (const part of [screw, washer]) {
      assert.equal(part.section, s > 0 ? 'roofRailLeft' : 'roofRailRight')
      assert.equal(part.move[2], s * 0.3)
    }
    assert.ok(screw.bounds.min.y < insert.bounds.max.y)
    assert.ok(washer.move[1] > 2.16)
    assert.ok(screw.bounds.min.y + screw.move[1] > washer.bounds.max.y + washer.move[1])
  }
})
