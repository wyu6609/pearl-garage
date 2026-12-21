import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Raycaster, Vector3 } from 'three'
import { makeLabInstruments } from './labInstruments.js'
import { extraStroke, maxCrush } from '../crashTest.js'

test('each camera can be excluded from its own feed and follows its section on rupture', (t) => {
  const rig = makeLabInstruments()
  t.after(rig.dispose)
  const [front, rear, rack] = rig.root.children
  assert.deepEqual(
    [front, rear, rack].map((p) => p.userData.labSection),
    [0, 1, 1],
  )
  for (const [part, layer] of [
    [front, 2],
    [rear, 3],
    [rack, 0],
  ]) {
    assert.ok(part.children.length > 0)
    part.children.forEach((mesh) => assert.equal(mesh.layers.mask, 1 << layer))
  }
  const box = new Box3().setFromObject(rack)
  assert.equal(box.min.y, 0.75)
  assert.ok(box.min.x > 1.48 && box.max.x < 1.88 && box.max.y < 1.25)
  assert.ok(box.min.z > -0.39 && box.max.z < 0.39)
})

test('camera and recorder cables end at exposed connector faces, including after shortening', (t) => {
  const rig = makeLabInstruments()
  t.after(rig.dispose)
  const ray = new Raycaster()
  ray.layers.enableAll()
  function socket(x, y, z) {
    ray.set(new Vector3(x, y, Math.sign(z) * 0.52), new Vector3(0, 0, -Math.sign(z)))
    const hit = ray.intersectObject(rig.root)[0]
    assert.ok(hit && Math.abs(hit.point.z - z) < 1e-5, [x, y, z, hit?.point.z].join(' '))
  }
  for (const buckle of [0, 0.5, 1, 0]) {
    rig.update({ crush: maxCrush + buckle * extraStroke })
    rig.root.updateMatrixWorld(true)
    socket(-0.6 + 0.24 * buckle, 1.355, 0.055)
    socket(0.075, 1.375, -0.055)
    for (const side of [-1, 1])
      for (const x of [1.57, 1.635, 1.7, 1.765])
        socket(x - 0.135 * buckle, 1.11 + 0.024 * buckle, 0.385 * side)
  }
})

test('lamps replay deterministically, respect reduced motion and release all equipment on exit', () => {
  const rig = makeLabInstruments()
  new Group().add(rig.root)
  const sample = (elapsed, reduced = false) => {
    rig.update({ elapsed, phase: 'impact' }, reduced)
    return rig.root.children[0].children.find((mesh) => mesh.material.isMeshBasicMaterial).material
      .color.r
  }
  const pulse = sample(0.45)
  assert.notEqual(sample(0.86), pulse)
  assert.equal(sample(0.45), pulse)
  assert.equal(sample(0.45, true), sample(0.86, true))
  const resources = new Set()
  rig.root.traverse((obj) => {
    if (!obj.isMesh) return
    resources.add(obj.geometry)
    resources.add(obj.material)
  })
  for (const resource of resources)
    resource.addEventListener('dispose', () => resources.delete(resource))
  rig.dispose()
  assert.equal(resources.size, 0)
  assert.equal(rig.root.parent, null)
})
