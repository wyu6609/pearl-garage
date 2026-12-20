import { Vector3, MathUtils } from 'three'
import { steps, exitSteps, awayAt } from '../ride.js'
import { ease } from '../rack.js'

const { sin, cos, PI } = Math
const { lerp, clamp } = MathUtils
// Hip centre and heading, in car coordinates. Positive Z is the driver's
// side, and the passenger walks toward -X after closing her door.
// Approach the open rear doorway from behind its trailing edge, then
// walk forward alongside the passenger doors as the rear one latches.
const arrival = [
  [-4.9, -4.175, -4.55, 2.59],
  [-2.1, -0.12, -2.35, 2.72],
  [-1.31, 0.986, -2.043, 3.1],
  [-0.83, 1.539, -2.021, 2.52],
  [-0.41, 1.778, -1.897, 1.69],
  [0, 1.653, -1.689, 0.84],
  [0.49, 1.221, -1.294, 0.83],
  [0.92, 0.994, -1.092, 1.01],
  [1.46, 0.946, -1.047, 1.07],
  [1.71, 0.948, -1.052, 1.05],
  [2.05, 1.069, -1.222, 0.32],
  [2.37, 1.12, -1.65, 0.15],
  [2.7, 0.656, -1.406, 0.24],
  [3.01, 0.289, -1.28, 0.5],
  [3.39, 0.323, -1.44, 0.35],
  [3.84, 0.125, -1.28, 0.54],
  [4.25, -0.045, -1.07, 0.47],
  [4.71, -0.156, -0.53, 0.125],
  [4.95, -0.18, -0.394, 0],
]
const departure = [
  [0, -0.18, -0.394, 0],
  [1.36, -0.18, -0.394, 0],
  [1.83, -0.168, -0.482, -0.37],
  [2.27, -0.128, -0.78, -0.87],
  [2.62, -0.045, -1.082, -0.79],
  [2.99, 0.105, -1.31, -0.19],
  [3.42, 0.135, -1.444, 0.04],
  [3.71, 0.168, -1.46, 0.095],
  [4.02, 0.328, -1.482, 0.44],
  [4.34, 0.411, -1.48, 0.55],
  // Turn toward the back seat. Step behind the path of the door
  // as it opens, then plant both feet before leaning through it.
  [4.65, 0.612, -1.439, 1.54],
  [5.06, 1.021, -1.351, 1.86],
  [5.32, 1.243, -1.396, 1.19],
  [5.61, 1.36, -1.473, 0.51],
  [5.84, 1.249, -1.455, 0.196],
  [6.12, 1.069, -1.222, 0.55],
  [6.56, 0.948, -1.052, 1.05],
  [6.89, 0.946, -1.047, 1.07],
  [7.59, 0.994, -1.092, 1.01],
  [8.15, 1.221, -1.39, 0.83],
  // Back out with both shells, nudge the door shut and head past
  // the nose. Keep to the passenger side, clear of the moving rack.
  [8.44, 1.256, -1.656, 0.49],
  [8.71, 1.124, -1.908, 0.147],
  [9.08, 0.984, -1.905, 0.325],
  [9.38, 0.72, -1.88, -0.14],
  [10.62, -0.922, -2.48, -0.435],
  [11.68, -2.396, -3.17, -0.45],
  [16, -8.109, -6.084, -0.48],
  [25.5, -20.62, -12.6, -0.48],
]

export function position(t, leaving) {
  const path = leaving ? departure : arrival
  if (t >= path.at(-1)[0]) return path.at(-1).slice(1)
  let i = 0
  while (t > path[i + 1][0]) i++
  const start = path[i],
    end = path[i + 1],
    dt = end[0] - start[0],
    v = clamp((t - start[0]) / dt, 0, 1)
  const prev = path[i - 1] || start,
    next = path[i + 2] || end
  return [1, 2, 3].map((k) => {
    const speed = (a, b, c) =>
      (c[k] - b[k]) * (b[k] - a[k]) > 0 ? (c[k] - a[k]) / (c[0] - a[0]) : 0
    return (
      lerp(start[k], end[k], ease(v)) +
      v * (1 - v) * dt * ((1 - v) * speed(prev, start, end) - v * speed(start, end, next))
    )
  })
}

