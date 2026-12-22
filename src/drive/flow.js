import { ease } from '../rack.js'
import { greenAt } from './intersection.js'
import {
  cityAt,
  exitAt,
  mergeAt,
  tourZ,
  heading,
  tourStation,
  tunnelAt,
  jerseyAt,
  turnAt,
  turnAtStation,
  turns,
  avenueZ,
} from './tour.js'
import { continuation, deckHeight } from './connector.js'
import {
  laneWidth,
  routeLength,
  junctions,
  exitStart,
  exitEnd,
  entryStart,
  entryEnd,
  rampZ,
} from './route.js'

const circuit = 540
const rightCircuit = 640
const tau = Math.PI * 2
const pick = (min, max) => min + Math.random() * (max - min)
const mod = (n, period) => n - Math.floor(n / period) * period
const wrap = (x, period) => mod(x + period / 2, period) - period / 2
const shift = (t) => t ** 3 * (10 + t * (-15 + 6 * t))

function vehicle(kind, z, speed, origin) {
  const style = Math.floor(pick(0, 12))
  return {
    kind,
    z,
    origin,
    x: origin,
    speed,
    style,
    baseStyle: style,
    wave: pick(0, tau),
    y: 0,
    travel: 0,
    yaw: 0,
    pitch: 0,
    signal: 0,
    blink: 0,
    braking: false,
    hidden: false,
  }
}

function lane(z, speed, first, jitter, kinds) {
  return kinds.map((kind, i) =>
    vehicle(kind, z, speed, first + (circuit * i) / kinds.length + (i ? pick(-jitter, jitter) : 0)),
  )
}

export function createLanes(pace, lead) {
  // Keep a mix of clear passing windows and pairs of impatient drivers.
  const express = [77, 100, 166, 261, -136, -108].map((x, i) => {
    const close = i === 1 || i === 5
    const free = close ? pick(37, 40) : pick(30.5, 35.5)
    const spot = vehicle(i === 3 ? 'pickup' : 'car', laneWidth, free, x + pick(-5, 5))
    spot.free = free
    spot.spacing = close ? pick(8.6, 10) : pick(18, 27)
    return spot
  })
  const local = [
    [22, 'semi'],
    [68, 'car', true],
    [137, 'van', true],
    [212, 'box'],
    [306, 'car', true],
    [376, 'pickup'],
    [470, 'semi'],
    [562, 'car', true],
  ].map(([start, kind, turn]) => {
    const spot = vehicle(kind, -laneWidth, pace, -start + pick(-5, 5))
    spot.turn = !!turn
    return spot
  })
  const connectors = local
    .filter((s) => s.turn)
    .flatMap((s) => [1, -1].map(() => vehicle(s.kind, -80, 0, 550)))
  // Two-way cross traffic on the wider overpasses.
  for (const dir of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const car = vehicle(i ? 'car' : dir > 0 ? 'pickup' : 'van', -80, 16, i * 160 + pick(-30, 30))
      car.direction = dir
      car.yaw = (dir * Math.PI) / 2
      connectors.push(car)
    }
  }
  return [
    express,
    lane(9, -29, -63, 12, ['car', 'car', 'pickup', 'car', 'van', 'car', 'car', 'car', 'pickup']),
    lane(12.66, -25, -15, 15, ['car', 'box', 'car', 'pickup', 'car', 'van', 'car', 'car']),
    lane(0, pace, -lead, 13, ['car', 'pickup', 'car', 'van']),
    lane(16.32, -21, -99, 18, ['semi', 'van', 'box', 'car', 'semi', 'pickup', 'car']),
    local,
    connectors,
  ]
}

function blink(spot, direction, time) {
  spot.signal = direction
  spot.blink = (time + spot.wave) % 0.7 < 0.35 ? direction : 0
}

