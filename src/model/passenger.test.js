import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { panels } from '../inspection.js'
import { rackDuration } from '../rack.js'
import { aboardAt, bikeOuting, helloAt, ridePanels } from '../ride.js'
import { makePassenger } from './passenger.js'
import { cabinCamera } from './driverCamera.js'

const camera = () => ({ azimuth: 0.52, elevation: 0.1, zoom: 1 })
test('helmets, greeting, passenger door and hitch always run in order', () => {
  for (const dt of [1 / 60, 0.15]) {
    const ride = bikeOuting(camera()),
      events = []
    const audio = {
      panel: (part, open) => events.push([part, open]),
      step: () => {},
      say: (clip) => events.push(clip.key),
      helmets: () => events.push('helmets'),
    }
    ride.toggle(false)
    for (let t = 0; t < 1; t += dt) ride.step(dt, true, false, audio)
    assert.equal(ride.passenger, 0)
    for (let t = 0; t < 17; t += dt) {
      const moving = ride.step(dt, false, false, audio)
      const { hatch, frontRight } = ridePanels(ride.passenger)
      if (ride.time > 0) assert.equal(hatch + frontRight, 0)
      if (ride.passenger >= 2.25 && ride.passenger <= 3.86) assert.equal(hatch, 1)
      if (!moving) break
    }
    assert.deepEqual(events, [
      ['hatch', true],
      'helmets',
      ['hatch', false],
      'ride-hi',
      ['frontRight', true],
      ['frontRight', false],
    ])
    assert.equal(ride.passenger, aboardAt)
    assert.equal(ride.time, rackDuration)
    ride.toggle(false)
    for (let t = 0; t < 6; t += dt) ride.step(dt, false, false)
    assert.equal(ride.time + ride.passenger + ride.closeUp, 0)
  }
})

test('manual orbit, interruption, immediate Drive and reduced motion settle cleanly', () => {
  const cam = camera(),
    ride = bikeOuting(cam)
  ride.toggle(false)
  for (let i = 0; i < 30; i++) ride.step(0.1, false, false)
  assert.ok(ride.following)
  ride.cancelLook()
  cam.azimuth = 1.125
  for (let i = 0; i < 134; i++) ride.step(0.1, false, false)
  assert.equal(cam.azimuth, 1.125)
  assert.equal(ride.time, rackDuration)
  ride.clear()
  for (const t of [1, 3.1, 6, 7.7, 9.8, 12.4]) {
    ride.toggle(false)
    for (let i = 0; i < t; i += 0.1) ride.step(0.1, false, false)
    ride.toggle(false)
    for (let i = 0; i < 60; i++) ride.step(0.1, false, false)
    assert.equal(ride.time + ride.passenger, 0)
    assert.ok(!ride.active)
  }
  for (const reduced of [false, true]) {
    ride.toggle(reduced)
    if (!reduced) ride.finish()
    assert.equal(ride.time, rackDuration)
    assert.equal(ride.passenger, aboardAt)
    assert.ok(!ride.following && !ride.boarding)
    ride.clear()
  }
})

test('hands grip two separate straps, release on the cargo floor, wave and close the actual door', () => {
  const passenger = makePassenger(new Group())
  const { left, right, palms, helmets, root, group } = passenger
  assert.equal(helmets.length, 2)
  assert.notEqual(helmets[0], helmets[1])
  for (const t of [1.29, 1.94, 2.53, 2.88, 3.115]) {
    passenger.pose(t)
    for (let i = 0; i < 2; i++) {
      const h = helmets[i]
      const grip = new Vector3(0, 0.23, 0).applyQuaternion(h.quaternion).add(h.position)
      assert.ok(grip.distanceTo(palms[i]) < 0.001)
      if (t >= 2.53) assert.ok(h.position.y >= 0.75)
    }
  }
  for (let frame = 190; frame <= 280; frame++) {
    passenger.pose(frame / 100)
    for (const { position } of helmets) {
      if (position.x < 2.42 && Math.abs(position.z) < 0.78)
        assert.ok(position.y > 0.797, 'helmet clears the painted sill')
    }
  }
  passenger.pose(helloAt + 0.19)
  assert.ok(palms[1].y > 1.48)
  for (const t of [7.18, 7.29, 9.24, 9.43, 9.52]) {
    passenger.pose(t)
    const hinge = new Vector3(...panels.frontRight.pivot)
    const handle = t < 8 ? new Vector3(0.046, 1.048, -0.929) : new Vector3(-0.559, 0.928, -0.675)
    handle
      .sub(hinge)
      .applyAxisAngle(new Vector3(0, 1, 0), panels.frontRight.angle * ridePanels(t).frontRight)
      .add(hinge)
    assert.ok(palms[t < 8 ? 0 : 1].distanceTo(handle) < 0.018, 'contact at ' + t)
  }
  for (const t of [3.72, 6.4, 9.2, aboardAt]) {
    passenger.pose(t)
    for (const [i, h] of helmets.entries()) {
      assert.equal(h.position.y, 0.75)
      assert.ok(h.position.x < 1.95 && h.position.x > 1.8)
      assert.equal(Math.sign(h.position.z), i ? -1 : 1)
      assert.equal(h.children[1].morphTargetInfluences[0], 0)
    }
  }
  passenger.pose(aboardAt, { elapsed: 5.1 })
  assert.equal(root.position.z, -0.394)
  for (const leg of [left, right]) {
    const foot = leg.ankle.getWorldPosition(new Vector3())
    assert.ok(foot.z < -0.24 && foot.z > -0.63 && foot.x < -0.47)
  }
  group.traverse((o) => {
    if (o.geometry) assert.ok(o.geometry.attributes.position.array.every(Number.isFinite))
  })
  passenger.pose(0)
  assert.equal(group.visible, false)
})

test('both faces stay in frame on the phone and desktop dashboard camera', () => {
  for (const aspect of [390 / 844, 390 / 535, 1280 / 640, 1536 / 725]) {
    const lens = new PerspectiveCamera(45, aspect, 0.024, 600)
    cabinCamera(lens, 2.63, -0.153, 1, true, true, true)
    lens.updateMatrixWorld()
    for (const z of [-0.485, 0.485]) {
      for (const y of [1.23, 1.47]) {
        const p = new Vector3(-0.217, y, z).project(lens)
        assert.ok(Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.98 && Math.abs(p.z) < 1)
      }
    }
  }
})
