import * as T from 'three'
import { sideProfile } from '../sideMotion.js'

// Independent test buck. Dimensions in metres. The fixture moves down -X,
// with a 2.75 m wheelbase and a 2.32 m nose datum at the impact rub strip.
const amber = 0xffae0c,
  dark = 0x12161e,
  trim = 0x323942,
  rubber = 0x1c1d21
const silver = 0xb5bfc9,
  white = 0xf5f6f7,
  glass = 0x16273a,
  led = 0xd9f4ff
const axle = 1.375,
  tire = 0.355,
  arch = 0.406,
  nose = 2.32,
  maxDent = sideProfile(50).peakNoseCrush,
  fullDent = sideProfile(150).peakNoseCrush,
  setback = 0.247,
  tornAxle = 1.32
const { smoothstep, clamp, lerp } = T.MathUtils
const sides = [-1, 1]
const tau = 2 * Math.PI
const samples = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n))
const blend = (a, b, u) => a.map((v, i) => lerp(v, b[i], u))

// Vertex-colour batches. Bands share their normals around each curved
// surface but retain a sharp crease at each return, seam or trim line.
function skin() {
  const positions = [],
    colors = [],
    indices = []
  const rgb = new T.Color()
  function strip(color, a, b) {
    rgb.setHex(color)
    for (let i = 0; i < a.length; i++) {
      const n = positions.length / 3
      for (const p of [a[i], b[i]]) {
        positions.push(...p)
        const reflection = color === glass ? 0.135 * smoothstep(p[1], 1.025, 1.62) : 0
        const gain = color === led ? 2.5 : 1
        colors.push(
          gain * rgb.r + reflection * 0.48,
          gain * rgb.g + reflection * 0.72,
          gain * rgb.b + reflection,
        )
      }
      if (i) indices.push(n - 2, n - 1, n, n, n - 1, n + 1)
    }
  }
  function face(color, a, b, c, d) {
    strip(color, [a, b], [d, c])
  }
  function build() {
    const g = new T.BufferGeometry()
    g.setIndex(indices)
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.computeVertexNormals()
    return g
  }
  return { strip, face, build }
}

function wheelGeometry() {
  const { strip, face, build } = skin()
  const point = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z]
  const ring = (r, z) => samples(48, (u) => point(r, tau * u, z))
  function turn(color, ...rows) {
    for (let j = 1; j < rows.length; j++) strip(color, ring(...rows[j - 1]), ring(...rows[j]))
  }
  turn(rubber, [0, -0.091], [0.295, -0.098], [0.331, -0.09], [0.351, -0.075], [tire, -0.061])
  for (let i = 0; i < 4; i++) {
    const z = -0.061 + i * 0.031
    turn(rubber, [tire, z], [tire, z + 0.027], [0.348, z + 0.029], [tire, z + 0.031])
  }
  turn(rubber, [tire, 0.063], [0.35, 0.087], [0.326, 0.101], [0.277, 0.111], [0.247, 0.107])
  turn(trim, [0.318, 0.104], [0.316, 0.106], [0.312, 0.106], [0.31, 0.105])
  turn(dark, [0.25, 0.107], [0.233, 0.092], [0.229, 0.028], [0, 0.028])
  turn(silver, [0.251, 0.105], [0.249, 0.11], [0.242, 0.107], [0.238, 0.097])
  turn(0x747b83, [0.19, 0.04], [0.179, 0.047], [0.1, 0.047], [0.092, 0.055], [0, 0.055])
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10
    const blade = (delta, z) => [
      point(0.054, a + delta * 1.9, z),
      point(0.185, a + 0.1 + delta, z - 0.02),
      point(0.245, a + 0.19 + delta, z - 0.005),
    ]
    strip(silver, blade(-0.052, 0.113), blade(0.049, 0.111))
    for (const s of sides) strip(trim, blade(0.05 * s, 0.109), blade(0.05 * s, 0.068))
    if (i % 2 === 0) {
      const bolt = samples(6, (u) => [
        0.05 * Math.cos(a) + 0.008 * Math.cos(tau * u),
        0.05 * Math.sin(a) + 0.008 * Math.sin(tau * u),
        0.121,
      ])
      strip(
        silver,
        bolt,
        bolt.map(() => point(0.05, a, 0.121)),
      )
    }
  }
  turn(trim, [0.076, 0.065], [0.071, 0.113], [0.042, 0.118], [0.039, 0.119])
  turn(dark, [0.039, 0.119], [0, 0.119])
  for (const i of [0, 2]) {
    const a = (i * Math.PI) / 2
    face(
      white,
      [0, 0, 0.12],
      point(0.033, a, 0.12),
      point(0.033, a + Math.PI / 4, 0.12),
      point(0.033, a + Math.PI / 2, 0.12),
    )
  }
  return build()
}

