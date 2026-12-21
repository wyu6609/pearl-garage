import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { createFreeDrive } from '../freeDrive.js'
import { addDriver } from './driver.js'
import { followPearl, freeCockpit } from './freeCamera.js'
import { freeLookAt, freeViews, nextFreeView, panFreeCamera } from '../freeLook.js'
import { cabinCamera } from './driverCamera.js'
import { presets } from '../drive/trip.js'
import { mirrorCenter, mirrorFocus, seatedEye, tabletFocus } from './sightlines.js'
import { hub } from './steering.js'

const viewports = [[320, 740], [390, 844], [768, 1024], [768, 768], [844, 390], [980, 565], [1920, 1080]]
const up = new Vector3(0, 1, 0)

test('Chase frames the road above Pearl, leaving clearance for the cargo and HUD', () => {
  for (const [width, height] of viewports) {
    const camera = new PerspectiveCamera(36, width / height)
    camera.userData.viewportHeight = height
    followPearl(camera, createFreeDrive(), 0, 0, 1 / 60)
    camera.updateMatrixWorld()
    const bay = new Vector3(-25, 4.8, 12).project(camera)
    assert.ok(Math.abs(bay.x) < 0.95 && Math.abs(bay.y) < 0.95)
    for (const speed of [0, 5, 17, -5]) {
      for (const loaded of [0, 1]) {
        const yaw = 1.2
        const car = { yaw, speed, look: freeLookAt('chase') }
        followPearl(camera, car, loaded, loaded, 1 / 60)
        camera.updateMatrixWorld()
        const project = (x, y, z) => new Vector3(x, y, z).applyAxisAngle(up, yaw).project(camera)
        const center = project(0, 0.83, 0)
        assert.ok(center.y < -0.09 && center.y > -0.4)
        for (const distance of [11, 18, 40]) {
          const road = project(-distance, 0, 0)
          assert.ok(Math.abs(road.x) < 0.08 && road.y > 0 && road.y < 0.92)
        }
        const corners = [[-2.32, 0], [-2.32, 1.72], [2.32, 0], [2.32, 1.72]]
        if (loaded) corners.push([3.11, 0.19], [3.11, 1.6], [-0.6, 2.11], [1.6, 2.11])
        for (const [x, y] of corners)
          for (const z of [-1.05, 1.05]) {
            const p = project(x, y, z)
            assert.ok(Math.abs(p.x) < 0.8 && Math.abs(p.y) < 0.8 && Math.abs(p.z) < 1)
          }
      }
    }
  }
})

test('Towing keeps both roofs, the turning trailer and the bumper in the chase frame', () => {
  for (const [width, height] of viewports) {
    const camera = new PerspectiveCamera(36, width / height)
    camera.userData.viewportHeight = height
    for (const azimuth of [0, -0.6, Math.PI / 2, Math.PI]) {
      const car = { speed: 14, yaw: 1.2, looking: true, look: { azimuth, elevation: 0 } }
      followPearl(camera, car, 0, 1, 1 / 60, true)
      camera.updateMatrixWorld()
      const project = (point) => point.applyAxisAngle(up, car.yaw).project(camera)
      const inside = (point) => {
        const p = project(point)
        assert.ok(Math.abs(p.x) < 0.96 && Math.abs(p.y) < 0.85 && Math.abs(p.z) < 1)
      }
      for (const sign of [-1, 1]) {
        inside(new Vector3(-2.32, 0, sign * 1.05))
        inside(new Vector3(1.62, 2.22, sign * 1.05))
        for (const turn of [-1, -0.3, 0, 0.3, 1]) {
          for (const y of [0, 2.06]) {
            const corner = new Vector3(3.74, y, sign * 1.03).applyAxisAngle(up, turn)
            corner.x += 2.58
            inside(corner)
          }
        }
      }
      if (azimuth === 0) {
        const roof = project(new Vector3(1, 1.72, 0))
        assert.ok(roof.y > project(new Vector3(3.5, 2.06, 0)).y)
      }
      car.zoom = 2.05
      followPearl(camera, car, 0, 1, 1 / 60, true)
      assert.ok(camera.position.distanceTo(new Vector3(2, 0.75, 0).applyAxisAngle(up, car.yaw)) > 5)
    }
  }
})

test('Chase follows bends across the heading wrap at low and high frame rates', () => {
  for (const hz of [24, 60, 120]) {
    const camera = new PerspectiveCamera(36, 390 / 844)
    const car = { yaw: 3, yawRate: 0.65, speed: 11, look: freeLookAt('chase') }
    for (let i = 0; i <= 2 * hz; i++) {
      const yaw = 3 + i * car.yawRate / hz
      car.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw))
      const previous = camera.quaternion.clone()
      followPearl(camera, car, 0, 0, 1 / hz)
      if (i) assert.ok(previous.angleTo(camera.quaternion) < 2.4 / hz)
    }
    camera.updateMatrixWorld()
    const ahead = new Vector3(-11, 0, 3.9).applyAxisAngle(up, car.yaw).project(camera)
    assert.ok(Math.abs(ahead.x) < 0.4 && ahead.y > 0)
    assert.ok(Math.abs(car.chase - car.yaw - 0.2) < 0.005)
  }
})

