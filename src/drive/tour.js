import {
  approachLength,
  bridgeAt,
  downtownAt,
  harborStart,
  highwayLimitMph,
  hudsonLength,
  laneWidth,
  routeLength,
} from './route.js'
import { ease } from '../rack.js'

// The avenue runs parallel to the expressway. Stations are measured along
// the highway, so all the scenery can use the same rolling coordinate frame.
export const cityAt = 436
export const tunnelAt = cityAt + 450
export const jerseyAt = tunnelAt + 420
export const suburbsAt = cityAt + 400 + hudsonLength
export const onRampAt = suburbsAt + 400
export const avenueZ = -90
export const exitAt = 166
export const mergeAt = cityAt + onRampAt - exitAt
const laneStart = 100
const end = cityAt + onRampAt - laneStart

// Wrap while both ends are well outside the camera's visible range.
export const tourStation = (distance) => ((distance + 800) % routeLength) - 800 - approachLength
const nearEnd = (s) => Math.min(s, cityAt + onRampAt - s)
function glide(s, a, b) {
  const t = Math.min(1, Math.max(0, (s - a) / (b - a)))
  return t ** 3 * (10 + t * (-15 + 6 * t))
}

// The asphalt, the steering wheel and both camera rigs follow this one path.
export function tourZ(station) {
  const s = nearEnd(station)
  return (
    -laneWidth * (glide(s, laneStart, exitAt) + glide(s, exitAt, exitAt + 70)) +
    (avenueZ + 2 * laneWidth) * glide(s, exitAt + 70, cityAt)
  )
}

export function heading(s) {
  return Math.atan(tourZ(s + 0.5) - tourZ(s - 0.5))
}

export function tourSpeed(s, run) {
  const road = s + approachLength
  if (road < harborStart - 90) {
    if (run && road >= run.start && road < run.end) return run.mph
    return highwayLimitMph
  }
  if (road < bridgeAt - 385) return 49
  if (road < downtownAt - 280) return 42
  if (s < 188) return 50
  if (s < 345) return 34
  if (s < tunnelAt - 46) return 25
  if (s < jerseyAt) {
    // Short waves of brake lights propagate down the tunnel.
    if (s < tunnelAt + 74) return 18
    if (s < tunnelAt + 157) return 13
    if (s < tunnelAt + 258) return 23
    if (s < tunnelAt + 331) return 15
    return 21
  }
  if (s < suburbsAt - 10) return 29
  if (s < onRampAt + 70) return 33
  return highwayLimitMph
}

export function tunnelCover(s) {
  return ease(s, tunnelAt - 5, tunnelAt + 11) * (1 - ease(s, jerseyAt - 12, jerseyAt + 4))
}

export function tourLabel(s) {
  const road = s + approachLength
  if (road < harborStart - 90) return 'I-80 W'
  if (road < bridgeAt - 445) return 'Statue of Liberty'
  if (road < downtownAt - 315) return 'Brooklyn Bridge'
  if (s < 68) return 'One World Trade Center'
  if (s < cityAt) return 'NYC exit'
  if (s < tunnelAt - 48) return 'Midtown'
  if (s < jerseyAt) return 'Holland Tunnel'
  if (s < suburbsAt) return 'Jersey City'
  if (s < onRampAt) return 'Suburbs'
  if (s < mergeAt) return 'I-80 ramp'
  return 'Merging'
}

export function followTour(d, s, stopping = false) {
  const angle = heading(s)
  d.offset = tourZ(s)
  // Ease back into the garage heading only as the road disappears.
  d.yaw = angle * (stopping ? ease(d.speed, 0, 4) : 1)
  d.curvature = (heading(s + 0.5) - heading(s - 0.5)) * Math.cos(angle)
  d.routeLabel = tourLabel(s)
  if (stopping) return
  const signal = s >= 68 && s < 246 ? -1 : s > mergeAt - 94 && s < end ? 1 : 0
  d.signal = signal
  d.blink = d.elapsed % 0.72 < 0.37 ? signal : 0
}

// Keep a gap for Pearl in both westbound lanes at the split and the merge.
// While she is away each lane moves one whole extra traffic circuit. That
// restores the reserved gaps without teleporting any vehicle at re-entry.
export function moveTour(d, s, clock) {
  followTour(d, s)
  const cycle = ease(s, 320, onRampAt + 104)
  d.localPhase = d.tour.local + (640 - 540) * cycle
  const traffic = (d.distance + d.tour.phase + 540 * cycle) / d.pace
  if (s >= end) {
    d.clockBias = traffic - clock
    d.tour = null
    d.routeLabel = null
    d.brakeAt = d.elapsed + 12
  }
  return traffic
}

export function enterTour(d) {
  if (d.tour || d.pass || d.merge || Math.min(d.ahead, d.behind) < 25) return
  if (d.lanes[5].some((v) => Math.abs(v.x) < 30)) return
  d.slowdown = null
  d.tour = { phase: d.trafficClock * d.pace - d.trafficDistance, local: d.localPhase }
}
