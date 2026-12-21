import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group } from 'three'
import { restraintTest } from '../restraintTest.js'
import { makeCrashDummy } from './crashDummy.js'
import { makeRestraintRig } from './restraintRig.js'

test('the sled matches both starting gaps, compresses all four pads and restores the vehicle', () => {
  const vehicle = new Group(),
    body = new Group()
  const dummy = makeCrashDummy()
  vehicle.add(body)
  body.add(dummy.root)
  const { root, update, dispose } = makeRestraintRig({ body, dummy })
  new Group().add(root)
  const heads = root.getObjectsByProperty('name', 'ATD head')
  const front = root.getObjectByName('Front pads')
  const rear = root.getObjectByName('Rear pads')
  assert.equal(heads.length, 4)
  assert.equal(root.getObjectsByProperty('name', 'ATD shoulder restraint').length, 4)
  let freed = 0
  const original = dummy.root.getObjectByName('ATD head')
  original.geometry.addEventListener('dispose', () => freed++)
  const bound = (object) => new Box3().setFromObject(object, true)
  for (const variant of ['normal', 'wide']) {
    const { sample, eventTime } = restraintTest({ variant })
    function gaps(t) {
      update({ motion: sample(t) })
      root.updateMatrixWorld(true)
      return heads.map((head, i) => bound(i < 2 ? front : rear).min.x - bound(head).max.x)
    }
    const initial = gaps(0)
    assert.ok(!vehicle.visible)
    assert.ok(initial.every((gap) => Math.abs(gap - sample(0).gap) < 0.001))
    assert.ok(gaps(eventTime + 1.6).every((gap) => Math.abs(gap) < 0.004))
    assert.ok(front.scale.x < 1 && rear.scale.x < 1)
    assert.ok(heads.every((head) => head.rotation.z < -0.1))
    assert.ok(gaps(eventTime + 4).every((gap, i) => gap > initial[i]))
    assert.ok(heads.every((head) => head.rotation.z > 0.1))
    assert.deepEqual(gaps(0), initial)
    assert.equal(front.scale.x, 1)
  }
  dispose()
  assert.ok(vehicle.visible && !root.parent)
  assert.equal(freed, 0)
  assert.equal(original.parent, dummy.root)
  dummy.dispose()
})
