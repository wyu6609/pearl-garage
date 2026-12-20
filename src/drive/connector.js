import { exitEnd, entryStart, rampZ } from './route.js'

// Arc length along each ramp past the last point shared with the highway.
// Sample the same path for the road, railings, cars and their steering.
const angle = Math.atan(0.5)
const turn = Math.PI / 2 - angle
const deck = 7.4
const radius = 25
const straight = (-exitEnd + 2.25 + radius * (1 + Math.sin(angle))) / Math.cos(angle)
const arc = (Math.PI + turn) * radius

export function continuation(junction, direction, meters) {
  const s0 = direction > 0 ? exitEnd : entryStart
  const z0 = rampZ(s0)
  if (junction.loop && direction > 0) {
    // Curl around the far abutment and climb onto the cross street. Stay
    // at grade on the first crossing to keep trucks clear of the deck.
    const lead = Math.min(straight, meters)
    const a = angle + Math.min(arc, Math.max(0, meters - lead)) / radius
    const t = Math.min(1, Math.max(0, (meters - straight + 20) / (arc + 20)))
    return {
      s: s0 + lead * Math.cos(angle) + radius * (Math.sin(a) - Math.sin(angle)),
      z:
        z0 -
        lead * Math.sin(angle) +
        radius * (Math.cos(a) - Math.cos(angle)) +
        Math.max(0, meters - straight - arc),
      y: deck * t * t * (3 - 2 * t),
    }
  }
  const r = junction.loop ? 16 : 39
  const a = Math.min(junction.loop ? Math.PI - 0.09 : Math.PI / 2, angle + meters / r)
  // After clearing the outside of the loop, curve the frontage road away
  // into the fog so a merging car never appears in the middle of a mirror.
  const bend = junction.loop ? Math.max(0, meters - 110) : 0
  const theta = Math.min(bend / 68, 1.14)
  const tail = Math.max(0, meters - bend - (a - angle) * r)
  const rest = Math.max(0, bend - theta * 68)
  const ds = 68 * (Math.sin(a) - Math.sin(a - theta)) + rest * Math.cos(a - theta)
  const dz = 68 * (Math.cos(a) - Math.cos(a - theta)) - rest * Math.sin(a - theta)
  return {
    s: s0 + direction * (r * (Math.sin(a) - Math.sin(angle)) + tail * Math.cos(a) + ds),
    z: z0 + r * (Math.cos(a) - Math.cos(angle)) - tail * Math.sin(a) + dz,
    y: 0,
  }
}

export const deckHeight = deck
export const loopEnd = straight + arc
