import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, PerspectiveCamera, Vector3 } from 'three'
import { panels } from '../inspection.js'
import { rackDuration } from '../rack.js'
import { aboardAt, approachTime, awayAt, bikeOuting, ridePanels } from '../ride.js'
import { makePassenger } from './passenger.js'
import { createPassengerIdle, noticeCamera, passengerLife } from './passengerLife.js'
import { highwayRate } from '../drive/entrance.js'
import { cabinCamera } from './driverCamera.js'

const camera = () => ({ azimuth: 0.52, elevation: 0.1, zoom: 1 })
test('both helmets load through the rear door as the rack goes on, without a greeting or liftgate', () => {
  for (const dt of [1 / 60, 0.15]) {
    const ride = bikeOuting(camera())
    const events = []
    const audio = {
      panel: (part, open) => events.push([part, open]),
      step: () => {},
      say: () => assert.fail('no spoken greeting'),
      helmets: () => events.push('helmets'),
    }
    ride.toggle(false)
    for (let t = 0; t < 1; t += dt) ride.step(dt, true, false, audio)
    assert.equal(ride.passenger, 0)
    let duration = 0,
      readyAt = 0
    for (; duration < 18; ) {
      duration += dt
      const moving = ride.step(dt, false, false, audio)
      const { hatch, rearRight, frontRight } = ridePanels(ride.passenger)
      assert.ok(!hatch)
      assert.ok(!rearRight || !frontRight)
      if (!readyAt && ride.caption.includes('Ready to ride')) readyAt = duration
      if (duration < 1.49) assert.equal(ride.passenger, 0)
      if (ride.passenger > approachTime + 1.1 && ride.passenger < approachTime + 2.05) {
        assert.equal(rearRight, 1)
        assert.ok(ride.time > 0 && ride.time < rackDuration)
        assert.equal(ride.closeUp, 1)
      }
      assert.doesNotMatch(ride.caption, /greet|^Hi|getting in|buckling/i)
      if (!moving) break
    }
    assert.ok(readyAt >= aboardAt && readyAt <= aboardAt + dt)
    assert.ok(duration >= aboardAt + 1.1 && duration <= aboardAt + 1.1 + dt)
    assert.deepEqual(events, [
      ['rearRight', true],
      'helmets',
      ['rearRight', false],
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
      assert.ok(ride.leaving)
      if (exit < 0.85) assert.equal(ride.time, rackDuration)
      if (exit > 1.8 && exit < 2.8) {
        assert.equal(ride.closeUp, 1)
        assert.ok(ride.time > 1.42 && ride.time < rackDuration, 'door and bikes move together')
      }
      if (exit > 6.02 && exit < 8.71) {
        assert.equal(ride.closeUp, 1)
        assert.ok(ride.time > 0 && ride.time < rackDuration)
      }
      assert.equal(ride.time === 0, exit >= 10.7)
      const { hatch, frontRight, rearRight } = ridePanels(ride.passenger)
      if (exit > 6.02 && exit < 8.71) assert.equal(rearRight, 1)
      if (exit < 5.14 || exit > 9.43) assert.equal(rearRight, 0)
      assert.ok(!hatch)
      if (exit > 1.8 && exit < 3.7) assert.equal(frontRight, 1)
      if (exit > 4.45) assert.equal(frontRight, 0)
    }
    assert.deepEqual(events, [
      ['frontRight', true],
      ['frontRight', false],
      ['rearRight', true],
      'helmets',
      ['rearRight', false],
    ])
    assert.equal(ride.time + ride.passenger + ride.closeUp, 0)
  }
})

test('straps and carrier finish on the passenger cues across camera angles and frame rates', () => {
  for (const dt of [1 / 120, 1 / 30, 0.15]) {
    for (const direct of [false, true]) {
      for (const end of [10.53, 10.73, 11.36, 12.7]) {
        const view = camera()
        const ride = bikeOuting(view, () => end)
        ride.toggle(false, direct)
        for (let i = 0; i < 15 / dt && ride.boarding; i++) {
          if (i === 3) ride.cancelLook()
          ride.step(dt, i > 10 && i < 14, false)
          assert.equal(ride.time === rackDuration, ride.passenger === aboardAt)
        }
        assert.equal(ride.rackState, 'loaded')
        view.azimuth = end
        ride.toggle(false, direct)
        for (let i = 0; i < 15 / dt && ride.time > 0; i++) {
          ride.step(dt, i > 20 && i < 24, false)
          assert.equal(ride.time === 0, ride.passenger >= aboardAt + end)
        }
        assert.equal(ride.rackState, 'empty')
        assert.ok(ride.passenger - aboardAt - end < dt * 1.11)
      }
    }
  }
})

test('removal pans directly to the hitch and yields to manual orbit', () => {
  for (const azimuth of [2.36, -2.36, 0, -1.57, 5.23]) {
    const view = camera()
    const ride = bikeOuting(view)
    ride.toggle(true)
    Object.assign(view, { azimuth, elevation: 0.28, zoom: 1.23 })
    ride.toggle(false)
    for (let i = 0; i < 21; i++) ride.step(0.1, false, false)
    assert.ok(Math.cos(view.azimuth) < -0.56 && Math.sin(view.azimuth) < -0.65)
    assert.equal(ride.closeUp, 1)
    assert.equal(view.zoom, 1)
    ride.cancelLook()
    const chosen = { azimuth: azimuth + 0.65, elevation: 0.31, zoom: 1.22 }
    Object.assign(view, chosen)
    ride.step(7.1, false, false)
    assert.ok(ride.time > 0)
    assert.equal(
      ride.step(2.5, false, false, null, () => true),
      true,
    )
    assert.equal(
      ride.step(0.05, false, false, null, () => false),
      false,
    )
    assert.equal(ride.passenger, 0)
    assert.deepEqual(view, chosen)
    assert.equal(ride.closeUp, 0)
  }
})

test('direct focus skips the orbit but keeps the rack disassembly visible', () => {
  const view = camera()
  const ride = bikeOuting(view)
  ride.toggle(true)
  view.azimuth = -0.33
  ride.toggle(false, true)
  ride.step(0.08, false, false)
  assert.ok(Math.cos(view.azimuth) < -0.56)
  assert.equal(ride.closeUp, 1)
  const shot = { ...view }
  ride.step(2, false, false)
  assert.ok(ride.time > 0 && ride.time < rackDuration)
  assert.deepEqual(view, shot)
  for (let i = 0; i < 120; i++) ride.step(0.1, false, false, null, () => false)
  assert.equal(ride.time + ride.passenger + ride.closeUp, 0)
})

test('a second tap during installation queues one complete unload', () => {
  const ride = bikeOuting(camera())
  ride.toggle(false)
  for (let i = 0; i < 28; i++) ride.step(0.1, false, false)
  assert.ok(ride.time > 0 && ride.time < rackDuration)
  assert.equal(ride.closeUp, 1)
  ride.toggle(false)
  let exits = 0
  for (let i = 0; i < 250; i++) {
    const leaving = ride.leaving
    ride.step(0.1, false, false, null, () => false)
    if (!leaving && ride.leaving) exits++
    if (ride.leaving && ride.time > 0 && ride.time < rackDuration) assert.equal(ride.closeUp, 1)
  }
  assert.equal(exits, 1)
  assert.ok(!ride.active && !ride.boarding)
  assert.equal(ride.time + ride.closeUp, 0)
})

test('manual orbit, interruption, immediate Drive and reduced motion settle cleanly', () => {
  const cam = camera(),
    ride = bikeOuting(cam)
  ride.toggle(false)
  for (let i = 0; i < 30; i++) ride.step(0.1, false, false)
  assert.equal(ride.closeUp, 1)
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
    for (let i = 0; i < 380; i++) ride.step(0.1, false, false)
    assert.equal(ride.time + ride.passenger, 0)
    assert.ok(!ride.active)
  }
  for (const reduced of [false, true]) {
    ride.toggle(reduced)
    if (!reduced) ride.finish()
    assert.equal(ride.time, rackDuration)
    assert.equal(ride.passenger, aboardAt)
    assert.ok(!ride.boarding)
    cam.azimuth = -1.29
    ride.toggle(reduced)
    if (!reduced) ride.finish()
    assert.equal(ride.time + ride.passenger, 0)
    assert.equal(cam.azimuth, -1.29)
    ride.clear()
  }
})

