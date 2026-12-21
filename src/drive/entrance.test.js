import test from 'node:test'
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { createTrip, advance, presets } from './trip.js'
import {
  createEntrance,
  createParking,
  nextJoke,
  nextFarewell,
  panelPose,
  tickDrive,
  roadMix,
  greeting,
  seatedAt,
  closeAt,
  latchedAt,
  startAt,
  highwayAt,
  returnPan,
} from './entrance.js'
import { jokes, farewells } from './lines.js'
import { arrivalCamera } from './arrivalCamera.js'
import { makeBoarding } from '../model/boarding.js'
import { panels } from '../inspection.js'
import { hub } from '../model/steering.js'
import { addDriver } from '../model/driver.js'

const from = { azimuth: 0.64, elevation: 0.082, zoom: 1 }
function trip(positions = {}) {
  return { ...createTrip(), intro: createEntrance(from, positions, jokes[0]) }
}

test('parking closes cabin doors before the driver exits, then restores the garage', () => {
  const garage = { rearLeft: 1, hatch: 0.75 }
  const intro = { initial: garage, parking: true, time: highwayAt }
  assert.deepEqual(panelPose(intro, { frontRight: 0.65 }), { frontRight: 0.65 })
  intro.time = 4.3
  assert.deepEqual(panelPose(intro, {}), { frontLeft: 1 })
  intro.time = -returnPan
  assert.deepEqual(panelPose(intro, {}), garage)
})

test('One greeting per trip, even across pause, uneven frames and a partially open hatch', () => {
  const drive = trip({ hatch: 0.8 })
  const cues = []
  const sound = {
    say: (line, offset) => {
      assert.equal(offset, 0)
      cues.push(line.key)
    },
    step: (i) => cues.push(i),
    depart: () => assert.fail('Drive should have no standalone launch sound'),
    panel: (key, opened) => cues.push([key, opened]),
  }
  const clip = drive.intro.line
  const captions = new Set()
  assert.equal(panelPose(drive.intro).hatch, 0.8)
  for (let i = 0; drive.intro; i++) {
    const t = drive.intro.time
    if (i % 4 === 0) {
      drive.paused = true
      tickDrive(drive, 1, sound)
      assert.equal(drive.intro.time, t)
      drive.paused = false
    }
    const opened = panelPose(drive.intro)
    assert.ok(!(opened.hatch && opened.frontLeft))
    if (t >= 4 && t <= closeAt) assert.equal(opened.frontLeft, 1)
    if (t >= latchedAt) assert.equal(opened.frontLeft, 0)
    if (t <= startAt) assert.equal(drive.distance, 0)
    if (roadMix(t) > 0) assert.ok(drive.distance > 0)
    if (greeting(drive.intro)) captions.add(greeting(drive.intro))
    tickDrive(drive, [0.04, 0.15, 0.084][i % 3], sound)
    assert.ok(i < (clip.duration + 14) / 0.08)
  }
  assert.deepEqual(
    [...captions],
    clip.cues.map(([, text]) => text),
  )
  assert.equal(greeting(drive.intro), '')
  assert.deepEqual(cues, [
    ['hatch', false],
    0,
    1,
    2,
    3,
    4,
    clip.key,
    ['frontLeft', true],
    5,
    6,
    ['frontLeft', false],
  ])
  const atReveal = highwayAt - startAt + (0.38 * (highwayAt - startAt - 1.02)) / 2
  assert.ok(drive.elapsed >= atReveal && drive.elapsed < atReveal + 0.15 * 1.38)
  const d = drive.distance
  tickDrive(drive, 0.02, sound)
  assert.ok(drive.distance > d)
})

