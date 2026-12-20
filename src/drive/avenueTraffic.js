import { greenAt } from './intersection.js'
import { laneWidth } from './route.js'
import { avenueZ, cityAt, jerseyAt, turnAt, tunnelAt } from './tour.js'

const rightAngle = Math.PI / 2
const tunnel = tunnelAt - cityAt
const jersey = jerseyAt - cityAt
const lastBlocks = turnAt - cityAt - 250
const view = 160
const spacing = 7.45
const reaction = 1.4
const shifts = 5

// Use arc length through the corners. The inner and outer tracks turn
// side by side, leaving the entire middle lane clear for Pearl.
function avenue(lane, start, end, radius, city, suburb, corner) {
  const dir = Math.sign(end - start)
  const side = Math.sign(lane)
  const z = laneWidth * lane
  const first = start + dir * radius
  const length = Math.abs(end - start) - 2 * radius
  const arc = radius * rightAngle
  const reach = arc + 55 - Math.abs(z) - radius
  const stages = []
  let duration = 0,
    from = -reach,
    speed = corner

  // All cars in one lane follow the same speed profile, separated in
  // time. This lets them brake into turns without a pile-up at the curb.
  function to(station, goal) {
    const time = (2 * (station - from)) / (speed + goal)
    stages.push({
      from,
      speed,
      acceleration: (goal - speed) / time,
      until: duration + time,
      since: duration,
    })
    duration += time
    from = station
    speed = goal
  }
  to(0, corner)
  to(54, dir < 0 ? suburb : city * 0.86)
  // Stagger the slow patches across lanes. Every driver in a lane reaches
  // each patch at the same speed, so brake lights ripple back up the line.
  const profile = [
    [364, city * 0.86],
    [505, city],
    [tunnel - 62, city],
  ]
  for (let i = 0; i <= 8; i++) {
    const slow = (i + Math.max(0, lane)) % 2 === 0
    const speed = slow ? 4.5 + lane * 0.12 : 8.4 + lane * 0.18
    profile.push([tunnel + ((jersey - tunnel) * i) / 8, speed])
  }
  const local = city * 0.45 + 6.7
  profile.push(
    [jersey + 65, local],
    [jersey + 146, 8.4],
    [jersey + 224, local],
    [lastBlocks - 30, local],
    [lastBlocks + 30, suburb],
  )
  if (dir < 0) profile.reverse()
  for (const [s, speed] of profile) to(dir * (s - first), speed)
  to(length - 50, dir < 0 ? city * 0.86 : suburb)
  to(length, corner)
  to(length + reach, corner)
  const stop = dir * ((dir > 0 ? 233 : 267) - first)
  // Leave enough time to roll one queue space around the slowest corner.
  const headway = reaction + spacing / corner + 0.15
  const count = shifts * Math.floor(duration / (shifts * headway))
  // Invert the distance integral once per queue position. The back of
  // the line can reach the slower, curved approach to the avenue.
  const stops = Array.from({ length: count }, (_, rank) => {
    const q = stop - rank * spacing
    const stage = stages.findLast((part) => part.from <= q) ?? stages[0]
    const distance = q - stage.from
    const v = Math.sqrt(stage.speed ** 2 + 2 * stage.acceleration * distance)
    return stage.since + (2 * distance) / (v + stage.speed)
  })
  return { dir, side, z, first, radius, length, arc, duration, stages, count, stops }
}

// All four tracks run through the tunnel. The outer oncoming lane keeps
// the cabs that join the queue at the Midtown crosswalk.
const routes = [
  avenue(-1, 52.3, lastBlocks + 297.7, 5.1, 9.6, 13.8, 4.6),
  avenue(1, 46.7, lastBlocks + 303.3, 10.7, 12.8, 16.1, 6.5),
  avenue(2, lastBlocks + 299.9, 50.1, 7.3, 11.6, 15.2, 5.3),
  avenue(3, lastBlocks + 296.9, 53, 4.4, 9.4, 14.3, 4.1),
]

export function createAvenueTraffic() {
  return routes.map(({ count, duration }, lane) => {
    const stagger = Math.random()
    // Departures spaced a fifth of a circuit apart cannot both be in view. Share the
    // same render slot, retaining independent queue times for each trip.
    const slots = Array.from({ length: count / shifts }, (_, i) => {
      const cab = i % (lane === 3 ? 2 : 6) === 0
      const kind = cab || lane === 3 ? 'car' : i % 7 === 1 ? 'van' : i % 9 === 4 ? 'pickup' : 'car'
      return {
        kind,
        style: cab ? 12 : Math.floor(Math.random() * 12),
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        pitch: 0,
        speed: 0,
        travel: 0,
        blink: 0,
        signal: 0,
        braking: false,
        hidden: true,
      }
    })
    slots.schedule = Array.from({ length: count }, (_, i) => ({
      phase: ((i + stagger + 0.15 * (Math.random() - 0.5)) * duration) / count,
    }))
    return slots
  })
}

