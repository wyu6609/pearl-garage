import test from 'node:test'
import assert from 'node:assert/strict'
import { createFreeDrive, stepFreeDrive } from './freeDrive.js'
import { makeSelector } from './model/selector.js'
import { practiceFeedback, resumePracticeVoice, selectorSound } from './practiceFeedback.js'

function setup() {
  const car = { ...createFreeDrive(), audio: {}, elapsed: 0, preset: 'cabin', gear: 'P' }
  const calls = {}
  const garage = {}
  for (const fn of ['shift', 'tireScrub', 'impact', 'endRemark', 'prepareRemarks', 'remark']) {
    calls[fn] = []
    garage[fn] = (...args) => calls[fn].push(args)
  }
  return { car, garage, calls }
}

test('only significant tire slip above parking speed starts scrub, and recovery releases once', () => {
  const { car, garage, calls } = setup()
  const step = (speed, slip) => {
    Object.assign(car, { speed, slip, steer: 1 })
    practiceFeedback(car, garage)
  }
  step(0, 1)
  step(4, 1)
  step(-5, 1)
  step(16, 0.2)
  assert.deepEqual(calls.tireScrub, [])
  step(9.5, 0.6)
  const [[slip, pace, cabin]] = calls.tireScrub
  assert.ok(Math.abs(slip - 0.5) < 0.00001 && pace === 0.5 && cabin)
  car.preset = 'chase'
  step(19, 1)
  step(19, 0.14)
  step(19, 0)
  assert.deepEqual(calls.tireScrub.slice(1), [[1, 1, false], [0, 0, false]])
  step(16, 1)
  step(0, 1)
  step(16, 1)
  car.audio = null
  step(16, 1)
  step(16, 1)
  assert.deepEqual(calls.tireScrub.slice(3), [
    [1, 1, false], [0, 0, false],
    [1, 1, false], [0, 0, false],
  ])
})

test('the shifter clicks only when the lever arrives, including interrupted and muted shifts', () => {
  const { car, garage, calls } = setup()
  const pose = makeSelector()
  const step = (gear, elapsed) => {
    Object.assign(car, { gear, elapsed })
    car.selectorTravel = pose(car).travel
    selectorSound(car, garage)
  }
  step('P', 0)
  step('D', 1)
  step('R', 1.42)
  assert.deepEqual(calls.shift, [])
  step('R', 1.75)
  step('R', 2)
  car.preset = 'chase'
  step('P', 3)
  step('P', 3.6)
  car.audio = null
  car.reduced = true
  step('D', 4)
  car.audio = {}
  step('D', 5)
  step('R', 6)
  assert.deepEqual(calls.shift, [
    ['R', true],
    ['P', false],
    ['R', false],
  ])
})

test('holding the accelerator against a parked car gives one bang and one delayed driver line', () => {
  const { car, garage, calls } = setup()
  for (let i = 0; i < 600; i++) {
    car.elapsed = i / 60
    stepFreeDrive(car, 1 / 60, 1, i < 72 ? 1 : 0)
    practiceFeedback(car, garage)
    if (calls.impact.length === 1 && car.pendingImpact) assert.equal(calls.remark.length, 0)
  }
  assert.equal(car.speed, 0)
  assert.equal(calls.impact.length, 1)
  const [[kind, speed, inside]] = calls.impact
  assert.equal(kind, 'car')
  assert.ok(inside && speed > 0)
  assert.equal(calls.remark.length, 1)
  assert.equal(calls.remark[0][0].speaker, 'Driver')
  assert.equal(calls.endRemark.length, 1)
  assert.equal(car.remark, null)
})

test('each cone gets sound, with one caption and no queued chorus during cooldown', () => {
  const { car, garage, calls } = setup()
  car.preset = 'chase'
  for (const elapsed of [0, 0.2, 0.45, 2, 3.4, 4.8]) {
    car.impact = { kind: 'cone', speed: 5 }
    car.elapsed = elapsed
    practiceFeedback(car, garage)
  }
  assert.equal(calls.impact.length, 6)
  assert.deepEqual(calls.impact[0], ['cone', 5, false])
  assert.equal(calls.remark.length, 1)
  assert.equal(car.pendingImpact, null)
  assert.equal(car.remark, null)
})

test('muted contact keeps subtitles and enabling sound resumes at the correct offset', () => {
  const { car, garage, calls } = setup()
  car.audio = null
  car.impact = { kind: 'cone', speed: 2 }
  practiceFeedback(car, garage)
  car.elapsed = 0.4
  practiceFeedback(car, garage)
  assert.equal(calls.impact.length, 0)
  assert.equal(calls.remark.length, 0)
  assert.ok(car.remark.text.length)
  car.audio = {}
  car.elapsed += 1
  resumePracticeVoice(car, garage)
  assert.deepEqual(calls.prepareRemarks, [[['impact']]])
  assert.equal(calls.remark[0][0], car.remark)
  assert.ok(Math.abs(calls.remark[0][1] - 1) < 1e-6)
})

test('a glancing collision sends its contact point and velocity once, independent of loose trim', () => {
  const { car, garage, calls } = setup()
  car.impact = { kind: 'car', speed: 3, localZ: 0.92, side: true, tangentialSpeed: 15, barrier: true }
  practiceFeedback(car, garage)
  const first = { part: 'doorGarnish', time: 1, landAfter: 0.35, reboundAfter: 0.54, speed: 3 }
  const second = { ...first, part: 'sideMolding' }
  car.trimDrops = [first, second]
  car.courseTime = 1.125
  practiceFeedback(car, garage)
  practiceFeedback(car, garage)
  assert.deepEqual(calls.impact, [
    ['car', 3, true, car.impact],
    ['trim', 3, true, { ...first, age: 0.125 }],
    ['trim', 3, true, { ...second, age: 0.125 }],
  ])
  assert.equal(car.trimDrops.length, 0)
  assert.equal(car.pendingImpact.kind, 'car')
})

test('a muted trim release never queues an impact sound or a remark on unmute', () => {
  const { car, garage, calls } = setup()
  car.audio = null
  car.trimDrops = [{ part: 'frontBumperChin', time: 0, speed: 9 }]
  practiceFeedback(car, garage)
  car.audio = {}
  practiceFeedback(car, garage)
  assert.equal(car.trimDrops.length, 0)
  assert.equal(calls.impact.length, 0)
  assert.ok(!car.pendingImpact)
})
