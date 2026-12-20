import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, PerspectiveCamera, Vector3 } from 'three'
import { panels } from '../inspection.js'
import { rackDuration } from '../rack.js'
import { aboardAt, awayAt, bikeOuting, hello, helloAt, ridePanels } from '../ride.js'
import { makePassenger } from './passenger.js'
import { noticeCamera, passengerLife } from './passengerLife.js'
import { highwayRate } from '../drive/entrance.js'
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
    assert.equal(ride.caption, 'Unloading bikes')
    events.length = 0
    for (let t = 0; t < awayAt + 1; t += dt) {
      if (!ride.step(dt, false, false, audio)) break
      const exit = ride.passenger - aboardAt
      assert.ok(exit > 0 && ride.boarding)
      assert.ok(ride.time < rackDuration)
      assert.equal(ride.following, false)
      assert.equal(ride.frameTime, rackDuration)
      assert.equal(ride.frameDoor, 0)
      if (exit > 1.8 && exit < 2.8) assert.ok(ride.time > 1.42, 'door and bikes move together')
      if (exit > 4.81) assert.equal(ride.time, 0)
      const { hatch, frontRight } = ridePanels(ride.passenger)
      assert.equal(hatch, 0)
      if (exit > 1.8 && exit < 3.7) assert.equal(frontRight, 1)
      if (exit > 4.45) assert.equal(frontRight, 0)
    }
    assert.deepEqual(events, [
      ['frontRight', true],
      ['frontRight', false],
    ])
    assert.equal(ride.time + ride.passenger + ride.closeUp, 0)
    assert.equal(ride.stowed, true)
  }
})

test('unloading holds the chosen shot, respects manual changes and keeps the pair in the trunk', () => {
  for (const [azimuth, route] of [
    [2.36, 'around'],
    [-2.36, 'across'],
    [0, 'across'],
    [-1.57, 'forward'],
  ]) {
    const view = camera()
    const ride = bikeOuting(view)
    ride.toggle(true)
    const chosen = { azimuth, elevation: 0.28, zoom: 1.23 }
    Object.assign(view, chosen)
    ride.toggle(false)
    assert.equal(ride.route, route)
    ride.step(2.1, false, false)
    assert.deepEqual(view, chosen)
    assert.equal(ride.frameTime, rackDuration)
    assert.equal(ride.closeUp, 0)
    ride.cancelLook()
    view.azimuth += 0.65
    ride.step(3.4, false, false)
    assert.equal(ride.time, 0)
    const walking = ride.passenger
    ride.openHatch()
    assert.equal(ride.passenger, walking)
    assert.equal(
      ride.step(2.5, false, false, null, () => true),
      true,
    )
    assert.equal(ride.route, route)
    assert.equal(
      ride.step(0.05, false, false, null, () => false),
      false,
    )
    assert.equal(ride.passenger, 0)
    assert.deepEqual(view, { ...chosen, azimuth: azimuth + 0.65 })
    assert.equal(ride.frameTime, rackDuration)
    ride.openHatch()
    assert.equal(ride.stowed, true)
    ride.toggle(false)
    assert.equal(ride.stowed, false)
    assert.equal(ride.frameTime, 0)
    ride.clear()
    assert.equal(ride.stowed, false)
  }
})

