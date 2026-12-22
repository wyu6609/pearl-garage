import assert from 'node:assert/strict'
import test from 'node:test'
import { createTrip, advance, coastToStop } from './trip.js'
import { laneWidth, routeLength } from './route.js'

function seeded(t, seed) {
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  })
}

function checkClearance(d) {
  for (const car of d.spots) {
    if (car.hidden || car.y > 3 || Math.abs(car.z - d.offset) > 2.25) continue
    assert.ok(Math.abs(car.x) > (car.viaCity ? 7 : 9))
  }
}

test('Sport pulls away harder and makes repeated signalled passes on the opening highway', (t) => {
  seeded(t, 42)
  const sport = createTrip({ tour: true, sport: true })
  const stock = createTrip({ tour: true })
  let peak = 0, passes = 0
  const signals = new Set()
  for (let i = 0; i < 400; i++) {
    const { pass, offset } = sport
    advance(sport, 0.1)
    advance(stock, 0.1)
    if (i === 59) assert.ok(sport.mph > stock.mph + 5)
    if (pass && !sport.pass) {
      assert.equal(sport.offset, 0)
      assert.ok(pass.target.x > pass.clearance)
      passes++
    }
    if (sport.blink) signals.add(sport.blink)
    assert.ok(Math.abs(offset - sport.offset) < 0.4)
    assert.ok(sport.offset >= 0 && sport.offset <= laneWidth)
    assert.ok(sport.throttle <= 1 && sport.brake <= 1 && !(sport.throttle && sport.brake))
    assert.equal(Math.abs(stock.offset), 0)
    assert.ok(stock.mph <= 80.001)
    checkClearance(sport)
    peak = Math.max(peak, sport.mph)
  }
  assert.deepEqual(signals, new Set([1, -1]))
  assert.ok(passes >= 2 && peak > 88 && peak < 99)
})

test('Sport keeps traffic clear, holds for city signals and resumes passing after the merge', (t) => {
  seeded(t, 0x2022)
  const d = createTrip({ tour: true, sport: true })
  const stops = new Set()
  let peak = 0, passes = 0
  while (d.distance < routeLength + 50 && d.elapsed < 2000) {
    const pass = d.pass
    advance(d, 0.25)
    checkClearance(d)
    if (d.intersection.active) {
      assert.equal(d.speed, 0)
      stops.add('Midtown')
    }
    if (d.turnLight && !d.turnLight.green && !d.speed) stops.add(d.turnLight.at)
    if (!d.tour) {
      if (pass && !d.pass) passes++
      peak = Math.max(peak, d.mph)
    }
  }
  assert.ok(d.distance >= routeLength)
  assert.deepEqual(stops, new Set(['Midtown', 420, 580]))
  assert.ok(passes > 30 && peak > 90 && peak < 99)
})

test('Park during a Sport pass holds the lateral position and clears the signal', (t) => {
  seeded(t, 5)
  const d = createTrip({ tour: true, sport: true })
  while (d.offset < 1.5 && d.elapsed < 30) advance(d, 0.05)
  assert.ok(d.pass && d.yaw > 0)
  const { offset, speed } = d
  for (let i = 1; i <= 60; i++) {
    coastToStop(d, 3.795 / 60, i / 60, speed)
    assert.equal(d.signal, 0)
    assert.equal(d.offset, offset)
    checkClearance(d)
  }
  assert.equal(d.speed, 0)
  assert.equal(d.yaw, 0)
})
