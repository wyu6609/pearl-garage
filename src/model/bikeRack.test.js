import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { bikeSequence, rackDuration } from '../rack.js'
import { makeBikeRack } from './bikeRack.js'

const camera = () => ({ azimuth: 0.64, elevation: 0.1, zoom: 1 })

test('The rack seats before opening, then two separate top tubes settle into the cradles', () => {
  const body = new Group()
  const pose = makeBikeRack(body)
  const [rack, first, second] = body.children
  const arms = rack.getObjectByName('Folding support arms')
  const straps = arms.children.filter((c) => c.isGroup)
  assert.equal(straps.length, 2)
  const visible = () => body.children.map((item) => item.visible)
  pose(0)
  assert.deepEqual(visible(), [false, false, false])
  pose(0.4)
  assert.ok(rack.position.x > 0)
  pose(0.78)
  assert.equal(rack.position.x, 0)
  assert.equal(arms.rotation.z, -Math.PI / 2)
  pose(1.42)
  assert.ok(Math.abs(arms.rotation.z) < 1e-7)
  assert.deepEqual(visible(), [true, false, false])
  pose(2.63)
  assert.deepEqual(visible(), [true, true, false])
  assert.ok(straps[0].visible && !straps[1].visible)
  pose(rackDuration)
  assert.deepEqual(visible(), [true, true, true])
  assert.ok(straps.every((s) => s.visible && s.scale.y > 0.999))
  for (const [i, bike] of [first, second].entries()) {
    const seat = straps[i].getWorldPosition(new Vector3())
    assert.ok(Math.abs(seat.x - bike.position.x) < 1e-6)
    assert.ok(Math.abs(bike.position.y - seat.y - 0.019) < 1e-6)
    const forward = new Vector3(0, 0, 1).applyQuaternion(bike.quaternion)
    assert.equal(Math.sign(forward.z), i ? -1 : 1)
  }
  assert.equal(first.children[0].geometry, second.children[0].geometry)
  assert.notEqual(first.children[0].material, second.children[0].material)
  pose(2.6)
  assert.deepEqual(visible(), [true, true, false])
  pose(0.1)
  assert.deepEqual(visible(), [true, false, false])
  pose(0)
  assert.deepEqual(visible(), [false, false, false])
  let meshCount = 0
  body.traverse((item) => {
    if (!item.isMesh) return
    meshCount++
    for (const attr of Object.values(item.geometry.attributes))
      assert.ok(attr.array.every(Number.isFinite))
  })
  assert.ok(meshCount <= 10)
})

test('The loading shot waits for the liftgate, can reverse and yields to manual orbit', () => {
  const view = camera()
  const rack = bikeSequence(view)
  rack.toggle(false)
  for (let i = 0; i < 90; i++) rack.step(1 / 60, true, false)
  assert.equal(rack.time, 0)
  for (let i = 0; i < 180; i++) rack.step(1 / 60, false, false)
  const partial = rack.time
  assert.ok(partial > 2.64 && partial < rackDuration)
  rack.toggle(false)
  assert.equal(rack.time, partial)
  rack.cancelLook()
  view.azimuth = 1.8
  for (let i = 0; i < 180; i++) rack.step(1 / 60, false, false)
  assert.equal(rack.time, 0)
  assert.equal(view.azimuth, 1.8)
  rack.toggle(true)
  assert.equal(rack.time, rackDuration)
  assert.equal(rack.closeUp, 0)
  rack.clear()
  assert.ok(!rack.active && rack.time === 0)
})

test('At fast and slow frame rates the same two bikes load, then the camera pulls back', () => {
  for (const dt of [1 / 120, 1 / 30, 0.15]) {
    const view = camera()
    const rack = bikeSequence(view)
    for (const target of [rackDuration, 0]) {
      rack.toggle(false)
      for (let t = 0; t < 7; t += dt) if (!rack.step(dt, false, false)) break
      assert.equal(rack.time, target)
      assert.equal(rack.closeUp, 0)
      assert.ok(Math.abs(view.azimuth - 2.36) < 1e-6)
      assert.equal(view.zoom, 1)
    }
  }
})
