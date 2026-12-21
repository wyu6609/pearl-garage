import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { addEngineHarness } from './engineHarness.js'
import { addEngineInternals } from './engineInternals.js'

const components = new Map()
const materials = new Set()
addEngineHarness((section, name, geometry, color, move, metal, roughness) => {
  assert.equal(section, 'engineWiring')
  assert.ok(geometry.attributes.position.array.every(Number.isFinite))
  assert.ok(geometry.attributes.normal.array.every(Number.isFinite))
  assert.ok(move.every(Number.isFinite))
  materials.add([metal, roughness].join('/'))
  const bounds = new Box3().setFromBufferAttribute(geometry.attributes.position)
  if (!components.has(name)) components.set(name, { bounds, move })
  else {
    const old = components.get(name)
    assert.deepEqual(old.move, move)
    old.bounds.union(bounds)
  }
  geometry.dispose()
})

test('12 V fuse insert, relays and both ECM plugs separate from their housings', () => {
  assert.equal(materials.size, 2)
  const names = Array.from(components.keys())
  assert.equal(names.filter((name) => name.startsWith('Blade fuse ')).length, 30)
  assert.equal(names.filter((name) => name.startsWith('Plug-in relay ')).length, 6)
  assert.ok(!names.some((name) => /alternator|starter motor/.test(name)))
  const spread = (name) => {
    const { bounds, move } = components.get(name)
    return bounds.clone().translate(new Vector3(...move))
  }
  for (const name of ['ECM lever connector A', 'ECM lever connector B'])
    assert.ok(spread(name).min.y > spread('Engine control module').max.y)
  for (const name of ['Blade fuse 1', 'Plug-in relay 6', 'Jump terminal cap']) {
    assert.ok(spread(name).min.y > spread('Fuse socket carrier').max.y)
    assert.ok(spread(name).max.y < spread('Fuse and relay box lid').min.y)
  }
})

test('the four ignition coils align with their spark plugs at every separation', () => {
  const centers = []
  addEngineInternals((section, name, g, color, move) => {
    if (name === 'Spark plug insulator') {
      const p = new Box3().setFromBufferAttribute(g.attributes.position).getCenter(new Vector3())
      centers.push({ p, move })
    }
    g.dispose()
  })
  assert.equal(centers.length, 4)
  for (const [i, { p, move }] of centers.entries()) {
    const coil = components.get('Ignition coil ' + (i + 1))
    assert.ok(Math.abs(coil.bounds.getCenter(new Vector3()).z - p.z) < 1e-5)
    assert.ok(coil.bounds.min.x < p.x && coil.bounds.max.x > p.x)
    assert.equal(coil.move[0], move[0])
    assert.equal(coil.move[2], move[2])
    assert.ok(coil.move[1] > move[1])
  }
})

test('both engine bay looms meet the cabin pass-throughs', () => {
  for (const [name, y, z] of [
    ['Engine room main harness', 0.835, 0.361],
    ['Auxiliary battery feed', 0.732, -0.375],
  ]) {
    const point = new Vector3(-1.21, y, z)
    assert.ok(components.get(name).bounds.containsPoint(point))
    assert.ok(components.get('Firewall grommet').bounds.containsPoint(point))
  }
})