test('hands release both helmet straps on the rear passenger cushion and reach the front door', () => {
  const passenger = makePassenger(new Group())
  const { left, right, palms, helmets, root, group } = passenger
  assert.equal(helmets.length, 2)
  assert.notEqual(helmets[0], helmets[1])
  for (const t of [0.28, 0.73, 0.96, 1.21, 1.53]) {
    passenger.pose(t + approachTime)
    for (let i = 0; i < 2; i++) {
      const h = helmets[i]
      const grip = new Vector3(0, 0.23, 0).applyQuaternion(h.quaternion).add(h.position)
      assert.ok(grip.distanceTo(palms[i]) < 0.001)
    }
  }
  for (let frame = 88; frame <= 150; frame++) {
    passenger.pose(approachTime + frame / 100)
    for (const h of helmets) {
      if (h.position.z > -0.9 && h.position.z < -0.77) {
        assert.ok(h.position.x > 0.62 && h.position.x < 0.81)
        assert.ok(h.position.y > 0.82)
      }
    }
  }
  for (const t of [2.97, 3.09, 4.93, 5.06, 5.23]) {
    passenger.pose(t + approachTime)
    const hinge = new Vector3(...panels.frontRight.pivot)
    const handle = t < 4 ? new Vector3(0.046, 1.048, -0.929) : new Vector3(-0.559, 0.928, -0.675)
    handle
      .sub(hinge)
      .applyAxisAngle(
        new Vector3(0, 1, 0),
        panels.frontRight.angle * ridePanels(approachTime + t).frontRight,
      )
      .add(hinge)
    assert.ok(palms[t < 4 ? 0 : 1].distanceTo(handle) < 0.018, 'contact at ' + t)
  }
  for (const t of [1.92, 2.43, 3.72, 4.45, aboardAt - approachTime]) {
    passenger.pose(t + approachTime)
    for (const [i, h] of helmets.entries()) {
      assert.ok(h.visible)
      assert.deepEqual(h.position.toArray(), i ? [0.69, 0.714, -0.551] : [0.69, 0.716, -0.31])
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

test('passenger walks on the road and sits in the lowered cabin in Sport', () => {
  const body = new Group()
  const actor = makePassenger(body)
  const joints = [actor.root, actor.left.ankle, actor.right.ankle]
  const sample = (time, height) => {
    body.position.y = height
    actor.pose(time, null, height)
    return joints.map((part) => part.getWorldPosition(new Vector3()))
  }
  for (const t of [2, approachTime, aboardAt, aboardAt + 9.8]) {
    const stock = sample(t, 0)
    sample(t, -0.168).forEach((point, i) => {
      if (t === aboardAt) stock[i].y -= 0.168
      assert.ok(point.distanceTo(stock[i]) < 1e-6)
    })
  }
  sample(approachTime + 2.97, -0.168)
  assert.ok(actor.palms[0].distanceTo(new Vector3(0.046, 1.048, -0.929)) < 0.018)
  const [, inside, outside] = sample(aboardAt + 2.43, -0.168)
  assert.ok(Math.abs(outside.y - 0.071) < 0.001 && inside.y > 0.35)
})

test('passenger is five foot four with grounded steps and opposing arm swing', () => {
  const actor = makePassenger(new Group())
  const box = new Box3().setFromObject(actor.root, true)
  assert.ok(Math.abs(box.min.y) < 0.001)
  assert.ok(Math.abs(box.max.y - box.min.y - 64 * 0.0254) < 0.0001)
  const feet = [new Vector3(), new Vector3()]
  const delta = new Vector3()
  for (const [start, end] of [
    [1.6, approachTime + 0.9],
    [approachTime + 2.05, approachTime + 3.65],
    [aboardAt + 4.6, aboardAt + 12.5],
  ]) {
    for (let t = start; t < end; t += 1 / 30) {
      actor.pose(t)
      actor.left.ankle.getWorldPosition(feet[0])
      actor.right.ankle.getWorldPosition(feet[1])
      assert.ok(Math.min(feet[0].y, feet[1].y) < 0.094, 'supporting ankle at ' + t)
      assert.ok(Math.max(feet[0].y, feet[1].y) < 0.16, 'swing clearance at ' + t)
      if (t > aboardAt + 9.6) {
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
  for (let t = 0.1; t < awayAt; t += 0.1) {
    pose(t)
    assert.ok(helmets.every((h) => h.visible))
    assert.ok(root.position.x < 1.45, 'stay clear of the hitch')
    if (t > 9.4) assert.ok(root.position.z < -1.75)
  }
  assert.ok(root.position.length() > 18)
  actor.pose(0)
  assert.ok(!group.visible && helmets.every((h) => !h.visible))
  actor.pose(approachTime)
  assert.ok(root.visible && helmets.every((h) => h.visible))
  actor.pose(aboardAt)
  assert.ok(helmets.every((h) => h.visible))
  actor.pose(0)
  assert.ok(!group.visible && helmets.every((h) => !h.visible))
})

test('she opens the rear door, lifts the nearer helmet first, and walks out carrying both', () => {
  const actor = makePassenger(new Group())
  const { helmets, palms } = actor
  const pose = (t) => actor.pose(aboardAt + t)
  pose(0)
  const seat = helmets.map((h) => h.position.clone())
  const hinge = new Vector3(...panels.rearRight.pivot)
  for (const t of [0.3, 2.4, 4.56, 5.14, 5.26, 5.48, 5.58, 6.23, 6.55]) {
    pose(t)
    if (t >= 5.14 && t <= 5.58) {
      const handle = new Vector3(1.01, 1.117, -0.92)
      handle
        .sub(hinge)
        .applyAxisAngle(
          new Vector3(0, 1, 0),
          panels.rearRight.angle * ridePanels(aboardAt + t).rearRight,
        )
        .add(hinge)
      assert.ok(palms[1].distanceTo(handle) < 0.018, 'pull at ' + t)
    }
    helmets.forEach((h, i) => assert.ok(h.visible && h.position.equals(seat[i])))
  }
  pose(6.77)
  assert.ok(helmets[0].position.equals(seat[0]))
  assert.ok(helmets[1].position.y > seat[1].y + 0.02)
  for (let frame = 680; frame < 1450; frame++) {
    const t = frame / 100
    pose(t)
    helmets.forEach((h, i) => {
      const grip = new Vector3(0, 0.23, 0).applyQuaternion(h.quaternion).add(h.position)
      assert.ok(h.visible && grip.distanceTo(palms[i]) < 0.001, 'helmet ' + i + ' at ' + t)
      assert.equal(h.children[1].morphTargetInfluences[0], 1)
      if (t > 8.4) assert.ok(h.position.z < -1.28)
    })
  }
  assert.ok(helmets.every((h) => h.position.x < -5))
  pose(0)
  assert.ok(helmets.every((h, i) => h.position.equals(seat[i])))
})

test('Drive has distinct looks, irregular blinks and stable paused poses', () => {
  const pose = (seconds, options = {}) =>
    passengerLife({ elapsed: seconds * highwayRate, ...options })
  const camera = pose(2.9)
  assert.ok(camera.yaw + camera.twist > 0.54 && camera.yaw + camera.twist < 0.75)
  assert.ok(pose(7).yaw < -0.4 && pose(13.3).yaw > 0.65)
  assert.ok(pose(17.2).pitch + pose(17.2).leanForward > 0.19)
  assert.ok(pose(1.95).eyes > 0.26 && pose(1.95).yaw < 0.09)
  const blinks = []
  for (let frame = 0; frame < 40 * 60; frame++) {
    const seconds = frame / 60
    if (pose(seconds).blink > 0.85 && pose(seconds - 1 / 60).blink <= 0.85) blinks.push(seconds)
  }
  const gaps = blinks.slice(1).map((v, i) => v - blinks[i])
  assert.ok(blinks.length >= 9 && Math.min(...gaps) < 0.5 && Math.max(...gaps) > 4)
  assert.deepEqual(pose(10.7, { paused: true }), pose(10.7))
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
  for (const flag of ['paused', 'intro']) {
    const drive = { elapsed: 1, [flag]: true }
    noticeCamera(drive, 'dash')
    assert.equal(drive.passengerLook, undefined)
  }
})

test('active Drive keeps eyes, shoulders, both hands and the loose lock moving in either motion setting', () => {
  const actor = makePassenger(new Group())
  for (const reduced of [false, true]) {
    const d = { elapsed: 0, reduced }
    noticeCamera(d, 'phone')
    const samples = []
    const hair = actor.face.children.find(
      (m) => m.geometry.morphTargetsRelative && m.morphTargetInfluences?.length === 4,
    )
    for (let i = 0; i < 26 * 15; i++) {
      d.elapsed = (i / 15) * highwayRate
      actor.pose(aboardAt, d)
      const life = passengerLife(d)
      samples.push({
        ...life,
        hand: actor.palms[0].y,
        other: actor.palms[1].y,
        lock: hair.morphTargetInfluences[3],
      })
    }
    const peak = (key) => Math.max(...samples.map((s) => s[key]))
    assert.ok(peak('blink') > 0.95 && peak('smile') > 0.9)
    assert.ok(peak('yaw') > 0.39 && samples.some((s) => s.yaw < -0.29))
    assert.ok(peak('lock') > 0.7 && peak('hand') > 1.21 && peak('other') > 1.15)
    assert.ok(samples.slice(0, 45).some((s) => s.hand > 1.02 && s.lock > 0.3))
    assert.ok(peak('leanForward') > 0.055)
    assert.deepEqual(passengerLife({ ...d, paused: true }), passengerLife(d))
  }
})

test('passenger looks toward speech and smiles at the end of a driver remark', () => {
  const drive = { elapsed: 7 * highwayRate }
  const line = { start: 5 * highwayRate, until: 8.1 * highwayRate, pan: 0 }
  const listen = passengerLife({ ...drive, remark: line })
  assert.ok(listen.yaw > 0.6 && listen.chuckle > 0.9)
  const window = passengerLife({ ...drive, remark: { ...line, pan: 0.54 } })
  assert.ok(window.yaw < -0.35 && window.chuckle === 0)
  drive.elapsed = line.until
  assert.deepEqual(passengerLife(drive), passengerLife({ ...drive, remark: line }))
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

test('Park keeps the seated passenger moving with the ignition off and no drive clock', () => {
  for (const reduced of [false, true]) {
    const idle = createPassengerIdle()
    const frames = Array.from({ length: 450 }, () =>
      passengerLife(idle(1 / 30, true, false, reduced)),
    )
    assert.ok(frames.some((p) => p.blink > 0.95))
    assert.ok(frames.some((p) => p.yaw > 0.25) && frames.some((p) => p.yaw < -0.25))
    assert.ok(frames.some((p) => p.play > 0.9) && frames.some((p) => p.raise > 0.9))
    assert.ok(frames.some((p) => p.adjust > 0.55))
    assert.ok(frames.every((p) => !p.palmUp && !p.annoyed))
  }
})

test('only passenger-side doors are reserved during boarding and both return to manual control once seated', () => {
  const ride = bikeOuting(camera())
  const check = (reserved) => {
    assert.equal(ride.controlsDoor('frontLeft'), false)
    assert.equal(ride.controlsDoor('rearLeft'), false)
    assert.equal(ride.controlsDoor('frontRight'), reserved)
    assert.equal(ride.controlsDoor('rearRight'), reserved)
  }
  check(false)
  ride.toggle(false)
  check(true)
  ride.step(aboardAt, false, false)
  check(false)
  const idle = createPassengerIdle()
  const seated = ride.passenger === aboardAt && !ride.boarding
  idle(0, seated, false)
  idle(0, seated, true)
  const reaction = passengerLife(idle(1.2, seated, true))
  assert.ok(reaction.annoyed > 0.95 && reaction.palmUp > 0.95)
  ride.toggle(false)
  check(true)
  ride.step(awayAt, false, false)
  check(false)
})

test('opening the occupied front passenger door gets one look, frown and palm-up response', () => {
  const idle = createPassengerIdle()
  const actor = makePassenger(new Group())
  const face = actor.face.children.find(
    (part) => part.morphTargetInfluences?.length === 4 && !part.geometry.morphTargetsRelative,
  )
  const frame = (dt, open) => {
    const clock = idle(dt, true, open)
    actor.pose(aboardAt, clock)
    const life = passengerLife(clock)
    assert.equal(face.morphTargetInfluences[3], life.annoyed)
    return life
  }
  frame(4.9, false) // opening interrupts an active hair gesture
  frame(0, true)
  const look = frame(0.32, true)
  assert.ok(look.eyes < -0.8 && look.yaw > -0.55)
  const reaction = frame(1, true)
  assert.ok(reaction.yaw + reaction.twist < -1.3 && reaction.annoyed > 0.95)
  assert.ok(reaction.smile === 0 && reaction.raise === 0 && reaction.play === 0)
  assert.ok(actor.palms[1].y > 1.02 && actor.palms[1].z < -0.52)
  assert.ok(frame(0.54, true).yaw > frame(0.29, true).yaw + 0.12)
  assert.equal(frame(2, true).annoyed, 0)
  assert.equal(frame(6, true).palmUp, 0)
  frame(0, false)
  frame(0.7, false)
  frame(0, true)
  assert.equal(frame(1.08, true).annoyed, 1)
  frame(0, false)
  assert.equal(frame(0.6, false).annoyed, 0)
  actor.pose(aboardAt + 0.7)
  assert.equal(face.morphTargetInfluences[3], 0)
})

test('boarding, empty seats and restoring a parked door after Drive do not trigger a reaction', () => {
  const idle = createPassengerIdle()
  assert.equal(idle(1, false, true), null)
  assert.equal(passengerLife(idle(1, true, true)).annoyed, 0)
  idle(0.2, true, false)
  idle(0.7, true, false)
  idle(0, true, true)
  assert.equal(passengerLife(idle(1, true, true)).annoyed, 1)
  assert.equal(idle(0.1, false, true), null)
  assert.equal(passengerLife(idle(0.9, true, true)).annoyed, 0)
})

test('phone follows her hand, scrolls, stays put during a glance, then returns to her side', () => {
  const actor = makePassenger(new Group())
  const phone = actor.group.getObjectByName('Passenger phone')
  const feed = phone.children.find((m) => m.material.map).material.map
  function sample(at, extra = {}) {
    const d = { elapsed: at * highwayRate, ...extra }
    actor.pose(aboardAt, d)
    return {
      ...passengerLife(d),
      visible: phone.visible,
      y: phone.getWorldPosition(new Vector3()).y,
      scroll: feed.offset.y,
    }
  }
  assert.equal(sample(18).visible, false)
  const reading = sample(20.7)
  assert.ok(reading.visible && reading.y > 1 && reading.pitch > 0.35)
  const flick = sample(20.92)
  assert.ok(flick.swipe > 0.95 && flick.scroll < reading.scroll)
  assert.deepEqual(sample(20.92, { paused: true }), flick)
  const look = sample(23.3)
  assert.ok(look.visible && look.y < reading.y && look.pitch < 0.17)
  assert.equal(look.scroll, sample(23.8).scroll)
  assert.ok(sample(27.5).scroll < look.scroll)
  assert.equal(sample(33).visible, false)
  assert.ok(sample(39).visible && sample(40).feed > sample(39).feed)
  assert.equal(sample(48).visible, false)
  assert.ok(sample(70 + 21).visible)
  actor.pose(aboardAt + 0.45, null)
  assert.equal(phone.visible, false)
})

test('passenger interrupts reading to react to the door or the driver', () => {
  const parked = { parkedSeconds: 21.7 }
  const reaction = passengerLife({ ...parked, doorAge: 1.2, doorWeight: 1 })
  assert.ok(reaction.annoyed > 0.9 && reaction.palmUp > 0.9 && reaction.yaw < -0.8)
  assert.ok(reaction.liftPhone < 0.6 && reaction.swipe === 0)
  const driver = passengerLife({
    elapsed: 21.7 * highwayRate,
    remark: { start: 20 * highwayRate, until: 24 * highwayRate, pan: 0 },
  })
  assert.ok(driver.yaw > 0.65 && driver.pitch < 0.15 && driver.swipe === 0)
  const reduced = passengerLife({ parkedSeconds: 21.7 / 0.76, reduced: true })
  assert.ok(reduced.liftPhone > 0.9)
})
