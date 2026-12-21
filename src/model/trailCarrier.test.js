import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { panels } from '../inspection.js'
import { backupLens, rearPath } from './rearCamera.js'
import { makeTrailCarrier, carrierEye } from './trailCarrier.js'
import { makeKo2Wheel, ko2Lugs, ko2Radius } from './ko2.js'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' versus ' + b)

function rig(t) {
  const wheel = makeKo2Wheel()
  const spare = wheel.clone()
  const { root, update, dispose } = makeTrailCarrier(spare)
  t.after(dispose)
  function pose(progress, open = 0, lift = 0.0738) {
    update(progress, open, lift)
    root.updateMatrixWorld(true)
    return spare.getWorldPosition(new T.Vector3())
  }
  return { wheel, spare, root, pose }
}

test('the spare rolls in on its tread, seats on its flange and clears the plate, lights and recovery pack', (t) => {
  const { wheel, spare, root, pose } = rig(t)
  const floor = pose(0.27)
  assert.ok(Math.abs(floor.y + 0.0738 - ko2Radius) < 1e-7)
  const roll = spare.rotation.z
  const later = pose(0.33)
  assert.ok(Math.abs(floor.z - later.z - (roll - spare.rotation.z) * ko2Radius) < 1e-6)
  assert.ok(pose(0.45).x > 2.93)
  const home = pose(1)
  assert.ok(home.z > 0 && Math.abs(home.x - 2.565) < 1e-6)
  assert.ok(new T.Vector3(0, 0, 1).applyQuaternion(spare.quaternion).x > 0.999)
  const bounds = new T.Box3().setFromObject(spare, true)
  const pack = new T.Box3().setFromObject(root.getObjectByName('Red recovery can'), true)
  assert.ok(bounds.min.z > pack.max.z && bounds.min.y > 0.49)
  // The inner lamp starts at z=370 mm and rises above the tread.
  assert.ok(Math.hypot(0.37 - home.z, 1.225 - home.y) > ko2Radius)
  assert.ok(pose(0.27).distanceTo(floor) < 1e-6)
  for (const height of [-0.04, 0, 0.0738]) {
    near(pose(0.27, 0, height).y + height, ko2Radius)
    near(pose(0.54, 0, height).distanceTo(home), 0)
  }
  pose(0.23)
  assert.ok(wheel.children.every((m) => m.material.opacity === 1))
  pose(0)
  assert.equal(root.visible, false)
  assert.ok(spare.children.every((m, i) => m.material === wheel.children[i].material))
})

test('the receiver aligns before pinning and the collar and can handle lock from outside', (t) => {
  const { root, pose } = rig(t)
  const lock = root.getObjectByName('Receiver lock pin')
  const can = root.getObjectByName('Red recovery can')
  for (const p of [0.16, 0.18, 0.205, 0.22, 0.205, 0.18, 0.16]) {
    pose(p)
    near(root.position.length(), 0)
    assert.equal(lock.visible, p > 0.16)
    const collar = lock.getObjectByName('Receiver pin collar')
    if (p > 0.16 && p < 0.22) {
      near(collar.getWorldPosition(new T.Vector3()).z, -0.116)
      assert.ok(lock.geometry.drawRange.count < lock.geometry.attributes.position.count)
    } else {
      assert.equal(collar, undefined)
      assert.equal(lock.geometry.drawRange.count, Infinity)
    }
  }
  pose(0.3)
  const handle = can.getObjectByName('Can quarter-turn handle')
  near(can.position.length(), 0)
  near(handle.rotation.x, Math.PI / 2)
  pose(0.31)
  near(handle.rotation.x, Math.PI / 4)
  pose(0.32)
  assert.equal(handle.parent, null)
  assert.equal(can.geometry.drawRange.count, Infinity)
})

test('the spare fits bare, torques five nuts once in a star, then receives the camera', (t) => {
  const { wheel, spare, root, pose } = rig(t)
  const original = spare.getObjectByName('Lug nuts')
  const camera = root.getObjectByName('Spare hub camera')
  const home = pose(1)
  for (const i of [0, 1, 2, 3, 4, 3, 2, 1, 0]) {
    const strike = 0.58 + i * 0.08
    near(pose(strike - 0.01).distanceTo(home), 0)
    assert.ok(!original.visible && !camera.visible)
    assert.ok(wheel.getObjectByName('Lug nuts').visible)
    const wrench = spare.getObjectByName('Cordless impact wrench')
    const nuts = wrench.parent.children.filter((obj) => obj.name === 'Spare threaded lug')
    const [x, y, z] = ko2Lugs[[0, 2, 4, 1, 3][i]]
    assert.equal(nuts.length, 5)
    near(wrench.position.x, x)
    near(wrench.position.y, y)
    near(wrench.position.z, nuts[i].position.z)
    const socket = wrench.getObjectByName('Rotating deep socket')
    assert.ok(nuts[i].rotation.z < 0 && nuts[i].position.z > z)
    near(wrench.rotation.z + socket.rotation.z, nuts[i].rotation.z)
    pose(strike)
    near(nuts[i].rotation.z, -20 * Math.PI)
    near(wrench.position.z, z)
    assert.equal(nuts.filter((n) => Math.abs(n.position.z - z) < 1e-6).length, i + 1)
    pose(strike + 0.03)
    assert.ok(wrench.position.z > z + 0.08)
  }
  for (const p of [0.53, 0.94, 0.995, 1, 0.53]) {
    pose(p)
    assert.equal(original.visible, p >= 0.94)
    assert.equal(camera.visible, p >= 0.94)
    assert.equal(spare.getObjectByName('Spare wheel service'), undefined)
    if (p >= 0.995) near(camera.position.x, 0)
  }
})

