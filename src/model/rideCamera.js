import { ease } from '../rack.js'
import { aboardAt, rackAt } from '../ride.js'

// Time, target xyz, orbit, elevation, minimum width and height. Use an
// unwrapped angle to hand the shot back to the ordinary rack close-up.
const shots = [
  [0, 2.78, 1.02, 1.02, -2.49, 0.135, 4.16, 2.76],
  [1.15, 2.78, 1.02, 1.02, -2.49, 0.135, 4.16, 2.76],
  [1.84, 2.6, 1, 0.74, -2.42, 0.115, 3.57, 2.46],
  [2.51, 2.38, 1, 0.05, -2.29, 0.16, 2.53, 2.28],
  [3.19, 2.25, 1.065, 0, -2.28, 0.27, 1.83, 1.42],
  [3.5, 2.25, 1.065, 0, -2.28, 0.27, 1.83, 1.42],
  [4.14, 2.34, 0.91, -0.44, -2.29, 0.154, 2.7, 2.32],
  [4.75, 1.955, 0.92, -1.22, -1.92, 0.105, 3.32, 2.42],
  [5.39, 0.92, 0.932, -1.31, -1.64, 0.08, 3.1, 2.38],
  [5.86, 0.44, 1.136, -1.4, -1.38, 0.045, 1.89, 1.53],
  [6.15, 0.44, 1.291, -1.4, -1.34, 0.03, 1.44, 1.08],
  [6.6, 0.44, 1.291, -1.4, -1.34, 0.03, 1.44, 1.08],
  [7.24, 0.06, 1.03, -1.13, -1.61, 0.085, 2.74, 2.26],
  [7.95, -0.07, 0.933, -1.045, -2.02, 0.127, 3.18, 2.38],
  [8.67, -0.151, 0.953, -0.82, -2.12, 0.13, 2.7, 2.21],
  [9.23, -0.222, 1.122, -0.621, -2.085, 0.084, 2.23, 1.56],
  [9.65, -0.222, 1.122, -0.621, -2.04, 0.084, 2.23, 1.56],
  [aboardAt, 0.41, 1, 0, -2.29, 0.15, 4, 2.6],
]
export function rideCamera(t, aspect) {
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
    weight: ease(t, 0, 0.88) * (1 - ease(t, rackAt, aboardAt)),
  }
}
