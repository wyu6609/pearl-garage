// Positions are in metres. Pearl drives toward -X and the passing lane is
// on her left (+Z). Advance the planner and the visible cars on one clock.
import { cabinAngles } from '../model/driverCamera.js'
import { createConditions, updateConditions } from './weather.js'
import { createLanes, placeTraffic, crossTraffic } from './flow.js'
import { highwayLabel, routeLength, turnAt, highwayLimitMph, laneWidth as width } from './route.js'
import {
  cityAt,
  turnAtStation,
  enterTour,
  followTour,
  moveTour,
  tourSpeed,
  tourStation,
  tunnelCover,
  tourLabel,
} from './tour.js'
import { createAvenueTraffic, moveAvenueTraffic } from './avenueTraffic.js'
import { newIntersection, updateSignal, waitForTraffic, waitForTurn } from './intersection.js'
import { ease } from '../rack.js'

// The display and audio share the same handoff. Pearl can coast on
// electric power sooner when slowing down than under acceleration.
export function engineMix({ mph, braking }) {
  return braking ? ease(mph, 13, 22) : ease(mph, 7, 13)
}

const cruise = highwayLimitMph * 0.44704
const pick = (min, max) => min + Math.random() * (max - min)
const accelerate = 1.85
const passingMph = () => (Math.random() < 0.2 ? 80 : 75)
const transferTime = 0.24
const brakeScale = 5.5
const throttleScale = 5.8
const holding = (speed) => 0.2 * (speed / cruise) ** 2

function maneuver(sport) {
  if (sport)
    return {
      approach: pick(49, 59),
      clearance: pick(11.5, 15),
      warning: pick(0.44, 0.75),
      duration: pick(1.75, 2.15),
      cruise: pick(68, 77) * 0.44704,
      peak: pick(89, 98) * 0.44704,
    }
  return {
    approach: pick(40, 45),
    clearance: pick(13, 17),
    warning: pick(1.3, 1.75),
    duration: pick(2.75, 3.3),
  }
}

export function createTrip({ tour = false, sport = false } = {}) {
  const pace = pick(21.1, 22.3)
  const earlyBrake = Math.random() < 0.32
  const lead = earlyBrake ? pick(86, 96) : pick(67, 82)
  const next = maneuver(sport)
  const lanes = createLanes(pace, lead)
  const avenue = tour ? createAvenueTraffic() : null
  const crossing = tour ? crossTraffic() : null
  if (avenue) {
    // Two cars and a van take the same ramps and queue with Pearl.
    Object.assign(lanes[5][0], { origin: -598, kind: 'van', viaCity: -1 })
    Object.assign(lanes[5][1], { origin: -32, viaCity: 1 })
    Object.assign(lanes[5][7], { origin: -54, viaCity: 2 })
    lanes.push(...avenue, crossing)
  }
  const start = pick(290, 530)
  const mph = passingMph()
  // The first leg has reserved lanes through to the city. Vary the
  // acceleration window on that clear approach, ahead of the waterfront.
  const run = { start, end: start + (mph === 80 ? 198 : 166), mph }
  const drive = {
    avenue,
    crossing,
    turnLight: null,
    intersection: tour ? newIntersection() : null,
    sport,
    ramp: sport ? 6.1 : 7.5,
    tour: tour ? { phase: 0, local: 0, run, passing: sport } : null,
    clockBias: 0,
    localPhase: 0,
    wheelDistance: 0,
    navigation: false,
    tabletView: null,
    cover: 0,
    paused: false,
    mph: 0,
    speed: 0,
    elapsed: 0,
    distance: 0,
    lanes,
    spots: lanes.flat(),
    pace,
    merge: null,
    mergeAt: 3.8,
    trafficTime: 0,
    trafficDistance: 0,
    next,
    offset: 0,
    yaw: 0,
    signal: 0,
    blink: 0,
    braking: false,
    throttle: 0,
    brake: 0,
    transfer: 0,
    foot: 0,
    load: 0,
    pitch: 0,
    brakeAt: earlyBrake ? pick(8.1, 9.1) : pick(14, 32),
    boostAt: 0,
    pass: null,
    slowdown: null,
    conditions: createConditions(),
  }
  placeTraffic(drive, 0)
  if (avenue) moveAvenueTraffic(avenue, -cityAt, 0)
  return drive
}

