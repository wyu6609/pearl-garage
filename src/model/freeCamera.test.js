import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { createFreeDrive } from '../freeDrive.js'
import { addDriver } from './driver.js'
import { followPearl, freeCockpit } from './freeCamera.js'
import { freeLookAt, panFreeCamera } from '../freeLook.js'
import { cabinCamera, pedalCamera } from './driverCamera.js'
import { presets } from '../drive/trip.js'
import { mirrorCenter, mirrorFocus, seatedEye, tabletFocus } from './sightlines.js'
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

test('Free Drive exactly matches Drive Mode cabin POV at rest and while looking around', () => {
  for (const [width, height] of [[320, 740], [390, 844], [744, 1010], [844, 390], [1920, 1080], [1090, 710]]) {
    const camera = new PerspectiveCamera(36, width / height)
    const drive = new PerspectiveCamera(36, width / height, 0.024, 600)
    camera.userData.viewportHeight = drive.userData.viewportHeight = height
    const car = { ...createFreeDrive(), preset: 'cabin', look: freeLookAt('cabin') }
    assert.deepEqual(Object.values(car.look), presets.cabin)
    for (const [dx, dy] of [[0, 0], [width * 0.25, 0], [-width * 0.5, height * 0.1], [0, -height * 0.3]]) {
      panFreeCamera(car.look, 'cabin', dx, dy, width, height)
      freeCockpit(camera, car, presets.pedals, 1 / 60)
      cabinCamera(drive, car.look.azimuth, car.look.elevation, 1, true)
      assert.ok(camera.position.equals(seatedEye))
      assert.ok(camera.position.equals(drive.position))
      assert.ok(camera.quaternion.equals(drive.quaternion))
      assert.ok(camera.projectionMatrix.equals(drive.projectionMatrix))
    }
  }
})

test('camera drags respect the shared cabin and pedal limits and can be centered', () => {
  for (const [preset, limits] of [['cabin', [-1.43116998663535, 1.43116998663535, -0.72, 0.52]], ['pedals', [-1.255, -0.355, -0.65, 0.18]]]) {
    const look = freeLookAt(preset)
    panFreeCamera(look, preset, 10000, 10000, 400, 800)
    assert.ok(Math.abs(look.azimuth - limits[1]) < 0.002)
    assert.equal(look.elevation, limits[3])
    panFreeCamera(look, preset, -10000, -10000, 400, 800)
    assert.ok(Math.abs(look.azimuth - limits[0]) < 0.002)
    assert.equal(look.elevation, limits[2])
    assert.deepEqual(Object.values(freeLookAt(preset)), presets[preset])
  }
})

test('pedal camera pans from the same Drive Mode preset', () => {
  const car = { ...createFreeDrive(), preset: 'pedals', look: freeLookAt('pedals') }
  const camera = new PerspectiveCamera(36, 1)
  const expected = new PerspectiveCamera(36, 1, 0.012, 600)
  panFreeCamera(car.look, 'pedals', 40, -30, 400, 800)
  freeCockpit(camera, car, presets.pedals, 1 / 60)
  pedalCamera(expected, car.look.azimuth, car.look.elevation, 1)
  assert.ok(camera.position.equals(expected.position))
  assert.ok(camera.quaternion.equals(expected.quaternion))
  assert.ok(camera.projectionMatrix.equals(expected.projectionMatrix))
})

