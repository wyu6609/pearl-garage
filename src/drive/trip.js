// Positions are in metres. Pearl drives toward -X and the passing lane is
// on her left (+Z). Advance the planner and the visible cars on one clock.
const ramp = 7.5
const cruise = 50 * 0.44704
const circuit = 540
const width = 3.66
const pick = (min, max) => min + Math.random() * (max - min)
const accelerate = 1.85
const transferTime = 0.24
const brakeScale = 5.5
const throttleScale = 5.8
const holding = (speed) => 0.2 * (speed / cruise) ** 2

function lane(z, count, speed, first, jitter) {
  return Array.from({ length: count }, (_, i) => ({
    z,
    speed,
    wave: pick(0, 2 * Math.PI),
    origin: first + (circuit * i) / count + (i ? pick(-jitter, jitter) : 0),
  }))
}

function maneuver() {
  return {
    approach: pick(36, 41),
    clearance: pick(13, 17),
    warning: pick(1.3, 1.75),
    duration: pick(2.75, 3.3),
  }
}

export function createTrip() {
  const pace = pick(16.6, 17.85)
  const fast = pick(25.25, 26.25)
  const earlyBrake = Math.random() < 0.32
  const lead = earlyBrake ? pick(86, 96) : pick(67, 82)
  const next = maneuver()
  // Give the first slower vehicle a usable passing window after the ramp.
  // Every later window depends on changing gaps in the actual moving lanes.
  const catchAt = ramp / 2 + (lead - next.approach) / (cruise - pace)
  const left = (fast - cruise) * catchAt + (cruise * ramp) / 2 - pick(20, 34)
  const lanes = [
    lane(width, 4, fast, left, 8),
    lane(9, 9, -24, -63, 12.6),
    lane(12.66, 7, -21, -15, 16),
    lane(0, 4, pace, -lead, 13),
  ]
  const drive = {
    paused: false,
    mph: 0,
    speed: 0,
    elapsed: 0,
    distance: 0,
    lanes,
    spots: lanes.flat(),
    pace,
    fast,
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
    pass: null,
    slowdown: null,
  }
  placeTraffic(drive)
  return drive
}

// Exact integral of a smooth start. Slower cars in Pearl's lane ease away
// from rest too, then keep their own speed as Pearl passes or brakes.
function travelTime(seconds) {
  const t = Math.min(1, seconds / ramp)
  return ramp * t ** 3 * (1 - 0.5 * t) + Math.max(0, seconds - ramp)
}

function placeTraffic(d, stoppingStep = 0) {
  let ahead = Infinity,
    behind = Infinity
  for (const spot of d.spots) {
    const clock = spot.z === 0 ? travelTime(d.elapsed) : d.elapsed
    const ripple = spot.speed < 0 ? 2 * Math.sin(clock * 0.27 + spot.wave) : 0
    spot.travel = spot.speed * clock - ripple
    const raw = spot.origin + d.distance - spot.travel
    spot.wrap = Math.floor((raw + circuit / 2) / circuit)
    let x = raw - spot.wrap * circuit
    // During the fade a following car may catch Pearl in either lane.
    // Let it brake into a gap instead of driving through her.
    if (stoppingStep && Math.abs(spot.z - d.offset) < 2.25 && spot.x > 0 && spot.x < 100) {
      const limit = 10 + (spot.x - 10) * Math.exp(-2 * stoppingStep)
      if (x < limit) {
        spot.travel -= limit - x
        x = limit
      }
    }
    spot.x = x
    if (spot.z === 0) {
      if (spot.x < 0 && -spot.x < ahead) {
        ahead = -spot.x
        d.leader = spot
      } else if (spot.x >= 0) behind = Math.min(behind, spot.x)
    }
  }
  d.ahead = ahead
  d.behind = behind
}

function gapIsClear(d, shiftTime, clearance) {
  // Reserve the entire maneuver, including the distance lost accelerating
  // after following a slower vehicle. Faster left traffic can only close
  // from behind. Check each car against its projected closest approach.
  const delta = cruise - d.speed
  const lost = delta ** 2 / (2 * accelerate) + delta * (transferTime * d.transfer + 0.2)
  const duration = (d.ahead + clearance + lost) / (cruise - d.pace) + shiftTime + 0.35
  const rear = 17 + lost + duration * (d.fast - cruise)
  return d.lanes[0].every(({ x }) => x <= -17 || x >= rear)
}

