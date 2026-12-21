import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3, PerspectiveCamera } from 'three'
import { addDriver } from './driver.js'
import { makeDriverBody } from './driverBody.js'
import { makeWalker } from './walker.js'
import { cabinCamera } from './driverCamera.js'
import {
  mirrorCenter,
  mirrorFocus,
  mirrorNormal,
  rearMirrorRotation,
  seatedEye,
} from './sightlines.js'
import { cameras, constrainCabin, panels } from '../inspection.js'
import { hub, steeringAngle } from './steering.js'
import { createTrip, advance, presets } from '../drive/trip.js'
import { createFreeDrive, stepFreeDrive } from '../freeDrive.js'

test('Driver keeps the same fleece when boarding and the collar clears the first-person camera', () => {
  const walker = makeWalker()
  const body = makeDriverBody()
  const standing = walker.root.getObjectByName('Driver full-zip fleece')
  const seated = body.getObjectByName('Driver full-zip fleece')
  const label = seated.getObjectByName('Patagonia chest patch')
  const sleeve = walker.left.shoulder.children.find((part) => part.isMesh)
  assert.ok(seated.material.map.isTexture)
  for (const part of [standing, sleeve, seated]) {
    assert.equal(part.material.map, seated.material.map)
    const { position, uv } = part.geometry.attributes
    assert.equal(uv.count, position.count)
    assert.ok(uv.array.every(Number.isFinite))
  }
  body.userData.firstPerson(true)
  assert.ok(seated.geometry.drawRange.count < seated.geometry.index.count)
  assert.equal(label.visible, false)
  body.userData.firstPerson(false)
  assert.equal(seated.geometry.drawRange.count, Infinity)
  assert.equal(label.visible, true)
})

test('Steer, countersteer and settle in each lane', () => {
  for (const returning of [false, true]) {
    const drive = {
      reduced: true,
      speed: 22,
      yaw: 0.05,
      pass: { returning, started: 0, warning: 1.5, duration: 3 },
    }
    const angle = (t) => steeringAngle({ ...drive, elapsed: 1.5 + t * 3 })
    assert.equal(angle(-0.1), 0)
    assert.equal(Math.sign(angle(0.2)), returning ? -1 : 1)
    assert.equal(angle(0.5), 0)
    assert.equal(Math.sign(angle(0.8)), returning ? 1 : -1)
    assert.equal(angle(1), 0)
  }
})

function driverRig() {
  const body = new Group()
  const wheel = new Group()
  wheel.name = 'steering-wheel'
  wheel.position.copy(hub)
  body.add(wheel)
  const update = addDriver(body)
  const camera = new PerspectiveCamera()
  const hands = ['left-grip', 'right-grip'].map((name) => body.getObjectByName(name))
  const grip = new Vector3()
  const checkGrips = () => {
    for (const aspect of [390 / 844, 390 / 550, 1280 / 600]) {
      camera.aspect = aspect
      cabinCamera(camera, ...presets.cabin, 1, true)
      camera.updateMatrixWorld()
      for (const hand of hands) {
        hand.getWorldPosition(grip)
        assert.ok(Math.abs(grip.distanceTo(hub) - 0.174) < 1e-6)
        grip.project(camera)
        assert.ok(Math.abs(grip.x) < 0.9 && Math.abs(grip.y) < 0.85 && Math.abs(grip.z) < 1)
      }
    }
  }
  return { body, wheel, update, hands, checkGrips }
}

test('Both grips stay on the rim and in view throughout a highway pass', () => {
  const { body, wheel, update, hands, checkGrips } = driverRig()
  const drive = createTrip()
  let maxTurn = 0
  for (let frame = 0; frame < 600; frame++) {
    advance(drive, 0.1)
    update(drive, true, false)
    maxTurn = Math.max(maxTurn, Math.abs(steeringAngle(drive)))
    checkGrips()
  }
  assert.ok(maxTurn > 0.1)
  update(null, true, true)
  const visible = () => {
    let count = 0
    body.traverseVisible((obj) => {
      if (hands.includes(obj)) count++
    })
    return count
  }
  assert.equal(visible(), 0)
  update(drive, false, false)
  assert.equal(visible(), 2)
  assert.ok(body.getObjectByName('driver-head').visible)
  for (const pov of [false, true]) {
    update(null, pov, false)
    assert.equal(visible(), 0)
    for (const name of ['driver-head', 'driver-body', 'right-shoe', 'left-shoe'])
      assert.ok(!body.getObjectByName(name).visible)
    assert.ok(body.getObjectByName('brake-pad').visible)
  }
  assert.equal(wheel.quaternion.w, 1)
  body.traverse((obj) => {
    if (!obj.isMesh) return
    for (const a of Object.values(obj.geometry.attributes))
      assert.ok(a.array.every(Number.isFinite))
  })
})

