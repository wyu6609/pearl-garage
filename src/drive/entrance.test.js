import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { createTrip, presets } from './trip.js'
import {
  createEntrance,
  panelPose,
  tickDrive,
  roadMix,
  greeting,
  startAt,
  highwayAt,
} from './entrance.js'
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
    hello: () => cues.push('hello'),
    step: (i) => cues.push(i),
    depart: () => cues.push('depart'),
    panel: (key, opened) => cues.push([key, opened]),
  }
  let caption = false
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
    caption ||= greeting(drive.intro)
    tickDrive(drive, [0.04, 0.15, 0.084][i % 3], sound)
    assert.ok(i < 120)
  }
  assert.ok(caption && !greeting(drive.intro))
  assert.deepEqual(cues, [
    ['hatch', false],
    0,
    1,
    2,
    3,
    4,
    'hello',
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
    if (skip) d.intro = null
    for (let i = 0; i < 90; i++) tickDrive(d, 0.1, null)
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