test('A drag holds while stopped or pressed, then eases back as the car moves', () => {
  for (const [width, height] of viewports) {
    let expected
    for (const hz of [24, 60, 120]) {
      const camera = new PerspectiveCamera(36, width / height)
      const look = freeLookAt('chase')
      const car = { speed: 0, yaw: 0, look }
      const step = () => followPearl(camera, car, 0, 0, 1 / hz)
      panFreeCamera(look, 'chase', width * 0.3, height * 0.3, width, height)
      const start = look.azimuth
      assert.ok(start < -0.75 && start > -1.6)
      for (let i = 0; i < hz; i++) step()
      assert.equal(look.azimuth, start)
      car.speed = 12
      car.looking = true
      for (let i = 0; i < hz; i++) step()
      assert.equal(look.azimuth, start)
      car.looking = false
      for (let i = 0; i < hz; i++) {
        const previous = camera.quaternion.clone()
        step()
        assert.ok(previous.angleTo(camera.quaternion) < 4 / hz)
      }
      assert.ok(look.azimuth < 0 && look.azimuth > -0.2)
      expected ??= look.azimuth
      assert.ok(Math.abs(look.azimuth - expected) < 1e-6)
      for (let i = 0; i < hz; i++) step()
      assert.ok(Math.abs(look.azimuth) < 0.001 && Math.abs(look.elevation) < 0.001)
    }
  }
})

test('Chase limits extreme drags and respects reduced motion', () => {
  const camera = new PerspectiveCamera(36, 16 / 9)
  const look = freeLookAt('chase')
  const car = { speed: 18, yaw: 0.4, yawRate: 1, reduced: true, look }
  for (const delta of [-10000, 10000]) {
    panFreeCamera(look, 'chase', delta, delta, 640, 480)
    const start = { ...look }
    followPearl(camera, car, 1, 1, 2)
    assert.ok(Math.abs(look.azimuth) <= Math.PI && look.elevation >= -0.27 && look.elevation <= 0.61)
    assert.ok(camera.position.y > 1)
    assert.deepEqual(look, start)
    assert.equal(car.chase, car.yaw)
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
      freeCockpit(camera, car, 1 / 60)
      cabinCamera(drive, car.look.azimuth, car.look.elevation, 1, true)
      assert.ok(camera.position.equals(seatedEye))
      assert.ok(camera.position.equals(drive.position))
      assert.ok(camera.quaternion.equals(drive.quaternion))
      assert.ok(camera.projectionMatrix.equals(drive.projectionMatrix))
    }
  }
})

test('Free Drive cycles only exterior and cabin, preserving Drive Mode footwell access', () => {
  assert.deepEqual(Object.keys(freeViews), ['chase', 'cabin'])
  assert.equal(nextFreeView('chase'), 'cabin')
  assert.equal(nextFreeView('cabin'), 'chase')
  assert.ok(presets.pedals)
})

test('camera drags respect the shared cabin limits and can be centered', () => {
  const look = freeLookAt('cabin')
  panFreeCamera(look, 'cabin', 10000, 10000, 400, 800)
  assert.ok(Math.abs(look.azimuth - 1.43117) < 0.002)
  assert.equal(look.elevation, 0.52)
  panFreeCamera(look, 'cabin', -10000, -10000, 400, 800)
  assert.ok(Math.abs(look.azimuth + 1.43117) < 0.002)
  assert.equal(look.elevation, -0.72)
  assert.deepEqual(Object.values(freeLookAt('cabin')), presets.cabin)
})

test('explicit monitor uses the shared display sightline and returns to the last panned view', () => {
  const camera = new PerspectiveCamera(36, 390 / 844)
  const expected = new PerspectiveCamera(36, 390 / 844, 0.024, 600)
  const car = { ...createFreeDrive(), preset: 'cabin', look: freeLookAt('cabin'), reverse: true }
  panFreeCamera(car.look, 'cabin', 50, 100, 390, 844)
  freeCockpit(camera, car, 1 / 60)
  const initial = camera.quaternion.clone()
  car.monitor = true
  const { azimuth, elevation, zoom } = tabletFocus(camera.aspect)
  for (let i = 0; i < 120; i++) freeCockpit(camera, car, 1 / 60)
  cabinCamera(expected, azimuth, elevation, zoom, true)
  assert.ok(camera.quaternion.equals(expected.quaternion))
  assert.ok(camera.projectionMatrix.equals(expected.projectionMatrix))
  car.monitor = false
  for (let i = 0; i < 120; i++) freeCockpit(camera, car, 1 / 60)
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
    freeCockpit(camera, drive, 1 / 60)
    const rotation = camera.quaternion.clone()
    const projection = camera.projectionMatrix.clone()
    for (const gear of ['R', 'D', 'R', 'P']) {
      drive.reverse = gear === 'R'
      drive.gear = gear
      for (let i = 0; i < 90; i++) {
        freeCockpit(camera, drive, 1 / 60)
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
  update({ ...car, free: false, preset: 'pedals' }, true, false)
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
      freeCockpit(camera, {preset: 'cabin', look}, 1 / 60)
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
    freeCockpit(camera, car, 1 / 60)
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

test('Chase zoom changes distance without flipping the sightline or crossing the car',()=>{
 for(const [w,h] of viewports) {
   const camera=new PerspectiveCamera(36,w/h)
   const car=createFreeDrive()
   const distances=[]
   for(const zoom of [.64,1,2.05]){
     car.zoom=zoom
     followPearl(camera,car,0,0,1/60)
     distances.push(camera.position.length())
     assert.ok(camera.position.x>3.1)
   }
   assert.ok(distances[0]>distances[1] && distances[1]>distances[2])
 }
})