test('Free drive keeps hands on the rim and in view through full steering travel', () => {
  const { body, update, checkGrips } = driverRig()
  for (const side of [-1, 1]) {
    const car = { ...createFreeDrive(), free: true, elapsed: 0 }
    let angle = 0
    for (const input of [0.2, 0.6, 0.8, 1]) {
      stepFreeDrive(car, 1, 0, input * side)
      update({ ...car, brake: car.brakePressure, yaw: car.steer }, true, false)
      assert.ok(-side * steeringAngle(car) > angle)
      angle = Math.abs(steeringAngle(car))
      checkGrips()
    }
    assert.ok(angle > 0.9 && angle < 1)
    assert.ok(!body.getObjectByName('driver-head').visible)
    for (const part of ['driver-body', 'left-shoe', 'right-shoe'])
      assert.ok(body.getObjectByName(part).visible)
  }
})

test('Right shoe follows each pad through its travel while the left foot stays planted', () => {
  const { body, update } = driverRig()
  const find = (name) => body.getObjectByName(name)
  const position = (name) => find(name).getWorldPosition(new Vector3())
  const ball = () => find('right-shoe').localToWorld(new Vector3(-0.196, 0, 0))
  const drive = createTrip()
  update(null, false, false)
  const resting = position('left-shoe')
  for (const [foot, pad, pressure] of [
    [0, 'accelerator-pad', 'throttle'],
    [1, 'brake-pad', 'brake'],
  ]) {
    const start = position(pad)
    drive.foot = foot
    for (let i = 0; i <= 10; i++) {
      drive[pressure] = i / 10
      update(drive, true, false)
      assert.ok(position('left-shoe').distanceTo(resting) < 1e-6)
      assert.ok(ball().distanceTo(position(pad)) < 1e-6)
      assert.ok(Math.abs(position('right-shoe').y - resting.y) < 1e-6)
    }
    assert.ok(start.x - position(pad).x > 0.04)
    assert.ok(start.y - position(pad).y > 0.01)
    drive[pressure] = 0
    update(null, false, false)
    assert.ok(start.distanceTo(position(pad)) < 1e-6)
  }
})

test('Cabin stops at either shoulder in Park and Drive, including after repeated drags', () => {
  const limit = (82 * Math.PI) / 180
  for (const preset of [undefined, 'cabin']) {
    for (let angle = -360; angle <= 360; angle += 2) {
      const input = { azimuth: (angle * Math.PI) / 180, elevation: Math.sign(angle) * Math.PI }
      constrainCabin(input, preset)
      assert.ok(Math.abs(input.azimuth) <= limit)
      if (Math.abs(angle) > 82) assert.equal(input.azimuth, Math.sign(angle) * limit)
      if (preset) assert.ok(input.elevation >= -0.72 && input.elevation <= 0.52)
      else assert.ok(input.elevation >= -1.06 && input.elevation <= 0.98)
    }
  }
})

test('mirror focus follows each front door around its hinge', () => {
  const camera = new PerspectiveCamera(60, 16 / 9)
  for (const side of [1, -1]) for (const opening of [0.5, 1]) {
    const { pivot, angle } = side > 0 ? panels.frontLeft : panels.frontRight
    const center = new Vector3(...pivot)
    const point = mirrorCenter(side).sub(center)
      .applyAxisAngle(new Vector3(0, 1, 0), angle * opening).add(center)
    const { azimuth, elevation, zoom } = mirrorFocus(side, camera.aspect, opening)
    cabinCamera(camera, azimuth, elevation, zoom, true)
    camera.updateMatrixWorld()
    point.project(camera)
    assert.ok(Math.hypot(point.x, point.y) < 1e-6)
  }
})

test('Each mirror reflects its lane, with the same seated eye at every zoom level', () => {
  const camera = new PerspectiveCamera()
  for (const side of [1, -1, 0]) {
    const point = mirrorCenter(side)
    const reflection = point
      .clone()
      .sub(seatedEye)
      .normalize()
      .reflect(mirrorNormal(side).normalize())
    assert.ok(reflection.x > 0)
    assert.ok(Math.abs(point.z + (10 * reflection.z) / reflection.x - 3.66 * side) < 0.1)
    for (const aspect of [390 / 844, 390 / 550, 1280 / 600, 844 / 390]) {
      const focus = mirrorFocus(side, aspect)
      const clamped = { ...focus }
      constrainCabin(clamped, 'cabin')
      assert.deepEqual(clamped, focus)
      camera.aspect = aspect
      for (const zoom of [1, focus.zoom]) {
        cabinCamera(camera, focus.azimuth, focus.elevation, zoom, true)
        camera.updateMatrixWorld()
        assert.ok(camera.position.equals(seatedEye))
        const projected = point.clone().project(camera)
        assert.ok(
          Math.abs(projected.x) < 1e-6 && Math.abs(projected.y) < 1e-6 && Math.abs(projected.z) < 1,
        )
      }
    }
  }
})