test('the receiver stays fixed, the loaded gate swings clear before the hatch rises', (t) => {
  const { root, pose } = rig(t)
  const lock = root.getObjectByName('Receiver lock pin')
  const pivot = root.getObjectByName('Passenger-side swing pivot')
  const closed = pose(1)
  const pin = lock.matrixWorld.clone()
  const pinBox = new T.Box3().setFromObject(lock, true)
  assert.ok(Math.abs((pinBox.min.x + pinBox.max.x) * 0.5 - 2.173) < 1e-6)
  assert.ok(Math.abs((pinBox.min.y + pinBox.max.y) * 0.5 - 0.232) < 1e-6)
  assert.ok(pose(1, 0.1).distanceTo(closed) < 1e-7)
  assert.ok(root.getObjectByName('Liftgate release').position.y > 0.04)
  for (const open of [0.25, 0.5, 0.75, 1]) {
    const position = pose(1, open)
    assert.ok(position.x > closed.x)
    assert.ok(lock.matrixWorld.equals(pin))
    assert.ok(
      Math.abs(position.distanceTo(pivot.position) - closed.distanceTo(pivot.position)) < 1e-7,
    )
  }
  const [x, y] = panels.hatch.pivot
  const point = new T.Vector3()
  // A liftgate vertex never sweeps farther than 0.979 m from the hinge.
  // Check all moving hardware within its width, including the inner rim.
  let closest = Infinity
  root.traverseVisible((m) => {
    if (!m.isMesh) return
    const pos = m.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)
      if (Math.abs(point.z) < 0.745)
        closest = Math.min(closest, Math.hypot(point.x - x, point.y - y))
    }
  })
  assert.ok(closest > 0.98)
  assert.ok(pose(1, 0).distanceTo(closed) < 1e-7)
})

test('the editable plate moves to the carrier and cleanup preserves all shared wheel and plate resources', () => {
  const body = new T.Group(),
    hatch = new T.Group()
  hatch.name = 'hatch'
  const plate = new T.Mesh(new T.PlaneGeometry(0.302, 0.14))
  plate.name = 'rear license plate'
  plate.userData.plate = true
  const label = plate.clone()
  label.name = 'rear plate frame wordmark'
  hatch.add(plate, label)
  const wheel = makeKo2Wheel()
  const { root, update, dispose } = makeTrailCarrier(wheel.clone())
  body.add(hatch, root)
  for (const mesh of [plate, ...wheel.children]) {
    for (const resource of [mesh.geometry, mesh.material])
      resource.addEventListener('dispose', () => assert.fail('disposed a borrowed resource'))
  }
  for (const progress of [1, 0, 1]) {
    update(progress)
    const moved = root.getObjectByName('Carrier rear license plate')
    assert.equal(plate.visible, !progress)
    assert.equal(label.visible, !progress)
    if (progress) {
      assert.ok(moved.userData.plate)
      assert.equal(moved.material, plate.material)
    } else assert.equal(moved, undefined)
  }
  dispose()
  assert.ok(plate.visible && label.visible)
  assert.deepEqual(body.children, [hatch])
})

test('the hub camera clears the spare and shows the guides measured from the extended rear', (t) => {
  const { root, pose } = rig(t)
  pose(1)
  const lens = backupLens(carrierEye)
  const ray = new T.Raycaster()
  for (let i = -4; i <= 4; i++) {
    for (let j = -4; j <= 4; j++) {
      ray.setFromCamera({ x: i * 0.24, y: j * 0.24 }, lens)
      assert.equal(ray.intersectObject(root).length, 0)
    }
  }
  lens.position.y += 0.0738
  lens.updateMatrixWorld()
  for (const d of [0.24, 0.5, 1, 3]) {
    for (const z of [-0.95, 0, 0.95]) {
      const point = rearPath(0, d, z, new T.Vector3(), carrierEye.x)
      assert.equal(point.x, carrierEye.x + d)
      point.project(lens)
      assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1)
    }
  }
})