test('The road speeds up during the reveal without accelerating the intro or HUD', () => {
  for (const dt of [1 / 60, 0.15]) {
    const d = trip()
    const intro = d.intro
    let rate = 1
    while (d.intro) {
      const previous = intro.time
      const elapsed = d.elapsed
      tickDrive(d, dt)
      if (previous < startAt) continue
      const rolling = intro.time - previous
      assert.ok(Math.abs(rolling - dt) < 1e-10)
      const next = (d.elapsed - elapsed) / rolling
      assert.ok(next >= rate - 1e-9 && next <= 1.38 + 1e-9)
      if (roadMix(intro.time) === 0) assert.ok(Math.abs(next - 1) < 1e-9)
      rate = next
    }
    assert.ok(rate > 1.37)
    const overflow = intro.time - highwayAt
    assert.ok(Math.abs(d.elapsed - (2.16 + 0.38 * 1.14 / 2 + overflow * 1.38)) < 1e-9)
    const before = d.elapsed
    tickDrive(d, 0.1)
    assert.ok(Math.abs(d.elapsed - before - 0.138) < 1e-9)
  }
})

test('Muted and skipped entrances both lead to a moving car', () => {
  for (const skip of [true, false]) {
    const d = trip()
    const end = highwayAt + d.intro.line.duration + 0.5
    if (skip) d.intro = null
    for (let t = 0; t < end; t += 0.1) tickDrive(d, 0.1, null)
    assert.equal(d.intro, null)
    assert.ok(d.mph > 0)
  }
})

test('The waving hand fits portrait and landscape, then the palm reaches the handle', () => {
  const actor = makeBoarding()
  const d = trip()
  const lens = new PerspectiveCamera()
  for (const aspect of [320 / 560, 390 / 550, 1280 / 600, 844 / 250]) {
    lens.aspect = aspect
    for (let t = 2.04; t < 2.74; t += 0.02) {
      d.intro.time = t
      actor.pose(t, 0)
      lens.fov = 40
      arrivalCamera(lens, d, false, ...presets.chase, 7.28)
      lens.updateProjectionMatrix()
      lens.updateMatrixWorld()
      const palm = actor.right.wrist.localToWorld(new Vector3(0, -0.177, 0))
      assert.ok(palm.y > 1.56)
      palm.project(lens)
      assert.ok(Math.abs(palm.x) < 0.95 && Math.abs(palm.y) < 0.97)
    }
  }
  actor.pose(3.24, 0)
  const center = actor.right.wrist.localToWorld(new Vector3(0, -0.08, 0))
  assert.ok(center.distanceTo(new Vector3(0.046, 1.048, 0.916)) < 0.015)
})

test('The garage to Drive handoff fits the front bumper and the back of the trailer in both directions', () => {
  for (const aspect of [320 / 740, 1, 1920 / 1080, 844 / 250]) {
    for (const azimuth of [0, 0.64, Math.PI / 2, 2.55, Math.PI]) {
      const d = trip()
      d.intro.camera.azimuth = azimuth
      for (const parking of [false, true]) {
        d.intro.parking = parking
        d.intro.time = parking ? -returnPan : 0
        const lens = new PerspectiveCamera(40, aspect)
        arrivalCamera(lens, d, false, presets.chase[0], 0.35, 12.8, false, true)
        lens.updateProjectionMatrix()
        lens.updateMatrixWorld()
        for (const side of [-1, 1]) {
          for (const [x, y, z] of [[-2.32, 0.26, 0.88], [6.32, 0.29, 0.92], [6.3, 2.06, 0.9]]) {
            const p = new Vector3(x, y, z * side).project(lens)
            assert.ok(Math.abs(p.x) < 0.96 && Math.abs(p.y) < 0.96 && Math.abs(p.z) < 1)
          }
        }
      }
    }
  }
})

