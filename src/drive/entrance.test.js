import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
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
  startAt,
  highwayAt,
} from './entrance.js'
import { jokes, farewells } from './lines.js'
import { arrivalCamera } from './arrivalCamera.js'
import { makeBoarding } from '../model/boarding.js'

const from = { azimuth: 0.64, elevation: 0.082, zoom: 1 }
function trip(positions = {}) {
  return { ...createTrip(), intro: createEntrance(from, positions) }
}

test('One greeting per trip, even across pause, uneven frames and a partially open hatch', () => {
  const drive = trip({ hatch: 0.8 })
  const cues = []
  const sound = {
    say: (line, offset) => {
      assert.equal(offset, 0)
      cues.push(line.key)
    },
    step: (i) => cues.push(i),
    depart: () => cues.push('depart'),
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
    if (t >= 4 && t <= 5.14) assert.equal(opened.frontLeft, 1)
    if (t >= 5.8) assert.equal(opened.frontLeft, 0)
    if (t <= startAt) assert.equal(drive.distance, 0)
    if (roadMix(t) > 0) assert.ok(drive.distance > 0)
    if (greeting(drive.intro)) captions.add(greeting(drive.intro))
    tickDrive(drive, [0.04, 0.15, 0.084][i % 3], sound)
    assert.ok(i < 180)
  }
  assert.deepEqual([...captions], [clip.setup, clip.punchline])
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
    'depart',
  ])
  assert.ok(drive.elapsed >= highwayAt - startAt && drive.elapsed < highwayAt - startAt + 0.15)
  const d = drive.distance
  tickDrive(drive, 0.02, sound)
  assert.ok(drive.distance > d)
})

test('Muted and skipped entrances both lead to a moving car', () => {
  for (const skip of [true, false]) {
    const d = trip()
    const end = highwayAt + d.intro.line.duration + 0.2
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
      assert.ok(line.split > 0 && line.split < line.duration)
      if (scene === 'Park') assert.ok(line.wave > line.split && line.wave < line.duration)
      assert.ok(Math.abs(line.mouth.length / 25 - line.duration) < 0.041)
    }
    assert.equal(seen.size, lines.length)
  })
}

test('Park after a long drive fades to the grid, stops, opens the door and waves once', () => {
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
    saidBye = false
  for (let i = 0; !intro.finished; i++) {
    assert.ok(i < 240)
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
      assert.equal(intro.speech.bye, true)
      saidBye = true
    }
    camera.fov = 42
    arrivalCamera(camera, d, false, ...presets.chase, 7.28)
    assert.ok(camera.position.length() < 24)
  }
  assert.ok(wasFading && saidBye)
  assert.deepEqual([...captions], [goodbye.setup, goodbye.punchline, 'Cya!'])
  assert.equal(panelPose(intro).hatch, 0.8)
  tickDrive(d, 0.15, sound)
  assert.deepEqual(cues, ['silence', 'open', 'close', goodbye.key])
  assert.equal(d.mph, 0)
})
