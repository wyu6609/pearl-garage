import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { makeTrek, trekComponents } from './trek.js'

const bike = makeTrek()

function points(id) {
  const vertices = []
  for (const { geometry } of bike.children) {
    let start = 0
    for (const { assembly, end } of geometry.userData.pieces) {
      if (id === assembly)
        for (let i = start; i < end; i++)
          vertices.push(new Vector3().fromBufferAttribute(geometry.attributes.position, i))
      start = end
    }
  }
  return vertices
}

test('every Trek triangle belongs to one complete, independently movable part', () => {
  assert.equal(bike.children.length, 2)
  const included = new Set()
  for (const { geometry } of bike.children) {
    let i = 0,
      first = 0
    for (const { assembly, end, until } of geometry.userData.pieces) {
      assert.ok(trekComponents[assembly].name)
      assert.ok(trekComponents[assembly].offset.every(Number.isFinite))
      included.add(assembly)
      assert.ok(end > first && until > i && until % 3 === 0)
      for (; i < until; i++) {
        const n = geometry.index.getX(i)
        assert.ok(n >= first && n < end)
      }
      first = end
    }
    assert.equal(i, geometry.index.count)
    assert.equal(first, geometry.attributes.position.count)
  }
  assert.deepEqual(included, new Set(Object.keys(trekComponents)))
})

test('160 mm rotors sit on the left and run between opposing brake pads at both axles', () => {
  for (const wheel of ['front', 'rear']) {
    const rotor = points(wheel + 'Rotor')
    const hub = new Box3().setFromPoints(points(wheel + 'Hub'))
    const center = hub.getCenter(new Vector3())
    assert.ok(Math.abs(hub.max.x - hub.min.x - (wheel === 'front' ? 0.1 : 0.142)) < 1e-6)
    const axis = hub.max.x - 0.015
    const radius = (v) => Math.hypot(v.y - center.y, v.z - center.z)
    assert.ok(Math.abs(Math.max(...rotor.map(radius)) - 0.08) < 1e-6)
    const track = rotor.filter((p) => radius(p) > 0.064)
    assert.ok(track.every((p) => Math.abs(Math.abs(p.x - axis) - 0.0009) < 1e-6))
    for (const sign of [-1, 1]) {
      const pads = points(wheel + 'Pads').filter((p) => (p.x - axis) * sign > 0)
      assert.ok(pads.some((p) => radius(p) > 0.063 && radius(p) < 0.08))
      assert.ok(pads.every((p) => Math.abs(p.x - axis) > 0.0009))
    }
    const [x, y, z] = trekComponents[wheel + 'Rotor'].offset
    const [hx, hy, hz] = trekComponents[wheel + 'Hub'].offset
    assert.ok(x > hx && y === hy && z === hz)
  }
})
