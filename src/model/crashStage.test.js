import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { advanceCrashTest, contactTime, createCrashTest } from '../crashTest.js'
import { frameCrashCamera } from './crashStage.js'

function sample(seconds, shot = 'auto', inspect, reduced = false, aspect = 16 / 9) {
  const run = createCrashTest(1)
  run.shot = shot
  run.inspect = inspect
  advanceCrashTest(run, seconds)
  const view = new PerspectiveCamera(36, aspect)
  const opacity = frameCrashCamera(view, run, reduced)
  return { view, opacity }
}

test('Impact remains unobstructed at the side and the barrier fades before the final angle', () => {
  let { view, opacity } = sample(contactTime + 4.3)
  assert.equal(opacity, 1)
  for (let i = 1; i <= 150; i++) {
    const next = sample(contactTime + 4.3 + i / 60)
    assert.ok(next.opacity <= opacity && opacity - next.opacity < 0.03)
    assert.ok(next.view.quaternion.angleTo(view.quaternion) < 0.03)
    assert.ok(next.view.position.distanceTo(view.position) < 0.14)
    view = next.view
    opacity = next.opacity
  }
  assert.equal(opacity, 0)
  assert.ok(view.position.x < -4 && view.position.z > 3)
})

test('The final angle frames the buckled hood, back wheel and loose trim on phone and desktop', () => {
  for (const aspect of [320 / 740, 390 / 844, 1, 16 / 9, 844 / 390]) {
    const { view } = sample(14, 'auto', undefined, false, aspect)
    const points = [
      [-1.76, 1.52, -0.86],
      [-1.72, 0.2, 1.02],
      [1.36, 0.1, 0.92],
      [2.3, 1.3, 0.86],
      [-1, 0.05, 2.32],
    ]
    for (const xyz of points) {
      const p = new Vector3(...xyz).project(view)
      assert.ok(Math.abs(p.x) < 0.93 && Math.abs(p.y) < 0.93 && Math.abs(p.z) < 1)
    }
  }
})

test('Inspect starts without a jump, wraps, clamps elevation and zoom, and leaves the playhead alone', () => {
  const base = sample(14).view
  const start = sample(14, 'auto', { yaw: 0, pitch: 0, zoom: 1 }).view
  assert.ok(base.matrixWorld.equals(start.matrixWorld))
  assert.ok(base.projectionMatrix.equals(start.projectionMatrix))
  const extreme = sample(14, 'auto', { yaw: 2 * Math.PI, pitch: 20, zoom: 28 }).view
  const limit = sample(14, 'auto', { yaw: 0, pitch: 0.95, zoom: 2.6 }).view
  assert.ok(extreme.position.distanceTo(limit.position) < 1e-8)
  assert.ok(Math.abs(extreme.fov - limit.fov) < 1e-8)
  assert.ok(limit.fov < start.fov && limit.position.y < 7.9)
  const low = sample(14, 'auto', { yaw: -3, pitch: -20, zoom: -1 }).view
  assert.ok(low.position.y > 0.8 && low.fov > start.fov)
  for (const shot of ['auto', 'dummy', 'side']) {
    const replay = sample(0, shot, { yaw: 1.2, zoom: 2.4 })
    assert.equal(replay.opacity, 1)
    assert.ok(replay.view.matrixWorld.equals(sample(0, shot).view.matrixWorld))
  }
})

test('The dummy, trackside and reduced-motion cameras stay fixed after impact', () => {
  for (const shot of ['dummy', 'side', 'auto']) {
    const fixed = shot === 'auto'
    const impact = sample(contactTime, shot, undefined, fixed)
    const result = sample(14, shot, undefined, fixed)
    assert.equal(result.opacity, 1)
    assert.ok(result.view.matrixWorld.equals(impact.view.matrixWorld))
  }
})

test('Unzoomed orbit keeps the body in frame through a full turn, including overhead', () => {
  const run = createCrashTest(1)
  advanceCrashTest(run, 14)
  for (const aspect of [390 / 844, 16 / 9, 844 / 390]) {
    const view = new PerspectiveCamera(36, aspect)
    for (const pitch of [-0.26, 0, 0.25, 0.6, 0.95]) {
      for (let i = 0; i < 36; i++) {
        run.inspect = { yaw: Math.PI * i / 18, pitch, zoom: 1 }
        frameCrashCamera(view, run, false)
        for (const [x, y] of [[-1.8, 0.2], [-1.8, 1.55], [1.82, 1.73], [2.3, 0.2], [2.24, 1.46]]) {
          for (const side of [-0.95, 0.95]) {
            const p = new Vector3(x, y, side).project(view)
            assert.ok(Math.abs(p.x) < 0.97 && Math.abs(p.y) < 0.97 && Math.abs(p.z) < 1)
          }
        }
      }
    }
  }
})
