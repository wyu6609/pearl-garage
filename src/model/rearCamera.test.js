import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { createFreeDrive, stepFreeDrive } from '../freeDrive.js'
import { freeCockpit } from './freeCamera.js'
import { backupLens, rearPath } from './rearCamera.js'
import { seatedEye, tabletCenter } from './sightlines.js'

test('both yellow rails predict the actual sweep of the rear bumper in a held turn', () => {
  for (const turn of [-1, -0.34, 0, 0.34, 1]) {
    // Settle the front wheels before backing away. No motion yet.
    const car = stepFreeDrive(createFreeDrive(), 6, 0, turn)
    const steer = car.steer
    for (let i = 0; i < 60; i++) {
      // Use a parking speed below the high-speed steering limiter.
      stepFreeDrive(car, 1 / 30, -0.6, turn)
      for (const z of [-0.95, 0, 0.95]) {
        const measured = new Vector3(2.322, 0, z)
          .applyAxisAngle(new Vector3(0, 1, 0), car.yaw)
          .add(new Vector3(car.x, 0, car.z))
        assert.ok(measured.distanceTo(rearPath(steer, -car.distance, z)) < 1e-6)
      }
    }
    assert.ok(car.distance < -3)
  }
})

test('mirrored monitor shows left as left, with fixed stop and width markers in frame', () => {
  const lens = backupLens()
  const project = (a, d, z = 0) => {
    const ndc = rearPath(a, d, z).project(lens)
    assert.ok(Math.abs(ndc.x) < 1 && Math.abs(ndc.y) < 1 && Math.abs(ndc.z) < 1)
    return { x: (1 - ndc.x) / 2, y: (1 - ndc.y) / 2 }
  }
  for (const distance of [0.24, 0.5, 1, 3]) {
    const centre = project(0, distance).x
    assert.ok(project(0, distance, 0.95).x < centre)
    assert.ok(project(0, distance, -0.95).x > centre)
    assert.ok(project(0.51, distance).x < centre)
    assert.ok(project(-0.51, distance).x > centre)
  }
  assert.ok(project(0, 0.5).y > project(0, 1).y)
  assert.ok(project(0, 1).y > project(0, 3).y)
})

test('reverse preserves the Drive POV and manual zoom frames the whole backup display', () => {
  for (const aspect of [320 / 740, 390 / 844, 1, 16 / 9, 844 / 390]) {
    const camera = new PerspectiveCamera(36, aspect)
    const car = { preset: 'cabin', reverse: false, monitor: false }
    const frame = () => {
      freeCockpit(camera, car, [], 1 / 60)
      camera.updateMatrixWorld()
      assert.ok(camera.position.equals(seatedEye))
    }
    frame()
    const start = camera.projectionMatrix.clone()
    const rotation = camera.quaternion.clone()
    const startFov = camera.getEffectiveFOV()
    car.reverse = true
    for (const focus of [false, true]) {
      car.monitor = focus
      for (let i = 0; i < 120; i++) frame()
      if (!focus) {
        assert.ok(camera.quaternion.equals(rotation))
        assert.ok(camera.projectionMatrix.equals(start))
        continue
      }
      for (const x of [-0.0855, 0.0855])
        for (const y of [-0.0515, 0.0515]) {
          const corner = new Vector3(...tabletCenter).add(new Vector3(0, y, x)).project(camera)
          assert.ok(Math.abs(corner.x) < 1 && Math.abs(corner.y) < 1 && Math.abs(corner.z) < 1)
        }
    }
    assert.ok(camera.getEffectiveFOV() < startFov * 0.5)
    car.reverse = false
    for (let i = 0; i < 120; i++) frame()
    assert.ok(camera.quaternion.equals(rotation))
    assert.ok(camera.projectionMatrix.equals(start))
  }
})
