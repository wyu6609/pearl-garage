import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { makeGrilleLights } from './grilleLights.js'
import { makeBullGuard } from './bullGuard.js'
import { addNose } from './nose.js'
import { batchParts, makeKit } from './parts.js'

test('four grille LEDs sit in front of the mesh with a clear badge and bull guard', t => {
  const kit = makeKit()
  kit.front = (y, z) => -2.177 + 0.2 * (y - 0.875) + 0.164 * (Math.abs(z) / 0.82) ** 3.6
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

test('the harness fits before the pods, and the light switch leaves the pods seated', t => {
  const lamps = makeGrilleLights()
  t.after(lamps.dispose)
  const loom = lamps.root.getObjectByName('Grille light harness')
  const glow = lamps.root.getObjectByName('Amber grille spill')
  const pods = lamps.root.children.filter(m => m.name.endsWith(' grille light'))
  assert.equal(pods.length, 4)
  lamps.update(0.1, true)
  assert.ok(loom.visible && pods.every(m => !m.visible))
  lamps.update(0.52, true)
  const halfway = pods.map(m => m.position.clone())
  assert.ok(!glow.visible)
  lamps.update(1, true)
  const installed = pods.map(m => m.position.clone())
  assert.ok(glow.visible && pods.every(m => m.children[0].material.emissiveIntensity > 0))
  lamps.update(1, false)
  assert.ok(!glow.visible && pods.every(m => m.children[0].material.emissiveIntensity === 0))
  assert.deepEqual(pods.map(m => m.position), installed)
  lamps.update(0.52, false)
  assert.deepEqual(pods.map(m => m.position), halfway)
  lamps.update(0, false)
  assert.equal(lamps.root.visible, false)
})
