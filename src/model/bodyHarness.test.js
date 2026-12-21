import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { addBodyHarness } from './bodyHarness.js'

const parts = []
addBodyHarness((section, name, g, color, move, metal, roughness) =>
  parts.push({ section, name, g, color, move, metal, roughness }),
)

test('Body wiring uses the two loom material batches with finite inspection geometry', () => {
  const batches = new Set()
  let count = 0
  for (const { section, name, g, move, color, metal, roughness } of parts) {
    assert.equal(section, 'wiring')
    assert.ok(name)
    assert.ok(move.length === 3 && move.every(Number.isFinite))
    assert.notEqual(
      color,
      0xff6714,
      'Tractive high-voltage sheathing belongs to the hybrid harness',
    )
    assert.ok(g.attributes.position.array.every(Number.isFinite))
    assert.ok(g.attributes.normal.array.every(Number.isFinite))
    count += g.attributes.position.count
    batches.add([metal, roughness].join('/'))
  }
  assert.equal(batches.size, 2)
  assert.ok(count < 48000)
})

test('Cabin looms mate to engine bay pass-throughs, door bellows, tank, rear lamps and liftgate', () => {
  function meets(label, point) {
    const target = new T.Vector3(...point)
    const near = parts
      .filter(({ name }) => name === label)
      .some(({ g }) => {
        g.computeBoundingBox()
        return g.boundingBox.distanceToPoint(target) < 0.002
      })
    assert.ok(near, label)
  }
  meets('Firewall · Instrument panel harness', [-1.21, 0.835, 0.361])
  meets('Auxiliary battery · 12 V feed', [-1.21, 0.732, -0.375])
  for (const s of [-1, 1]) {
    const side = s > 0 ? 'Left ' : 'Right '
    meets(side + 'front door connector', [-0.795, 0.754, s * 0.823])
    meets(side + 'rear door connector', [0.214, 0.754, s * 0.823])
    meets(side + 'fuel level sender', [0.585, 0.438, s * 0.339])
    meets(side + 'rear lamp connector', [2.074, 1.166, s * 0.766])
    meets(side + 'liftgate feed', [1.803, 1.541, s * 0.34])
  }
  meets('Auxiliary battery · 12 V', [1.885, 0.676, -0.623])
})
