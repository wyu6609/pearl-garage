import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Group, Vector3 } from 'three'
import {
  createLabPreview,
  createCrashTest,
  contactTime,
  seekCrashTest,
  advanceCrashTest,
} from '../crashTest.js'
import { makeLabObservers } from './labObservers.js'

function deck(pair) {
  const rig = makeLabObservers(pair)
  rig.root.position.set(5.7, 2.85, -8.55)
  return rig
}
const gaze = (person) =>
  new Vector3(-1, 0, 0).transformDirection(person.children[0].children[0].matrixWorld)
function pose(rig, state, reduced = false) {
  rig.update(state, reduced)
  rig.root.updateMatrixWorld(true)
  const result = []
  rig.root.traverse((o) => {
    result.push(...o.matrixWorld.elements)
    if (o.morphTargetInfluences) result.push(...o.morphTargetInfluences)
  })
  return result
}

test('the driver idles on the mark, freezes on pause and respects reduced motion', () => {
  const rig = deck(false)
  const preview = createLabPreview(4)
  assert.equal(rig.root.children.length, 1)
  assert.equal(rig.root.children[0].position.x, 0)
  const first = pose(rig, preview)
  advanceCrashTest(preview, 0.7)
  const idle = pose(rig, preview)
  assert.notDeepEqual(idle, first)
  preview.paused = true
  advanceCrashTest(preview, 0.4)
  assert.deepEqual(pose(rig, preview), idle)
  preview.paused = false
  const still = pose(rig, preview, true)
  advanceCrashTest(preview, 0.6)
  assert.deepEqual(pose(rig, preview, true), still)
  rig.dispose()
})

test('both observers track the approaching cars, react, glance at each other and scrub in sync', () => {
  const rig = deck(true)
  const [driver, companion] = rig.root.children
  assert.equal(driver.position.x, -0.47)
  assert.equal(companion.position.x, 0.47)
  for (const side of [0, 1, -1]) {
    const run = createCrashTest(1, side)
    pose(rig, run)
    const aim = gaze(driver)
    assert.ok(aim.x > 0.89 && aim.y < 0 && aim.z > 0)
    seekCrashTest(run, contactTime)
    pose(rig, run)
    assert.ok(gaze(driver).x < aim.x - 0.1)
    seekCrashTest(run, contactTime + 4.5)
    const reaction = pose(rig, run)
    for (const actor of rig.root.children) {
      const legs = actor.getObjectByName('Planted legs')
      assert.ok(Math.abs(new Box3().setFromObject(legs, true).min.y - 2.85) < 1e-5)
      assert.ok(new Box3().setFromObject(actor, true).max.z < -8.055)
    }
    seekCrashTest(run, contactTime + 6.36)
    pose(rig, run)
    assert.ok(gaze(driver).x > 0.9 && gaze(companion).x < -0.9)
    seekCrashTest(run, contactTime + 4.5)
    assert.deepEqual(pose(rig, run), reaction)
  }
  rig.dispose()
})

test('disposing the observation deck releases private assets but keeps the cabin yarn texture', () => {
  const rig = deck(true)
  const parent = new Group().add(rig.root)
  const resources = new Set()
  let swatch
  rig.root.traverse((o) => {
    if (!o.isMesh) return
    assert.equal(o.layers.mask, 2)
    resources.add(o.geometry)
    resources.add(o.material)
    if (o.material.name === 'Heather gray fleece') swatch = o.material.map
    else if (o.material.map) resources.add(o.material.map)
  })
  let count = 0
  for (const item of resources) item.addEventListener('dispose', () => count++)
  swatch.addEventListener('dispose', () => assert.fail('shared texture disposed'))
  rig.dispose()
  assert.equal(count, resources.size)
  assert.equal(parent.children.length, 0)
})