// Vehicles occasionally tuck in after passing, catch slower traffic and pull
// left again. Reserve the original gap in the passing lane until they return.
function weave(d, stopping) {
  const lane = d.lanes[0]
  if (!d.tour && !stopping && !d.merge && !d.pass && d.elapsed >= d.mergeAt && d.ahead > 57) {
    // A fast-closing Sport car needs a longer opening for a cut-in.
    const car = lane.find((s) => {
      const closing = d.sport ? Math.max(0, d.speed - Math.min(s.speed, 30)) : 0
      return s.x <= -13 - 1.8 * closing && s.x > -58 && d.ahead + s.x > 42
    })
    if (car) d.merge = { car, start: d.elapsed, back: false, hold: pick(4.1, 6.2) }
  }
  const m = d.merge
  if (!m) return
  const car = m.car
  let age = d.elapsed - m.start
  if (!m.back && age >= 3 && (age > m.hold || d.ahead + car.x < 44)) {
    m.back = true
    m.start = d.elapsed
    age = 0
  }
  const t = Math.max(0, Math.min(1, (age - 0.7) / 2.3))
  const sign = m.back ? 1 : -1
  car.z = laneWidth * (m.back ? shift(t) : 1 - shift(t))
  car.yaw = Math.atan2((sign * laneWidth * 30 * t ** 2 * (1 - t) ** 2) / 2.3, car.speed)
  blink(car, t < 1 ? sign : 0, d.elapsed)
  if (m.back && t === 1) {
    d.merge = null
    d.mergeAt = d.elapsed + pick(2, 7)
  }
}

function passing(d, dt, dx, stopping, homeSpeed) {
  const lane = d.lanes[0]
  weave(d, stopping)
  // Plan all velocities before advancing positions. The circular order
  // holds even as individual cars recycle on the far side of the fog.
  for (let i = 0; i < lane.length; i++) {
    const car = lane[i],
      leader = lane[(i + lane.length - 1) % lane.length]
    const gap = mod(car.x - leader.x, circuit)
    const surge = 3.8 * Math.sin(0.26 * d.elapsed + car.wave)
    let goal = Math.min(car.free + surge, leader.speed + 0.76 * (gap - car.spacing))
    if (d.merge?.car === car) {
      goal = Math.min(goal, 30, homeSpeed + 0.55 * (d.ahead + car.x - 14))
    }
    if ((d.pass || d.offset > 1.35) && car.x > 0) {
      goal = Math.min(goal, d.speed + 0.86 * (car.x - 12))
    }
    car.nextSpeed = Math.max(
      0,
      Math.min(car.speed + 3.6 * dt, Math.max(car.speed - 6.8 * dt, goal)),
    )
    if (dt) {
      if ((d.pass || d.offset > 1.35) && car.x > 0)
        car.nextSpeed = Math.min(car.nextSpeed, Math.max(0, (car.x + dx - 10.5) / dt))
    }
  }
  // Propagate a sudden stop through a queue before moving any vehicle.
  // Begin at the slowest car, then visit every follower once.
  let slow = 0
  for (let i = 1; i < lane.length; i++) if (lane[i].nextSpeed < lane[slow].nextSpeed) slow = i
  for (let i = 1; dt && i < lane.length; i++) {
    const leader = lane[(slow + i - 1) % lane.length],
      car = lane[(slow + i) % lane.length]
    const gap = mod(car.x - leader.x, circuit)
    car.nextSpeed = Math.min(car.nextSpeed, Math.max(0, leader.nextSpeed + (gap - 7.5) / dt))
  }
  for (const car of lane) {
    car.braking = car.nextSpeed < car.speed - dt
    car.speed = car.nextSpeed
    car.travel += car.speed * dt
    const raw = car.x + dx - car.speed * dt
    car.x = wrap(raw, circuit)
    if (raw < -circuit / 2) car.style = (car.style + 5) % 12
  }
}

function hide(spot) {
  spot.hidden = true
  spot.z = -80
  spot.x = 550
  spot.y = spot.signal = spot.blink = 0
}

// One right-lane slot feeds a departing vehicle and receives a different
// one at the merge. Its two off-road continuations use the same wheel phase,
// paint and tangent as the shared portion, even over a highway loop seam.
function connector(car, junction, center, direction, delta, source, style, distance) {
  const outward = direction > 0
  const meters = mod(direction * (delta - (outward ? exitEnd : entryStart)), rightCircuit) * 0.9
  const limit = !junction.loop ? 245 : outward ? 515 : 340
  if (meters > limit) return hide(car)
  const pos = continuation(junction, direction, meters)
  const next = continuation(junction, direction, meters + 0.1)
  car.hidden = false
  car.x = distance - center - pos.s
  car.z = pos.z
  car.y = pos.y
  car.speed = source.speed * 0.9
  car.travel = source.travel + direction * (meters - meters / 0.9)
  car.style = style
  car.yaw = Math.atan2(direction * (next.z - pos.z), direction * (next.s - pos.s))
  car.pitch = Math.atan2(direction * (next.y - pos.y), Math.hypot(next.s - pos.s, next.z - pos.z))
}

