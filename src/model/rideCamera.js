import { ease } from '../rack.js'
import { aboardAt, rackAt, unloadAt, awayAt } from '../ride.js'

// Time, target xyz, orbit, elevation, minimum width and height. Use an
// unwrapped angle to hand the shot back to the ordinary rack close-up.
const arrival = [
  [0, 2.78, 1.02, 1.02, -2.49, 0.135, 4.16, 2.76],
  [1.15, 2.78, 1.02, 1.02, -2.49, 0.135, 4.16, 2.76],
  [1.84, 2.6, 1, 0.74, -2.42, 0.115, 3.57, 2.46],
  [2.51, 2.38, 1, 0.05, -2.29, 0.16, 2.53, 2.28],
  [3.19, 2.25, 1.065, 0, -2.28, 0.27, 1.83, 1.42],
  [3.5, 2.25, 1.065, 0, -2.28, 0.27, 1.83, 1.42],
  [4.14, 2.34, 0.91, -0.44, -2.29, 0.154, 2.7, 2.32],
  [4.75, 2.15, 0.93, -1.02, -2.02, 0.105, 3.32, 2.42],
  [5.39, 1.67, 0.94, -1.17, -1.77, 0.08, 3.1, 2.35],
  [6.42, 0.54, 0.94, -1.15, -1.43, 0.08, 2.81, 2.16],
  [6.95, 0.44, 0.92, -1.15, -1.34, 0.075, 2.65, 2.06],
  [7.4, 0.44, 0.92, -1.15, -1.34, 0.075, 2.65, 2.06],
  [8.04, 0.06, 1.03, -1.13, -1.61, 0.085, 2.74, 2.26],
  [8.75, -0.07, 0.933, -1.045, -2.02, 0.127, 3.18, 2.38],
  [9.47, -0.151, 0.953, -0.82, -2.12, 0.13, 2.7, 2.21],
  [10.03, -0.222, 1.122, -0.621, -2.085, 0.084, 2.23, 1.56],
  [10.45, -0.222, 1.122, -0.621, -2.04, 0.084, 2.23, 1.56],
  [aboardAt, 0.41, 1, 0, -2.29, 0.15, 4, 2.6],
]
// Look past the open passenger door. Once it shuts, let her walk out of
// the stationary shot before handing back to the hitch camera.
const departure = [
  [0, -0.21, 1.1, -0.64, -2.05, 0.084, 2.48, 1.75],
  [0.98, -0.21, 1.1, -0.64, -2.05, 0.084, 2.48, 1.75],
  [1.84, -0.03, 0.95, -1.04, -2.13, 0.13, 3.18, 2.36],
  [2.88, 0.08, 0.95, -1.04, -2.05, 0.13, 3.27, 2.36],
  [3.72, 0.31, 0.94, -1.08, -1.87, 0.12, 3.4, 2.3],
  [4.45, 0.42, 0.94, -1.1, -1.75, 0.109, 3.48, 2.24],
  [awayAt, 0.42, 0.94, -1.1, -1.75, 0.109, 3.48, 2.24],
]
export function rideCamera(time, aspect) {
  const leaving = time > aboardAt
  const t = leaving ? time - aboardAt : time
  const shots = leaving ? departure : arrival
  let i = 0
  while (i < shots.length - 2 && shots[i + 1][0] < t) i++
  const p = shots[i],
    q = shots[i + 1],
    prev = shots[i - 1] || p,
    next = shots[i + 2] || q
  const dt = q[0] - p[0],
    u = (t - p[0]) / dt
  const speed = (a, b, c, j) =>
    (c[j] - b[j]) * (b[j] - a[j]) > 0 ? (c[j] - a[j]) / (c[0] - a[0]) : 0
  const [x, y, z, a, e, w, h] = p.slice(1).map((v, k) => {
    const j = k + 1
    return (
      v +
      (q[j] - v) * ease(u) +
      dt * u * (1 - u) * ((1 - u) * speed(prev, p, q, j) - u * speed(p, q, next, j))
    )
  })
  return {
    x,
    y,
    z,
    a,
    e,
    span: Math.max(w / aspect, h),
    weight:
      ease(t, 0, 0.88) *
      (1 - (leaving ? ease(t, unloadAt, unloadAt + 0.86) : ease(t, rackAt, aboardAt))),
  }
}
