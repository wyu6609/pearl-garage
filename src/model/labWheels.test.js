import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh } from 'three'
import { createCrashTest, contactTime, seekCrashTest, frontalBody } from '../crashTest.js'
import { labWheels } from './labWheels.js'

function rig() {
  const wheels = new Group()
  const shadow = new Mesh()
  wheels.userData.roll = () => {}
  for (const x of [-1.345, 1.345])
    for (const z of [-0.805, 0.805]) {
      const hub = new Group()
      hub.position.set(x, 0.364, z)
      if (z < 0) hub.rotation.y = Math.PI
      wheels.add(hub)
    }
  const axles = labWheels(wheels, shadow)
  const snapshot = () =>
    [shadow, ...wheels.children].flatMap((part) => [
      ...part.position.toArray(),
      ...part.rotation.toArray(),
      ...part.scale.toArray(),
      shadow.material.opacity,
    ])
  return { wheels, shadow, axles, snapshot }
}

test('Wheels and contact patches follow the shortened chassis, lift, settle and rewind', () => {
  const { wheels, shadow, axles, snapshot } = rig()
  const normal = snapshot()
  const run = createCrashTest(1, 0, 150)
  const [left, right, rear] = wheels.children
  function sample(time) {
    seekCrashTest(run, time)
    axles.update(run, frontalBody(run).lift)
    return snapshot()
  }
  const result = sample(run.finish)
  assert.ok(left.position.x > -0.4 && right.position.x > -0.4)
  assert.ok(Math.abs(left.rotation.x - right.rotation.x) > 0.4)
  assert.ok(rear.position.y < 0.39)
  assert.ok(Math.abs(shadow.position.x - 1.345 * shadow.scale.x - left.position.x) < 1e-8)
  assert.ok(Math.abs(shadow.position.x + 1.345 * shadow.scale.x - rear.position.x) < 1e-8)
  sample(contactTime + 4)
  assert.ok(rear.position.y > 0.6 && shadow.material.opacity < 0.9)
  assert.deepEqual(sample(0), normal)
  assert.deepEqual(sample(run.finish), result)
  axles.reset()
  assert.deepEqual(snapshot(), normal)
})

test('Side impact bends only the struck wheels and cross-mode resets restore all four hubs', () => {
  const { wheels, axles, snapshot } = rig()
  const normal = snapshot()
  for (const side of [1, -1]) {
    const run = createCrashTest(1, side, 150)
    seekCrashTest(run, run.finish)
    axles.update(run)
    for (const wheel of wheels.children) {
      if (Math.sign(wheel.position.z) === side) {
        assert.ok(Math.abs(wheel.position.z) < 0.78)
        assert.ok(Math.abs(wheel.rotation.x) > 0.15)
      } else assert.equal(Math.abs(wheel.position.z), 0.805)
    }
    axles.reset()
    assert.deepEqual(snapshot(), normal)
  }
})
