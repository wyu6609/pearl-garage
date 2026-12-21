import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Matrix4, PerspectiveCamera, Vector3 } from 'three'
import {
  advanceCrashTest,
  contactTime,
  createCrashTest,
  seekCrashTest,
  frontalBody,
} from '../crashTest.js'
import { frameCrashCamera, inside, splitCabin } from './labCamera.js'
import { sectionMatrix } from './shellFailure.js'
import { frontalOffsets } from './crushPanels.js'
import { makeCrashDummy } from './crashDummy.js'
import { makeTestOccupants } from './testOccupants.js'

function runAt(time, side, shot = 'auto', mph) {
  const run = createCrashTest(1, side, mph)
  if (time === 'ready') run.phase = 'ready'
  else advanceCrashTest(run, time)
  run.shot = shot
  return run
}

function inView(camera, x, y, z) {
  const p = new Vector3(x, y, z).project(camera)
  assert.ok(
    Math.abs(p.x) < 0.99 && Math.abs(p.y) < 0.99 && Math.abs(p.z) < 1,
    [x, y, z, p.x, p.y].join(' '),
  )
}

test('The auto camera keeps both cars visible throughout both perpendicular launches', () => {
  for (const aspect of [390 / 844, 1, 16 / 9, 844 / 390]) {
    const camera = new PerspectiveCamera(36, aspect)
    for (const side of [-1, 1]) {
      for (const mph of [5, 50, 100, 150])
        for (let i = 0; i <= 120; i++) {
          const run = runAt((i * contactTime) / 120, side, 'auto', mph)
          assert.equal(frameCrashCamera(camera, run, false), 0)
          for (const y of [0, 1.72]) {
            for (const x of [-2.32, 2.32]) for (const z of [-1, 1]) inView(camera, x, y, z)
            for (const x of [-1.18, 0.82])
              for (const z of [-2.32, 2.32]) inView(camera, x, y, run.strikerZ + z)
          }
        }
    }
  }
})

test('The final shot exposes the struck side and the fixed view holds the rail', () => {
  for (const side of [-1, 1]) {
    const camera = new PerspectiveCamera(36, 16 / 9)
    const run = runAt(14, side)
    frameCrashCamera(camera, run, false)
    assert.ok(camera.position.z * side > 4)
    assert.ok(camera.position.x < -1)
    inView(camera, -0.18, 0.63, side * 0.7)
    frameCrashCamera(camera, runAt(1, side, 'side'), false)
    const initial = camera.matrixWorld.clone()
    frameCrashCamera(camera, runAt(14, side, 'side'), false)
    assert.ok(camera.matrixWorld.equals(initial))
    frameCrashCamera(camera, runAt(14, side, 'dummy'), false)
    assert.ok(camera.position.x > -0.76 && camera.position.x < -0.32)
    assert.ok(Math.abs(camera.position.z) < 0.6)
  }
})

test('Dragging starts from the live shot and works before, during and after each test', () => {
  const camera = new PerspectiveCamera(36, 16 / 9)
  for (const side of [0, 1, -1]) {
    for (const time of ['ready', 0.6, 5, contactTime + 1, 14]) {
      for (const shot of ['auto', 'side', 'dummy']) {
        const run = runAt(time, side, shot)
        frameCrashCamera(camera, run, false)
        const start = camera.matrixWorld.clone()
        const projection = camera.projectionMatrix.clone()
        run.inspect = { yaw: 0, pitch: 0, zoom: 1 }
        frameCrashCamera(camera, run, false)
        assert.ok(camera.matrixWorld.equals(start))
        assert.ok(camera.projectionMatrix.equals(projection))
        run.inspect.yaw += 0.65
        run.inspect.pitch += 0.2
        frameCrashCamera(camera, run, false)
        assert.ok(!camera.matrixWorld.equals(start))
        if (shot === 'dummy')
          assert.ok(camera.position.distanceTo(new Vector3().setFromMatrixPosition(start)) < 1e-7)
        else inView(camera, 0, 0.77, 0)
        const fov = camera.getEffectiveFOV()
        run.inspect.zoom = 2
        frameCrashCamera(camera, run, false)
        assert.ok(camera.getEffectiveFOV() < fov)
        delete run.inspect
        frameCrashCamera(camera, run, false)
        assert.ok(camera.matrixWorld.equals(start))
      }
    }
  }
})

