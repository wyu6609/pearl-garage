import test from 'node:test'
import assert from 'node:assert/strict'
import { createAvenueTraffic, moveAvenueTraffic } from './avenueTraffic.js'
import { laneWidth } from './route.js'
import { avenueZ, cityAt, jerseyAt, turnAt, tunnelAt } from './tour.js'

const lastBlocks = turnAt - cityAt - 250

test('Avenue traffic turns onto side streets without crossing Pearl’s lane', (t) => {
  t.mock.method(Math, 'random', () => 0.5)
  const lanes = createAvenueTraffic()
  const fleet = lanes.flat()
  let city = 0,
    waterfront = 0,
    turning = new Set(),
    cab = false
  for (let i = 0; 0.8 * i < lastBlocks + 400; i++) {
    const s = 0.8 * i
    moveAvenueTraffic(lanes, s, i * 0.07)
    for (const car of fleet) {
      assert.ok(Math.abs(car.z - avenueZ) > 3.6)
      if (car.hidden) continue
      const station = s - car.x
      if (car.yaw && Math.abs(car.z - avenueZ) > 14) {
        const crossStreet = [50, lastBlocks + 300].find((x) => Math.abs(x - station) < 4)
        assert.notEqual(crossStreet, undefined)
        turning.add(crossStreet)
      }
      if (Math.abs(car.x) > 90) continue
      if (s < 400) city++
      else if (s >= lastBlocks) waterfront++
      cab ||= car.kind === 'car' && car.style === 12
    }
  }
  assert.deepEqual(turning, new Set([50, lastBlocks + 300]))
  assert.ok(cab && waterfront > 0)
  assert.ok(
    city > 1.3 * waterfront,
    'Expected denser Midtown traffic, saw ' + city + ' vs ' + waterfront,
  )
  moveAvenueTraffic(lanes, lastBlocks + 500, 180)
  assert.ok(fleet.every((car) => car.hidden))
})

test('Both directions hold short of both crossings, then restart one car at a time', (t) => {
  t.mock.method(Math, 'random', () => 0.4)
  const lanes = createAvenueTraffic()
  const s = 221
  for (const start of [35, 357]) {
    moveAvenueTraffic(lanes, -500, start - 30)
    for (let tick = 0; tick < 320; tick++) {
      const age = tick / 10
      moveAvenueTraffic(lanes, s, start + age, { age })
      for (const lane of lanes) {
        if (age >= 10 && age <= 22) {
          for (const car of lane) assert.ok(Math.abs(s - car.x - 250) > 13)
        }
        if (age === 21) {
          const stopped = lane.filter((car) => car.braking && Math.abs(car.speed) < 0.001)
          assert.ok(stopped.length >= 5)
          stopped.sort((a, b) => a.x - b.x)
          for (let i = 1; i < stopped.length; i++) {
            const gap = stopped[i].x - stopped[i - 1].x
            assert.ok(gap > 6.5 && gap < 9)
          }
        }
        if (age === 24) {
          const leader = lane.find((car) => car.releaseTime === 23)
          assert.ok(!leader.braking && Math.abs(leader.speed) > 1)
          assert.ok(lane.some((car) => car.braking && Math.abs(car.speed) < 0.001))
        }
      }
    }
  }
})

test('Four steady lanes brake through the tunnel and open up in Jersey City', (t) => {
  let seed = 7
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  })
  const lanes = createAvenueTraffic()
  const fleet = lanes.flat()
  assert.ok(fleet.length <= 128)
  const tunnel = tunnelAt - cityAt
  const jersey = jerseyAt - cityAt
  const brakes = new Set()
  const last = new Map()
  const dt = 0.1
  let frame = 0
  for (let s = tunnel; s < lastBlocks; s += dt * (s < jersey ? 8 : 13)) {
    const age = 50 + frame * dt
    moveAvenueTraffic(lanes, s, age + 31, { age })
    for (const [i, lane] of lanes.entries()) {
      const visible = lane.filter((c) => !c.hidden).sort((a, b) => a.x - b.x)
      const near = visible.filter((c) => Math.abs(c.x) < 70)
      if (s < jersey) assert.ok(near.length >= 3)
      else assert.ok(near.length >= 2)
      for (const [k, car] of visible.entries()) {
        assert.ok(Math.abs(car.x) <= 160)
        if (k) assert.ok(car.x - visible[k - 1].x > 7.4)
        assert.equal(car.z, avenueZ + [-1, 1, 2, 3][i] * laneWidth)
        assert.ok(car.yaw === 0 && !car.blink && !car.signal)
        assert.equal(Math.sign(car.speed), i < 2 ? 1 : -1)
        const previous = last.get(car)
        if (previous && previous.frame === frame - 1) {
          const movement = s - car.x - previous.station
          assert.ok(Math.abs(movement - (dt * (previous.speed + car.speed)) / 2) < 0.01)
        }
        const station = s - car.x
        if (station > tunnel && station < jersey) {
          assert.ok(Math.abs(car.speed) < 14)
          if (car.braking && Math.abs(car.speed) < 7) brakes.add(i)
        }
        last.set(car, { frame, speed: car.speed, station })
      }
    }
    frame++
  }
  assert.equal(brakes.size, 4)
  lanes.flat().forEach((car, i) => assert.equal(car, fleet[i]))
})