// Exact integral of a smooth start. Slower cars in Pearl's lane ease away
// from rest too, then keep their own speed as Pearl passes or brakes.
function travelTime(seconds, ramp) {
  const t = Math.min(1, seconds / ramp)
  return ramp * t ** 3 * (1 - 0.5 * t) + Math.max(0, seconds - ramp)
}

function gapIsClear(d) {
  // Reserve the entry gap. Following traffic will match Pearl's speed
  // once the signal comes on, even during a longer pass.
  return (
    !d.merge &&
    d.lanes[0].every(({ x, speed }) => x <= -17 || x >= 21 + 2.2 * Math.max(0, speed - d.speed))
  )
}

// Decide once per pass, after clearing the slower car's lane. Time the
// surge from the current speed so a delayed pass still gets a brief peak.
function passingSpeed(d) {
  const pass = d.pass
  if (!pass.checked && d.offset >= 0.62 * width) {
    pass.checked = true
    if (
      !pass.returning &&
      d.elapsed >= d.boostAt &&
      d.lanes[0].every(({ x }) => x >= 0 || x <= -65)
    ) {
      pass.peak = passingMph() * 0.44704
      pass.until = d.elapsed + (pass.peak - d.speed) / accelerate + 1.35
      d.boostAt = d.elapsed + pick(28, 45)
    }
  }
  if (!pass.peak || d.elapsed >= pass.until) return cruise
  // Leave room to settle back to cruise before the next car in either lane.
  if ((pass.target.x >= 0 && d.ahead <= 90) || d.lanes[0].some(({ x }) => x < 0 && x > -36)) {
    pass.peak = 0
    return cruise
  }
  return pass.peak
}

// The express lane is live traffic, even on the opening approach. Check
// closing speed as well as the visible gap before committing to a pass.
function sportSpeed(d) {
  const gap = d.merge ? Math.min(d.ahead, -d.merge.car.x) : d.ahead
  const home = Math.min(d.next.cruise, d.pace + Math.max(0, gap - 16) / 3.2)
  if (!d.pass && (d.ahead > d.next.approach || !gapIsClear(d))) return home
  let lead = Infinity
  for (const car of d.lanes[0]) {
    if (car.x >= 0) continue
    lead = Math.min(lead, car.speed + (-car.x - 21) / 3.2)
  }
  if (!d.pass) {
    if (lead < d.speed) return home
    d.pass = { ...d.next, target: d.leader, started: d.elapsed, returning: false }
  }
  // Punch out once the nose clears, then lift as the driver cuts back in.
  if (d.pass.returning || d.offset < 2.25) return Math.min(home, lead)
  return Math.min(d.pass.peak, lead)
}

function plan(d) {
  if (d.sport) return sportSpeed(d)
  if (d.pass) return passingSpeed(d)
  if (d.slowdown) {
    const stop = d.slowdown
    if (d.elapsed < stop.release) return stop.target
    if (d.speed >= cruise) d.slowdown = null
    return cruise
  }
  if (d.ahead <= d.next.approach) {
    const { clearance, warning, duration } = d.next
    if (d.brake > 0 && d.speed > d.pace) return d.pace
    if (!gapIsClear(d)) return d.pace
    d.pass = {
      target: d.leader,
      started: d.elapsed,
      warning,
      duration,
      clearance,
      returning: false,
    }
  } else if (d.elapsed >= d.brakeAt && d.ahead > 60 && d.behind > 26) {
    // Short, independent speed checks only in clear stretches of the home lane.
    const target = pick(47, 53) * 0.44704
    const force = pick(3.55, 4.8)
    d.slowdown = {
      target,
      force,
      // Allow for lifting, crossing to the brake and easing into pressure.
      release: d.elapsed + transferTime + 0.32 + (cruise - target) / force + pick(0.45, 1.15),
    }
    d.brakeAt = d.elapsed + pick(29, 57)
    return target
  }
  return cruise
}