const belt = (x) => 1.014 + 0.054 * smoothstep(x, -1.1, 1.95) - 0.108 * smoothstep(-x, 1.07, 2.32)
const width = (y) =>
  0.886 +
  0.032 * smoothstep(y, 0.2, 0.36) +
  0.009 * smoothstep(y, 0.69, 0.86) -
  0.051 * smoothstep(y, 0.9, 1.08)
function panel(x, y, z) {
  const round = smoothstep(Math.abs(x), 1.807, nose)
  return [
    x -
      Math.sign(x) *
        round *
        (0.018 +
          0.169 * (z / 0.93) ** 4 +
          0.082 * smoothstep(y, 0.64, 0.96) +
          0.046 * (1 - smoothstep(y, 0.19, 0.43))),
    y,
    z,
  ]
}

function coachwork() {
  const { strip, face, build } = skin()
  const archY = (x) => {
    const dx = Math.abs(Math.abs(x) - axle)
    return dx > arch + 0.00001 ? 0.201 : tire + Math.sqrt(Math.max(0, arch ** 2 - dx ** 2))
  }
  const stations = samples(84, (u) => lerp(-nose, nose, u))
  for (const s of sides) {
    stations.push(s * axle - arch - 0.001, s * axle + arch + 0.001)
    for (let i = 0; i <= 24; i++) stations.push(s * axle + arch * Math.cos((Math.PI * i) / 24))
  }
  stations.sort((a, b) => a - b)
  for (const s of sides) {
    const side = (x, y, out = 0) => {
      // Follow the three stamped door facets exactly, including decals.
      const lo = 0.398,
        hi = belt(x) - 0.175
      const w = y > lo && y < hi ? lerp(width(lo), width(hi), (y - lo) / (hi - lo)) : width(y)
      return panel(x, y, s * (w + out))
    }
    const row = (y, out = 0) =>
      stations.map((x) => side(x, Math.max(archY(x), typeof y === 'number' ? y : y(x)), out))
    const foot = row(0.201)
    strip(
      rubber,
      foot,
      foot.map(([x, y]) => [x, y, s * 0.62]),
    )
    strip(dark, foot, row(0.315))
    strip(trim, row(0.315), row(0.348))
    strip(amber, row(0.348), row(0.398))
    strip(
      amber,
      row(0.398),
      row((x) => belt(x) - 0.175),
    )
    strip(
      amber,
      row((x) => belt(x) - 0.175),
      row((x) => belt(x) - 0.074),
    )
    strip(
      amber,
      row((x) => belt(x) - 0.074),
      row(belt),
    )
    for (const sign of sides) {
      const lip = (r, d) => [
        side(sign * axle - r, 0.2, d),
        ...samples(28, (u) =>
          side(sign * axle - r * Math.cos(Math.PI * u), tire + r * Math.sin(Math.PI * u), d),
        ),
        side(sign * axle + r, 0.2, d),
      ]
      strip(dark, lip(arch, 0.008), lip(arch + 0.048, 0.006))
      strip(trim, lip(arch + 0.048, 0.006), lip(arch + 0.052, 0.003))
      const back = lip(arch, -0.27)
      strip(
        dark,
        back,
        back.map((p) => [p[0], 0.193, p[2]]),
      )
    }
    // Draw all paint masks directly on the body, including the target
    // quadrants, instrument registration scale and the test number.
    const paint = (color, x, y, w, h, d = 0.004) => {
      const at = (t) => samples(3, (u) => side(x + w * u, y + h * t, d))
      strip(color, at(0), at(1))
    }
    for (const x of [-0.9, 0.15, 0.956]) {
      const seam = (d) =>
        samples(20, (u) => side(x + 0.064 * (1 - u) + d, lerp(0.35, belt(x), u), 0.002))
      strip(dark, seam(0), seam(0.009))
    }
    for (const x of [-0.125, 0.717]) {
      paint(dark, x, 0.876, 0.189, 0.038, 0.006)
      paint(trim, x + 0.013, 0.889, 0.161, 0.019, 0.01)
    }
    paint(dark, -0.89, 0.377, 1.8, 0.075)
    for (let i = 0; i < 18; i++) paint(white, -0.86 + 0.098 * i, 0.394, 0.049, 0.041, 0.007)
    for (const i of [0, 1, 2]) {
      const u = 0.247 + i * 0.17
      const line = (dx) => samples(12, (t) => side(u + 0.181 * t + dx, 0.465 + 0.374 * t, 0.005))
      strip(dark, line(0), line(0.096))
    }
    const arc = (r, a) =>
      samples(10, (t) =>
        side(
          -0.601 + r * Math.cos(((t + a) * Math.PI) / 2),
          0.668 + r * Math.sin(((t + a) * Math.PI) / 2),
          0.006,
        ),
      )
    for (let q = 0; q < 4; q++) {
      strip(q % 2 ? dark : white, arc(0.0001, q), arc(0.187, q))
      strip(dark, arc(0.187, q), arc(0.197, q))
    }
    // Number plates read left to right from either side.
    paint(dark, -0.346, 0.537, 0.368, 0.249, 0.006)
    const digit = (x, segments) => {
      for (const i of segments) {
        const bar = i < 3
        paint(
          white,
          x + (bar ? 0 : i % 2 ? 0 : 0.084) * s,
          0.742 - (bar ? i * 0.084 : i < 5 ? 0.084 : 0.168),
          (bar ? 0.109 : 0.026) * s,
          bar ? 0.026 : 0.102,
          0.01,
        )
      }
    }
    digit(-0.16 - 0.131 * s, [0, 2, 3, 4, 5, 6])
    digit(-0.16 + 0.027 * s, [0, 1, 2, 4, 5])
    // Dark smoked greenhouse with a black floating roof and side posts.
    const roof = [
      [-1.113, 1.014, 0.901],
      [-0.55, 1.52, 0.732],
      [-0.395, 1.592, 0.72],
      [-0.21, 1.636, 0.718],
      [0.45, 1.648, 0.722],
      [1.408, 1.628, 0.707],
      [1.734, 1.577, 0.717],
      [2.18, 1.068, 0.884],
    ]
    const roofPoint = ([x, y, w], u) =>
      x === -1.113 || x === 2.18
        ? panel(x, belt(x), s * width(belt(x)) * u)
        : panel(x, y - 0.041 * u ** 4, s * w * u)
    for (let j = 1; j < roof.length; j++) {
      const a = roof[j - 1],
        b = roof[j]
      const window = j === 1 || j === roof.length - 1
      const top = (station, lo, hi) => samples(7, (t) => roofPoint(station, lerp(lo, hi, t)))
      // Enough stations for the windscreen and leading roof edge to
      // concertina back onto the cowl in a deep impact.
      const divisions = j === 1 ? 12 : j <= 4 ? 4 : 1
      for (const [lo, hi, color] of [
        [0, 0.93, window ? glass : dark],
        [0.93, 1, window ? amber : trim],
      ]) {
        const from = top(a, lo, hi),
          to = top(b, lo, hi)
        let previous = from
        for (let part = 1; part <= divisions; part++) {
          const next = from.map((p, i) => blend(p, to[i], part / divisions))
          strip(color, previous, next)
          previous = next
        }
      }
      const line = (station, u) =>
        blend(side(station[0], belt(station[0])), roofPoint(station, 1), u)
      const edge = (t, u) => blend(line(a, u), line(b, u), t)
      const marks = [0, 1]
      for (const x of [-1.015, 0.066, 0.174, 0.97, 1.075, 1.734]) {
        const t = (x - a[0]) / (b[0] - a[0])
        if (t > 0 && t < 1) marks.push(t)
      }
      marks.sort((x, y) => x - y)
      for (let k = 1; k < marks.length; k++) {
        const t = marks[k - 1],
          v = marks[k]
        const x = lerp(a[0], b[0], (t + v) / 2)
        const pillar =
          x < -1.015 || (x > 0.066 && x < 0.174) || (x > 0.97 && x < 1.075) || x > 1.734
        const band = (u) => [edge(t, u), edge(v, u)]
        strip(dark, band(0), band(0.067))
        strip(pillar ? (x > 1.734 ? amber : dark) : glass, band(0.067), band(0.914))
        strip(j === 1 ? amber : dark, band(0.914), band(1))
      }
    }
    // Wrap the lamps around both ends and add the hatch seam.
    const highlight = (x1, x2, y, h, color) => {
      const line = (dy) => samples(16, (t) => side(lerp(x1, x2, t), y + dy, 0.007))
      strip(color, line(0), line(h))
    }
    highlight(2.026, nose, 0.853, 0.104, dark)
    highlight(2.057, nose, 0.897, 0.045, 0xcd1c22)
    highlight(-nose, -2.016, 0.803, 0.062, dark)
    highlight(-nose, -2.037, 0.821, 0.017, 0xff670d)
    // Flush longitudinal rails stop short of the windscreen.
    const rail = (z, h) =>
      samples(12, (t) => [
        -0.166 + t * 1.568,
        1.618 - 0.01 * t + 0.024 * Math.sin(Math.PI * t) + h,
        s * z,
      ])
    strip(trim, rail(0.619, 0), rail(0.638, 0.025))
    strip(dark, rail(0.638, 0.025), rail(0.672, 0.01))
    strip(trim, rail(0.672, 0.01), rail(0.68, -0.026))
    // Mirror cap and stalk, rocker on each side.
    face(
      dark,
      side(-0.91, 1.01),
      side(-0.795, 1.017),
      [-0.792, 1.089, 0.972 * s],
      [-0.89, 1.095, 0.972 * s],
    )
    const cap = (height, r) =>
      samples(18, (t) => [
        -0.887 + 0.088 * r * Math.cos(t * tau),
        height,
        s * (0.964 + 0.101 * r * Math.sin(t * tau)),
      ])
    strip(dark, cap(1.047, 0.45), cap(1.108, 1))
    strip(amber, cap(1.108, 1), cap(1.15, 0.65))
    strip(amber, cap(1.15, 0.65), cap(1.161, 0.01))
    strip(trim, sideLine(0.28), sideLine(0.299))
    function sideLine(y) {
      return [side(-0.903, y, 0.012), side(0.903, y, 0.012)]
    }
    // Hood and the aft deck share the corner radii of the fenders.
    for (const end of sides) {
      const edge = end < 0 ? -1.113 : 2.18
      const hood = (u, h) =>
        samples(26, (t) => {
          const x = lerp(nose * end, edge, t),
            y = belt(x)
          return panel(x, y + h * Math.sin(Math.PI * t) * (end < 0 ? 1 : 0.18), s * width(y) * u)
        })
      if (end < 0) {
        let last = hood(0, 0.022)
        for (let i = 1; i <= 8; i++) {
          const next = hood((0.67 * i) / 8, lerp(0.022, 0.018, i / 8))
          strip(amber, last, next)
          last = next
        }
      } else strip(amber, hood(0, 0.022), hood(0.67, 0.018))
      strip(amber, hood(0.67, 0.018), hood(0.77, 0.039))
      strip(amber, hood(0.77, 0.039), hood(0.85, 0.036))
      strip(end < 0 ? dark : amber, hood(0.85, 0.036), hood(0.86, 0.035))
      strip(amber, hood(0.86, 0.035), hood(1, 0))
    }
  }
  face(dark, [-2.18, 0.2, -0.653], [-2.18, 0.2, 0.653], [2.18, 0.2, 0.653], [2.18, 0.2, -0.653])
  for (const end of sides) {
    // Join the end cap to the side on identical edge stations.
    const x = end * nose
    const levels = [0.201, 0.315, 0.348, 0.398, belt(x) - 0.175, belt(x) - 0.074, belt(x)]
    function plane(y) {
      const index = Math.max(
        1,
        levels.findIndex((v) => v >= y),
      )
      const lo = levels[index - 1],
        hi = levels[index]
      return samples(26, (u) => {
        const z = (2 * u - 1) * width(y)
        if (u > 0 && u < 1) return panel(x, y, z)
        return blend(
          panel(x, lo, Math.sign(z) * width(lo)),
          panel(x, hi, Math.sign(z) * width(hi)),
          clamp((y - lo) / (hi - lo), 0, 1),
        )
      })
    }
    const rows = levels
      .concat(
        samples(30, (u) => lerp(0.201, belt(x), u)).slice(1, -1),
        end < 0 ? [0.697, 0.749, 0.872] : [0.837, 0.987],
      )
      .sort((a, b) => a - b)
    for (let j = 1; j < rows.length; j++) {
      const y = rows[j]
      const a = plane(rows[j - 1]),
        b = plane(y)
      if (end < 0 && y > 0.348 && y <= 0.697) {
        strip(amber, a.slice(0, 5), b.slice(0, 5))
        strip(dark, a.slice(4, -4), b.slice(4, -4))
        strip(amber, a.slice(-5), b.slice(-5))
      } else {
        const lamps = end < 0 ? y > 0.749 && y <= 0.872 : y > 0.837 && y <= 0.987
        strip(y <= 0.315 || lamps ? dark : y <= 0.348 ? trim : amber, a, b)
      }
    }
    const bar = (color, z1, z2, y1, y2, d) => {
      const rail = (y) =>
        samples(22, (u) => {
          const p = panel(end * nose, y, lerp(z1, z2, u))
          p[0] = clamp(p[0] + end * d, -nose, nose)
          return p
        })
      let prev = rail(y1)
      const n = Math.ceil((y2 - y1) / 0.037)
      for (let j = 1; j <= n; j++) {
        const next = rail(lerp(y1, y2, j / n))
        strip(color, prev, next)
        prev = next
      }
    }
    if (end < 0) {
      for (let i = 0; i < 8; i++)
        bar(
          i % 3 === 0 ? 0x495262 : trim,
          -0.621,
          0.621,
          0.383 + i * 0.038,
          0.397 + i * 0.038,
          0.022,
        )
      bar(silver, -0.473, 0.473, 0.257, 0.273, 0.017)
      bar(led, -0.803, 0.803, 0.81, 0.823, 0.019)

      for (const s of sides) {
        bar(dark, 0.675 * s, 0.838 * s, 0.411, 0.673, 0.012)
        bar(led, 0.802 * s, 0.815 * s, 0.458, 0.637, 0.019)
        bar(led, 0.47 * s, 0.844 * s, 0.765, 0.804, 0.014)
      }
    } else {
      bar(0xe7251c, -0.852, 0.852, 0.932, 0.962, 0.018)
      bar(dark, -0.306, 0.306, 0.568, 0.749, 0.016)
      bar(0xbfc5c8, -0.156, 0.156, 0.612, 0.717, 0.018)
      bar(trim, -0.434, 0.434, 0.224, 0.296, 0.012)
      for (const s of sides) bar(0xe9271a, 0.594 * s, 0.807 * s, 0.365, 0.401, 0.014)
      for (const s of sides) bar(0xa70a13, 0.57 * s, 0.865 * s, 0.856, 0.924, 0.019)
    }
  }
  return build()
}

