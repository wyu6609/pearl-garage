import { Vector3, MathUtils } from 'three'
import { steps, exitSteps } from '../ride.js'
import { ease } from '../rack.js'

const { sin, cos, PI } = Math
const { lerp, clamp } = MathUtils
// Hip centre and heading, in car coordinates. Positive Z is the driver's
// side, and the passenger walks toward -X after closing her door.
const arrival = [
  [-0.95, 3.47, 4.48, -1.39],
  [0, 3.21, 3.18, -1.39],
  [1.12, 2.92, 1.61, -1.42],
  [1.92, 2.7, 0.508, -1.33],
  [2.31, 2.55, 0.114, -0.64],
  [2.7, 2.485, 0, 0],
  [3.62, 2.485, 0, 0],
  [4.04, 2.55, -0.225, -1.13],
  [4.54, 2.56, -0.894, -1.27],
  [4.93, 2.34, -1.344, -0.54],
  [5.32, 1.88, -1.435, -0.035],
  [6.13, 0.817, -1.425, 0.01],
  [6.59, 0.455, -1.405, -1.04],
  [7.47, 0.455, -1.405, -1.04],
  [7.94, 0.289, -1.28, 0.5],
  [8.32, 0.323, -1.44, 0.35],
  [8.77, 0.125, -1.28, 0.54],
  [9.18, -0.045, -1.07, 0.47],
  [9.64, -0.156, -0.53, 0.125],
  [9.88, -0.18, -0.394, 0],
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
  [4.63, 0.299, -1.5, 0.019],
  [5.02, -0.115, -1.54, -0.12],
]
// Choose the route once at the door. For a side view she walks past the hood.
// Viewed end-on she arcs away from the car so she exits across the screen.
const forward = [
  ...departure,
  [5.97, -1.443, -1.742, -0.16],
  [6.8, -2.635, -1.871, 0],
  [7.57, -3.762, -1.753, 0.224],
  [12.85, -11.427, 0.32, 0.274],
  [22, -24.646, 4.037, 0.274],
]
// From behind the driver, bend beyond the hood to avoid receding along
// the line of sight and emerging behind the rack.
const around = [
  ...departure,
  [5.97, -1.443, -1.742, -0.16],
  [6.8, -2.635, -1.871, 0],
  [7.57, -3.703, -1.596, 0.495],
  [12.85, -10.07, 3.72, 0.725],
  [22, -20.34, 12.82, 0.725],
]
const across = [
  ...departure,
  [5.68, -0.934, -1.871, -0.74],
  [6.43, -1.368, -2.842, -1.51],
  [7.24, -1.372, -4.039, -1.571],
  [12.85, -1.372, -12.454, -1.571],
  [22, -1.372, -26.179, -1.571],
]

const routes = { forward, around, across }

export function position(t, leaving, route = 'forward') {
  const path = leaving ? routes[route] : arrival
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
  [7.86, [0.202, -1.158, 0.43]],
  [8.39, [0.147, -1.451, 0.19]],
  [8.87, [0.033, -1.144, 0.42]],
  [2.41, [-0.106, -1.21, -0.82]],
  [2.96, [0.055, -1.15, -0.19]],
  [3.39, [0.207, -1.556, 0.21]],
  [3.89, [0.362, -1.378, 0.45]],
  [4.54, [0.218, -1.566, 0.02]],
])
function print(at, side, leaving, route) {
  const plant =
    !leaving && (at === 2.27 || at === 2.64)
      ? 2.7
      : !leaving && (at === 6.19 || at === 6.61)
        ? 6.59
        : at + 0.213
  let [x, z, yaw] = position(plant, leaving, route)
  const spread = side * (plant === 2.7 ? 0.122 : plant === 6.59 ? 0.076 : 0.049)
  x += spread * sin(yaw)
  z += spread * cos(yaw)
  if (pivots.has(at)) [x, z, yaw] = pivots.get(at)
  return { at, foot: new Vector3(x, 0.071, z), yaw }
}
function track(side, leaving, route) {
  // First contact on exit is the outside (right) shoe.
  const beats = leaving ? exitSteps : [-0.86, -0.41, ...steps]
  return beats
    .filter((_, i) => i % 2 === (side === (leaving ? -1 : 1) ? 0 : 1))
    .map((t) => print(t, side, leaving, route))
}
const approach = [track(1, false), track(-1, false)]
const departures = Object.fromEntries(
  Object.keys(routes).map((route) => [route, [track(1, true, route), track(-1, true, route)]]),
)

export function footfall(index, t, leaving, foot, route = 'forward') {
  const track = (leaving ? departures[route] : approach)[index]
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