test('explicit monitor uses the shared display sightline and returns to the last panned view', () => {
  const camera = new PerspectiveCamera(36, 390 / 844)
  const expected = new PerspectiveCamera(36, 390 / 844, 0.024, 600)
  const car = { ...createFreeDrive(), preset: 'cabin', look: freeLookAt('cabin'), reverse: true }
  panFreeCamera(car.look, 'cabin', 50, 100, 390, 844)
  freeCockpit(camera, car, presets.pedals, 1 / 60)
  const initial = camera.quaternion.clone()
  car.monitor = true
  const { azimuth, elevation, zoom } = tabletFocus(camera.aspect)
  for (let i = 0; i < 120; i++) freeCockpit(camera, car, presets.pedals, 1 / 60)
  cabinCamera(expected, azimuth, elevation, zoom, true)
  assert.ok(camera.quaternion.equals(expected.quaternion))
  assert.ok(camera.projectionMatrix.equals(expected.projectionMatrix))
  car.monitor = false
  for (let i = 0; i < 120; i++) freeCockpit(camera, car, presets.pedals, 1 / 60)
  assert.ok(camera.quaternion.equals(initial))
})

test('manual exterior orbit does not change the car heading or tracking', () => {
  const camera = new PerspectiveCamera(36, 16 / 9)
  const car = { yaw: 1.2, chase: 1.2, speed: 12, look: freeLookAt('chase') }
  followPearl(camera, car, 0, 0, 1 / 60)
  const initial = camera.position.clone()
  panFreeCamera(car.look, 'chase', 240, 100, 1200, 800)
  followPearl(camera, car, 0, 0, 1 / 60)
  assert.notDeepEqual(camera.position, initial)
  assert.equal(car.yaw, 1.2)
  assert.equal(car.chase, 1.2)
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

test('Free Drive and Drive cabin share the same visible driver body and hands', () => {
  const body = new Group()
  const wheel = new Group()
  wheel.name = 'steering-wheel'
  wheel.position.copy(hub)
  body.add(wheel)
  const update = addDriver(body)
  const car = { ...createFreeDrive(), preset: 'cabin', elapsed: 0 }
  const jacket = body.getObjectByName('Driver full-zip fleece')
  update(car, true, false)
  assert.equal(jacket.visible, true)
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
  const driveVisible = new Set()
  body.traverseVisible((part) => driveVisible.add(part.name))
  assert.deepEqual(driveVisible, visible)
})

test('Free Drive can check both physical mirrors by turning from the seated eye', () => {
  for (const aspect of [320 / 740, 390 / 844, 1, 16 / 9, 844 / 390]) {
    for (const side of [-1, 1]) {
      const camera = new PerspectiveCamera(36, aspect)
      const look = mirrorFocus(side, aspect)
      freeCockpit(camera, {preset: 'cabin', look}, [], 1 / 60)
      camera.updateMatrixWorld()
      assert.ok(camera.position.equals(seatedEye))
      const p = mirrorCenter(side).project(camera)
      assert.ok(Math.abs(p.x) < 0.02 && Math.abs(p.y) < 0.02 && Math.abs(p.z) < 1)
    }
  }
})

test('the parking view frames the steering grips and all selector positions', () => {
  const body = new Group()
  const wheel = new Group()
  wheel.name = 'steering-wheel'
  wheel.position.copy(hub)
  body.add(wheel)
  const update = addDriver(body)
  const hand = body.getObjectByName('right-grip')
  const left = body.getObjectByName('left-grip')
  const point = new Vector3()
  for (const aspect of [320 / 740, 390 / 844, 375 / 667, 1, 1.2, 16 / 9, 844 / 390]) {
    const camera = new PerspectiveCamera(36, aspect)
    const car = { ...createFreeDrive(), preset: 'cabin', parking: { elapsed: 1, duration: 0.5 } }
    freeCockpit(camera, car, [], 1 / 60)
    camera.updateMatrixWorld()
    for (const target of ['D','R','D','P']) {
      car.requestedGear = target
      for (let i = 0; i < 90; i++) {
        car.shift = car.select(car)
        update(car, true, false)
        for (const obj of [hand, left]) {
          obj.getWorldPosition(point).project(camera)
          assert.ok(Math.abs(point.x) < 0.96 && Math.abs(point.y) < 0.91 && Math.abs(point.z) < 1,
            [aspect, target, i, obj.name, point.toArray()].join(' '))
        }
        car.elapsed += 1/60
      }
    }
  }
})