test('Drive and Park stay outside and pan continuously between the doorway and highway', () => {
  for (const parking of [false, true]) {
    for (const aspect of [390 / 844, 390 / 550, 1280 / 600, 844 / 250]) {
      for (const [rack, trailer] of [[false, false], [true, false], [false, true]]) {
        const d = trip()
        d.intro.parking = parking
        const lens = new PerspectiveCamera(40, aspect)
        const shot = trailer ? [presets.chase[0], 0.35, 12.8] : [...presets.chase, 7.28]
        // Sample each direction at 60 fps, crossing both changes of driver rig
        // and the transition to the normal chase lens.
        for (let i = 0; i <= Math.round((highwayAt - 2.8) * 60); i++) {
          const t = (d.intro.time = parking ? highwayAt - i / 60 : 2.8 + i / 60)
          const position = lens.position.clone()
          const rotation = lens.quaternion.clone()
          const fov = lens.fov
          lens.fov = 40
          arrivalCamera(lens, d, rack, ...shot, false, trailer)
          // The open door reaches 1.8 m out from the car's centre line.
          if (t <= startAt) assert.ok(lens.position.z > 2, 'left the doorway view at ' + t)
          else assert.ok(lens.position.length() > 3.5, 'entered the vehicle at ' + t)
          if (!i) continue
          assert.ok(position.distanceTo(lens.position) < position.length() * 0.035, 'jump at ' + t)
          assert.ok(rotation.angleTo(lens.quaternion) < 0.025, 'cut at ' + t)
          assert.ok(Math.abs(fov - lens.fov) < 0.5, 'lens jump at ' + t)
        }
      }
    }
  }
})

test('Drive and Park have separate recordings and scripts', () => {
  const stories = [...jokes, ...farewells]
  assert.equal(new Set(stories.map((line) => line.key)).size, stories.length)
  const scripts = stories.map((line) => line.cues.map(([, text]) => text).join(' '))
  assert.equal(new Set(scripts).size, stories.length)
})

for (const [scene, lines, pick] of [
  ['Drive', jokes, nextJoke],
  ['Park', farewells, nextFarewell],
]) {
  test(scene + ' has timed captions and a lip track with no consecutive repeats', () => {
    let last
    const seen = new Set()
    for (let i = 0; i < lines.length * 3; i++) {
      const line = pick()
      assert.notEqual(line, last)
      last = line
      seen.add(line.key)
      assert.equal(line.cues[0][0], 0)
      let previous = -1
      for (const [at, text] of line.cues) {
        assert.ok(text && at > previous && at < line.duration)
        previous = at
      }
      assert.ok(Math.abs(line.mouth.length / 25 - line.duration) < 0.041)
    }
    assert.equal(seen.size, lines.length)
  })
}

for (const [scene, lines, pick, count] of [
  ['Drive', jokes, nextJoke, 20],
  ['Park', farewells, nextFarewell, 20],
]) {
  const parking = scene === 'Park'
  test(scene + ' cycles through distinct voiced monologues before repeating', () => {
    assert.equal(lines.length, count)
    const draw = () => new Set(Array.from({ length: count }, () => pick().key))
    const keys = new Set(lines.map((line) => line.key))
    assert.equal(keys.size, count)
    assert.deepEqual(draw(), keys)
    assert.deepEqual(draw(), keys)
    for (const line of lines) {
      assert.ok(line.cues.length >= 8 && line.duration > 25)
      const file = new URL(`../../public/audio/${line.key}.mp3`, import.meta.url)
      assert.ok(statSync(file).size > 0, line.key)
      const at = (time) => greeting({ parking, line, speech: { time } })
      for (const [start, text] of line.cues) assert.equal(at(start), text)
      assert.equal(at(line.duration), line.cues.at(-1)[1])
      assert.equal(at(line.duration + 0.3), '')
    }
  })

  test(scene + ' follows the voice clock after dropped frames and freezes during a pause', () => {
    const d = trip()
    if (parking) d.intro = createParking(d, from, {})
    const line = d.intro.line
    let elapsed = 0
    const sound = { step() {}, panel() {}, say() {}, speechTime: () => elapsed }
    while (!d.intro.speech) tickDrive(d, 0.05, sound)
    elapsed = line.cues[5][0] + 0.04
    tickDrive(d, 0.016, sound)
    assert.equal(greeting(d.intro), line.cues[5][1])
    assert.equal(d.intro.speech.index, 5)
    assert.ok(Math.abs(d.intro.speech.beat - 0.04) < 1e-6)
    d.paused = true
    elapsed = line.duration - 0.02
    tickDrive(d, 0.016, sound)
    assert.equal(greeting(d.intro), line.cues[5][1])
    d.paused = false
    tickDrive(d, 0.016, sound)
    assert.equal(greeting(d.intro), line.cues.at(-1)[1])
    assert.equal(panelPose(d.intro).frontLeft, 0)
    elapsed = null
    tickDrive(d, 0.34, sound)
    assert.equal(greeting(d.intro), '')
    assert.equal(d.intro.time < 2.16, parking)
  })
}

