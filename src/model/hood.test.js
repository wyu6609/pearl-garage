import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { panels } from '../inspection.js'
import { addHood, headerEdge, hoodPoint, hoodRows, hoodSegments, openingPoint } from './hood.js'
import { addNose, front } from './nose.js'
import { at, makeKit } from './parts.js'
import { shape } from './surface.js'

function fixture() {
  const kit = makeKit()
  const nose = front(1.047, 0.82)
  kit.front = front
  kit.sill = (x) => at(x, [[nose, 0.82], [-1.73, 0.83], [-0.96, 0.825]])
  kit.belt = (x) => at(x, [[nose, 1.047], [-1.63, 1.092], [-0.96, 1.16]])
  kit.cowl = (u) => [-1.12 + 0.16 * u * u, 1.16 + 0.021 * (1 - u * u), 0.825 * u]
  return addHood(kit)
}

test('the shaped hood flares over the lamps and returns to the original wiper channel', () => {
  const surface = fixture()
  for (let i = 0; i <= hoodRows; i++) {
    const t = i / hoodRows
    const [x, y, z] = shape(...hoodPoint(surface, 1, t))
    const original = shape(...surface(0.765, t))[2]
    assert.deepEqual(shape(...hoodPoint(surface, -1, t)), [x, y, -z])
    const gap = shape(...openingPoint(surface, 1, t))[2] - z
    assert.ok(gap > 0.0035 && gap < 0.0045)
    assert.ok(z <= original * 1.10)
    if (t <= 0.5) assert.ok(z > original * 1.05)
    if (t >= 0.875) assert.deepEqual([x, y, z], shape(...surface(0.765, t)))
  }
})

test('the front hem clears the fixed header through initial lift and full opening', () => {
  const surface = fixture()
  const { pivot, angle } = panels.hood
  const axis = new Vector3(0, 0, 1)
  const origin = new Vector3(...pivot)
  for (let i = 0; i <= hoodSegments; i++) {
    const u = 2 * i / hoodSegments - 1
    const hem = new Vector3(...shape(...hoodPoint(surface, u, 0, 0.013)))
    // Evaluate the fixed lip at the same lateral station as the moving hem.
    const lip = shape(...surface(u * 0.825, 0))
    for (let j = 0; j <= 100; j++) {
      const p = hem.clone().sub(origin).applyAxisAngle(axis, angle * j / 100).add(origin)
      assert.ok(p.y > lip[1] || p.x > lip[0] + 0.003)
    }
  }
})

test('the fixed hood header shares every top vertex with the existing bumper cover', () => {
  const kit = makeKit()
  kit.front = front
  kit.side = () => 0.91
  addNose(kit)
  const edge = new Set()
  for (const part of kit.body.children) {
    if (part.userData.assembly !== 'frontBumperCover') continue
    const pos = part.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) === Math.fround(1.046)) edge.add([pos.getX(i), pos.getZ(i)].join())
    }
  }
  const row = headerEdge(front)
  assert.equal(row.length, 55)
  assert.deepEqual(new Set(row.map(([x, , z]) => [Math.fround(x), Math.fround(z)].join())), edge)
})
