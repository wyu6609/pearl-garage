import { greenAt } from './intersection.js'
import { laneWidth } from './route.js'
import { avenueZ } from './tour.js'

const rightAngle = Math.PI / 2

// Use arc length through the corners. The inner and outer tracks turn
// side by side, leaving the entire middle lane clear for Pearl.
function avenue(lane, start, end, radius, city, suburb, corner, count) {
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
  const through = Boolean(suburb)
  const approach = through && dir < 0 ? suburb : city
  const departure = through && dir > 0 ? suburb : city
  to(54, approach)
  if (through) {
    const border = Math.abs(400 - first)
    to(border - 30, approach)
    to(border + 30, departure)
  }
  to(length - 50, departure)
  to(length, corner)
  to(length + reach, corner)
  const stop = dir * ((dir > 0 ? 233 : 267) - first)
  // Invert the distance integral once per queue position. The back of
  // the line can reach the slower, curved approach on the short route.
  const stops = Array.from({ length: count }, (_, rank) => {
    const q = stop - rank * 7.45
    const stage = stages.findLast((part) => part.from <= q) ?? stages[0]
    const distance = q - stage.from
    const v = Math.sqrt(stage.speed ** 2 + 2 * stage.acceleration * distance)
    return stage.since + (2 * distance) / (v + stage.speed)
  })
  return { dir, side, z, first, radius, length, arc, duration, stages, count, stops }
}

// The short outer stream is a cross-town taxi route. The remaining
// tracks open up into wider gaps as they accelerate past the last block.
const routes = [
  avenue(-1, 52.3, 697.7, 5.1, 9.6, 13.8, 4.6, 28),
  avenue(1, 46.7, 703.3, 10.7, 12.8, 16.1, 6.5, 22),
  avenue(2, 699.9, 50.1, 7.3, 11.6, 15.2, 5.3, 24),
  avenue(3, 347, 53, 4.4, 9.4, 0, 4.1, 16),
]

export function createAvenueTraffic() {
  return routes.map(({ count, duration }, lane) => {
    const stagger = Math.random()
    return Array.from({ length: count }, (_, i) => {
      const cab = i % (lane === 3 ? 2 : 6) === 0
      const kind = cab || lane === 3 ? 'car' : i % 7 === 1 ? 'van' : i % 9 === 4 ? 'pickup' : 'car'
      return {
        kind,
        style: cab ? 12 : Math.floor(Math.random() * 12),
        phase: ((i + stagger + 0.15 * (Math.random() - 0.5)) * duration) / count,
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
    car.releaseTime = greenAt + 1.4 * rank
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
    const lane = lanes[i]
    if (s < -180 || s > 900) {
      for (const car of lane) {
        car.hidden = true
        car.epoch = null
      }
      continue
    }
    if (signal?.age >= 0 && lane[0].epoch == null) queue(lane, routes[i], elapsed - signal.age)
    for (const car of lane) {
      let clock = elapsed + car.phase
      let brake = 0
      if (car.epoch != null && car.stopTime < car.releaseTime + 2) {
        const age = elapsed - car.epoch
        const approach = age - car.stopTime
        const leave = age - car.releaseTime - 2
        clock -= ramp(approach) - ramp(leave)
        brake = pressure(approach) - pressure(leave)
      }
      const time = clock - duration * Math.floor(clock / duration)
      let j = 0
      while (time > stages[j].until) j++
      const stage = stages[j]
      const dt = time - stage.since
      const speed = stage.speed + dt * stage.acceleration
      const q = stage.from + (dt * (speed + stage.speed)) / 2
      const entering = q < 0
      const straight = Math.max(0, Math.min(length, q))
      const bend = Math.abs(q - straight)
      const angle = Math.min(rightAngle, bend / radius)
      const sign = entering ? -1 : 1
      const station = first + dir * (straight + sign * radius * Math.sin(angle))
      car.x = s - station
      car.z = avenueZ + z + side * (radius * (1 - Math.cos(angle)) + Math.max(0, bend - arc))
      car.yaw = dir * side * sign * angle
      // The renderer also uses the sign of speed for opposing headlights.
      car.speed = dir * Math.max(1e-8, speed * (1 - brake))
      car.travel = dir * q
      car.braking =
        (brake > 0.01 && elapsed - car.epoch <= car.releaseTime) || stage.acceleration < -0.6
      car.signal =
        (entering && bend < arc + 13) || (q > length - 26 && bend <= arc) ? side * dir : 0
      car.blink = car.signal && time % 0.72 < 0.36 ? car.signal : 0
      car.hidden = Math.abs(car.x) > 177
    }
  }
}
