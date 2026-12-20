import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, coastToStop, createTrip } from './trip.js'
import { heading, tourZ, tourStation, avenueZ } from './tour.js'
import { newConversation, updateRemarks } from './remarks.js'

test('The signed exit, Midtown, suburbs and on-ramp form a continuous trip', () => {
  for (const dt of [1 / 60, 0.15, 0.25]) {
    const d = createTrip({ tour: true })
    const labels = new Set()
    const lead = d.lanes[5][1]
    let off = false,
      on = false
    while (d.distance < 1650 && d.elapsed < 180) {
      const { distance, offset, wheelDistance, yaw } = d
      advance(d, dt)
      const t = tourStation(d.distance)
      labels.add(d.routeLabel)
      assert.ok(Math.abs(d.yaw - yaw) < 0.27)
      assert.ok(
        Math.abs(
          Math.hypot(d.distance - distance, d.offset - offset) - (d.wheelDistance - wheelDistance),
        ) < 0.06,
      )
      if (d.tour) {
        assert.equal(d.offset, tourZ(t))
        assert.equal(d.yaw, heading(t))
        if ((t > 440 && t < 600) || (t > 730 && t < 820)) assert.equal(Math.round(d.mph), 25)
        if (t > 900 && t < 1220) assert.equal(Math.round(d.mph), 33)
        if (t > 436 && t < 1236) assert.equal(d.offset, avenueZ)
        if (t > 1490) assert.equal(Math.round(d.mph), 50)
        assert.ok(lead.x < -7 && lead.x > -40)
        off ||= d.signal === -1 && lead.signal === -1 && d.offset < -3
        on ||= d.signal === 1 && lead.signal === 1 && d.offset < -3
        for (const car of d.spots) {
          if (car.hidden || car.y > 3) continue
          assert.ok(Math.abs(car.z - d.offset) > 2.25 || Math.abs(car.x) > (car.viaCity ? 7 : 9))
        }
      }
    }
    assert.ok(off && on)
    assert.deepEqual(
      [...labels],
      ['I-80 W', 'NYC exit', 'Midtown', 'Suburbs', 'I-80 ramp', 'Merging', null],
    )
    assert.equal(d.tour, null)
    assert.ok(Math.abs(d.offset) < 1e-6)
  }
})

test('Stopping mid-ramp follows the pavement and clears the signal before Park', () => {
  for (const at of [186, 314, 611, 914, 1346, 1470]) {
    const d = createTrip({ tour: true })
    while (d.distance < at) advance(d, 0.1)
    const speed = d.speed
    for (let i = 1; i <= 60; i++) {
      coastToStop(d, 3.795 / 60, i / 60, speed)
      assert.ok(Math.abs(d.offset - tourZ(tourStation(d.distance))) < 1e-6)
      assert.equal(d.blink, 0)
    }
    assert.equal(d.speed, 0)
    assert.ok(Math.abs(d.yaw) < 1e-7)
  }
})

test('Comments follow moving traffic, respect pauses and stay out of the garage dialogue', () => {
  const d = createTrip({ tour: true })
  d.chat = newConversation()
  const spoken = []
  let playing = null
  const audio = {
    remark(line) {
      assert.equal(playing, null)
      playing = line
      spoken.push(line)
    },
    endRemark() {
      playing = null
    },
  }
  d.intro = { parking: true }
  d.chat.next = 0
  d.mph = 20
  updateRemarks(d, audio)
  assert.equal(spoken.length, 0)
  d.intro = null
  d.paused = true
  updateRemarks(d, audio)
  assert.equal(spoken.length, 0)
  d.paused = false
  d.chat = newConversation()
  for (let i = 0; i < 1150; i++) {
    advance(d, 0.1)
    updateRemarks(d, audio)
    assert.equal(playing, d.remark ?? null)
  }
  assert.ok(spoken.length >= 3 && spoken.length <= 8)
  assert.ok(spoken.some((l) => l.speaker === 'Driver'))
  assert.ok(spoken.some((l) => l.pan !== 0))
  for (let i = 1; i < spoken.length; i++) assert.ok(spoken[i].start >= spoken[i - 1].until)
  d.chat.next = 0
  d.remark = null
  d.chat.neighbor = false
  const n = spoken.length
  updateRemarks(d, null)
  assert.ok(d.remark.text)
  assert.equal(spoken.length, n)
})

test('Pearl holds the brake in a five-lane Midtown queue and goes after the last walker', () => {
  const d = createTrip({ tour: true })
  const signals = new Set()
  const lines = []
  d.chat = newConversation()
  for (let frame = 0; frame < 1100 && d.distance < 750; frame++) {
    advance(d, 0.1)
    updateRemarks(d, {
      remark(line) {
        if (d.intersection.active) lines.push(line)
      },
      endRemark() {},
    })
    const { active, color, age, walk } = d.intersection
    signals.add(color)
    if (!active) continue
    assert.equal(color, 'red')
    assert.ok(Math.abs(d.distance - 657) < 0.01)
    assert.equal(d.speed, 0)
    assert.ok(d.braking && d.brake > 0 && d.foot === 1 && d.throttle === 0)
    const queue = d.lanes[5].filter((c) => c.viaCity)
    assert.ok(
      queue.every((c) => c.braking && c.speed === 0 && Math.abs(c.x + c.viaCity * 7.45) < 0.01),
    )
    for (const car of d.spots) {
      if (car.hidden || Math.abs(car.z - avenueZ) > 13) continue
      assert.ok(Math.abs(d.distance - car.x - 686) > 13)
    }
    if (age > 20)
      assert.ok(
        d.avenue.every(
          (lane) => lane.filter((c) => c.braking && Math.abs(c.speed) < 0.001).length >= 4,
        ),
      )
    d.paused = true
    advance(d, 1)
    assert.equal(d.intersection.walk, walk)
    d.paused = false
  }
  assert.ok(lines.some((line) => line.honk && line.pan))
  assert.deepEqual([...signals], ['green', 'amber', 'red'])
  assert.equal(d.intersection.color, 'green')
  assert.equal(d.intersection.walk, 1)
  assert.equal(Math.round(d.mph), 25)
})
