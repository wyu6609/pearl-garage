import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Raycaster, Vector3 } from 'three'
import { makeGrilleLights } from './grilleLights.js'
import { makeBullGuard } from './bullGuard.js'
import { addNose, front } from './nose.js'
import { grilleHood, plugAt } from '../grilleSequence.js'
import { batchParts, makeKit } from './parts.js'

test('four grille LEDs sit in front of the mesh with a clear badge and bull guard', t => {
  const kit = makeKit()
  kit.front = front
  kit.side = () => 0.91
  addNose(kit)
  const lamps = makeGrilleLights(), guard = makeBullGuard()
  t.after(() => { lamps.dispose(); guard.dispose() })
  lamps.update(1, true)
  guard.update(1, true)
  const nose = batchParts(kit.body)
  const parts = [nose, lamps.root, guard.root]
  for (const part of parts) part.updateMatrixWorld(true)
  const firstAt = z => new Raycaster(new Vector3(-3, 0.878, z), new Vector3(1, 0, 0))
    .intersectObjects(parts)[0].object
  assert.deepEqual([-0.305, -0.183, 0.183, 0.305].map(z => firstAt(z).name), [
    'Right outer grille light LED array', 'Right inner grille light LED array',
    'Left inner grille light LED array', 'Left outer grille light LED array',
  ])
  assert.equal(firstAt(0).parent, nose)
})

test('lamp leads pass through open honeycomb before the four harness plugs latch in sequence', t => {
  const kit = makeKit()
  kit.front = front
  kit.side = () => 0.91
  addNose(kit)
  const nose = batchParts(kit.body)
  nose.updateMatrixWorld()
  const lamps = makeGrilleLights()
  t.after(lamps.dispose)
  const branch = lamps.root.getObjectByName('Y-harness junctions')
  const plugs = lamps.root.children.filter(m => m.name.endsWith(' plug'))
  assert.equal(plugs.length, 4)
  lamps.update(0.28, true)
  for (const plug of plugs) {
    // Both top and bottom corners of the 16 x 12 mm pigtail connector.
    for (const dy of [-0.006, 0.006]) for (const dz of [-0.008, 0.008]) {
      const from = new Vector3(-2.55, 0.875 + dy, plug.position.z + dz)
      const ray = new Raycaster(from, new Vector3(1, 0, 0), 0, 0.43)
      assert.equal(ray.intersectObject(nose).length, 0)
    }
  }
  assert.equal(branch.visible, false)
  assert.ok(lamps.root.children.filter(m => m.name.endsWith(' grille light')).every(m => m.visible))
  const loom = lamps.root.getObjectByName('Grille light harness').geometry.attributes.position
  for (let i = 0; i < 4; i++) {
    lamps.update(plugAt(i), true)
    assert.ok(branch.visible)
    const latched = plugs.map(plug => {
      const socket = lamps.root.getObjectByName(plug.name.replace('plug', 'socket'))
      return socket.position.distanceTo(plug.position) < 0.0001
    })
    assert.deepEqual(latched, plugs.map((_, j) => j <= i))
    assert.ok(loom.array.every(Number.isFinite))
  }
  assert.ok(lamps.root.getObjectByName('Parking light feed tap').position.y > 1)
  lamps.update(0.81, true)
  assert.ok(lamps.root.getObjectByName('Parking light feed tap').position.y < 0.94)
  assert.equal(lamps.root.getObjectByName('Amber grille spill').visible, false)
})

test('opening, reversing and skipping the grille service restores the borrowed trim and clips', () => {
  const body = new Group(), cover = new Group(), clips = new Group()
  cover.name = 'Grille sight shield'
  clips.name = 'Grille push clips'
  body.add(cover)
  cover.add(clips)
  const lamps = makeGrilleLights(body)
  for (let i = 0; i <= 100; i++) {
    const p = i / 100
    lamps.update(p, true)
    if (cover.position.y || clips.position.y) assert.ok(grilleHood(p) > 0.92)
    if (p > 0.41 && p < 0.81) assert.ok(!cover.visible && !clips.visible)
  }
  lamps.update(0.5, false)
  lamps.dispose()
  assert.ok(cover.visible && clips.visible)
  assert.equal(cover.position.y + clips.position.y, 0)
})

test('reversing restores the cable bends exactly and switching lights preserves the seated pods', t => {
  const lamps = makeGrilleLights()
  t.after(lamps.dispose)
  const loom = lamps.root.getObjectByName('Grille light harness')
  const glow = lamps.root.getObjectByName('Amber grille spill')
  const pods = lamps.root.children.filter(m => m.name.endsWith(' grille light'))
  assert.equal(pods.length, 4)
  lamps.update(0.52, true)
  const halfway = loom.geometry.attributes.position.array.slice()
  assert.ok(!glow.visible)
  lamps.update(1, true)
  const installed = pods.map(m => m.position.clone())
  assert.ok(glow.visible && pods.every(m => m.children[0].material.emissiveIntensity > 0))
  lamps.update(1, false)
  assert.ok(!glow.visible && pods.every(m => m.children[0].material.emissiveIntensity === 0))
  assert.deepEqual(pods.map(m => m.position), installed)
  lamps.update(0.52, false)
  assert.deepEqual(loom.geometry.attributes.position.array, halfway)
  lamps.update(0, false)
  assert.equal(lamps.root.visible, false)
})
