import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Group, Vector3 } from 'three'
import { barTop, barX, roofSequence, roofDuration, roofPose } from '../roofKit.js'
import { makeRoofKit } from './roofBox.js'

test('Motion 3 L fits the published envelope including hardware below the load face', () => {
  const car = new Group(),
    pose = makeRoofKit(car)
  const box = car.getObjectByName('Thule Motion 3 L')
  const bars = car.getObjectByName('WingBar Edge')
  pose(0)
  assert.ok(!box.visible && !bars.visible)
  pose(2)
  assert.ok(bars.visible && !box.visible)
  assert.equal(bars.children.length, 2)
  assert.deepEqual(
    bars.children.map((b) => b.position.x),
    barX,
  )
  assert.ok(barX[1] - barX[0] > 0.554 && barX[1] - barX[0] < 0.929)
  pose(roofDuration)
  assert.ok(box.visible)
  const bounds = new Box3().setFromObject(box, true)
  const size = bounds.getSize(new Vector3()).divideScalar(0.0254)
  assert.ok(size.distanceTo(new Vector3(76.5, 16.5, 34.2)) < 0.001)
  assert.ok(Math.abs(bounds.max.y - barTop - 0.381) < 1e-5)
  pose(1)
  assert.ok(!box.visible && bars.visible)
  pose(0)
  assert.ok(!box.visible && !bars.visible)
})

test('crossbars seat before bolts tighten, then box descends before clamps engage', () => {
  for (let t = 0; t < roofDuration; t += 0.01) {
    const { front, rear, fasten, box, lock } = roofPose(t)
    if (fasten) assert.equal(front * rear, 1)
    if (box) assert.equal(fasten, 1)
    if (lock) assert.equal(box, 1)
  }
  assert.equal(roofPose(roofDuration).lock, 1)
})

test('second tap reverses in place, manual camera control leaves the roof clock running', () => {
  const camera = { azimuth: -2, elevation: 0.12, zoom: 1.1 }
  const roof = roofSequence(camera)
  roof.toggle(false)
  roof.step(4.45)
  const mid = roof.time
  assert.ok(mid > 2.61 && mid < 4.08)
  roof.toggle(false)
  assert.equal(roof.time, mid)
  roof.step(0.1)
  assert.ok(roof.time < mid)
  roof.cancelLook()
  camera.azimuth = -2.5
  roof.step(6)
  assert.equal(camera.azimuth, -2.5)
  assert.equal(roof.time, 0)
  roof.toggle(false)
  roof.finish()
  assert.equal(roof.time, roofDuration)
  roof.toggle(true)
  assert.equal(roof.time, 0)
  roof.toggle(true)
  assert.equal(roof.time, roofDuration)
  roof.clear()
  assert.equal(roof.time, 0)
  assert.equal(roof.active, false)
})
