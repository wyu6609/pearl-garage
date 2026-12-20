import test from 'node:test'
import assert from 'node:assert/strict'
import { createAvenueTraffic, moveAvenueTraffic } from './avenueTraffic.js'
import { avenueZ } from './tour.js'

test('Avenue traffic turns onto side streets without crossing Pearl’s lane', (t) => {
  t.mock.method(Math, 'random', () => 0.5)
  const lanes = createAvenueTraffic()
  const fleet = lanes.flat()
  let city = 0,
    suburb = 0,
    turning = false,
    cab = false
  for (let i = 0; i < 1000; i++) {
    const s = 0.8 * i
    moveAvenueTraffic(lanes, s, i * 0.07)
    for (const car of fleet) {
      assert.ok(Math.abs(car.z - avenueZ) > 3.6)
      if (car.hidden) continue
      const station = s - car.x
      if (car.yaw && Math.abs(car.z - avenueZ) > 14) {
        assert.ok([50, 350, 700].some((x) => Math.abs(x - station) < 4))
        turning = true
      }
      if (Math.abs(car.x) > 90) continue
      if (s < 400) city++
      else suburb++
      cab ||= car.kind === 'car' && car.style === 12
    }
  }
  assert.ok(turning && cab && city > 1.3 * suburb && suburb > 0)
  moveAvenueTraffic(lanes, 1200, 90)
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