function steer(d) {
  const pass = d.pass
  if (!pass) return
  if (
    !pass.returning &&
    pass.target.x >= pass.clearance &&
    d.elapsed - pass.started >= pass.warning + pass.duration
  ) {
    pass.returning = true
    pass.started = d.elapsed
  }
  const age = d.elapsed - pass.started
  const sign = pass.returning ? -1 : 1
  const t = Math.max(0, Math.min(1, (age - pass.warning) / pass.duration))
  // Quintic easing gives continuous velocity and acceleration at both ends.
  const shift = t ** 3 * (10 + t * (-15 + 6 * t))
  const lateral = (sign * width * 30 * t ** 2 * (1 - t) ** 2) / pass.duration
  d.offset = width * (pass.returning ? 1 - shift : shift)
  d.yaw = Math.atan2(lateral, d.speed)
  d.signal = t < 1 ? sign : 0
  d.blink = age % 0.72 < 0.37 ? d.signal : 0
  if (t === 1 && pass.returning) {
    d.pass = null
    d.next = maneuver(d.sport)
    d.brakeAt = Math.max(d.brakeAt, d.elapsed + pick(2.2, 5.5))
  }
}

// One right foot controls both pedals. Coast during the transfer, then
// limit the rate of pressure buildup and ease off as we approach the goal.
function pedals(d, goal, dt, frameSpeed, sport) {
  const slowing = goal < d.speed
  // Keep the final squeeze visible until the last frame of a speed change,
  // even if a slow display groups several physics steps into one frame.
  if (slowing ? d.speed > frameSpeed : d.speed < frameSpeed) return 0
  if (slowing && d.throttle > 0) {
    d.throttle = Math.max(0, d.throttle - dt * 2)
    return 0
  }
  if (!slowing) d.brake = 0
  if (slowing ? d.transfer < 1 : d.transfer > 0) {
    const t = Math.min(1, Math.max(0, d.transfer + (slowing ? dt : -dt) / transferTime))
    d.transfer = t
    d.foot = t * t * (3 - 2 * t)
    return 0
  }
  if (slowing) {
    const pressure = Math.min(
      d.slowdown?.force ?? (sport ? 4.9 : 2.3),
      d.brake * brakeScale + 24 * dt,
      Math.sqrt(48 * (d.speed - goal)),
    )
    d.brake = pressure / brakeScale
    return -pressure
  }
  const base = holding(d.speed)
  const rate = Math.min(
    sport ? 3.4 : accelerate,
    Math.max(0, d.throttle - base) * throttleScale + 12 * dt,
    Math.sqrt(24 * (goal - d.speed)),
  )
  d.throttle = Math.min(1, base + rate / throttleScale, d.throttle + 2.5 * dt)
  return rate
}

function step(d, dt, frameSpeed) {
  const station = tourStation(d.distance)
  const previous = d.speed
  const ramp = d.ramp
  if (d.elapsed < ramp) {
    d.elapsed += dt
    const t = Math.min(1, d.elapsed / ramp)
    d.speed = Math.min(cruise, cruise * t * t * (3 - 2 * t))
    d.throttle = Math.min(1, holding(d.speed) + (6 * cruise * t * (1 - t)) / (ramp * throttleScale))
    d.wheelDistance = d.distance = cruise * travelTime(d.elapsed, ramp)
  } else {
    let travel = d.tour ? waitForTraffic(d, station - cityAt, dt) : null
    if (d.tour && travel == null)
      travel = waitForTurn(d, turnAtStation(station), station - turnAt, dt)
    if (travel == null) {
      const guided = d.tour && !d.tour.passing
      const goal = guided ? tourSpeed(station, d.tour.run) * 0.44704 : plan(d)
      const rate = pedals(d, goal, dt, frameSpeed, d.sport && !guided)
      const changing = rate ? Math.min(dt, Math.abs((goal - previous) / rate)) : dt
      d.speed = previous + rate * changing
      if (rate && Math.abs(goal - d.speed) < 1e-6) d.speed = goal
      travel = d.speed * dt + ((previous - d.speed) * changing) / 2
    }
    d.wheelDistance += travel
    d.distance += travel * (d.tour ? Math.cos(d.yaw) : 1)
    d.elapsed += dt
  }
  const s = tourStation(d.distance)
  if (d.avenue) {
    if (s < station) d.intersection = newIntersection()
    // The harbor is on the through road, visible even on laps that
    // bypass the Midtown exit because there is no safe lane opening.
    if (!d.tour)
      d.routeLabel =
        s < 0 && tourLabel(s) !== 'I-80 W' ? tourLabel(s) : highwayLabel(d.distance % routeLength)
    if (station < 0 && s >= 0) enterTour(d)
    moveAvenueTraffic(d.avenue, s - cityAt, d.elapsed, d.intersection)
  }
  const clock = travelTime(d.elapsed, ramp)
  const traffic = d.tour ? moveTour(d, s, clock) : clock + d.clockBias
  placeTraffic(d, traffic)
  steer(d)
}