test('removal during a loading close-up freezes its actual framing', () => {
  const view = camera()
  const ride = bikeOuting(view)
  ride.toggle(false)
  for (let i = 0; i < 126; i++) ride.step(0.1, false, false)
  const chosen = { ...view }
  const mounted = ride.time
  assert.ok(mounted > 0 && mounted < rackDuration)
  assert.equal(ride.closeUp, 1)
  ride.toggle(false)
  ride.step(3, false, false)
  assert.equal(ride.time, 0)
  assert.equal(ride.frameTime, mounted)
  assert.equal(ride.closeUp, 1)
  assert.deepEqual(view, chosen)
  ride.clear()
  assert.equal(ride.frameTime + ride.closeUp, 0)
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
    for (let i = 0; i < 310; i++) ride.step(0.1, false, false)
    assert.equal(ride.time + ride.passenger, 0)
    assert.ok(!ride.active)
  }
  for (const reduced of [false, true]) {
    ride.toggle(reduced)
    if (!reduced) ride.finish()
    assert.equal(ride.time, rackDuration)
    assert.equal(ride.passenger, aboardAt)
    assert.ok(!ride.following && !ride.boarding)
    cam.azimuth = -1.29
    ride.toggle(reduced)
    if (!reduced) ride.finish()
    assert.equal(ride.time + ride.passenger, 0)
    assert.equal(cam.azimuth, -1.29)
    assert.equal(ride.stowed, true)
    ride.clear()
    assert.equal(ride.stowed, false)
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
  for (const t of [7.98, 8.09, 10.04, 10.23, 10.32]) {
    passenger.pose(t)
    const hinge = new Vector3(...panels.frontRight.pivot)
    const handle = t < 9 ? new Vector3(0.046, 1.048, -0.929) : new Vector3(-0.559, 0.928, -0.675)
    handle
      .sub(hinge)
      .applyAxisAngle(new Vector3(0, 1, 0), panels.frontRight.angle * ridePanels(t).frontRight)
      .add(hinge)
    assert.ok(palms[t < 9 ? 0 : 1].distanceTo(handle) < 0.018, 'contact at ' + t)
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

test('passenger is five foot four with grounded steps and opposing arm swing', () => {
  const actor = makePassenger(new Group())
  const box = new Box3().setFromObject(actor.root, true)
  assert.ok(Math.abs(box.min.y) < 0.001)
  assert.ok(Math.abs(box.max.y - box.min.y - 64 * 0.0254) < 0.0001)
  const feet = [new Vector3(), new Vector3()]
  const delta = new Vector3()
  for (const [start, end] of [
    [0.1, 2.6],
    [4.1, 6.5],
    [aboardAt + 4.6, aboardAt + 7.8],
  ]) {
    for (let t = start; t < end; t += 1 / 30) {
      actor.pose(t)
      actor.left.ankle.getWorldPosition(feet[0])
      actor.right.ankle.getWorldPosition(feet[1])
      assert.ok(Math.min(feet[0].y, feet[1].y) < 0.094, 'supporting ankle at ' + t)
      assert.ok(Math.max(feet[0].y, feet[1].y) < 0.16, 'swing clearance at ' + t)
      if (t > aboardAt + 5) {
        const forward = new Vector3(-1, 0, 0).applyQuaternion(actor.root.quaternion)
        const spread = delta.subVectors(...feet).dot(forward)
        if (Math.abs(spread) > 0.35)
          assert.ok(
            delta.subVectors(...actor.palms).dot(forward) * spread < 0,
            'counter swing at ' + t,
          )
      }
    }
  }
})

test('removal swings feet out in turn, follows the door and walks beyond the held frame', () => {
  const actor = makePassenger(new Group())
  const { root, group, palms, left, right, helmets } = actor
  const pose = (t) => actor.pose(aboardAt + t)
  pose(0)
  const seat = root.position.clone()
  pose(0.001)
  assert.ok(root.position.distanceTo(seat) < 0.001)
  pose(2.43)
  assert.ok(right.ankle.getWorldPosition(new Vector3()).y < 0.08)
  assert.ok(left.ankle.getWorldPosition(new Vector3()).y > 0.48)
  pose(3.53)
  assert.ok(root.position.z < -1.32 && root.position.y > 0.85)
  const hinge = new Vector3(...panels.frontRight.pivot)
  for (const t of [1.01, 1.26, 1.49, 3.7, 3.88, 4.02]) {
    pose(t)
    const handle = t < 2 ? new Vector3(-0.559, 0.928, -0.675) : new Vector3(0.137, 1.18, -0.9)
    handle
      .sub(hinge)
      .applyAxisAngle(
        new Vector3(0, 1, 0),
        panels.frontRight.angle * ridePanels(aboardAt + t).frontRight,
      )
      .add(hinge)
    assert.ok(palms[1].distanceTo(handle) < 0.018, 'contact at ' + t)
  }
  for (const route of ['forward', 'across', 'around']) {
    for (let t = 0.1; t < awayAt; t += 0.1) {
      actor.pose(aboardAt + t, null, true, route)
      assert.ok(root.position.x < 0.5, 'stay clear of the hitch')
      if (t > 4.6 && root.position.x > -2.4) assert.ok(root.position.z < -1.35)
    }
    assert.ok(root.position.length() > 18)
  }
  // Even instant removal after a carried pose restores both helmets, with
  // straps released, while only the passenger disappears.
  actor.pose(1.3)
  actor.pose(0, null, true)
  assert.ok(group.visible && !root.visible)
  assert.equal(helmets.length, 2)
  for (const [i, h] of helmets.entries()) {
    assert.ok(h.visible)
    assert.deepEqual(h.position.toArray(), [1.923, 0.75, i ? -0.187 : 0.187])
    assert.equal(h.children[1].morphTargetInfluences[0], 0)
  }
  actor.pose(1)
  assert.ok(root.visible)
})

test('Drive has distinct looks, irregular blinks and stable paused or reduced poses', () => {
  const pose = (seconds, options = {}) =>
    passengerLife({ elapsed: seconds * highwayRate, ...options })
  const camera = pose(2.9)
  assert.ok(camera.yaw + camera.twist > 0.54 && camera.yaw + camera.twist < 0.75)
  assert.ok(pose(7).yaw < -0.4 && pose(13.3).yaw > 0.65)
  assert.ok(pose(17.2).pitch > 0.19)
  assert.ok(pose(1.95).eyes > 0.26 && pose(1.95).yaw < 0.09)
  const blinks = []
  for (let frame = 0; frame < 40 * 60; frame++) {
    const seconds = frame / 60
    if (pose(seconds).blink > 0.85 && pose(seconds - 1 / 60).blink <= 0.85) blinks.push(seconds)
  }
  const gaps = blinks.slice(1).map((v, i) => v - blinks[i])
  assert.ok(blinks.length >= 9 && Math.min(...gaps) < 0.5 && Math.max(...gaps) > 4)
  assert.deepEqual(pose(10.7, { paused: true }), pose(10.7))
  assert.deepEqual(pose(10.7, { reduced: true }), passengerLife(null))
  assert.equal(pose(10.7, { intro: { parking: true, clock: 1.7, time: 8.1 } }).raise, 0)
})

test('looking over draws a brief glance, blink and smile without locking her to the camera', () => {
  const poses = []
  for (const lens of ['dash', 'phone', 'side']) {
    const drive = { elapsed: 6.8 * highwayRate }
    const before = passengerLife(drive)
    noticeCamera(drive, lens)
    assert.deepEqual(passengerLife(drive), before)
    const sample = (t) => {
      drive.elapsed = (6.8 + t) * highwayRate
      return passengerLife(drive)
    }
    assert.ok(sample(0.35).blink > 0.95)
    const look = sample(1.5)
    poses.push(look.yaw + look.twist)
    assert.ok(look.smile > 0.9)
    noticeCamera(drive, lens)
    assert.deepEqual(passengerLife(drive), look)
    assert.deepEqual(sample(3.3), passengerLife({ elapsed: drive.elapsed }))
  }
  assert.ok(poses[0] > 0.45 && poses[0] < poses[1] && poses[1] < poses[2] && poses[2] > 1)
  for (const flag of ['paused', 'reduced', 'intro']) {
    const drive = { elapsed: 1, [flag]: true }
    noticeCamera(drive, 'dash')
    assert.equal(drive.passengerLook, undefined)
  }
})

test('the longer brush follows her hair from temple to shoulder before returning to her lap', () => {
  const actor = makePassenger(new Group())
  const at = (t) => {
    actor.pose(aboardAt, { elapsed: t * highwayRate })
    return actor.face.worldToLocal(actor.palms[0].clone())
  }
  const start = at(4.93),
    end = at(5.95)
  assert.ok(start.y - end.y > 0.14 && end.z > start.z)
  assert.ok(at(7).y < -0.4)
})

test('hair tuck follows the temple with a low elbow and comes back to rest', () => {
  const actor = makePassenger(new Group())
  const v = new Vector3()
  const position = (seconds) => {
    actor.pose(aboardAt, { elapsed: seconds * highwayRate, preset: 'driver' })
    actor.group.updateMatrixWorld(true)
    return actor.face.worldToLocal(actor.palms[0].clone())
  }
  for (const start of [9.61, 34.02, 46.02]) {
    const last = new Vector3()
    for (let i = 0; i <= 75; i++) {
      position(start + i / 30)
      const p = actor.left.elbow.getWorldPosition(v)
      assert.ok(p.y < 1.14 && p.z < 0, 'elbow stays below the shoulder on her side')
      if (i) assert.ok(p.distanceTo(last) < 0.06, 'continuous elbow trajectory')
      last.copy(p)
      assert.ok(actor.palms[1].y < 0.87)
    }
    const arrive = position(start + 0.76),
      tuck = position(start + 1.45)
    assert.ok(arrive.z > 0.1 && arrive.z < 0.12 && Math.abs(arrive.y) < 0.015)
    assert.ok(tuck.x > arrive.x + 0.035 && tuck.z > arrive.z)
    assert.ok(position(start + 2.5).y < -0.4)
  }
})

test('seated shoulder width, crown height and hand positions fit the smaller frame', () => {
  const actor = makePassenger(new Group())
  actor.pose(aboardAt)
  const { left, right, root } = actor
  const a = left.shoulder.getWorldPosition(new Vector3())
  const b = right.shoulder.getWorldPosition(new Vector3())
  const width = a.distanceTo(b)
  assert.ok(width > 0.27 && width < 0.29)
  assert.ok(a.y > 1.07 && a.y < 1.1)
  const crown = new Box3().setFromObject(root, true).max.y
  assert.ok(crown > 1.37 && crown < 1.4)
  assert.ok(actor.palms.every((hand) => hand.y > 0.838 && hand.y < 0.86))
})

test('a single Hi matches the caption and the smile outlasts the syllable', () => {
  const ride = bikeOuting(camera())
  ride.toggle(false)
  ride.step(helloAt + 0.18, false, false)
  assert.equal(ride.caption, '“Hi!”')
  assert.deepEqual(hello.cues, [[0, 'Hi!']])
  const actor = makePassenger(new Group())
  const mouth = []
  actor.face.userData.speak = (jaw, round, smile) => mouth.push({ jaw, round, smile })
  actor.pose(ride.passenger)
  actor.pose(helloAt + hello.duration)
  actor.pose(aboardAt)
  assert.ok(mouth[0].jaw > 0.5 && mouth[0].smile > 0.75)
  assert.equal(mouth[1].jaw + mouth[1].round, 0)
  assert.ok(mouth[1].smile > 0.6)
  assert.equal(mouth[2].smile, 0)
})
