import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { panels } from '../inspection.js'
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

test('the black wrap sits flush along both shoulders and the rear lip, with two open slots', () => {
  const kit = { ...makeKit(), rear }
  addSpoiler(kit, smokedOptics(kit.m))
  const gate = batchParts(kit.body).getObjectByName('hatch')
  const parts = gate.getObjectsByProperty('isMesh', true)
  const wing = parts.find((m) => m.geometry.userData.pieces[0].assembly === 'gateSpoiler')
  const deck = parts.find((m) => m.material === kit.m.paint)
  const down = (x, z) => new T.Raycaster(new T.Vector3(x, 2, z), new T.Vector3(0, -1, 0))
  const fit = (ray, limit) => {
    const [cap] = ray.intersectObject(deck, false)
    const contact = ray.intersectObject(wing, false).at(-1)
    const gap = cap.distance - contact.distance
    assert.ok(gap > 0 && gap < limit, `Unexpected wrap clearance of ${gap * 1000} mm`)
  }
  // The middle stays white up to the sill. The black sides start at the roof seam.
  assert.equal(down(1.82, 0).intersectObjects(parts, false)[0].object, deck)
  fit(down(1.97, 0), 0.002)
  for (const s of [-1, 1]) {
    for (const x of [1.748, 1.785, 1.82]) fit(down(x, s * 0.62), 0.002)
    fit(down(1.97, s * 0.38), 0.002)
    const side = new T.Raycaster(new T.Vector3(1.785, 1.59, s), new T.Vector3(0, 0, -s), 0, 0.5)
    fit(side, 0.008)
    const rearView = (y) =>
      new T.Raycaster(new T.Vector3(2.3, y, s * 0.38), new T.Vector3(-1, 0, 0), 0, 0.37)
        .intersectObjects(parts, false)[0]?.object
    assert.equal(rearView(1.603), wing)
    assert.equal(rearView(1.635), undefined)
    assert.equal(rearView(1.67), wing)
  }
})

test('the factory wedge and add-on blade clear the cargo platform and side carrier', () => {
  const kit = { ...makeKit(), rear }
  addSpoiler(kit, smokedOptics(kit.m))
  const gate = batchParts(kit.body).getObjectByName('hatch')
  const { pivot, angle } = panels.hatch
  const [x, y] = pivot
  assert.ok(angle > 0 && angle < Math.PI / 2)
  // Each vertex starts behind the pivot. Its minimum longitudinal
  // coordinate over this arc occurs at one of the two endpoints.
  gate.traverse((mesh) => {
    if (!mesh.isMesh) return
    const p = mesh.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      const end = x + (p.getX(i) - x) * Math.cos(angle) - (p.getY(i) - y) * Math.sin(angle)
      assert.ok(p.getX(i) > x && end > 1.64)
      assert.ok(Math.abs(p.getZ(i)) < 0.77)
    }
    if (mesh.material === kit.m.paint) {
      const bounds = new T.Box3().setFromObject(mesh, true)
      assert.ok(bounds.max.x - bounds.min.x > 0.26)
      const side = new T.Vector3(0, 0, -1)
      const hit = (px, py) =>
        new T.Raycaster(new T.Vector3(px, py, 1), side).intersectObject(mesh, false).length > 0
      assert.ok(hit(1.775, 1.582))
      assert.ok(!hit(1.929, 1.582))
      assert.ok(hit(1.929, 1.597))
    }
  })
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
  const cap = gate.getObjectsByProperty('isMesh', true).filter((mesh) =>
    mesh.geometry.userData.pieces.some((p) => p.assembly === 'gateRoofCap'))
  // Check the actual surface facing the viewer, including both rolled corners.
  const down = new T.Vector3(0, -1, 0)
  const height = (z) => {
    const ray = new T.Raycaster(new T.Vector3(1.922, 2, z), down)
    const [hit] = ray.intersectObjects(cap, false)
    assert.equal(hit.object.material, kit.m.paint)
    assert.equal(hit.object.visible, true)
    return hit.point.y
  }
  assert.ok(height(0) > height(0.5))
  assert.ok(height(0.5) > height(0.67))
  for (const z of [0.3, 0.5, 0.6, 0.67, 0.695])
    assert.ok(Math.abs(height(z) - height(-z)) < 1e-6)
  assert.ok(cap.some((part) => part.material === kit.m.gloss))
  inspectGate(false)
  set(1)
  assert.notEqual(trail.fitment, bare)
  assert.ok(wing.visible && wing.position.length() === 0 && wing.material.opacity === 1)
  inspectGate(true)
  set(0)
  trail.dispose()
  assert.ok(wing.visible && wing.position.length() === 0)
})
