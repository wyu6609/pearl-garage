import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { addLiftgateParts, liftgateMotion, rear } from './liftgate.js'
import { shape } from './surface.js'
import { makeKit, batchParts } from './parts.js'
import { smokedOptics } from './rearLamps.js'
import { addSpoiler } from './spoiler.js'

function inspect() {
  const parts = []
  addLiftgateParts((section, name, geometry, color, offset) => {
    assert.equal(section, 'liftgate')
    assert.ok(offset.length === 3 && offset.every(Number.isFinite))
    for (const a of ['position', 'normal'])
      assert.ok(geometry.attributes[a].array.every(Number.isFinite))
    parts.push({ name, geometry, offset })
  })
  return parts
}

test('Liftgate inspection keeps service apertures open and the glazing stack ordered', () => {
  const parts = inspect()
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide })
  const hit = (name, z, y) => {
    const panel = new T.Mesh(parts.find((p) => p.name === name).geometry, material)
    const [, py, pz] = shape(rear(y, z), y, z)
    const ray = new T.Raycaster(new T.Vector3(3, py, pz), new T.Vector3(-1, 0, 0))
    return ray.intersectObject(panel).length > 0
  }
  assert.equal(hit('Window reinforcement', 0, 1.448), false)
  assert.equal(hit('Window reinforcement', 0, 1.545), true)
  assert.equal(hit('Stamped inner panel', 0, 0.93), false)
  for (const s of [-1, 1]) {
    assert.equal(hit('Stamped inner panel', s * 0.437, 0.962), false)
    assert.equal(hit('Stamped inner panel', s * 0.275, 0.933), true)
  }
  const lock = new T.Vector3(...shape(2.207, 0.694, 0))
  assert.equal(liftgateMotion('gateLiner', 1, lock).name, 'Liftgate lock')
  const glass = liftgateMotion('gateGlass').offset
  assert.ok(glass[0] > liftgateMotion('tail').offset[0])
  assert.ok(liftgateMotion('gateWiper').offset[0] > glass[0])
  for (const p of parts.filter((p) => p.name.startsWith('Defogger'))) assert.deepEqual(p.offset, glass)
  assert.equal(parts.filter((p) => p.name === 'Hinge pin').length, 2)
  assert.equal(parts.filter((p) => p.name === 'Support piston rod').length, 2)
})

test('Spoiler and center stop lamp retain separate identities on one moving gate', () => {
  const kit = { ...makeKit(), rear }
  addSpoiler(kit, smokedOptics(kit.m))
  const gate = batchParts(kit.body).getObjectByName('hatch')
  const names = new Set()
  gate.traverse((obj) => {
    for (const piece of obj.geometry?.userData.pieces ?? []) names.add(piece.assembly)
  })
  assert.deepEqual(names, new Set(['gateSpoiler', 'gateStopLamp']))
  assert.ok(liftgateMotion('gateStopLamp').offset[0] > liftgateMotion('gateSpoiler').offset[0])
})
