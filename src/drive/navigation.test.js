import test from 'node:test'
import assert from 'node:assert/strict'
import { guidance, navigationFrame } from './navigation.js'
import { approachLength, exitAt, mergeAt, routeLength, turnAt } from './route.js'
import { turns } from './tour.js'
import { createTrip, advance } from './trip.js'
import { beginFreePark, createFreeDrive, stepFreeDrive } from '../freeDrive.js'

test('the grid searches only on screen and holds the GPS error while driving', () => {
  const free = createFreeDrive()
  stepFreeDrive(free, 8)
  assert.equal(navigationFrame(free), null)
  free.preset = 'cabin'
  assert.equal(navigationFrame(free), 0)
  for (let i = 1; i <= 12; i++) {
    stepFreeDrive(free, 1 / 8, 1)
    assert.equal(navigationFrame(free), i)
  }
  stepFreeDrive(free, 8, 1, 1)
  assert.equal(navigationFrame(free), 12)
  assert.ok(free.distance > 0)
  assert.notEqual(navigationFrame(createTrip()), 12)
  beginFreePark(free)
  assert.equal(navigationFrame(free), null)
})

test('reverse takes priority over GPS and cancels close-ups on both shifts', () => {
  const free = { ...createFreeDrive(), reduced: true, monitor: true, preset: 'chase' }
  assert.equal(navigationFrame(free), 12)
  stepFreeDrive(free, 0.2, -1)
  assert.equal(free.monitor, false)
  assert.equal(navigationFrame(free), null)
  free.preset = 'cabin'
  free.monitor = true
  assert.equal(navigationFrame(free), null)
  stepFreeDrive(free, 1, 1)
  assert.equal(free.monitor, false)
  assert.equal(navigationFrame(free), 12)
  free.navigation = false
  assert.equal(navigationFrame(free), null)
})

test('GPS follows the selected city exit, merge and expressway bypass', () => {
  const trip = createTrip({ tour: true })
  assert.equal(trip.navigation, false)
  trip.distance = approachLength + exitAt - 60
  const cue = guidance(trip)
  assert.equal(cue.action, 'exit')
  assert.equal(cue.next, 'Midtown')
  assert.equal(cue.distance, '200 ft')
  trip.distance = approachLength + mergeAt - 100
  assert.equal(guidance(trip).action, 'merge')
  trip.tour = null
  trip.lastCityLap = 0
  trip.distance += 115
  assert.equal(guidance(trip).local, true)
  trip.distance = routeLength + approachLength + exitAt - 60
  assert.equal(guidance(trip).local, false)
  assert.equal(guidance(trip).street, 'I-80 W')
  trip.distance = 2 * routeLength - 10
  assert.equal(guidance(trip).next, 'NY Harbor')
  trip.distance += 10
  assert.equal(guidance(trip).s, 0)
  assert.equal(guidance(trip).next, 'NY Harbor')
})

test('both turn cues stay in sync with the light when stopped', () => {
  const trip = createTrip({ tour: true })
  for (const { at, direction } of turns) {
    trip.distance = approachLength + turnAt + at - 15
    trip.turnLight = { at, green: false }
    assert.equal(guidance(trip).action, direction > 0 ? 'left' : 'right')
    assert.equal(guidance(trip).light, 'Stop')
    const frame = navigationFrame(trip)
    trip.turnLight.green = true
    assert.notEqual(navigationFrame(trip), frame)
    assert.equal(guidance(trip).light, 'Go')
  }
})

test('parking starts a fresh display and pausing holds the map position', () => {
  const trip = createTrip({ tour: true })
  trip.navigation = true
  advance(trip, 0.1)
  trip.paused = true
  const cue = guidance(trip)
  const key = navigationFrame(trip)
  advance(trip, 1)
  assert.deepEqual(guidance(trip), cue)
  assert.equal(navigationFrame(trip), key)
  assert.equal(createTrip().navigation, false)
  trip.conditions.night = 0
  const daytime = navigationFrame(trip)
  trip.cover = 1
  assert.notEqual(navigationFrame(trip), daytime)
})
