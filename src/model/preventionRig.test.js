import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group } from 'three'
import { preventionTests } from '../preventionTests.js'
import { makeCrashDummy } from './crashDummy.js'
import { makeTestOccupants } from './testOccupants.js'
import { makePreventionRig } from './preventionRig.js'

for (const [program, variant, mph] of [
  ['front', 'vehicle', 43],
  ['front', 'pedestrian', 12],
  ['rear', 'crossing', 4],
  ['rear', 'obstacle', 4],
]) {
  test(variant + ' geometry is seekable and releases its scene resources', () => {
    const settings = { program, variant, mph }
    const { sample, duration, eventTime } = preventionTests(settings)
    const rig = makePreventionRig({}, settings)
    const scene = new Group()
    scene.add(rig.root)
    const target = rig.root.getObjectByName('AEB target')
    const radar = rig.root.getObjectByName('Detection field')
    const assets = new Set()
    rig.root.traverse((part) => {
      assert.ok(part.layers.isEnabled(1))
      for (const asset of [part.geometry, part.material, part.material?.map]) {
        if (!asset || assets.has(asset)) continue
        assets.add(asset)
        asset.addEventListener('dispose', () => assets.delete(asset))
      }
    })
    function pose(t) {
      const motion = sample(t)
      rig.update({ motion }, false)
      rig.root.updateMatrixWorld(true)
      assert.equal(target.position.x, motion.targetX)
      assert.equal(target.position.z, motion.targetZ)
      const matrices = []
      rig.root.traverse((part) => {
        assert.ok(part.matrixWorld.elements.every(Number.isFinite))
        matrices.push(part.matrixWorld.toArray())
      })
      return matrices
    }
    const home = pose(0)
    const intervention = pose(eventTime)
    assert.ok(radar.visible)
    assert.notDeepEqual(intervention, home)
    if (variant === 'pedestrian') {
      const carrier = target.getObjectByName('Pedestrian carrier')
      const deck = new Box3().setFromObject(carrier).max.y
      for (let i = 0; i <= 30; i++) {
        pose(duration * (i / 30))
        const feet = []
        target.traverse((part) => {
          if (part.name === 'Foot') feet.push(new Box3().setFromObject(part, true).min.y)
        })
        assert.ok(Math.abs(Math.min(...feet) - deck) < 0.002)
      }
    }
    pose(duration)
    assert.deepEqual(pose(eventTime), intervention)
    assert.deepEqual(pose(0), home)
    rig.dispose()
    assert.equal(scene.children.length, 0)
    assert.equal(assets.size, 0)
  })
}

test('all four dummy heads follow the brake load and reset between trials', () => {
  const dummy = makeCrashDummy()
  const occupants = makeTestOccupants()
  const heads = []
  for (const person of [dummy, occupants]) {
    person.update({ impactTime: -1, mph: 0, side: 0, crush: 0, steering: 0 })
    person.root.traverse((part) => {
      if (part.name === 'ATD head') heads.push(part)
    })
  }
  assert.equal(heads.length, 4)
  for (const settings of [
    { program: 'front', variant: 'pedestrian', mph: 25 },
    { program: 'rear', variant: 'obstacle', mph: 4 },
  ]) {
    const { sample, eventTime } = preventionTests(settings)
    const rig = makePreventionRig({ dummy, occupants }, settings)
    const motion = sample(eventTime + 0.6)
    rig.update({ motion }, false)
    rig.update({ motion }, false)
    for (const head of heads) {
      assert.equal(head.rotation.z, motion.nod)
      assert.ok(settings.program === 'front' ? motion.nod > 0.1 : motion.nod < -0.04)
    }
    rig.dispose()
    for (const head of heads) assert.equal(head.rotation.z, 0)
  }
  dummy.dispose()
  occupants.dispose()
})
