import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, coastToStop, createTrip } from './trip.js'
import { approachLength, routeLength, coneyAt, parkwayAt, narrowsAt, bridgeAt } from './route.js'
import {
  heading,
  tourZ,
  tourStation,
  avenueZ,
  cityAt,
  centralAt,
  walkAt,
  turnAt,
  tunnelAt,
  jerseyAt,
  suburbsAt,
  onRampAt,
  mergeAt,
} from './tour.js'
import { newConversation, updateRemarks } from './remarks.js'

function reach(d, station) {
  while (tourStation(d.distance) < station && d.elapsed < 1150) advance(d, 0.1)
  assert.ok(tourStation(d.distance) >= station, 'failed to reach station ' + station)
}

test('Harbor, Coney Island, Central Park, the tunnel and both ramps form a continuous trip', () => {
  for (const dt of [1 / 60, 0.15, 0.25]) {
    const d = createTrip({ tour: true })
    const labels = new Set()
    const lead = d.lanes[5][1]
    let off = false,
      on = false
    while (d.distance < approachLength + mergeAt + 106 && d.elapsed < 1150) {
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
        const mph = Math.round(d.mph)
        if (d.distance > narrowsAt && d.distance < coneyAt - 125) assert.equal(mph, 49)
        if (d.distance > coneyAt + 18 && d.distance < parkwayAt) assert.equal(mph, 25)
        if (d.distance > bridgeAt && d.distance < bridgeAt + 350) assert.equal(mph, 42)
        if ((t > cityAt && t < cityAt + 160) || (t > centralAt - 90 && t < tunnelAt - 50))
          assert.equal(mph, 25)
        if (t > tunnelAt + 12 && t < jerseyAt - 12) {
          assert.equal(d.cover, 1)
          assert.ok(d.mph >= 12.99 && d.mph <= 23.01)
          assert.ok(lead.x < -9 && lead.x > -20)
        }
        if (t > jerseyAt + 62 && t < walkAt) assert.equal(mph, 29)
        if (t > walkAt + 42 && t < turnAt) assert.equal(mph, 24)
        if (t > suburbsAt + 64 && t < onRampAt - 16) assert.equal(Math.round(d.mph), 33)
        if ((t > cityAt && t < turnAt) || (t > suburbsAt && t < onRampAt))
          assert.equal(d.offset, avenueZ)
        if (t > onRampAt && t < onRampAt + 54) assert.equal(mph, 33)
        if (t > onRampAt + 146 && t < onRampAt + 160) assert.equal(mph, 50)
        if (t > onRampAt && t < mergeAt) {
          assert.ok(d.mph >= 32.99 && d.mph <= 60.01)
          assert.ok(lead.x < -20 && d.ahead > 20 && d.behind > 20)
        }
        if (t > mergeAt) assert.equal(Math.round(d.mph), 60)
        if (t > 0) assert.ok(lead.x < -7 && lead.x > -40)
        off ||= t < cityAt && d.signal === -1 && lead.signal === -1 && d.offset < -3
        on ||= t > onRampAt && d.signal === 1 && lead.signal === 1 && d.offset < -3
        for (const car of d.spots) {
          if (car.hidden || car.y > 3) continue
          assert.ok(Math.abs(car.z - d.offset) > 2.25 || Math.abs(car.x) > (car.viaCity ? 7 : 9))
        }
      }
    }
    assert.ok(d.distance >= approachLength + mergeAt + 106)
    assert.ok(off && on)
    assert.deepEqual(
      [...labels],
      [
        'I-80 W',
        'Statue of Liberty',
        'Verrazzano Bridge',
        'Belt Parkway',
        'Coney Island',
        'Ocean Parkway',
        'Prospect Park',
        'Brooklyn Heights',
        'Brooklyn Bridge',
        'One World Trade Center',
        'NYC exit',
        'Midtown',
        'Central Park South',
        'Columbus Circle',
        'Holland Tunnel',
        'Jersey City',
        'Exchange Place',
        'Hudson waterfront',
        'Liberty State Park',
        'Left turn · Red',
        'Left turn · Green',
        'Right turn · Red',
        'Right turn · Green',
        'Suburbs',
        'I-80 ramp',
        'Merging',
        null,
      ],
    )
    assert.equal(d.tour, null)
    assert.ok(Math.abs(d.offset) < 1e-6)
  }
})

test('The full regional loop continues past the Jersey Shore and returns through the Palisades', () => {
  assert.equal(routeLength, 31080)
  const d = createTrip({ tour: true })
  reach(d, mergeAt + 106)
  const labels = []
  while (d.distance < routeLength + 10 && d.elapsed < 2000) {
    advance(d, 0.25)
    if (labels.at(-1) !== d.routeLabel) labels.push(d.routeLabel)
  }
  assert.ok(d.distance >= routeLength + 10)
  assert.deepEqual(labels, [
    null,
    'Sandy Hook',
    'Jersey Shore',
    'NJ Turnpike',
    'Port Newark',
    'Newark Airport',
    'NJ Turnpike',
    'Meadowlands',
    'Fort Lee',
    'Palisades',
    'G.W. Bridge overlook',
    'Palisades',
    null,
  ])
  assert.equal(tourStation(routeLength), tourStation(0))
})