test('The rearview mirror housing clears the frame and controls in both forward views', () => {
  const camera = new PerspectiveCamera()
  const center = mirrorCenter(0)
  assert.ok(center.y - seatedEye.y > 0.06)
  for (const [width, height] of [
    [296, 320],
    [366, 346],
    [390, 550],
    [390, 844],
    [568, 188],
    [844, 258],
    [820, 715],
    [1024, 600],
    [1280, 615],
  ]) {
    camera.aspect = width / height
    camera.userData.viewportHeight = height
    for (const driving of [false, true]) {
      cabinCamera(camera, ...(driving ? presets : cameras).cabin, 1, driving)
      camera.updateMatrixWorld()
      // Bound the casing, including its rounded corners and lower switch.
      for (const x of [-0.048, 0])
        for (const y of [-0.047, 0.041])
          for (const z of [-0.13, 0.13]) {
            const p = new Vector3(x, y, z)
              .applyEuler(rearMirrorRotation)
              .add(center)
              .project(camera)
            assert.ok(Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.95 && Math.abs(p.z) < 1)
            if (driving) assert.ok(((1 - p.y) * height) / 2 >= (height < 300 ? 52 : 60))
          }
    }
  }
})

test('Free Drive moves the selector only in the right hand while the left keeps steering', () => {
  const {
    update,
    hands: [left, right],
    checkGrips,
  } = driverRig()
  const car = { ...createFreeDrive(), elapsed: 0, preset: 'cabin', gear: 'P' }
  const pose = () => {
    car.shift = car.select(car)
    return update(car, true, false)
  }
  assert.deepEqual(pose(), { reach: 0, travel: 0 })
  const hand = new Vector3(),
    lever = new Vector3()
  let previous = 0
  for (const [gear, detent] of [
    ['R', 0.018],
    ['D', 0.054],
    ['P', 0],
  ]) {
    car.requestedGear = gear
    const start = car.elapsed
    let moved = false,
      released = false
    for (let f = 0; f <= 135; f++) {
      car.elapsed = start + f * 0.01
      car.steer = 0.51 * Math.sin(car.elapsed * 6)
      const { reach, travel } = pose()
      assert.ok(Math.abs(left.getWorldPosition(hand).distanceTo(hub) - 0.174) < 1e-7)
      if (right.morphTargetInfluences[0] > 0.95) released = true
      assert.ok(Math.abs(travel - previous) <= 0.005)
      if (travel !== previous) {
        moved = true
        assert.equal(reach, 1)
        // Centre of the padded grip on the console's sloping slide.
        const x = -0.41 + (0.065 + travel) * Math.cos(0.235) + 0.121 * Math.sin(0.235)
        const y = 0.753 - (0.065 + travel) * Math.sin(0.235) + 0.121 * Math.cos(0.235)
        lever.set(x, y, -0.046)
        assert.ok(right.getWorldPosition(hand).distanceTo(lever) < 1e-6)
      }
      previous = travel
    }
    assert.equal(previous, detent)
    assert.ok(moved && released)
    assert.equal(right.morphTargetInfluences[0], 0)
    checkGrips()
  }
})

test('Gear reversals, reset and reduced motion cannot strand a hand on the console', () => {
  const { update, checkGrips } = driverRig()
  const car = { ...createFreeDrive(), elapsed: 0, preset: 'cabin', gear: 'P' }
  const step = (elapsed, gear) => {
    Object.assign(car, { elapsed, gear })
    car.shift = car.select(car)
    return update(car, true, false)
  }
  step(0, 'P')
  step(0.1, 'D')
  const mid = { ...step(0.57, 'D') }
  assert.ok(mid.travel > 0 && mid.travel < 0.054)
  assert.deepEqual(step(0.57, 'R'), mid)
  assert.deepEqual(step(0.81, 'R'), { reach: 1, travel: 0.018 })
  const returning = { ...step(1.24, 'R') }
  assert.ok(returning.reach > 0 && returning.reach < 1)
  assert.deepEqual(step(1.24, 'P'), returning)
  assert.deepEqual(step(0, 'P'), { reach: 0, travel: 0 })
  checkGrips()
  car.reduced = true
  assert.deepEqual(step(0.1, 'D'), { reach: 0, travel: 0.054 })
  checkGrips()
})