// Second-stage target after the forward rails have bottomed. Keep the
// centre of contact on the moving door skin. Recess the flanks around the
// B-pillar and the two stiffer wheel housings on the struck car.
function deepFold(target, i, x, y, z, side) {
  const w = Math.abs(z),
    signed = side * z
  const wave = Math.sin(16 * x + 7 * z - 9 * y)
  const buckle = Math.sin(35 * x + 4 * y + 11 * z)
  const wing = smoothstep(w, 0.52, 0.62) * (1 - smoothstep(y, 0.77, 0.995))
  const across = Math.min(0.583, 0.59 * Math.max(0, w - 0.055) + 0.073 * smoothstep(w, 0.42, 0.92))
  const post = 0.058 * (1 - smoothstep(Math.abs(signed + 0.34), 0.02, 0.14))
  const edge = 0.148 * (1 - smoothstep(y, 0.26, 0.635)) + 0.107 * smoothstep(y, 0.665, 0.95)
  const contact = -nose + fullDent + across + post + edge * (1 - wing * 0.81)
  const front = smoothstep(-x, 1.08, 2.265)
  const cabin = 1 - smoothstep(x, -0.5, 1.05)
  const roof = smoothstep(y, 0.952, 1.518)
  // An offset V across the bonnet, followed by an opposing fold at the
  // firewall and a kink in the leading roof rail.
  const ridge = Math.max(
    0,
    1 - Math.abs(x + 1.73 - 0.093 * signed + 0.062 * Math.sin(7 * z)) / 0.368,
  )
  const hood = smoothstep(y, 0.819, 0.964) * (1 - 0.47 * smoothstep(w, 0.61, 0.914))
  const cowl = x + cabin * (1.033 - 0.33 * roof)
  const folded = lerp(cowl, contact, front) + hood * ridge * (0.168 + 0.093 * wave)
  const apron = lerp(contact, -1.81 + tornAxle, clamp((x + nose) / 0.51, 0, 1))
  const sill =
    x <= -0.934 ? x + tornAxle : lerp(-0.934 + tornAxle, 0.962, clamp((x + 0.934) / 1.896, 0, 1))
  const skirt = x < -1.81 ? apron : x < 0.962 ? sill : x
  const pinch = smoothstep(-x, 0.21, 0.93)
  const kick = smoothstep(-x, 0.72, 1.07)
  const crush = (1 - wing) * cabin
  const crease = 0.047 * wave + 0.031 * buckle
  const down = roof * cabin * (0.217 + 0.117 * Math.sin(8 * x - 2 * z) + 0.047 * side * z)
  // Keep the tread pocket open as its control arm tears rearward.
  const splay = smoothstep(w, 0.59, 0.895)
  const lip = kick * wing * (0.13 * splay - 0.23 * (1 - splay))
  const bulge = pinch * (0.08 + 0.116 * buckle + 0.047 * wave) + 0.05 * wave * cabin
  const vent = wing * smoothstep(-x, 1.949, 2.19)
  const curl = vent * (0.078 * Math.sin(18 * y + 4 * signed) + 0.128 * (y - 0.551))
  const outside = smoothstep(w, 0.034, 0.173)
  target.setXYZ(
    i,
    Math.max(
      -nose + fullDent,
      lerp(folded, skirt, wing) + crush * 0.029 * wave * outside + curl * 0.48,
    ),
    y +
      0.633 * hood * ridge * (1 + 0.14 * wave) +
      crush * crease -
      down +
      0.058 * wing * kick * smoothstep(y, 0.32, 0.7) -
      0.087 * front * (1 - smoothstep(y, 0.21, 0.48)) +
      vent * 0.057 * Math.sin(20 * signed - 4 * y),
    z + Math.sign(z) * (lip + splay * bulge * (1 - 0.76 * wing) + curl),
  )
}

