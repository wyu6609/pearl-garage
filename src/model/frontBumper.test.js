import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Vector3 } from 'three'
import { addFrontBumperParts, frontBumperMotion } from './frontBumper.js'
import { headlampMotion } from './headlamps.js'
import { addNose } from './nose.js'
import { batchParts, makeKit } from './parts.js'

function bumper() {
  const kit = makeKit()
  kit.front = (_, z) => -2.16 + 0.16 * (z / 0.82) ** 3.6
  kit.side = () => 0.91
  addNose(kit)
  batchParts(kit.body)
  return kit.body.children
}

test('the upper lip shares both painted edges with the one-piece front cover behind the garnish', () => {
  const cover = frontBumperMotion('frontBumperCover', 1)
  assert.equal(cover.name, 'Front bumper cover')
  assert.notDeepEqual(cover.offset, frontBumperMotion('frontBumperGarnish', 1).offset)
  // Each edge of the web must meet the next sheet at the same positions
  // after shaping. A shared label alone would still leave a visible gap.
  const web = new Set(), adjoining = new Set()
  let top = 0, bottom = Infinity
  for (const { material, geometry } of bumper()) {
    if (material.name !== 'pearl-paint') continue
    const pos = geometry.attributes.position
    let start = 0
    for (const { assembly, end } of geometry.userData.pieces) {
      if (assembly === 'frontBumperCover') {
        const bounds = new Box3()
        for (let i = start; i < end; i++) bounds.expandByPoint(new Vector3().fromBufferAttribute(pos, i))
        bottom = Math.min(bottom, bounds.min.y)
        top = Math.max(top, bounds.max.y)
        const bridge = Math.abs(bounds.min.y - 0.961) < 1e-6 && Math.abs(bounds.max.y - 0.974) < 1e-6
        for (let i = start; i < end; i++) {
          const point = new Vector3().fromBufferAttribute(pos, i)
          const key = point.multiplyScalar(1e5).round().toArray().join(',')
          if (bridge) web.add(key)
          else adjoining.add(key)
        }
      }
      start = end
    }
  }
  assert.ok(top > 1.04 && bottom < 0.45)
  assert.ok(web.size > 50)
  for (const point of web) assert.ok(adjoining.has(point), 'unmatched cover vertex ' + point)
})

test('the cover and grille halves stay rigid when separated from the lamp modules and side grilles', () => {
  const ids = new Set()
  for (const mesh of bumper()) {
    for (const { assembly } of mesh.geometry.userData.pieces) {
      if (assembly === 'inspectionBacking') continue
      const left = frontBumperMotion(assembly, 1)
      const right = frontBumperMotion(assembly, -1)
      if (headlampMotion(assembly, 1)) {
        assert.equal(left, null)
        continue
      }
      ids.add(assembly)
      assert.equal(left.section, 'frontBumper')
      if (assembly === 'frontBumperSideInsert') {
        assert.ok(left.offset[2] > 0 && left.offset[2] === -right.offset[2])
      } else assert.deepEqual(left, right)
    }
  }
  for (const part of ['Cover', 'Grille', 'LowerGrille', 'Emblem', 'Valance', 'SideInsert', 'Chin'])
    assert.ok(ids.has('frontBumper' + part))
})

test('bumper crush boxes mate to the two front rails, with the absorber and beam ahead of them', () => {
  const parts = new Map()
  addFrontBumperParts((section, name, geometry, _, offset) => {
    assert.equal(section, 'frontBumper')
    const bounds = new Box3().setFromBufferAttribute(geometry.attributes.position)
    assert.ok([...bounds.min.toArray(), ...bounds.max.toArray(), ...offset].every(Number.isFinite))
    if (!parts.has(name)) parts.set(name, [])
    parts.get(name).push({ bounds, offset })
    geometry.dispose()
  })
  for (const side of ['Left', 'Right']) {
    const [plate] = parts.get(side + ' · Crush box and mounting flange')
    const center = plate.bounds.getCenter(new Vector3())
    assert.ok(Math.abs(plate.bounds.max.x + 1.874) < 1e-6)
    assert.ok(Math.abs(center.y - 0.56) < 1e-6)
    assert.ok(Math.abs(center.z - (side === 'Left' ? 0.465 : -0.465)) < 1e-6)
  }
  const layers = [
    'Front energy absorber',
    'Front bumper reinforcement',
    'Left · Crush box and mounting flange',
  ]
  let last = -Infinity
  for (const name of layers) {
    const group = parts.get(name)
    const extents = new Box3()
    for (const { bounds, offset } of group) {
      assert.deepEqual(offset, group[0].offset)
      extents.union(bounds.translate(new Vector3(...offset)))
    }
    assert.ok(extents.min.x > last)
    last = extents.max.x
  }
})
