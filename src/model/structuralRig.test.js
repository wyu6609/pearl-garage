import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Matrix4, Vector3 } from 'three'
import { structuralTests } from '../structuralTests.js'
import { makeWheels } from '../pearlWheels.js'
import { makeKit, batchParts } from './parts.js'
import { makeStructuralRig } from './structuralRig.js'

test('Inside hubs rise by the reported amount, restore on replay, and leave no rig in free drive', () => {
  const wheels = makeWheels()
  const mounts = wheels.children.map((h) => h.position.clone())
  const body = new Group(),
    scene = new Group(),
    shadow = { material: { opacity: 0.88 } }
  const program = 'rollover'
  const { sample, eventTime } = structuralTests({ program, mph: 50 })
  const rig = makeStructuralRig({ wheels, shadow, body }, { program, motion: sample(0) })
  scene.add(rig.root)
  const motion = sample(eventTime)
  const update = (motion) => {
    wheels.userData.roll(motion.distance, motion.steer)
    rig.update({ motion })
  }
  update(motion)
  assert.equal(wheels.children.filter((h, i) => h.position.y > mounts[i].y).length, 2)
  for (const [i, hub] of wheels.children.entries()) {
    const rise = hub.position.z * motion.roll < 0 ? motion.lift : 0
    assert.equal(hub.position.y, mounts[i].y + rise)
  }
  assert.ok(body.getObjectByName('Fishhook safety outriggers'))
  assert.equal(rig.root.position.x, motion.distance)
  assert.equal(rig.root.position.z, -motion.lateral)
  update(sample(0))
  assert.ok(wheels.children.every((h, i) => h.position.equals(mounts[i])))
  update(motion)
  rig.dispose()
  assert.ok(wheels.children.every((h, i) => h.position.equals(mounts[i])))
  assert.equal(shadow.material.opacity, 0.88)
  assert.equal(body.children.length + scene.children.length, 0)
})

test('Angled platen stays against the driver-side roof, leaves the far side intact, then releases the source batches', () => {
  const { body, m, box, section, assembly } = makeKit()
  assembly('roofSkin', () => box(m.paint, [0, 1.635, 0], [0.62, 0.045, 1.36]))
  section('driver', () => box(m.gloss, [0.2, 1.48, 0.694], [0.095, 0.29, 0.024]))
  batchParts(body)
  const skin = body.children.find((o) => o.isMesh)
  const door = body.getObjectByName('driver').children[0].children[0]
  const original = [skin.geometry, door.geometry]
  const program = 'roof'
  const { sample, eventTime, duration } = structuralTests({ program })
  const rig = makeStructuralRig({ parts: body.children }, { program })
  const plate = rig.root.getObjectByName('Roof strength platen')
  const v = new Vector3(),
    transform = new Matrix4()
  function gap(t) {
    rig.update({ motion: sample(t) })
    plate.updateWorldMatrix(true, false)
    transform.copy(plate.matrixWorld).invert()
    let max = -Infinity
    for (const mesh of [skin, door]) {
      const p = mesh.geometry.attributes.position
      for (let i = 0; i < p.count; i++) {
        mesh.getVertexPosition(i, v)
        if (p.getZ(i) < 0) assert.equal(v.y, p.getY(i))
        else max = Math.max(max, v.applyMatrix4(transform).y)
      }
    }
    return -max
  }
  assert.ok(gap(0) > 0.3)
  for (let t = eventTime; t < eventTime + 5.5; t += 0.1) assert.ok(Math.abs(gap(t)) < 1e-6)
  assert.ok(gap(duration) > gap(0))
  for (const [i, mesh] of [skin, door].entries()) {
    assert.notEqual(mesh.geometry, original[i])
    assert.equal(mesh.morphTargetInfluences[0], 0)
  }
  gap(eventTime + 3)
  rig.dispose()
  assert.equal(skin.geometry, original[0])
  assert.equal(door.geometry, original[1])
  assert.equal(skin.morphTargetInfluences, undefined)
})