function plan(d) {
  if (d.pass) return cruise
  if (d.slowdown) {
    const stop = d.slowdown
    if (d.elapsed < stop.release) return stop.target
    if (d.speed >= cruise) d.slowdown = null
    return cruise
  }
  if (d.ahead <= d.next.approach) {
    const { clearance, warning, duration } = d.next
    if (d.brake > 0 && d.speed > d.pace) return d.pace
    if (!gapIsClear(d, warning + duration, clearance)) return d.pace
    d.pass = {
      target: d.leader,
      started: d.elapsed,
      warning,
      duration,
      clearance,
      returning: false,
    }
  } else if (d.elapsed >= d.brakeAt && d.ahead > 53 && d.behind > 26) {
    // Short, independent speed checks only in clear stretches of the home lane.
    const target = pick(33, 41) * 0.44704
    const force = pick(3.55, 4.8)
    d.slowdown = {
      target,
      force,
      // Allow for lifting, crossing to the brake and easing into pressure.
      release: d.elapsed + transferTime + 0.32 + (cruise - target) / force + pick(0.45, 1.15),
    }
    d.brakeAt = d.elapsed + pick(18, 40)
    return target
  }
  return cruise
}

function steer(d) {
  const pass = d.pass
  if (!pass) return
  if (!pass.returning && pass.target.x >= pass.clearance) {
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
    d.next = maneuver()
    d.brakeAt = Math.max(d.brakeAt, d.elapsed + pick(2.2, 5.5))
  }
}

// One right foot controls both pedals. Coast during the transfer, then
// limit the rate of pressure buildup and ease off as we approach the goal.
function pedals(d, goal, dt, frameSpeed) {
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
      d.slowdown?.force ?? 2.3,
      d.brake * brakeScale + 24 * dt,
      Math.sqrt(48 * (d.speed - goal)),
    )
    d.brake = pressure / brakeScale
    return -pressure
  }
  const base = holding(d.speed)
  const rate = Math.min(
    accelerate,
    Math.max(0, d.throttle - base) * throttleScale + 12 * dt,
    Math.sqrt(24 * (goal - d.speed)),
  )
  d.throttle = Math.min(base + rate / throttleScale, d.throttle + 2.5 * dt)
  return rate
}

function step(d, dt, frameSpeed) {
  const previous = d.speed
  if (d.elapsed < ramp) {
    d.elapsed += dt
    const t = Math.min(1, d.elapsed / ramp)
    d.speed = Math.min(cruise, cruise * t * t * (3 - 2 * t))
    d.throttle = holding(d.speed) + (6 * cruise * t * (1 - t)) / (ramp * throttleScale)
    d.distance = cruise * travelTime(d.elapsed)
  } else {
    const goal = plan(d)
    const rate = pedals(d, goal, dt, frameSpeed)
    const changing = rate ? Math.min(dt, Math.abs((goal - previous) / rate)) : dt
    d.speed = previous + rate * changing
    if (rate && Math.abs(goal - d.speed) < 1e-6) d.speed = goal
    d.distance += d.speed * dt + ((previous - d.speed) * changing) / 2
    d.elapsed += dt
  }
  placeTraffic(d)
  steer(d)
}

export function advance(drive, dt) {
  if (drive.paused || dt <= 0) return
  // Check gaps between rendered frames on slower devices.
  const previous = drive.speed
  const steps = Math.ceil(dt * 20)
  for (let i = 0; i < steps; i++) step(drive, dt / steps, previous)
  drive.mph = drive.speed / 0.44704
  drive.load = (drive.speed - previous) / dt
  drive.braking = drive.speed < previous
  // Let the nose settle back as the brakes release.
  drive.pitch += (-0.0036 * drive.load - drive.pitch) * (1 - Math.exp(-dt * 8))
}

// The Park animation owns the clock. Keep the current lane and road phase,
// even if Park interrupts a lane change, speed check or initial acceleration.
export function coastToStop(d, dt, progress, startingSpeed) {
  if (d.paused || dt <= 0) return
  const t = Math.max(0, Math.min(1, progress))
  const previous = d.speed
  d.pass = d.slowdown = null
  d.signal = d.blink = 0
  d.yaw = t === 1 ? 0 : d.yaw * Math.exp(-6 * dt)
  d.speed = startingSpeed * (1 - t) ** 2 * (1 + 2 * t)
  d.mph = d.speed / 0.44704
  d.distance += (previous + d.speed) * 0.5 * dt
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
  placeTraffic(d, dt)
}

export const presets = {
  chase: [Math.PI - 0.2, 0.178],
  front: [-0.428, 0.154],
  cabin: [0, -0.272],
  driver: [2.63, -0.153],
  pedals: [-0.805, -0.385],
}
