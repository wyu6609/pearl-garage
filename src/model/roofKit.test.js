import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Group, Vector3, Raycaster } from 'three'
import { panels } from '../inspection.js'
import { barTop, barX, roofSequence, roofDuration, roofPose } from '../roofKit.js'
import { makeRoofKit } from './roofBox.js'

test('Motion 3 XL Low fits the published envelope including hardware below the load face', () => {
  const car = new Group(),
    pose = makeRoofKit(car)
  const box = car.getObjectByName('Thule Motion 3 XL Low')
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
  assert.ok(barX[1] - barX[0] >= 23 * 0.0254 && barX[1] - barX[0] <= 36.8 * 0.0254)
  assert.ok(panels.hatch.pivot[0] - barX[0] > 52.1 * 0.0254)
  pose(roofDuration)
  assert.ok(box.visible)
  const bounds = new Box3().setFromObject(box, true)
  const size = bounds.getSize(new Vector3()).divideScalar(0.0254)
  assert.ok(size.distanceTo(new Vector3(84.8, 14, 35)) < 0.001)
  assert.ok(Math.abs(bounds.max.y - barTop - 0.3048) < 1e-5)
  // Sample the recessed tray above the roof antenna, including its raised tip.
  const up = new Vector3(0, 1, 0)
  for (const x of [1.414, 1.445, 1.476, 1.493]) {
    const ray = new Raycaster(new Vector3(x, 1.756, 0), up)
    const floor = ray.intersectObject(box, true)[0]
    assert.ok(floor && floor.distance > 0.015 && floor.distance < 0.16)
  }
  pose(1)
  assert.ok(!box.visible && bars.visible)
  pose(0)
  assert.ok(!box.visible && !bars.visible)
})

test('a deployed tent keeps its ladder feet and contact shadow planted as ride height changes', () => {
  const car = new Group()
  const pose = makeRoofKit(car)
  let footprint
  for (const height of [0, -0.168, -0.12, 0.075, 0]) {
    car.position.y = height
    pose(roofDuration, 'tent', 1, 0, height)
    const feet = car.getObjectByName('Rubber feet')
    const base = feet.getWorldPosition(new Vector3())
    footprint ??= base
    assert.ok(Math.abs(base.y) < 1e-6 && base.distanceTo(footprint) < 1e-6)
    const shadow = feet.children[0]
    assert.ok(shadow.visible && Math.abs(shadow.getWorldPosition(new Vector3()).y - 0.001) < 1e-6)
  }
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

test('the Motion 3 pivots on the far rail and the luggage never moves with the lid', () => {
  const car = new Group()
  const pose = makeRoofKit(car)
  const lid = car.getObjectByName('Motion 3 lid')
  const position = (z) => new Vector3(0, 52, z).applyMatrix4(lid.matrixWorld)
  let luggage
  for (const side of [-1, 1]) {
    pose(4.3, 'box', 0, side)
    assert.equal(Math.abs(lid.rotation.x), 0)
    pose(roofDuration)
    car.updateMatrixWorld(true)
    const hinge = position(-425 * side)
    const edge = position(425 * side)
    let lift = 0
    for (const amount of [0.1, 0.2, 0.5, 0.85, 1]) {
      pose(roofDuration, 'box', 0, amount * side)
      car.updateMatrixWorld(true)
      assert.ok(hinge.distanceTo(position(-425 * side)) < 1e-8)
      const height = position(425 * side).y - edge.y
      assert.ok(height >= lift)
      if (amount === 0.1) assert.equal(height, 0)
      else {
        const bag = car.getObjectByName('Champagne suitcase')
        luggage ??= bag.matrixWorld.clone()
        assert.ok(luggage.equals(bag.matrixWorld))
      }
      lift = height
    }
    assert.ok(lift > 0.5 && lift < 0.6)
    pose(roofDuration)
    car.updateMatrixWorld(true)
    assert.ok(position(425 * side).distanceTo(edge) < 1e-8)
    const visible = []
    car.traverseVisible((o) => visible.push(o.name))
    assert.ok(!visible.includes('Roof box luggage'))
    const bounds = new Box3().setFromObject(lid.parent, true)
    assert.ok(Math.abs(bounds.max.y - barTop - 0.3048) < 1e-5)
  }
})