test('Faster highway motion keeps 60 mph, pause, and a smooth timed stop in Park', () => {
  const d = createTrip()
  advance(d, 7.5)
  const distance = d.distance
  const dt = 2.75 / 128
  tickDrive(d, dt)
  const step = d.distance - distance
  assert.equal(Math.round(d.mph), 60)
  assert.ok(Math.abs(step - 60 * 0.44704 * 1.38 * dt) < 1e-9)
  d.paused = true
  const paused = structuredClone(d)
  tickDrive(d, 2)
  assert.deepEqual(d, paused)
  d.paused = false
  const intro = (d.intro = createParking(d, from, {}))
  const stop = intro.stopDistance
  for (let i = 1; i <= 128; i++) {
    const before = d.distance
    const speed = d.speed
    tickDrive(d, dt)
    assert.equal(intro.clock, dt * i)
    assert.ok(d.speed < speed && d.speed >= 0)
    if (i === 1) assert.ok(Math.abs((d.distance - before) / step - 1) < 0.001)
  }
  assert.equal(d.mph, 0)
  assert.ok(Math.abs(d.distance - stop) < 1e-9)
})

test('Park after a long drive fades to the grid, stops, opens the door and ends on the last line', () => {
  const d = createTrip()
  for (let i = 0; i < 1600; i++) advance(d, 0.05)
  const intro = (d.intro = createParking(d, from, { hatch: 0.8 }))
  const goodbye = intro.line
  const captions = new Set()
  const cues = []
  d.audio = { silenceRoad: () => cues.push('silence') }
  const sound = {
    say: (line, offset) => {
      assert.equal(offset, 0)
      cues.push(line.key)
    },
    step: () => {},
    panel: (key, open) => {
      assert.equal(d.speed, 0)
      assert.equal(key, 'frontLeft')
      cues.push(open ? 'open' : 'close')
    },
  }
  const camera = new PerspectiveCamera(42, 1.6)
  let road = 1
  let wasFading = false,
    toldStory = false
  for (let i = 0; !intro.finished; i++) {
    assert.ok(i < (goodbye.duration + 14) / 0.08)
    const previous = d.distance
    const time = intro.time
    if (i % 5 === 0) {
      d.paused = true
      tickDrive(d, 0.1, sound)
      assert.equal(intro.time, time)
      assert.equal(d.distance, previous)
      d.paused = false
    }
    tickDrive(d, [0.043, 0.15, 0.06][i % 3], sound)
    assert.ok(d.distance >= previous)
    const mix = roadMix(intro.time, true)
    assert.ok(mix <= road)
    wasFading ||= mix > 0 && mix < 1
    road = mix
    if (panelPose(intro).frontLeft) assert.equal(road, 0)
    if (greeting(intro)) {
      captions.add(greeting(intro))
      assert.equal(panelPose(intro).frontLeft, 0)
      toldStory = true
    }
    camera.fov = 42
    arrivalCamera(camera, d, false, ...presets.chase, 7.28)
    assert.ok(camera.position.length() < 24)
  }
  assert.ok(wasFading && toldStory)
  assert.deepEqual(
    [...captions],
    goodbye.cues.map(([, text]) => text),
  )
  assert.equal(panelPose(intro).hatch, 0.8)
  tickDrive(d, 0.15, sound)
  assert.deepEqual(cues, ['silence', 'open', 'close', goodbye.key])
  assert.equal(d.mph, 0)
})

