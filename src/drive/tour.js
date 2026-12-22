import {
  approachLength,
  bridgeAt,
  downtownAt,
  harborStart,
  highwayLimitMph,
  narrowsAt,
  narrowsEnd,
  coneyAt,
  parkwayAt,
  cityAt,
  centralAt,
  tunnelAt,
  jerseyAt,
  walkAt,
  turnAt,
  suburbsAt,
  onRampAt,
  exitAt,
  mergeAt,
  laneWidth,
  routeLength,
} from './route.js'
import { ease } from '../rack.js'

// The avenue runs parallel to the expressway. Stations are measured along
// the highway, so all the scenery can use the same rolling coordinate frame.
export {
  cityAt,
  centralAt,
  tunnelAt,
  jerseyAt,
  walkAt,
  turnAt,
  suburbsAt,
  onRampAt,
  exitAt,
  mergeAt,
}
export const avenueZ = -90
export const turns = [
  { at: 420, z: -180, direction: 1, wait: 5.4, name: 'Left turn' },
  { at: 580, z: -20, direction: -1, wait: 4.2, name: 'Right turn' },
]
const laneStart = 100
const end = cityAt + onRampAt - laneStart

// Wrap while both ends are well outside the camera's visible range.
export const tourStation = (distance) => ((distance + 800) % routeLength) - 800 - approachLength
const nearEnd = (s) => Math.min(s, cityAt + onRampAt - s)
function glide(s, a, b) {
  const t = Math.min(1, Math.max(0, (s - a) / (b - a)))
  return t ** 3 * (10 + t * (-15 + 6 * t))
}

// Integrate a smooth slope change so the two 90 degree bends join
// their straight approaches with continuous position, heading and curvature.
function bend(q, center, half) {
  if (q <= center - half) return 0
  if (q >= center + half) return q - center
  const t = (q - center + half) / (2 * half)
  return 2 * half * t ** 3 * (1 - t / 2)
}
function localStreet(u) {
  const q = Math.min(u, 1000 - u)
  const side = u < 500 ? 1 : -1
  return -100 * glide(q, 90, 300) + side * (2 * bend(q, 420, 15) - bend(q, 340, 40))
}

// The asphalt, the steering wheel and both camera rigs follow this one path.
export function tourZ(station) {
  if (station >= turnAt && station <= suburbsAt) return avenueZ + localStreet(station - turnAt)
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
  if (road < coneyAt - 114) return 49
  if (road < parkwayAt) return 25
  if (road < parkwayAt + 1030) return 37
  if (road < parkwayAt + 1600) return 29
  if (road < bridgeAt - 385) return 35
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
  if (s < walkAt) return 29
  if (s < turnAt + 70) return 24
  const u = s - turnAt
  if (u < 325) return 21
  if (u < 630) return turns.some((t) => u >= t.at - 20 && u < t.at + 20) ? 10 : 18
  if (s < suburbsAt - 10) return 24
  if (s < onRampAt + 55) return 33
  if (s < onRampAt + 160) return 50
  return highwayLimitMph
}

export function tunnelCover(s) {
  return ease(s, tunnelAt - 5, tunnelAt + 11) * (1 - ease(s, jerseyAt - 12, jerseyAt + 4))
}

export function tourLabel(s) {
  const road = s + approachLength
  if (road < harborStart - 90) return 'I-80 W'
  if (road < narrowsAt - 40) return 'Statue of Liberty'
  if (road < narrowsEnd) return 'Verrazzano Bridge'
  if (road < coneyAt) return 'Belt Parkway'
  if (road < parkwayAt) return 'Coney Island'
  if (road < parkwayAt + 1050) return 'Ocean Parkway'
  if (road < parkwayAt + 1630) return 'Prospect Park'
  if (road < bridgeAt - 365) return 'Brooklyn Heights'
  if (road < downtownAt - 315) return 'Brooklyn Bridge'
  if (s < 68) return 'One World Trade Center'
  if (s < cityAt) return 'NYC exit'
  if (s < centralAt) return 'Midtown'
  if (s < centralAt + 970) return 'Central Park South'
  if (s < tunnelAt - 48) return 'Columbus Circle'
  if (s < jerseyAt) return 'Holland Tunnel'
  if (s < walkAt) return 'Jersey City'
  if (s < walkAt + 460) return 'Exchange Place'
  if (s < walkAt + 680) return 'Hudson waterfront'
  if (s < turnAt) return 'Liberty State Park'
  if (s < suburbsAt) return turnAtStation(s)?.name ?? 'Jersey City'
  if (s < onRampAt) return 'Suburbs'
  if (s < mergeAt) return 'I-80 ramp'
  return 'Merging'
}

export function turnAtStation(s) {
  return turns.find(({ at }) => s >= turnAt + at - 78 && s < turnAt + at + 23)
}

export function followTour(d, s, stopping = false) {
  const angle = heading(s)
  d.offset = tourZ(s)
  // Ease back into the garage heading only as the road disappears.
  d.yaw = angle * (stopping ? ease(d.speed, 0, 4) : 1)
  d.curvature = (heading(s + 0.5) - heading(s - 0.5)) * Math.cos(angle)
  d.routeLabel = tourLabel(s)
  if (stopping) return
  const corner = turnAtStation(s)
  const signal = corner
    ? corner.direction
    : s >= 68 && s < 246
      ? -1
      : s > mergeAt - 114 && s < end
        ? 1
        : 0
  if (corner)
    d.routeLabel =
      corner.name + (d.turnLight?.at === corner.at && d.turnLight.green ? ' · Green' : ' · Red')
  d.signal = signal
  d.blink = d.elapsed % 0.72 < 0.37 ? signal : 0
}

// Keep a gap for Pearl in both westbound lanes at the split and the merge.
// While she is away each lane moves one whole extra traffic circuit. That
// restores the reserved gaps without teleporting any vehicle at re-entry.
export function moveTour(d, s, clock) {
  // Sport starts with independent lane speeds. Rejoin the guided route
  // between passes, preserving the current gap in the middle lane.
  if (d.tour.passing) {
    if (d.distance < narrowsEnd - 200 || d.pass || Math.min(d.ahead, d.behind) < 20) {
      d.routeLabel = tourLabel(s)
      return clock
    }
    d.tour.passing = false
    d.tour.phase = clock * d.pace - d.distance
  }
  followTour(d, s)
  const cycle = ease(s, 320, onRampAt + 104)
  d.localPhase = d.tour.local + (640 - 540) * cycle
  // Return the scheduled exit cars to their original slots gradually.
  if (d.sport && d.distance < routeLength)
    d.localPhase -= d.tour.phase * ease(d.distance, coneyAt, bridgeAt)
  const traffic = (d.distance + d.tour.phase + 540 * cycle) / d.pace
  if (s >= end) {
    d.clockBias = traffic - clock
    d.lastCityLap = Math.floor(d.distance / routeLength)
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
