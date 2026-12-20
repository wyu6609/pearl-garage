import test from 'node:test'
import assert from 'node:assert/strict'
import { createTrip, advance, coastToStop } from './trip.js'
import { continuation, deckHeight } from './connector.js'
import { entryStart, exitEnd, junctions, laneWidth, rampZ, routeLength } from './route.js'

function seededTrip(t) {
  let state = 4
  t.mock.method(Math, 'random', () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  })
  return createTrip()
}

test('Passing traffic closes up, signals, merges and pulls back out with enough space', (t) => {
  const d = seededTrip(t)
  const lane = d.lanes[0]
  const signs = new Set()
  let close = false,
    tucked = false,
    completed = false,
    surge = false,
    brakes = false
  for (let i = 0; i < 1200; i++) {
    advance(d, 0.1)
    for (let j = 0; j < lane.length; j++) {
      const s = lane[j],
        ahead = lane[(j + lane.length - 1) % lane.length]
      const gap = (s.x - ahead.x + 540) % 540
      assert.ok(gap >= 7.499)
      close ||= gap < 11
      surge ||= s.speed > 32 && Math.abs(s.x) < 50
      brakes ||= s.braking
      if (s.blink) signs.add(s.blink)
      if (s.z < laneWidth) {
        assert.equal(d.pass, null)
        assert.ok(s.x < -9 && d.ahead + s.x > 9)
        tucked ||= s.z < 0.01
      }
    }
    if (tucked && !d.merge) completed = true
  }
  assert.deepEqual(signs, new Set([-1, 1]))
  assert.ok(completed && surge && close && brakes)
})

test('A full circuit has signed exits, merging traffic, elevated crossings and a fixed fleet', (t) => {
  const d = seededTrip(t)
  const fleet = d.spots.slice()
  const merges = new Set(),
    exits = new Set(),
    bridges = new Set()
  assert.deepEqual(
    new Set(fleet.map((s) => s.kind)),
    new Set(['car', 'van', 'semi', 'box', 'pickup']),
  )
  assert.deepEqual(
    new Set(fleet.filter((s) => s.speed < 0).map((s) => s.z)),
    new Set([9, 12.66, 16.32]),
  )
  while (d.distance < routeLength + 600) {
    advance(d, 0.15)
    for (const s of fleet) {
      if (s.hidden) continue
      assert.ok(Number.isFinite(s.x + s.y + s.z + s.yaw + s.pitch + s.travel))
    }
    for (const s of d.lanes[5]) {
      if (!s.turn || s.hidden) continue
      const station = (d.distance - s.x + routeLength) % routeLength
      const j = junctions.find((j) => Math.abs(j.at - station) <= 235)
      if (!j) continue
      assert.ok(Math.abs(s.z - rampZ(station - j.at)) < 1e-7)
      if (s.blink === 1 && s.yaw > 0) merges.add(j.name)
      if (s.blink === -1 && s.yaw < 0) exits.add(j.name)
    }
    for (const s of d.lanes[6]) {
      if (s.hidden || Math.abs(s.z) > 5) continue
      assert.equal(s.y, deckHeight)
      const station = (d.distance - s.x + routeLength) % routeLength
      const j = junctions.find((j) => Math.abs(j.at - station) < 3)
      assert.ok(j)
      bridges.add(j.name)
    }
  }
  for (const set of [merges, exits, bridges]) assert.equal(set.size, junctions.length)
  assert.equal(d.spots.length, fleet.length)
  fleet.forEach((s, i) => assert.equal(d.spots[i], s))
})

test('The connector joins each ramp at grade and follows its tangent', () => {
  for (const junction of junctions)
    for (const dir of [1, -1]) {
      const s = dir > 0 ? exitEnd : entryStart
      const p = continuation(junction, dir, 0)
      const q = continuation(junction, dir, 0.001)
      assert.deepEqual(p, { s, z: rampZ(s), y: 0 })
      const slope = (q.z - p.z) / (q.s - p.s)
      assert.ok(Math.abs(slope - (rampZ(s + 0.001) - rampZ(s - 0.001)) / 0.002) < 0.0001)
    }
})

test('A queue behind Pearl brakes in sequence during a mid-pass Park', (t) => {
  const d = seededTrip(t)
  for (let i = 0; i < 600 && d.offset < 3.6; i++) advance(d, 0.1)
  assert.ok(d.pass)
  const lane = d.lanes[0]
  for (let i = 0; i < lane.length; i++) {
    lane[i].x = 12 + i * 10
    lane[i].speed = 24
  }
  const speed = d.speed
  for (let i = 1; i <= 20; i++) {
    coastToStop(d, 3.795 / 20, i / 20, speed)
    assert.ok(lane[0].x >= 10)
    for (let j = 1; j < lane.length; j++) assert.ok(lane[j].x - lane[j - 1].x > 7.49)
  }
})