test('Both pairs of heads fit, cameras move with the cabin and each feed has its own controls', () => {
  for (const side of [0, 1, -1]) {
    const run = runAt(contactTime, side, 'dummy')
    for (const aspect of [0.76, 0.95, 1.18, 2]) {
      const camera = new PerspectiveCamera(36, aspect)
      inside(camera, run, false)
      const front = camera.matrixWorld.clone()
      for (const z of [-0.4, 0.4]) inView(camera, -0.13, 1.38, z)
      inside(camera, run, true)
      for (const z of [-0.406, 0.406]) inView(camera, 0.844, 1.398, z)
      const rear = camera.matrixWorld.clone()
      run.rearLook = { yaw: 0.45, pitch: -0.1, zoom: 1.8 }
      inside(camera, run, true)
      assert.equal(camera.zoom, 1.8)
      assert.ok(!camera.matrixWorld.equals(rear))
      inside(camera, run, false)
      assert.ok(camera.matrixWorld.equals(front))
      assert.equal(camera.zoom, 1)
      delete run.rearLook
    }
  }
})

test('The two viewports share a frame and restore the full canvas after drawing', () => {
  for (const [w, h] of [
    [391, 843],
    [1067, 612],
  ]) {
    const run = runAt(contactTime + 0.9, 1, 'dummy')
    const camera = new PerspectiveCamera(36, w / h)
    camera.layers.enable(2)
    camera.layers.enable(3)
    const mask = camera.layers.mask
    const rects = [],
      shots = []
    const renderer = {
      setViewport(...r) {
        rects.push(r)
      },
      setScissor() {},
      setScissorTest(value) {
        this.split = value
      },
      render(_, cam) {
        assert.equal(cam.layers.isEnabled(2), shots.length === 1)
        assert.equal(cam.layers.isEnabled(3), shots.length === 0)
        shots.push(cam.position.clone())
      },
    }
    splitCabin(renderer, null, camera, run, w, h)
    assert.equal(shots.length, 2)
    assert.equal(camera.layers.mask, mask)
    assert.ok(shots[0].distanceTo(shots[1]) > 0.83)
    assert.deepEqual(rects[2], [0, 0, w, h])
    assert.equal(rects[0][2] * rects[0][3] + rects[1][2] * rects[1][3], w * h)
    assert.equal(renderer.split, false)
    assert.equal(camera.aspect, w / h)
  }
})

test('Late inspection moves around a spinning vehicle and ends facing the struck doors', () => {
  const camera = new PerspectiveCamera(36, 16 / 9)
  for (const side of [-1, 1]) {
    for (const mph of [5, 50, 80, 100, 120, 125, 130, 150]) {
      const run = createCrashTest(1, side, mph)
      for (let i = 0; i <= 100; i++) {
        seekCrashTest(run, run.finish - 1.5 + (1.5 * i) / 100)
        const last = camera.position.clone()
        frameCrashCamera(camera, run, false)
        if (i) assert.ok(last.distanceTo(camera.position) < 0.46)
        assert.ok(Math.hypot(camera.position.x, camera.position.z) > 6)
        inView(camera, 0, 0.92, 0)
      }
      const offset = camera.position.clone().applyAxisAngle(new Vector3(0, 1, 0), -run.yaw)
      assert.ok(offset.z * side > 6 && offset.x < 0)
    }
  }
})

