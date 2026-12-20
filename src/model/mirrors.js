import { mix, samples } from './parts'
import { mirrorGlass } from './reflections'

// The cap and lens share a rounded trapezoidal outline. The glass is inset
// into the trailing edge and angled in towards the driver.
export function addMirror({ m, grid, strip, oval, side }, s) {
  const h = 1.207,
    center = 0.982
  const shape = (u, v, depth) => [
    -0.603 + (s < 0 ? 0.052 : 0.027) * u - depth,
    h + 0.074 * v + 0.004 * u - 0.009 * u * v,
    s * (center + 0.119 * u + 0.006 * v - 0.006 * u * v),
  ]
  // Pedestal, swivel, lower shell, and piano-black cap.
  const base = oval(m.gloss, [-0.704, 1.104, s * side(-0.704, 1.104)], [0.085, 0.057, 0.021])
  base.rotation.z = 0.25
  grid(m.gloss, 22, 6, (a, b) => {
    const theta = 2 * Math.PI * a
    const r = 0.068 - 0.028 * Math.sin(Math.PI * b)
    return [
      -0.707 + 0.019 * b + r * Math.cos(theta),
      1.099 + 0.08 * b + 0.019 * Math.sin(theta),
      s * (0.855 + 0.105 * b - 0.029 * Math.sin(theta)),
    ]
  })
  oval(m.black, [-0.686, 1.151, s * 0.969], [0.056, 0.021, 0.055])
  const width = (v) => Math.pow(Math.max(0, 1 - Math.abs(v) ** 3), 1 / 3)
  const front = (a, v, d = 0) => {
    const w = width(v),
      u = w * Math.sin(a)
    return shape(u, v, (0.164 - 0.009 * v) * w * Math.pow(Math.max(0, Math.cos(a)), 0.77) + d)
  }
  const cap = (mat, low, high) =>
    grid(mat, 30, 10, (u, v) => {
      const t = mix(Math.asin(low), Math.asin(high), v)
      return front((u - 0.5) * Math.PI, Math.sin(t))
    })
  cap(m.gloss, -0.26, 1)
  cap(m.dark, -1, -0.26)
  function rim(scale, d) {
    const f = (q) => Math.sign(q) * Math.abs(q) ** (2 / 3)
    return samples(48, (t) =>
      shape(scale * f(Math.cos(t * 2 * Math.PI)), scale * f(Math.sin(t * 2 * Math.PI)), d),
    )
  }
  strip(m.gloss, rim(1, 0), rim(0.969, -0.011))
  strip(m.black, rim(0.969, -0.011), rim(0.908, -0.013))
  strip(m.dark, rim(0.908, -0.013), rim(0.86, -0.002))
  const glass = mirrorGlass(s)
  strip(glass, rim(0.86, -0.002), rim(0.62, -0.006))
  strip(glass, rim(0.62, -0.006), rim(0, -0.007))
  // Smoked turn signal with a gloss-black surround and a dark light guide.
  const lamp = (t, v, d) =>
    front(mix(-0.32, 1.51, t), -0.18 + 0.13 * t + v * (0.35 + 0.65 * Math.sin(Math.PI * t)), d)
  m.turn[s].userData.emitters.push(lamp(0.33, 0, 0.012), lamp(0.72, 0, 0.012))
  for (const [material, r, depth] of [
    [m.black, 0.117, 0.002],
    [m.gloss, 0.075, 0.0035],
    [m.smoke, 0.025, 0.0045],
    [m.turn[s], 0.073, 0.0055],
  ]) {
    strip(
      material,
      samples(24, (t) => lamp(t, -r, depth)),
      samples(24, (t) => lamp(t, r, depth)),
    )
  }
}
