import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { createFreeDrive } from '../freeDrive.js'
import { addDriver } from './driver.js'
import { followPearl, freeCockpit, useMirrorInsets } from './freeCamera.js'
import { mirrorCenter, seatedEye, tabletCenter } from './sightlines.js'
import { hub } from './steering.js'

test('Free Drive chase leaves space around Pearl and cargo at rest, at speed and in reverse', () => {
  const up = new Vector3(0, 1, 0)
  for (const aspect of [390 / 844, 1, 16 / 9]) {
    const camera = new PerspectiveCamera(36, aspect)
    for (const [speed, lag] of [
      [0, 0.55],
      [12, 0],
      [5, 0.5],
      [-5, 0.33],
    ]) {
      for (const loaded of [0, 1]) {
        const yaw = 1.2
        const car = { yaw, chase: yaw - lag, speed }
        followPearl(camera, car, loaded, loaded, 1 / 60)
        camera.updateMatrixWorld()
        assert.equal(camera.fov, 36)
        // Bound the bumpers, roof and, when fitted, the rear bikes and closed roof box.
        const corners = [
          [-2.32, 0],
          [-2.32, 1.72],
          [2.32, 0],
          [2.32, 1.72],
        ]
        if (loaded) corners.push([3.11, 0.19], [3.11, 1.6], [-0.6, 2.11], [1.6, 2.11])
        for (const [x, y] of corners)
          for (const z of [-1.05, 1.05]) {
            const p = new Vector3(x, y, z).applyAxisAngle(up, yaw).project(camera)
            assert.ok(
              Math.abs(p.x) < 0.75 && Math.abs(p.y) < 0.52 && Math.abs(p.z) < 1,
              `Tight framing at ${speed} m/s, aspect ${aspect}, loaded ${loaded}`,
            )
          }
      }
    }
  }
})

test('Landscape Free Drive frames both wing mirrors, the rearview and the road from one eye', () => {
  const car = { ...createFreeDrive(), preset: 'cabin' }
  for (const aspect of [1.2, 1090 / 710, 16 / 9, 844 / 390, 3]) {
    const camera = new PerspectiveCamera(36, aspect)
    freeCockpit(camera, car, [], 1 / 60)
    camera.updateMatrixWorld()
    assert.ok(camera.position.equals(seatedEye))
    const ahead = seatedEye
      .clone()
      .add(new Vector3(-10, 0, 0))
      .project(camera)
    assert.ok(Math.abs(ahead.x) < 0.12 && Math.abs(ahead.y) < 0.3)
    for (const side of [-1, 0, 1]) {
      // Enclose each glass face, including the different toe-in of the two wings.
      const depth = side < 0 ? 0.05 : side ? 0.026 : 0
      for (const u of [-1, 1])
        for (const v of [-1, 1]) {
          const offset = new Vector3(depth * u, 0.066 * v, (side ? 0.103 * side : 0.12) * u)
          const p = mirrorCenter(side).add(offset).project(camera)
          assert.ok(Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.8 && Math.abs(p.z) < 1)
        }
    }
  }
})

test('portrait cabin keeps hands, wheel and screen in view without a stretched vertical lens', () => {
  for (const aspect of [320 / 740, 390 / 844, 375 / 667, 744 / 1010, 1]) {
    const camera = new PerspectiveCamera(36, aspect)
    const car = { ...createFreeDrive(), preset: 'cabin' }
    freeCockpit(camera, car, [], 1 / 60)
    camera.updateMatrixWorld()
    assert.ok(useMirrorInsets(aspect))
    assert.ok(camera.fov < 118)
    assert.ok(camera.position.equals(seatedEye))
    for (const p of [
      seatedEye.clone().add(new Vector3(-10, 0, 0)),
      hub.clone(),
      new Vector3(...tabletCenter),
      hub.clone().add(new Vector3(0, 0.09, 0.18)),
      hub.clone().add(new Vector3(0, 0.09, -0.18)),
    ]) {
      p.project(camera)
      assert.ok(Math.abs(p.x) < 0.9 && Math.abs(p.y) < 0.6 && Math.abs(p.z) < 1)
    }
  }
})

test('automatic P, R and D shifts never pan or zoom the seated view', () => {
  for (const aspect of [320 / 740, 390 / 844, 1, 16 / 9, 844 / 390]) {
    const camera = new PerspectiveCamera(36, aspect)
    const drive = { ...createFreeDrive(), preset: 'cabin' }
    freeCockpit(camera, drive, [], 1 / 60)
    const rotation = camera.quaternion.clone()
    const projection = camera.projectionMatrix.clone()
    for (const gear of ['R', 'D', 'R', 'P']) {
      drive.reverse = gear === 'R'
      drive.gear = gear
      for (let i = 0; i < 90; i++) {
        freeCockpit(camera, drive, [], 1 / 60)
        assert.ok(camera.position.equals(seatedEye))
        assert.ok(camera.quaternion.equals(rotation))
        assert.ok(camera.projectionMatrix.equals(projection))
      }
    }
  }
})

test('Only the wide Free Drive cabin hides the chest while keeping hands and lap', () => {
  const body = new Group()
  const wheel = new Group()
  wheel.name = 'steering-wheel'
  wheel.position.copy(hub)
  body.add(wheel)
  const update = addDriver(body)
  const car = { ...createFreeDrive(), preset: 'cabin', elapsed: 0 }
  const jacket = body.getObjectByName('Driver full-zip fleece')
  update(car, true, false)
  assert.equal(jacket.visible, false)
  const visible = new Set()
  body.traverseVisible((part) => visible.add(part.name))
  for (const name of ['driver-body', 'left-grip', 'right-grip', 'left-shoe', 'right-shoe'])
    assert.ok(visible.has(name))
  update(car, false, false)
  assert.equal(jacket.visible, true)
  update({ ...car, preset: 'pedals' }, true, false)
  assert.equal(jacket.visible, true)
  update({ ...car, free: false }, true, false)
  assert.equal(jacket.visible, true)
})