// Mark the first arrival outside the amber dilemma zone. Each following
// driver brakes a car-length earlier, then reacts to the car ahead on green.
// A lane retains its queue clock even after the signal leaves Pearl's view.
function queue(lane, route, start) {
  const { stops, duration } = route
  let first = 0
  for (let i = 0; i < lane.length; i++) {
    const t = stops[0] - start - lane[i].phase
    const arrival = t - duration * Math.floor((t - 2.2) / duration)
    lane[i].arrival = arrival
    if (arrival < lane[first].arrival) first = i
  }
  for (let i = 0; i < lane.length; i++) {
    const rank = (first - i + lane.length) % lane.length
    const car = lane[i]
    car.stopTime = car.arrival - stops[0] + stops[rank]
    car.releaseTime = greenAt + reaction * rank
    car.epoch = start
  }
}

// Integral of a four-second linear brake ramp. Subtracting the matching
// release ramp also lets late arrivals coast without unnecessarily stopping.
const ramp = (t) => (t < -2 ? 0 : t < 2 ? (t + 2) ** 2 / 8 : t)
const pressure = (t) => Math.min(1, Math.max(0, (t + 2) / 4))

export function moveAvenueTraffic(lanes, s, elapsed, signal) {
  for (let i = 0; i < lanes.length; i++) {
    const { dir, side, z, first, radius, length, arc, duration, stages } = routes[i]
    const slots = lanes[i]
    const lane = slots.schedule
    for (const car of slots) {
      car.hidden = true
      car.x = 550
      car.braking = false
      car.releaseTime = null
    }
    if (s < -view || s > lastBlocks + 304 + view) {
      if (lane[0].epoch != null) {
        for (const trip of lane) trip.epoch = null
      }
      continue
    }
    if (signal?.age >= 0 && lane[0].epoch == null) queue(lane, routes[i], elapsed - signal.age)
    for (let k = 0; k < lane.length; k++) {
      const trip = lane[k]
      let clock = elapsed + trip.phase
      let brake = 0
      if (trip.epoch != null && trip.stopTime < trip.releaseTime + 2) {
        const age = elapsed - trip.epoch
        const approach = age - trip.stopTime
        const leave = age - trip.releaseTime - 2
        // Gradually close the gap opened by the red light. Match the
        // wheel speed to the derivative of the remaining queue delay.
        const delay = ramp(approach) - ramp(leave)
        const catchup = 66
        const u = Math.min(1, Math.max(0, (leave - 2) / catchup))
        const held = (1 - u) ** 2 * (1 + 2 * u)
        clock -= delay * held
        brake = (pressure(approach) - pressure(leave)) * held - (delay * 6 * u * (1 - u)) / catchup
      }
      const time = clock - duration * Math.floor(clock / duration)
      let j = 0
      while (time > stages[j].until) j++
      const stage = stages[j]
      const dt = time - stage.since
      const speed = stage.speed + dt * stage.acceleration
      const q = stage.from + (dt * (speed + stage.speed)) / 2
      if (Math.abs(s - first - dir * q) > view + 55) continue
      const entering = q < 0
      const straight = Math.max(0, Math.min(length, q))
      const bend = Math.abs(q - straight)
      const angle = Math.min(rightAngle, bend / radius)
      const sign = entering ? -1 : 1
      const station = first + dir * (straight + sign * radius * Math.sin(angle))
      if (Math.abs(s - station) > view) continue
      const car = slots[k % slots.length]
      car.hidden = false
      car.releaseTime = trip.releaseTime
      car.x = s - station
      car.z = avenueZ + z + side * (radius * (1 - Math.cos(angle)) + Math.max(0, bend - arc))
      car.yaw = dir * side * sign * angle
      // The renderer also uses the sign of speed for opposing headlights.
      car.speed = dir * Math.max(1e-8, speed * (1 - brake))
      car.travel = dir * q
      car.braking =
        (brake > 0.01 && elapsed - trip.epoch <= trip.releaseTime) || stage.acceleration < -0.22
      car.signal =
        (entering && bend < arc + 13) || (q > length - 26 && bend <= arc) ? side * dir : 0
      car.blink = car.signal && time % 0.72 < 0.36 ? car.signal : 0
    }
  }
}