// A planted foot is fixed in world space. At each door pivot give the
// trailing foot its own mark rather than turning both feet about the hips.
const pivots = new Map([
  [0.49, [1.031, -1.16, 1.08]],
  [0.92, [0.886, -1.193, 1.07]],
  [1.96, [1.106, -1.255, 0.38]],
  [2.31, [0.98, -1.62, 0.14]],
  [2.67, [0.431, -1.312, 0.25]],
  [3.01, [0.202, -1.158, 0.43]],
  [3.48, [0.147, -1.451, 0.19]],
  [3.94, [0.033, -1.144, 0.42]],
  [2.41, [-0.106, -1.21, -0.82]],
  [2.96, [0.055, -1.15, -0.19]],
  [3.39, [0.207, -1.556, 0.21]],
  [3.89, [0.362, -1.378, 0.45]],
  [4.54, [0.571, -1.518, 1.62]],
  [4.95, [1.118, -1.278, 1.67]],
  [5.34, [1.275, -1.557, 0.71]],
  [5.74, [1.239, -1.327, 0.4]],
  [6.12, [0.918, -1.193, 1.04]],
  [6.52, [1.026, -1.16, 1.09]],
  [7.54, [0.962, -1.199, 0.93]],
  [7.98, [1.318, -1.313, 0.66]],
  [8.41, [1.19, -1.862, 0.145]],
  [8.81, [0.944, -1.804, 0.26]],
  [9.22, [0.651, -1.969, 0.066]],
])
function print(at, side, leaving) {
  let [x, z, yaw] = position(at + 0.213, leaving)
  const spread = side * 0.049
  x += spread * sin(yaw)
  z += spread * cos(yaw)
  if (pivots.has(at)) [x, z, yaw] = pivots.get(at)
  return { at, foot: new Vector3(x, 0.071, z), yaw }
}
function track(side, leaving) {
  // First contact on exit is the outside (right) shoe.
  const beats = leaving ? exitSteps : [-4.98, -4.52, ...steps]
  return beats
    .filter((_, i) => i % 2 === (side === (leaving ? -1 : 1) ? 0 : 1))
    .map((t) => print(t, side, leaving))
}
const approach = [track(1, false), track(-1, false)]
const departures = [track(1, true), track(-1, true)]

export function footfall(index, t, leaving, foot) {
  const track = (leaving ? departures : approach)[index]
  let k = 0
  while (k < track.length - 1 && t >= track[k + 1].at) k++
  const p = track[k],
    q = track[k + 1] || p
  const flight = Math.min(0.449, (q.at - p.at) * 0.49)
  const swing = p === q ? 0 : clamp((t - q.at + flight) / flight, 0, 1)
  const stride = Math.min(1, p.foot.distanceTo(q.foot) / 1.02)
  const s = ease(swing),
    yaw = lerp(p.yaw, q.yaw, s)
  const rollOff =
    ease(t, q.at - flight - (leaving && q.at === 3.39 ? 0.045 : 0.135), q.at - flight) *
    (1 - ease(swing, 0.07, 0.64))
  const rollOn = ease(swing, 0.53, 0.93)
  const land =
    (k > 0 ? Math.min(1, track[k - 1].foot.distanceTo(p.foot) / 1.02) : 0) *
    (1 - ease(t, p.at, p.at + 0.108))
  const angle = 0.52 * stride * rollOff - 0.18 * stride * rollOn - 0.18 * land
  foot.lerpVectors(p.foot, q.foot, s)
  // Rock from heel to toe around the contact patch. Feet clear the floor
  // by a few centimetres and the entire transfer fits between two steps.
  const pivot = angle > 0 ? -0.168 : 0.034
  const dx = pivot * (1 - cos(angle)) - 0.071 * sin(angle)
  foot.x += dx * cos(yaw)
  foot.z -= dx * sin(yaw)
  foot.y = 0.071 * cos(angle) - pivot * sin(angle) + 0.047 * stride * sin(PI * swing) ** 2
  return [yaw, angle]
}

// The last visible part can be a helmet or the trailing heel. Find the
// crossing of the right edge once per removal using the actual walk path.
export function walkOffTime(edge) {
  const point = new Vector3()
  function visible(t) {
    const [x, z] = position(t, true)
    if (edge.distanceToPoint(point.set(x, 0.73, z)) > -0.3) return true
    for (let i = 0; i < 2; i++) {
      footfall(i, t, true, point)
      if (edge.distanceToPoint(point) > -0.075) return true
    }
    return false
  }
  let start = 9.43,
    end = awayAt
  while (end - start > 0.002) {
    const mid = (start + end) / 2
    if (visible(mid)) start = mid
    else end = mid
  }
  return end
}
