// One clock for Pearl, the avenue queues, lights and both crosswalks.
// Distances start at the first block. Pearl is third in line at the light.
import { ease } from '../rack.js'

export const greenAt = 23
const depart = greenAt + 2.4
const stopAt = 221

export function newIntersection() {
  return { age: -1, walk: 0, active: false, color: 'green' }
}

export function updateSignal(light, s, speed, dt) {
  if (light.age < 0) {
    if (s < 165) return
    light.age = 0
    light.initial = speed
    // Coast, then integrate a smooth decrease in speed. The total
    // distance is v0 * (coast duration + half the braking duration).
    light.coast = (2 * (stopAt - s)) / speed - 8.2
  }
  light.age += dt
  const { age } = light
  light.color = age < 4 ? 'amber' : age < greenAt ? 'red' : 'green'
  light.active = age >= 10 && age < 22
  light.walk = Math.max(0, Math.min(1, (age - 10) / 12))
}

// Pressure holds the car while the two vehicles ahead pull away.
// Return the distance travelled this tick, or null for normal driving.
export function waitForTraffic(d, s, dt) {
  const light = d.intersection
  updateSignal(light, s, d.speed, dt)
  const { age, initial, coast } = light
  if (age < 0 || age >= depart) return null
  const oldSpeed = d.speed
  const t = Math.max(0, Math.min(1, (age - coast) / (8.2 - coast)))
  d.throttle *= 1 - ease(age, 0, 0.35)
  d.transfer = Math.min(1, Math.max(0, (age - coast + 0.24) / 0.24))
  d.foot = ease(d.transfer)
  d.speed = initial * (1 - ease(t))
  const pressure = (6 * initial * t * (1 - t)) / ((8.2 - coast) * 5.5)
  d.brake = Math.max(pressure, 0.2 * ease(t, 0.7, 1)) * (1 - ease(age, depart - 0.25, depart))
  return (oldSpeed + d.speed) * 0.5 * dt
}

// Hold the car just short of the crosswalk. The turn lane runs diagonally,
// so integrate its arc length, not only the projection along the highway.
export function waitForTurn(d, corner, u, dt) {
  if (!corner) {
    d.turnLight = null
    return null
  }
  if (d.turnLight?.at !== corner.at) d.turnLight = { at: corner.at, held: 0, green: false }
  const light = d.turnLight
  const remaining = corner.at - 15 - u
  if (remaining > 18) return null
  if (light.initial === undefined) {
    light.initial = d.speed
    light.age = 0
    light.duration = (2 * remaining * Math.SQRT2) / d.speed - 0.9
  }
  light.age += dt
  const { age, duration, initial } = light
  light.held = Math.max(0, age - duration - 0.45)
  light.green = light.held >= corner.wait
  if (light.held >= corner.wait + 0.42) return null
  const t = Math.min(1, Math.max(0, (age - 0.45) / duration))
  const old = d.speed
  d.throttle *= 1 - ease(age, 0, 0.2)
  d.transfer = Math.min(1, Math.max(0, (age - 0.21) / 0.24))
  d.foot = ease(d.transfer)
  d.speed = initial * (1 - ease(t))
  d.brake = Math.max(0.2 * ease(t, 0.7, 1), (6 * initial * t * (1 - t)) / (duration * 5.5))
  return (old + d.speed) * 0.5 * dt
}