test('Both Jersey City turns signal, brake, hold for the green arrow and turn 90 degrees', () => {
  const d = createTrip({ tour: true })
  for (const [at, direction, name, wait] of [
    [420, 1, 'Left turn', 5.4],
    [580, -1, 'Right turn', 4.2],
  ]) {
    const center = turnAt + at
    reach(d, center - 65)
    const blink = new Set()
    const crossed = new Set()
    let braking = false,
      stopped = null,
      green = false,
      moved = false
    while (tourStation(d.distance) < center + 19 && d.elapsed < 1050) {
      const u = tourStation(d.distance) - center
      const light = d.turnLight
      assert.equal(light.at, at)
      assert.equal(d.signal, direction)
      assert.equal(d.routeLabel, name + (light.green ? ' · Green' : ' · Red'))
      if (u < -34) blink.add(d.blink)
      for (const car of d.crossing) {
        if (car.hidden) continue
        const intersectionDistance = Math.hypot(
          car.x - u,
          car.z - (avenueZ + (direction === 1 ? -180 : -20)),
        )
        if (intersectionDistance < 8) {
          assert.ok(!light.green && d.speed === 0)
          crossed.add(car)
        }
        if (light.green) assert.ok(intersectionDistance > 15)
      }
      if (!light.green) {
        assert.ok(!green && u < -12)
        if (d.speed > 0 && d.braking && d.brake > 0) braking = true
        if (d.speed === 0) {
          assert.ok(braking && d.braking && d.brake > 0 && d.foot === 1 && !d.throttle)
          assert.ok(Math.abs(d.yaw + (direction * Math.PI) / 4) < 0.02)
          if (!stopped) {
            stopped = { distance: d.distance, elapsed: d.elapsed }
            const held = light.held
            d.paused = true
            advance(d, wait + 1)
            assert.equal(d.elapsed, stopped.elapsed)
            assert.equal(d.turnLight.held, held)
            assert.equal(d.turnLight.green, false)
            d.paused = false
          }
          assert.equal(d.distance, stopped.distance)
          assert.ok(Math.abs(u + 15) < 0.01)
        }
      } else {
        assert.ok(stopped && light.held >= wait)
        if (!green) {
          assert.ok(d.elapsed - stopped.elapsed >= wait - 0.11)
          assert.equal(d.speed, 0)
        }
        green = true
        moved ||= d.speed > 0 && d.throttle > 0
        if (Math.abs(u) < 6) assert.equal(Math.round(d.mph), 10)
      }
      advance(d, 0.1)
    }
    assert.deepEqual(blink, new Set([0, direction]))
    assert.ok(green && moved)
    assert.equal(crossed.size, 2)
    assert.ok(Math.abs(d.yaw - (direction * Math.PI) / 4) < 0.02)
    reach(d, center + 26)
    assert.equal(d.signal, 0)
    assert.equal(d.turnLight, null)
  }
})

test('Stopping mid-ramp follows the pavement and clears the signal before Park', () => {
  for (const at of [
    186,
    314,
    611,
    914,
    jerseyAt - 7,
    turnAt + 413,
    turnAt + 584,
    onRampAt + 110,
    mergeAt - 36,
  ]) {
    const d = createTrip({ tour: true })
    reach(d, at)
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

test('Comments follow moving traffic, respect pauses and stay out of the garage dialogue', (t) => {
  let seed = 504
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  })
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
  for (let frame = 0; frame < 6000 && tourStation(d.distance) < 750; frame++) {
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
    assert.ok(Math.abs(tourStation(d.distance) - 657) < 0.01)
    assert.equal(d.speed, 0)
    assert.ok(d.braking && d.brake > 0 && d.foot === 1 && d.throttle === 0)
    const queue = d.lanes[5].filter((c) => c.viaCity)
    assert.ok(
      queue.every((c) => c.braking && c.speed === 0 && Math.abs(c.x + c.viaCity * 7.45) < 0.01),
    )
    for (const car of d.spots) {
      if (car.hidden || Math.abs(car.z - avenueZ) > 13) continue
      assert.ok(Math.abs(tourStation(d.distance) - car.x - 686) > 13)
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

test('A fresh Drive starts outside the city and eases off before the harbor', (t) => {
  for (const [roll, peak] of [
    [0.1, 80],
    [0.7, 75],
  ]) {
    const rng = t.mock.method(Math, 'random', () => roll)
    const d = createTrip({ tour: true })
    let fastest = 0
    while (d.distance < 1130) {
      const mph = d.mph
      advance(d, 0.1)
      assert.ok(Math.abs(d.mph - mph) < 1.3)
      if (d.distance < 900) assert.equal(d.routeLabel, 'I-80 W')
      fastest = Math.max(fastest, d.mph)
    }
    assert.equal(Math.round(fastest), peak)
    assert.equal(d.routeLabel, 'Statue of Liberty')
    assert.equal(Math.round(d.mph), 49)
    rng.mock.restore()
  }
})