function nearestJunction(distance) {
  let nearest = Infinity,
    index
  for (let i = 0; i < junctions.length; i++) {
    const delta = distance - junctions[i].at
    const separation = Math.abs(wrap(delta, routeLength))
    if (separation < nearest) {
      nearest = separation
      index = i + junctions.length * Math.round(delta / routeLength)
    }
  }
  return index
}

function junctionAt(index) {
  return (
    junctions[mod(index, junctions.length)].at + Math.floor(index / junctions.length) * routeLength
  )
}

// Reserve three of the right-lane slots for the exit. Close the spaces
// in Midtown, then open them back up as each driver reacts to the green.
function cityQueue(d, car, wave, dt) {
  const station = tourStation(d.distance)
  const s = station - cityAt
  const rank = car.viaCity
  const squeeze = ease(s, 24, 212) * (1 - ease(s, 225, 390))
  const start = greenAt + (2 - rank) * 1.2
  const roll = rank > 0 ? rank * 1.6 * ease(d.intersection.age, start, start + 3.6) : 0
  const gap = -wrap(car.origin - 6 * Math.sin(wave), rightCircuit)
  const tunnel =
    ease(station, tunnelAt - 77, tunnelAt + 47) * (1 - ease(station, jerseyAt - 14, jerseyAt + 142))
  // Keep the first pair clear of the box before the protected turn phase.
  const blocks =
    ease(station, turnAt + 170, turnAt + 330) * (1 - ease(station, turnAt + 675, turnAt + 830))
  const spacing =
    gap * (1 - squeeze - blocks) +
    (7.45 * rank + roll) * squeeze +
    (rank === -1 ? -12 : rank === 1 ? 37 : 51) * blocks
  const along = station + spacing * (1 - tunnel) + (10.5 + 0.41 * d.speed) * rank * tunnel
  const at = Math.max(exitAt, Math.min(mergeAt, along))
  car.hidden = false
  car.x = station - along
  car.style = car.turn ? car.baseStyle : mod(car.baseStyle - 5, 12)
  car.z = tourZ(at)
  car.yaw = heading(at)
  const dx = along - (car.lastStation ?? along)
  car.lastStation = along
  car.speed = dt ? Math.max(0, dx / (dt * Math.cos(car.yaw))) : 0
  car.cityTravel = (car.cityTravel ?? 0) + car.speed * dt
  car.travel = car.cityTravel
  car.braking = d.brake > 0 && (rank < 0 || blocks > 0 || tunnel > 0 || d.intersection.age < start)
  const exit = along > exitAt - 38 && along < exitAt + 72
  const merge = along > mergeAt - 104 && along < mergeAt
  blink(car, turnAtStation(at)?.direction ?? (exit ? -1 : merge ? 1 : 0), d.elapsed)
}

