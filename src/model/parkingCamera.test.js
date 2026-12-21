import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { followPearl } from './freeCamera.js'
import { parkingCamera } from './parkingCamera.js'

// Exercise an asymmetric aim point so rotating just the camera, without
// rotating the loaded garage framing with it, cannot pass the handoff test.
function frameCamera(camera, view, a, e, zoom, opened, inside, rack) {
  assert.equal(view, 'exterior')
  const radius = Math.max(9, 15 / camera.aspect) / zoom
  const target = new Vector3(0.43 * rack, 1.02, 0.16)
  camera.fov = 17.7
  camera.position
    .set(-Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e))
    .multiplyScalar(radius)
    .add(target)
  camera.lookAt(target)
  camera.updateProjectionMatrix()
}

const options = { frameCamera, rackTime: 3.85, roofTime: 4 }
const up = new Vector3(0, 1, 0)
function project(point, camera, width, height) {
  camera.updateMatrixWorld()
  const { x, y } = point.clone().project(camera)
  return [(1 + x) * width / 2, (1 - y) * height / 2]
}

test('Park lands on the same garage pixels after turns, including portrait and a resize', () => {
  for (const [width, height, top, measured] of [
    [390, 844, 85, 390],
    [1280, 720, 42, 1280],
    [844, 390, 0, 390],
  ]) {
    const lens = new PerspectiveCamera(36, width / height)
    lens.userData.viewportHeight = height
    const frame = { width: measured, height: height - 150, top }
    const saved = { azimuth: 0.64, elevation: 0.082, zoom: 1.2 }
    const car = { yaw: -18.2, chase: -18.3, speed: 0, parking: { camera: saved, frame } }
    followPearl(lens, car, 1, 1, 1 / 60)
    parkingCamera(lens, car, 1, options)
    const h = measured === width ? frame.height : height
    const target = new PerspectiveCamera(36, width / h)
    frameCamera(target, 'exterior', saved.azimuth, saved.elevation, saved.zoom, {}, false, 1)
    for (const point of [new Vector3(-2, 0.3, 0.8), new Vector3(2, 1.6, -0.8)]) {
      const [x, y] = project(point, target, width, h)
      const [px, py] = project(point.applyAxisAngle(up, car.yaw), lens, width, height)
      assert.ok(Math.abs(px - x) < 1e-7)
      assert.ok(Math.abs(py - y - top) < 1e-7)
    }
  }
})

test('Chase keeps a continuous exterior arc when settling past the opposite heading', () => {
  for (const yaw of [0, -8.5, 34.5]) {
    const camera = { azimuth: -0.49, elevation: 0.082, zoom: 1 }
    const car = { yaw, chase: yaw, speed: 0, parking: { camera, frame: null } }
    const lens = new PerspectiveCamera(36, 390 / 844)
    let previous
    for (let i = 0; i <= 120; i++) {
      followPearl(lens, car, 1, 1, 1 / 60)
      const from = lens.position.clone()
      parkingCamera(lens, car, i / 120, options)
      if (!i) assert.ok(lens.position.equals(from))
      assert.ok(lens.position.length() > 4 && lens.position.y > 0)
      if (previous) assert.ok(lens.quaternion.angleTo(previous) < 0.08)
      previous = lens.quaternion.clone()
    }
  }
})
