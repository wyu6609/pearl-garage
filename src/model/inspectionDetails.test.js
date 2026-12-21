import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, PerspectiveCamera, Vector3 } from 'three'
import { makeWheels } from '../pearlWheels.js'
import { rackDuration } from '../rack.js'
import { makeBikeRack } from './bikeRack.js'
import { makeExploded } from './exploded.js'
import { trekComponents } from './trek.js'

const camera = new PerspectiveCamera(18, 1.75)
const inspection = makeExploded([], makeWheels())
const carrier = new Group()
const load = makeBikeRack(carrier)
load(rackDuration)
inspection.accessories(carrier.children)

function show(mode, amount = 1, installed = true, part = null) {
  inspection.frame(camera, 0.5, 0.4, 1, { mode, amount, part }, installed, false)
  inspection.root.updateMatrixWorld(true)
  camera.updateMatrixWorld()
  return inspection.root.children.filter((m) => m.visible && m.userData.ranges)
}

test('eCVT views isolate both electric machines and the planetary gearset', () => {
  const sections = (mode) => new Set(show(mode).map((m) => m.name))
  const cvt = sections('transaxle')
  assert.deepEqual(cvt, new Set(['transaxle', 'MG1', 'MG2', 'powerSplit']))
  for (const system of ['engine', 'hybrid']) {
    const all = sections(system)
    for (const part of cvt) assert.ok(all.has(part))
  }
  for (const machine of ['MG1', 'MG2']) {
    const parts = show(machine).flatMap((m) => m.userData.ranges.map((r) => r.name))
    assert.ok(parts.includes(machine + ' rotor') && parts.includes(machine + ' stator'))
    assert.ok(parts.every((name) => name.startsWith(machine + ' ')))
  }
  const split = show('powerSplit').flatMap((m) => m.userData.ranges)
  assert.equal(split.filter((p) => p.name === 'Planet pinion').length, 4)
  for (const name of ['MG1 sun gear', 'Planet carrier', 'Internal ring gear', 'Parking lock gear'])
    assert.ok(split.some((p) => p.name === name))
})

test('left front and rear brake views isolate the selected axle and the parking actuator', () => {
  for (const end of ['front', 'rear']) {
    const wheels = show(end + 'Wheel')
    assert.ok(wheels.some((m) => m.name === 'wheels'))
    const brakes = show(end + 'Brake')
    assert.ok(brakes.length && brakes.every((m) => m.name === 'brakes'))
    const parts = brakes.flatMap((m) => m.userData.ranges)
    assert.ok(parts.every((p) => p.bounds.min.x < 0 === (end === 'front') && p.bounds.min.z > 0))
    assert.equal(
      parts.some((p) => p.name === 'Parking brake actuator'),
      end === 'rear',
    )
  }
})

test('the loaded Treks clear their cradles and each other, then return to their original poses', () => {
  const before = carrier.children.map((obj) => obj.matrixWorld.clone())
  const bounds = (batches, id) => {
    const box = new Box3()
    for (const mesh of batches) {
      if (mesh.name !== id) continue
      const p = new Vector3()
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++)
        box.expandByPoint(mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld))
    }
    return box
  }
  for (const mode of ['inner', 'outer']) {
    const components = new Set()
    for (const m of show(mode)) {
      assert.equal(m.name, mode)
      const parts = m.userData.ranges
      for (const p of parts) components.add(p.name)
      assert.equal(parts.at(-1).until, m.geometry.index.count)
    }
    assert.deepEqual(components, new Set(Object.values(trekComponents).map((p) => p.name)))
  }
  for (const t of [0.5, 0.75, 1]) {
    const batches = show('bikes', t)
    const inner = bounds(batches, 'inner')
    assert.ok(bounds(batches, 'rack').max.x < inner.min.x)
    assert.ok(inner.max.x < bounds(batches, 'outer').min.x)
  }
  const restored = show('bikes', 0)
  for (const [i, id] of ['rack', 'inner', 'outer'].entries()) {
    const initial = new Box3().setFromObject(carrier.children[i], true)
    const back = bounds(restored, id)
    assert.ok(initial.min.distanceTo(back.min) < 1e-5 && initial.max.distanceTo(back.max) < 1e-5)
    assert.ok(carrier.children[i].matrixWorld.equals(before[i]))
  }
  const unloaded = show('all', 1, false)
  assert.ok(!unloaded.some((m) => ['inner', 'outer', 'rack'].includes(m.name)))
})

test('an indexed bike part can be selected and traced through reassembly', () => {
  const batches = show('inner')
  let label
  for (const mesh of batches) {
    const rotor = mesh.userData.ranges.find((p) => p.name === trekComponents.frontRotor.name)
    if (!rotor) continue
    const p = new Vector3()
    for (let i = rotor.first; i < rotor.end; i += 47) {
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld).project(camera)
      label = inspection.pick(camera, p.x, p.y)
      if (label === rotor.name) break
    }
    if (label === rotor.name) break
  }
  assert.equal(label, trekComponents.frontRotor.name)
  const highlight = inspection.root.children.find((m) => !m.userData.ranges)
  show('inner', 0, true, label)
  assert.ok(highlight.visible && highlight.position.length() > 2)
  show('inner', 1, true, label)
  assert.ok(highlight.visible && highlight.position.length() < 1e-5)
  show('all')
  assert.ok(!highlight.visible)
})