// Blend from the wheelhouse to the crush rail and buckle the hood upward.
// Keep every vertex behind the striker's moving contact plane.
function crumple(g) {
  const p = g.attributes.position,
    n = g.attributes.normal
  g.morphAttributes.position = []
  g.morphAttributes.normal = []
  const color = g.attributes.color
  const damaged = color.clone()
  g.morphAttributes.color = [color, color, damaged, damaged]
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = p.getY(i)
    // Whitening from fractures in the lower laminated windscreen.
    if (y > 1.012 && x < -0.61 && color.getZ(i) - color.getX(i) > 0.028) {
      const frost = 0.12 * (1 - smoothstep(y, 1.08, 1.51)) * (1 + 0.93 * Math.sin(53 * x + 21 * z))
      damaged.setXYZ(
        i,
        color.getX(i) + frost * 0.84,
        color.getY(i) + frost * 0.92,
        color.getZ(i) + frost,
      )
    }
    if (x > -1.2) continue
    // Broken light guides go dark. Expose bare aluminum at the creases.
    if (color.getX(i) > 1) damaged.setXYZ(i, 0.061, 0.079, 0.095)
    else if (color.getX(i) > 0.85 && Math.sin(35 * x + 11 * z) > 0.87)
      damaged.setXYZ(i, 0.285, 0.298, 0.31)
  }
  for (const severity of [false, true])
    for (const side of sides) {
      const folded = p.clone()
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i)
        if (severity) {
          if (x < 1.05) deepFold(folded, i, x, y, z, side)
          continue
        }
        if (x > -0.38) continue
        const f = 0.36 * smoothstep(-x, 0.81, 1.81) + 0.64 * clamp((-x - 1.81) / 0.51, 0, 1)
        const kink = Math.max(0, 1 - Math.abs(x + 1.71 + 0.044 * Math.sin(8 * z)) / 0.435)
        const bow =
          smoothstep(y, 0.851, 0.952) * kink * (1 - 0.76 * smoothstep(Math.abs(z), 0.58, 0.91))
        const corner = smoothstep(Math.abs(z), 0.61, 0.858) * smoothstep(-x, 1.32, 1.91)
        const wrinkle = Math.sin(21 * y - 9 * z + 27 * x)
        // A shallow imprint of the stiffer B-pillar changes sides between
        // tests. The wings retreat further than the skin at the impact centre.
        const wrap = 0.181 * smoothstep(Math.abs(z), 0.06, 0.56)
        const post = 0.245 * (1 - smoothstep(Math.abs(z * side + 0.343), 0.05, 0.215))
        const skirt = 0.161 * (1 - smoothstep(y, 0.26, 0.55)) + 0.084 * smoothstep(y, 0.76, 1)
        const retreat = Math.max(wrap, post, skirt) * smoothstep(-x, 1.69, 2.29)
        // Translate the wheelhouse with its hub. The apron concertinas
        // into the remaining gap ahead of the wheel instead of folding
        // through the tread. Let the sill absorb the rearward movement.
        const wheelhouse = smoothstep(Math.abs(z), 0.51, 0.618) * (1 - smoothstep(y, 0.79, 0.928))
        const atArch = smoothstep(-x, 0.38, 0.936)
        const archX = x + setback * atArch
        const apron = lerp(
          -nose + maxDent + wrap,
          -1.809 + setback,
          clamp((x + nose) / (nose - 1.809), 0, 1),
        )
        const flank = x < -1.809 ? apron : archX
        const centre =
          Math.max(-nose + maxDent, x + maxDent * f + 0.012 * corner * wrinkle) + retreat
        const lift = wheelhouse * atArch * smoothstep(y, 0.34, 0.72)
        folded.setXYZ(
          i,
          lerp(centre, flank, wheelhouse),
          y +
            0.313 * bow +
            0.026 * lift +
            (1 - wheelhouse) * 0.035 * corner * wrinkle -
            0.062 * f * (1 - smoothstep(y, 0.26, 0.7)),
          z + Math.sign(z) * corner * (0.067 + 0.034 * wrinkle),
        )
      }
      g.setAttribute('position', folded)
      g.deleteAttribute('normal')
      g.computeVertexNormals()
      g.morphAttributes.position.push(folded)
      g.morphAttributes.normal.push(g.attributes.normal)
    }
  g.setAttribute('position', p)
  g.setAttribute('normal', n)
  return g
}