test('The driver relaxes both arms after the punchline and walks off without a wave', () => {
  const actor = makeBoarding()
  const line = farewells[0]
  const speech = {
    time: line.duration,
    duration: line.duration,
    split: line.cues.at(-1)[0],
    index: line.cues.length - 1,
    beat: line.duration - line.cues.at(-1)[0],
    mouth: 0,
  }
  const palm = new Vector3()
  for (let i = 0; i <= 120; i++) {
    actor.pose(2.16 - i / 60, 0, i === 0 ? speech : null, true)
    for (const arm of [actor.left, actor.right]) {
      arm.wrist.getWorldPosition(palm)
      assert.ok(palm.y < 1.06, 'arm raised after the last line')
    }
  }
  assert.ok(actor.root.position.x > 3)
})

function inDoorFrame(point, open) {
  const pivot = new Vector3(...panels.frontLeft.pivot)
  return point
    .sub(pivot)
    .applyAxisAngle(new Vector3(0, 1, 0), -open * panels.frontLeft.angle)
    .add(pivot)
}

test('The outside grip hands off to the window edge on entry and pushes it shut on exit', () => {
  const actor = makeBoarding()
  const handle = new Vector3(0.046, 1.048, 0.916)
  const edge = new Vector3(0.237, 1.211, 0.83)
  for (const parking of [false, true]) {
    for (let i = 0; i <= 74; i++) {
      const time = 3.24 + i / 100
      const open = panelPose({ time, parking }).frontLeft
      actor.pose(time, open, null, parking)
      const guide = parking || time >= 3.545
      const hand = guide ? actor.left : actor.right
      const palm = hand.wrist.localToWorld(new Vector3(0, -0.08, 0))
      const error = inDoorFrame(palm, open).distanceTo(guide ? edge : handle)
      assert.ok(error < (guide ? 0.04 : 0.018), 'missed door by ' + error + ' at ' + time)
    }
  }
})

test('Sport lowers the driver’s grip, seat and pedals while planted shoes stay on the road', () => {
  const actor = makeBoarding()
  const height = -0.168
  const y = (node) => node.getWorldPosition(new Vector3()).y
  actor.pose(3.24, 0, null, false, height)
  const palm = actor.right.wrist.localToWorld(new Vector3(0, -0.08, 0))
  assert.ok(palm.distanceTo(new Vector3(0.046, 1.048 + height, 0.916)) < 0.018)
  for (const leg of [actor.left, actor.right]) assert.ok(Math.abs(y(leg.ankle) - 0.083) < 1e-6)
  actor.pose(4.45, 1, null, true, height)
  assert.ok(Math.abs(y(actor.left.ankle) - 0.083) < 1e-6 && y(actor.right.ankle) > 0.32)
  const joints = [actor.root, actor.left.ankle, actor.right.ankle, actor.left.wrist, actor.right.wrist]
  actor.pose(seatedAt, 1)
  const stock = joints.map(y)
  actor.pose(seatedAt, 1, null, false, height)
  joints.forEach((part, i) => assert.ok(Math.abs(y(part) - stock[i] - height) < 1e-6))
})

