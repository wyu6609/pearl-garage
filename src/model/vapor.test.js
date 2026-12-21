import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Scene, Vector3 } from 'three'
import { createCrashTest, contactTime, seekCrashTest } from '../crashTest.js'
import { createVapor } from './vapor.js'
import { rear } from './liftgate.js'

function setup() {
  const scene = new Scene(),
    car = new Group(),
    body = new Group()
  scene.add(car)
  car.add(body)
  const vapor = createVapor(scene, body)
  const cloud = scene.getObjectByName('Tailpipe vapor')
  const { geometry } = cloud
  const positions = () =>
    Array.from({ length: geometry.instanceCount }, (_, i) =>
      new Vector3().fromBufferAttribute(geometry.attributes.plume, i),
    )
  const frame = () =>
    ['plume', 'swirl'].map((key) =>
      geometry.attributes[key].array.slice(0, 4 * geometry.instanceCount),
    )
  return { vapor, cloud, car, body, positions, frame }
}

test('Both outlets track body heave, roll, pitch and world yaw at emission', () => {
  const { vapor, car, body, positions } = setup()
  car.rotation.y = 1.43
  body.rotation.set(0.18, 0, -0.09)
  body.position.set(0.025, 0.08, -0.04)
  vapor.road(0, { x: 420, z: -60, speed: 14 }, true)
  const tips = positions()
  assert.equal(tips.length, 2)
  for (const [i, sign] of [-1, 1].entries()) {
    const expected = new Vector3(rear(0.317, 0.611) + 0.068, 0.279, sign * 0.611).applyMatrix4(
      body.matrixWorld,
    )
    assert.ok(expected.distanceTo(tips[i]) < 1e-6)
  }
})

test('Drive and Free Drive leave a wake in road space with a clean EV and pause transition', () => {
  for (const free of [false, true]) {
    const { vapor, cloud, car, positions, frame } = setup()
    const drive = free ? { x: 0, z: 0, speed: 18 } : { distance: 0, offset: 0, speed: 18 }
    if (free) car.rotation.y = Math.PI / 2
    const axis = free ? (p) => -p.z : (p) => p.x
    for (let i = 0; i < 60; i++) {
      if (free) drive.z += drive.speed / 60
      else drive.distance += drive.speed / 60
      vapor.road(1 / 60, drive, true)
    }
    assert.ok(Math.max(...positions().map(axis)) > 6)
    const line = frame()
    drive.paused = true
    vapor.road(1, drive, true)
    assert.deepEqual(frame(), line)
    drive.paused = false
    car.rotation.y += Math.PI / 2
    vapor.road(1 / 60, drive, false)
    assert.ok(Math.max(...positions().map(axis)) > 6)
    assert.equal(vapor.road(2, drive, false), false)
    assert.equal(cloud.visible, false)
    drive.reduced = true
    assert.equal(vapor.road(0.2, drive, true), false)
    assert.equal(vapor.update(0.2, 1), true)
    assert.equal(vapor.update(0.1, 0), true)
    assert.equal(vapor.update(5, 0), false)
    vapor.dispose()
    assert.equal(cloud.parent, null)
  }
})

test('Lab exhaust rewinds exactly, stops at impact and never follows the side striker', () => {
  const { vapor, frame, positions } = setup()
  const run = createCrashTest(1, 0, 150)
  seekCrashTest(run, contactTime - 0.18)
  assert.equal(vapor.lab(run, false), true)
  const before = frame()
  seekCrashTest(run, contactTime)
  assert.equal(vapor.lab(run, false), false)
  seekCrashTest(run, contactTime - 0.18)
  vapor.lab(run, false)
  assert.deepEqual(frame(), before)
  const side = createCrashTest(1, 1, 150)
  seekCrashTest(side, contactTime - 0.18)
  assert.equal(vapor.lab(side, false), true)
  assert.ok(positions().every(({ x }) => x < 3.4))
  assert.equal(vapor.lab(side, true), false)
})

test('Lab station and hybrid state govern emission', () => {
  const { vapor } = setup()
  for (const program of ['roof', 'restraint', 'rear', 'rollover', 'night', 'front']) {
    const run = createCrashTest(1, program)
    seekCrashTest(run, 2)
    assert.equal(vapor.lab(run, false), false)
    seekCrashTest(run, 6)
    assert.equal(vapor.lab(run, false), ['rollover', 'night', 'front'].includes(program))
    seekCrashTest(run, run.finish)
    assert.equal(vapor.lab(run, false), false)
  }
})