function shadow() {
  const data = new Uint8Array(256 * 128 * 4)
  for (let i = 0; i < data.length; i += 4) {
    const x = (((i / 4) % 256) - 128) / 40,
      z = (Math.floor(i / 1024) - 64) / 40
    const under = Math.exp(-((x / 2.2) ** 6 + (z / 0.924) ** 4))
    const contact = ((Math.abs(x) - axle) / 0.334) ** 2 + ((Math.abs(z) - 0.801) / 0.171) ** 2
    data[i + 3] = Math.round(255 * Math.min(0.95, 0.76 * under + 0.86 * Math.exp(-contact)))
  }
  const map = new T.DataTexture(data, 256, 128)
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const mesh = new T.Mesh(
    new T.PlaneGeometry(6.4, 3.2),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
  mesh.name = 'Impact car shadow'
  mesh.position.y = 0.003
  mesh.rotation.x = -Math.PI / 2
  return mesh
}

export function makeImpactCar() {
  const root = new T.Group()
  root.name = 'Impact car 02'
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.28,
    side: T.DoubleSide,
  })
  const shell = new T.Mesh(crumple(coachwork()), material)
  shell.name = 'Striker body'
  const wheel = wheelGeometry(),
    wheels = []
  const shade = shadow()
  root.add(shell, shade)
  for (const end of sides)
    for (const s of sides) {
      const mesh = new T.Mesh(wheel, material)
      mesh.scale.z = s
      mesh.position.set(end * axle, tire, s * 0.803)
      root.add(mesh)
      wheels.push(mesh)
    }
  root.traverse((part) => part.layers.set(1))
  function update(test) {
    const t = Math.max(test.impactTime ?? 0, 0)
    // Pitch only the sprung mass. The tire patches and shadow stay grounded.
    shell.rotation.z =
      Math.min(1.35, (test.mph ?? 50) / 50) * 0.051 * Math.sin(19 * t) * Math.exp(-6 * t)
    const dent = test.noseCrush ?? 0
    const f = clamp(dent / maxDent, 0, 1)
    const deep = clamp((dent - maxDent) / (fullDent - maxDent), 0, 1)
    const weights = shell.morphTargetInfluences
    const side = test.side < 0 ? 0 : 1
    weights.fill(0)
    weights[side] = f - deep
    weights[side + 2] = deep
    shell.position.x = 0.62 * deep * Math.sin(shell.rotation.z)
    const movement = setback * (f - deep) + tornAxle * deep
    for (const mesh of wheels) {
      const roll = (test.travel ?? 0) / tire
      if (mesh.position.x >= 0) {
        mesh.rotation.z = roll
        continue
      }
      const s = mesh.scale.z
      const hard = s === test.side
      const tilt = (hard ? -0.248 : 0.16) * s * deep
      const yaw = (hard ? 0.71 : 0.4) * s * deep
      mesh.position.set(
        -axle + movement,
        tire * Math.cos(tilt) + 0.08 * Math.abs(Math.sin(tilt)),
        s * (0.803 + 0.114 * deep),
      )
      mesh.rotation.set(tilt, yaw, roll, 'YXZ')
    }
    shade.scale.x = 1 - movement / (2 * axle)
    shade.position.x = movement / 2
  }
  function dispose() {
    root.removeFromParent()
    material.dispose()
    wheel.dispose()
    shell.geometry.dispose()
    shade.material.map.dispose()
    shade.material.dispose()
    shade.geometry.dispose()
  }
  return { root, update, dispose }
}
