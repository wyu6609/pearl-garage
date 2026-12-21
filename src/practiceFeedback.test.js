import test from 'node:test'
import assert from 'node:assert/strict'
import { createFreeDrive, stepFreeDrive } from './freeDrive.js'
import { makeSelector } from './model/selector.js'
import { practiceFeedback, resumePracticeVoice, selectorSound } from './practiceFeedback.js'

function setup() {
  const car = { ...createFreeDrive(), audio: {}, elapsed: 0, preset: 'cabin', gear: 'P' }
  const calls = {}
  const garage = {}
  for (const fn of ['shift', 'impact', 'endRemark', 'prepareRemarks', 'remark']) {
    calls[fn] = []
    garage[fn] = (...args) => calls[fn].push(args)
  }
  return { car, garage, calls }
}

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
