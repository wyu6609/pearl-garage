import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { addLiftgateParts, liftgateMotion, rear } from './liftgate.js'
import { shape } from './surface.js'
import { makeKit, batchParts } from './parts.js'
import { smokedOptics } from './rearLamps.js'
import { addSpoiler } from './spoiler.js'
import { makeTrailPackage } from './trailPackage.js'
import { makeExploded } from './exploded.js'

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
  assert.deepEqual(names, new Set(['gateSpoiler', 'gateRoofCap', 'gateStopLamp']))
  assert.ok(liftgateMotion('gateSpoiler').offset[1] > liftgateMotion('gateRoofCap').offset[1])
  assert.ok(liftgateMotion('gateStopLamp').offset[0] > liftgateMotion('gateSpoiler').offset[0])
})

test('removing the spoiler leaves the roof cap and stop lamp visible in Park and inspection', () => {
  const kit = { ...makeKit(), rear }
  addSpoiler(kit, smokedOptics(kit.m))
  const body = batchParts(kit.body)
  const gate = body.getObjectByName('hatch')
  const wheels = new T.Group()
  const trail = makeTrailPackage(body, wheels)
  const wing = gate
    .getObjectsByProperty('isMesh', true)
    .find((mesh) => mesh.geometry.userData.pieces[0].assembly === 'gateSpoiler')
  assert.ok(wing.visible && wing.position.length() === 0)
  const set = (spoiler) => trail.update({ spoiler, wheels: 0 }, 0)
  const inspectGate = (installed) => {
    const view = makeExploded(body.children, wheels, trail.fitment)
    const names = view.root.children
      .filter((m) => m.name === 'liftgate')
      .flatMap((m) => m.userData.ranges.map((p) => p.name))
    assert.equal(names.some((name) => /spoiler/i.test(name)), installed)
    assert.ok(names.includes('Liftgate roof cap'))
    assert.ok(names.includes('High-mounted stop lamp'))
    view.dispose()
  }
  set(0.5)
  assert.ok(wing.visible && wing.position.y > 0)
  set(0)
  const bare = trail.fitment
  assert.equal(wing.visible, false)
  inspectGate(false)
  set(1)
  assert.notEqual(trail.fitment, bare)
  assert.ok(wing.visible && wing.position.length() === 0 && wing.material.opacity === 1)
  inspectGate(true)
  set(0)
  trail.dispose()
  assert.ok(wing.visible && wing.position.length() === 0)
})