test('The exterior view frames the seated driver and the moving grip until the wheel is regripped', () => {
  const body = new Group()
  const wheel = new Group()
  wheel.name = 'steering-wheel'
  wheel.position.copy(hub)
  body.add(wheel)
  const update = addDriver(body)
  const d = trip()
  const lens = new PerspectiveCamera()
  const left = body.getObjectByName('left-grip')
  const right = body.getObjectByName('right-grip')
  const head = body.getObjectByName('driver-head')
  for (const parking of [false, true]) {
    d.intro.parking = parking
    for (let i = 0; i <= 200; i++) {
      const time = (d.intro.time = seatedAt + (parking ? 200 - i : i) / 100)
      update(d, false, false)
      const grip = left.getWorldPosition(new Vector3())
      const open = panelPose(d.intro).frontLeft
      assert.ok(Math.abs(right.getWorldPosition(new Vector3()).distanceTo(hub) - 0.174) < 1e-6)
      if (i === 0 || i === 200) assert.ok(Math.abs(grip.distanceTo(hub) - 0.174) < 1e-6)
      if (parking && Math.abs(time - latchedAt - 0.18) < 0.001) {
        assert.equal(open, 0)
        assert.ok(grip.distanceTo(new Vector3(-0.462, 0.949, 0.67)) < 0.015)
      }
      if (time >= closeAt && time <= latchedAt) {
        const contact = inDoorFrame(grip.clone(), open)
        assert.ok(contact.distanceTo(new Vector3(-0.565, 0.928, 0.675)) < 0.008)
      }
      if (time >= startAt) continue
      const face = head.localToWorld(new Vector3(-0.085, 0.093, 0))
      for (const aspect of [390 / 844, 390 / 550, 1280 / 600, 844 / 250]) {
        lens.aspect = aspect
        arrivalCamera(lens, d, false, ...presets.chase, 7.28)
        lens.updateProjectionMatrix()
        lens.updateMatrixWorld()
        const p = grip.clone().project(lens)
        assert.ok(
          Math.abs(p.x) < 0.9 && Math.abs(p.y) < 0.9 && Math.abs(p.z) < 1,
          'grip out of frame at ' + time + ' ' + p.toArray(),
        )
        // A centred face can still be hidden by the B-pillar. Check the
        // sightline at the plane of the driver's side window as well.
        const sight = face.clone().lerp(lens.position, (0.79 - face.z) / (lens.position.z - face.z))
        assert.ok(sight.x > -0.4 && sight.x < 0.145 && sight.y < 1.53, 'pillar at ' + time)
        const portrait = face.clone().project(lens)
        assert.ok(Math.abs(portrait.x) < 0.65 && Math.abs(portrait.y) < 0.65)
      }
    }
  }
})

test('Drive waves once, gestures through the story and settles before reaching for the handle', () => {
  const d = trip()
  const actor = makeBoarding()
  const line = d.intro.line
  const hands = [actor.left, actor.right].map((arm) => arm.wrist)
  const palm = new Vector3()
  const levels = [[], []]
  for (let i = 0; d.intro.time < 2.9; i++) {
    assert.ok(i < (line.duration + 4) * 30)
    tickDrive(d, 1 / 30, null)
    const { time, speech } = d.intro
    if (!speech) continue
    assert.equal(panelPose(d.intro).frontLeft, 0)
    actor.pose(time, 0, speech)
    hands.forEach((hand, j) => {
      const y = hand.getWorldPosition(palm).y
      if (speech.time === 0 && j === 1) assert.ok(y > 1.42, 'no arrival wave')
      if (speech.time > 1.5 && speech.time < line.duration) levels[j].push(y)
      if (speech.time >= line.duration) assert.ok(y < 1.06, 'second wave before boarding')
    })
  }
  for (const hand of levels) {
    assert.ok(hand.length > 600)
    assert.ok(Math.max(...hand) - Math.min(...hand) > 0.18)
  }
})

test('the driver shifts into D after latching the door and into P before opening it', () => {
  const d = trip()
  const gearClicks = []
  const sound = {
    panel() {},
    say() {},
    step() {},
    shift(gear) { gearClicks.push(gear) },
  }
  for (const parking of [false, true]) {
    if (parking) d.intro = createParking(d, from, {})
    let previous = parking ? 0.054 : 0
    let moving = 0
    const intro = d.intro
    while (d.intro && !intro.finished) {
      tickDrive(d, 1 / 60, sound)
      const { travel, reach, gear } = intro.shift
      if (travel !== previous) {
        assert.equal(reach, 1)
        assert.equal(panelPose(intro).frontLeft, 0)
        if (parking) assert.equal(d.speed, 0)
        moving++
      }
      if (d.speed > 0) assert.equal(gear, 'D')
      if (panelPose(intro).frontLeft > 0) assert.equal(gear, 'P')
      previous = travel
    }
    assert.ok(moving > 6)
    assert.equal(previous, parking ? 0 : 0.054)
  }
  assert.deepEqual(gearClicks, ['D','P'])
})