function localTraffic(d, clock, dt) {
  const index = nearestJunction(d.distance)
  const junction = junctions[mod(index, junctions.length)]
  const center = junctionAt(index)
  let aux = 0
  for (const car of d.lanes[5]) {
    const wave = 0.19 * clock + car.wave
    const travel = d.pace * clock + 6 * Math.sin(wave)
    const station = travel - car.origin
    const x = wrap(d.distance - station, rightCircuit)
    car.hidden = false
    car.speed = d.pace + 1.14 * Math.cos(wave)
    car.x = x
    car.travel = travel
    car.style = mod(car.baseStyle + 5 * Math.round((d.distance - station) / rightCircuit), 12)
    if (car.viaCity) {
      car.z = -laneWidth
      car.yaw = car.braking = car.blink = car.signal = 0
    }
    if (!car.turn) continue
    // The next junction may become nearest while a car is still passing
    // the previous one. Select the junction by car for the shared pavement.
    const localIndex = nearestJunction(d.distance - x)
    const localS = d.distance - x - junctionAt(localIndex)
    const before = mod(car.baseStyle + 5 * index, 12)
    connector(d.lanes[6][aux++], junction, center, 1, station - center, car, before, d.distance)
    connector(
      d.lanes[6][aux++],
      junction,
      center,
      -1,
      station - center,
      car,
      (before + 5) % 12,
      d.distance,
    )
    if (localS >= exitEnd && localS <= entryStart) {
      hide(car)
      continue
    }
    const leaving = localS < 0
    car.style = mod(car.baseStyle + 5 * (localIndex + (leaving ? 0 : 1)), 12)
    car.z = rampZ(localS)
    car.yaw = Math.atan((rampZ(localS + 0.1) - rampZ(localS - 0.1)) * 5)
    const exiting = localS > exitStart - 19 && localS < exitStart + 87
    const entering = localS > entryEnd - 111 && localS < entryEnd
    blink(car, exiting ? -1 : entering ? 1 : 0, d.elapsed)
  }
  // These slots have reserved gaps on the first approach. On later
  // laps they follow ordinary highway traffic instead.
  if (d.tour && d.distance < routeLength && tourStation(d.distance) > -5) {
    for (const car of d.lanes[5]) {
      if (car.viaCity) cityQueue(d, car, 0.19 * clock + car.wave, dt)
    }
  }
  for (; aux < d.lanes[6].length; aux++) {
    const car = d.lanes[6][aux]
    car.hidden = junction.loop
    car.y = deckHeight
    car.travel = car.speed * d.elapsed
    car.x = d.distance - center + car.direction * 2
    car.z = car.direction * wrap(car.origin + car.travel, 480)
  }
}

export function crossTraffic() {
  const cars = [vehicle('car', 0, 10.8, 0), vehicle('pickup', 0, 10.8, 0)]
  for (const car of cars) car.hidden = true
  return cars
}

// Two cars finish crossing on the outgoing road's opposite lane. They
// clear the crosswalk before the arrow turns green, even at a low frame rate.
function crossStreet(d) {
  const light = d.turnLight
  const u = tourStation(d.distance) - turnAt
  const corner = turns.find((c) => c.at === light?.at)
  for (const [i, car] of d.crossing.entries()) {
    car.hidden = true
    if (!corner || !light.duration) continue
    const time = light.age - light.duration - 0.45
    const distance = (time - 0.9 - 1.48 * i) * car.speed
    if (Math.abs(distance) > 57) continue
    const dir = corner.direction
    const rotation = (-dir * Math.PI) / 4
    const x = dir * 3.42,
      z = -dir * distance
    car.hidden = false
    car.x = u - corner.at + x * Math.cos(rotation) + z * Math.sin(rotation)
    car.z = avenueZ + corner.z + z * Math.cos(rotation) - x * Math.sin(rotation)
    car.yaw = rotation - (dir * Math.PI) / 2
    car.travel = distance
  }
}

export function placeTraffic(d, clock, stoppingStep = 0) {
  if (d.crossing) crossStreet(d)
  const dt = d.elapsed - d.trafficTime,
    dx = d.distance - d.trafficDistance
  d.trafficTime = d.elapsed
  d.trafficDistance = d.distance
  d.ahead = d.behind = Infinity
  for (let i = 1; i <= 4; i++) {
    const home = i === 3
    for (const spot of d.lanes[i]) {
      spot.travel = home
        ? d.pace * clock
        : spot.speed * d.elapsed - 2 * Math.sin(d.elapsed * 0.27 + spot.wave)
      const raw = spot.origin + d.distance - spot.travel
      let x = wrap(raw, circuit)
      spot.style = mod(spot.baseStyle + 5 * Math.floor((raw + circuit / 2) / circuit), 12)
      if (home) {
        if (stoppingStep && d.offset < 2.25 && spot.x > 0 && spot.x < 100) {
          const limit = 10 + (spot.x - 10) * Math.exp(-2 * stoppingStep)
          spot.braking = x < limit
          if (x < limit) {
            spot.travel -= limit - x
            x = limit
          }
        }
        if (x < 0 && -x < d.ahead) {
          d.ahead = -x
          d.leader = spot
        } else if (x >= 0) d.behind = Math.min(d.behind, x)
      }
      spot.x = x
    }
  }
  passing(d, dt, dx, stoppingStep, dt ? (d.pace * (clock - d.trafficClock)) / dt : 0)
  d.trafficClock = clock
  localTraffic(d, clock + d.localPhase / d.pace, dt)
}