export function advance(drive, dt) {
  if (drive.paused || dt <= 0) return
  // Check gaps between rendered frames on slower devices.
  const previous = drive.speed
  const steps = Math.ceil(dt * 20)
  for (let i = 0; i < steps; i++) step(drive, dt / steps, previous)
  drive.cover = drive.tour ? tunnelCover(tourStation(drive.distance)) : 0
  updateConditions(drive.conditions, drive.elapsed)
  drive.mph = drive.speed / 0.44704
  drive.load = (drive.speed - previous) / dt
  drive.braking = drive.speed < previous || (drive.speed === 0 && drive.brake > 0)
  // Let the nose settle back as the brakes release.
  drive.pitch += (-0.0036 * drive.load - drive.pitch) * (1 - Math.exp(-dt * 8))
}

// The Park animation owns the clock. Keep the current lane and road phase,
// even if Park interrupts a lane change, speed check or initial acceleration.
export function coastToStop(d, dt, progress, startingSpeed) {
  if (d.paused || dt <= 0) return
  // Snap a fractional final frame to rest, even late in a long trip.
  const t = progress >= 1 - 1e-10 ? 1 : Math.max(0, progress)
  const previous = d.speed
  d.pass = d.slowdown = null
  d.signal = d.blink = 0
  if (!d.tour || d.tour.passing) d.yaw = t === 1 ? 0 : d.yaw * Math.exp(-6 * dt)
  d.speed = startingSpeed * (1 - t) ** 2 * (1 + 2 * t)
  d.mph = d.speed / 0.44704
  const travel = (previous + d.speed) * 0.5 * dt
  d.wheelDistance += travel
  d.distance += travel * (d.tour ? Math.cos(d.yaw) : 1)
  d.elapsed += dt
  d.load = t === 1 ? 0 : (d.speed - previous) / dt
  d.braking = d.speed < previous
  d.pitch += (-0.0036 * d.load - d.pitch) * (1 - Math.exp(-dt * 8))
  d.throttle = Math.max(0, d.throttle - 4 * dt)
  if (!d.throttle && startingSpeed > 0) {
    d.transfer = Math.min(1, d.transfer + dt / transferTime)
    d.foot = d.transfer ** 2 * (3 - 2 * d.transfer)
  }
  d.brake = d.foot === 1 ? Math.min(d.brake + 5 * dt, 1, Math.max(0, -d.load / brakeScale)) : 0
  updateConditions(d.conditions, d.elapsed)
  const s = tourStation(d.distance)
  d.cover = d.tour ? tunnelCover(s) : 0
  if (d.tour && !d.tour.passing) {
    followTour(d, s, true)
    if (d.intersection.age >= 0) updateSignal(d.intersection, s - cityAt, d.speed, dt)
  }
  if (d.avenue) moveAvenueTraffic(d.avenue, s - cityAt, d.elapsed, d.intersection)
  placeTraffic(d, d.tour ? d.trafficClock + dt : travelTime(d.elapsed, d.ramp) + d.clockBias, dt)
}

export const presets = {
  chase: [Math.PI - 0.2, 0.178],
  front: [-0.428, 0.154],
  cabin: cabinAngles,
  driver: [2.63, -0.153],
  pedals: [-0.805, -0.385],
}
