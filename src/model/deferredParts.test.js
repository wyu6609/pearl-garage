import assert from 'node:assert/strict'
import test from 'node:test'
import { Group } from 'three'
import { makeBodyPaint } from './bodyPaint.js'
import { addDriver } from './driver.js'
import { addEngine } from './engine.js'
import { batchParts, makeKit } from './parts.js'
import { hub } from './steering.js'
import { addConsole } from './console.js'
import { indexParts, expandParts } from './indexedParts.js'

test('the selector still shifts from Park into Drive and back after vehicle indexing', (t) => {
  const previous = globalThis.document
  t.after(() => {
    if (previous) globalThis.document = previous
    else delete globalThis.document
  })
  const ctx = new Proxy({}, { get: () => () => {} })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  const kit = makeKit()
  const shift = addConsole(kit, {
    pad: kit.m.dark, trim: kit.m.metal, thread: kit.m.seam, knob() {},
  })
  const body = batchParts(kit.body)
  const lever = body.getObjectByName('Gear selector')
  const positions = () => lever.children.map((m) => m.geometry.attributes.position.array.slice())
  const parked = positions()
  assert.ok(parked.length > 0)
  indexParts(body)
  shift('D')
  assert.notDeepEqual(positions(), parked)
  const restore = expandParts(body)
  shift('R')
  shift('P')
  restore()
  assert.deepEqual(positions(), parked)
})

function engineRig(deferEngine) {
  const kit = makeKit()
  kit.cowl = (u) => [-1.12 + 0.16 * u * u, 1.16, 0.825 * u]
  const hood = (u, t) => [-2.15 + t, 1.047 + 0.113 * t, u * 0.82]
  const ensureEngine = addEngine(kit, hood, { deferEngine })
  const body = batchParts(kit.body)
  return { body, bay: body.getObjectByName('engine-bay'), ensureEngine }
}

test('the deferred engine retains its rig, paint and exact part boundaries after moving the car', () => {
  const { body, bay, ensureEngine } = engineRig(true)
  const reference = engineRig().bay
  assert.ok(reference.children.length > 0)
  assert.equal(bay.children.length, 0)
  const paint = makeBodyPaint(body, () => {})
  paint.setPaint('#2468ad')
  body.position.set(0, 0.55, 0)
  body.rotation.y = 0.62
  body.updateMatrixWorld(true)
  bay.visible = false
  assert.equal(ensureEngine(), bay)
  assert.equal(bay.visible, false)
  assert.equal(bay.children.length, reference.children.length)
  for (const [i, mesh] of bay.children.entries()) {
    const expected = reference.children[i].geometry
    assert.deepEqual(mesh.geometry.userData.pieces, expected.userData.pieces)
    for (const key of Object.keys(expected.attributes))
      assert.deepEqual(mesh.geometry.attributes[key].array, expected.attributes[key].array)
  }
  const finish = bay.children.find((mesh) => mesh.material.name === 'pearl-paint').material
  assert.equal(finish.color.getHex(), 0x2468ad)
  paint.setTesting(true)
  assert.equal(finish.color.getHex(), 0xebebea)
  paint.setTesting(false)
  assert.equal(finish.color.getHex(), 0x2468ad)
  const ids = bay.children.map((mesh) => mesh.id)
  assert.deepEqual(ensureEngine().children.map((mesh) => mesh.id), ids)
})

test('idle engine preparation commits the indexed bay once, preserving paint and part order', () => {
  const { body, bay, ensureEngine } = engineRig(true)
  const reference = engineRig().bay
  indexParts(reference)
  const paint = makeBodyPaint(body, () => {})
  const steps = ensureEngine.warm(indexParts)
  assert.equal(steps.next().done, false)
  paint.setPaint('#2468ad')
  body.rotation.y = 0.62
  body.updateMatrixWorld(true)
  let slices = 0
  for (const _ of steps) {
    assert.equal(bay.children.length, 0)
    slices++
  }
  assert.ok(slices > reference.children.length)
  assert.equal(bay.children.length, reference.children.length)
  for (const [i, mesh] of bay.children.entries()) {
    const expected = reference.children[i].geometry
    assert.deepEqual(mesh.geometry.userData.pieces, expected.userData.pieces)
    assert.deepEqual(mesh.geometry.index?.array, expected.index?.array)
    for (const key of Object.keys(expected.attributes))
      assert.deepEqual(mesh.geometry.attributes[key].array, expected.attributes[key].array)
  }
  const finish = bay.children.find(mesh => mesh.material.name === 'pearl-paint').material
  assert.equal(finish.color.getHex(), 0x2468ad)
  assert.equal(ensureEngine.warm(indexParts).next().done, true)
  assert.equal(ensureEngine(), bay)
})

test('canceling idle engine work leaves no partial bay and a hood click can finish a retry', () => {
  const { bay, ensureEngine } = engineRig(true)
  const seen = []
  const prepare = () => ensureEngine.warm(group => {
    indexParts(group)
    seen.push(...group.children)
  })
  const canceled = prepare()
  while (!seen.length) assert.equal(canceled.next().done, false)
  canceled.return()
  assert.equal(bay.children.length, 0)
  seen.length = 0
  const retry = prepare()
  while (!seen.length) assert.equal(retry.next().done, false)
  assert.equal(bay.children.length, 0)
  assert.equal(ensureEngine(), bay)
  assert.equal(retry.next().done, true)
  assert.ok(seen.length > 1)
  assert.equal(bay.children.length, seen.length)
  seen.forEach((mesh, i) => assert.equal(bay.children[i], mesh))
})

function driverRig(deferDriver) {
  const body = new Group()
  const wheel = new Group()
  wheel.name = 'steering-wheel'
  wheel.position.copy(hub)
  body.add(wheel)
  return { body, update: addDriver(body, { deferDriver }) }
}

test('the parked footwell stays visible and the first drive restores the complete driver once', () => {
  const eager = driverRig()
  const deferred = driverRig(true)
  const occupant = ['driver-head', 'driver-body', 'left-grip', 'right-grip', 'left-shoe', 'right-shoe']
  const cockpit = ['steering-wheel', 'Footwell lining', 'accelerator-pad', 'brake-pad']
  const drive = { free: true, steer: 0.4, elapsed: 1, foot: 1, brake: 0.65 }
  for (const [pilot, pov] of [[null, true], [drive, false], [drive, true], [null, false], [drive, false]]) {
    for (const rig of [eager, deferred]) {
      rig.update(pilot, pov, false)
      rig.body.updateMatrixWorld(true)
    }
    for (const name of [...occupant, ...cockpit]) {
      const reference = eager.body.getObjectByName(name)
      const actual = deferred.body.getObjectByName(name)
      if (!pilot && pov && occupant.includes(name)) {
        assert.equal(actual, undefined, name)
        continue
      }
      assert.equal(deferred.body.getObjectsByProperty('name', name).length, 1, name)
      assert.equal(actual.visible, reference.visible, name)
      assert.ok(actual.matrixWorld.equals(reference.matrixWorld), name)
    }
  }
})