test('Both cabin lenses keep the four moving head meshes in frame at peak excursion', () => {
  const driver = makeCrashDummy()
  const passengers = makeTestOccupants()
  const vehicle = new Group()
  const body = new Group()
  vehicle.add(body)
  body.add(driver.root, passengers.root)
  const heads = [driver.root, ...passengers.root.children].map((seat) =>
    seat.getObjectByName('ATD head'),
  )
  const camera = new PerspectiveCamera(36, 1.4)
  const matrix = new Matrix4()
  const point = new Vector3()
  try {
    for (const mph of [5, 50, 85, 100, 125, 150]) {
      for (const side of [-1, 0, 1]) {
        const run = createCrashTest(1, side, mph)
        for (const time of [0, 0.078, 0.085, 0.09, 0.096, 0.105, 0.21, 0.36, 0.52, 0.63, 0.82]) {
          seekCrashTest(run, contactTime + (time <= 0.18 ? 20 * time : 3.6 + 4 * (time - 0.18)))
          const { x, y, pitch } = side ? { x: 0, y: 0, pitch: 0 } : frontalBody(run)
          const roll = run.roll ?? 0
          vehicle.rotation.y = run.yaw ?? 0
          body.rotation.set(roll, 0, pitch)
          body.position.set(x, y - 0.025 * Math.abs(roll), -0.46 * Math.sin(roll))
          driver.update(run, true)
          passengers.update(run, true)
          vehicle.updateMatrixWorld()
          for (const [index, head] of heads.entries()) {
            inside(camera, run, index >= 2)
            // The renderer remounts each row in its own shell frame after
            // rupture. Check all four seat locations in that frame.
            const relative = new Matrix4()
              .copy(body.matrixWorld)
              .invert()
              .multiply(head.matrixWorld)
            matrix
              .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
              .multiply(body.matrixWorld)
              .multiply(sectionMatrix(run, index >= 2))
              .multiply(relative)
            const vertices = head.geometry.attributes.position
            let bound = 0
            for (let i = 0; i < vertices.count; i++) {
              point.fromBufferAttribute(vertices, i).applyMatrix4(matrix)
              bound = Math.max(bound, Math.abs(point.x), Math.abs(point.y), Math.abs(point.z))
            }
            assert.ok(bound < 1, [index, side, mph, time, bound].join(' '))
          }
        }
      }
    }
  } finally {
    passengers.dispose()
    driver.dispose()
  }
})

test('Deep frontal crush keeps the wall contact and lifting rear axle in view', () => {
  for (const aspect of [390 / 844, 16 / 9, 844 / 390]) {
    const camera = new PerspectiveCamera(36, aspect)
    for (const mph of [100, 125, 150]) {
      for (const t of [0.1, 0.22, 0.32, 0.48]) {
        const run = runAt(contactTime + (t <= 0.18 ? 20 * t : 3.6 + 4 * (t - 0.18)), 0, 'auto', mph)
        frameCrashCamera(camera, run, false)
        const { pitch, x, y } = frontalBody(run)
        const { rearX } = frontalOffsets(run.crush)
        for (const [u, v, z] of [
          [-2.31 + run.crush, 0.36, 0.96],
          [1.345 + rearX, 0, 0.96],
          [1.81 + rearX, 1.65, 0.89],
          [2.22 + rearX, 0.84, 0.9],
        ]) {
          const point = new Vector3(u, v, z).applyMatrix4(sectionMatrix(run, u > 0))
          inView(
            camera,
            point.x * Math.cos(pitch) - point.y * Math.sin(pitch) + x,
            point.x * Math.sin(pitch) + point.y * Math.cos(pitch) + y,
            point.z,
          )
        }
      }
    }
  }
})

test('The crushed windshield is masked only during the interior replay, even on render failure', () => {
  const scene = new Group()
  const pane = new Group()
  pane.material = { name: 'windshield' }
  const cracks = new Group()
  cracks.name = 'Windscreen fractures'
  pane.add(cracks)
  scene.add(pane)
  const camera = new PerspectiveCamera(36, 16 / 9)
  camera.layers.enable(2)
  const mask = camera.layers.mask
  const run = runAt(16, 0, 'dummy', 150)
  const renderer = {
    setScissorTest() {},
    setScissor() {},
    setViewport() {},
    render() {
      assert.equal(pane.visible, false)
      assert.equal(cracks.visible, false)
      throw new Error('interrupted')
    },
  }
  assert.throws(() => splitCabin(renderer, scene, camera, run, 800, 464), /interrupted/)
  assert.equal(camera.layers.mask, mask)
  assert.equal(pane.visible, true)
  assert.equal(cracks.visible, true)
  assert.equal(camera.aspect, 16 / 9)
})
