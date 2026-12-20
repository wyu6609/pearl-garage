import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3, PerspectiveCamera } from 'three'
import { addDriver } from './driver.js'
import { cabinCamera } from './driverCamera.js'
import { hub, steeringAngle } from './steering.js'
import { createTrip, advance, presets } from '../drive/trip.js'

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

test('Both grips stay on the rim and in view throughout a highway pass', () => {
  const body = new Group()
  const wheel = new Group()
  wheel.name = 'steering-wheel'
  wheel.position.copy(hub)
  body.add(wheel)
  const update = addDriver(body)
  const camera = new PerspectiveCamera()
  const drive = createTrip()
  const hands = ['left-grip', 'right-grip'].map((name) => body.getObjectByName(name))
  const grip = new Vector3()
  let maxTurn = 0
  for (let frame = 0; frame < 600; frame++) {
    advance(drive, 0.1)
    update(drive, true, false)
    maxTurn = Math.max(maxTurn, Math.abs(steeringAngle(drive)))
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
  update(null, false, false)
  assert.equal(visible(), 2)
  assert.equal(wheel.quaternion.w, 1)
  body.traverse((obj) => {
    if (!obj.isMesh) return
    for (const a of Object.values(obj.geometry.attributes))
      assert.ok(a.array.every(Number.isFinite))
  })
})

test('Right shoe follows each pad through its travel while the left foot stays planted', () => {
  const body = new Group()
  const wheel = new Group()
  wheel.name = 'steering-wheel'
  wheel.position.copy(hub)
  body.add(wheel)
  const update = addDriver(body)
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
