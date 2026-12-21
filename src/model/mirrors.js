import { CatmullRomCurve3, CubicBezierCurve3, MathUtils, Vector3 } from 'three'
import { mix, samples } from './parts.js'
import { mirrorGlass } from './reflections.js'
import { mirrorCenter } from './sightlines.js'

// Millimetres outboard, forward and up from the glass. Each row turns
// from the inner edge of the bezel, across the nose, to the outer tip.
// The high inboard corner falls away towards the short outer face.
const belt = [
  [-122, 3, -21], [-119, 51, -21], [-103, 99, -21], [-74, 127, -21],
  [-34, 142, -21], [10, 146, -21], [54, 142, -21], [94, 126, -21],
  [116, 97, -21], [122, 52, -21], [122, 3, -21],
]
const upper = [
  [
    [-120, 3, 18], [-117, 51, 23], [-100, 101, 28], [-73, 129, 30],
    [-36, 144, 31], [5, 148, 28], [44, 144, 23], [85, 129, 19],
    [110, 99, 16], [119, 52, 12], [121, 3, 11],
  ],
  [
    [-99, 3, 73], [-98, 42, 73], [-90, 79, 74], [-69, 105, 74],
    [-41, 119, 72], [-6, 123, 67], [31, 120, 60], [68, 110, 53],
    [97, 87, 47], [112, 49, 43], [117, 3, 39],
  ],
  [
    [-70, 3, 74], [-57, 3, 74], [-41, 3, 73], [-24, 3, 71],
    [-6, 3, 68], [12, 3, 65], [30, 3, 61], [47, 3, 57],
    [64, 3, 52], [79, 3, 48], [92, 3, 44],
  ],
]
const lower = [
  [
    [-122, 3, -47], [-120, 52, -47], [-103, 101, -47], [-74, 127, -47],
    [-34, 143, -47], [10, 147, -47], [54, 143, -47], [94, 126, -47],
    [117, 97, -46], [122, 52, -44], [122, 3, -42],
  ],
  [
    [-113, 3, -63], [-110, 31, -64], [-99, 61, -65], [-76, 78, -66],
    [-44, 87, -67], [-6, 90, -67], [32, 88, -66], [69, 80, -64],
    [96, 66, -61], [112, 38, -56], [119, 3, -51],
  ],
  [
    [-80, 3, -64], [-66, 3, -65], [-51, 3, -66], [-33, 3, -66],
    [-15, 3, -66], [3, 3, -66], [21, 3, -65], [38, 3, -64],
    [53, 3, -63], [66, 3, -62], [77, 3, -61],
  ],
]

function pedestal({ m, loft, side }, s) {
  // A raked foot follows the door pressing. The back of the rubber gasket
  // is just inside the skin, below the belt moulding.
  const round = (t) => Math.sign(t) * Math.abs(t) ** 0.6
  const ring = (fn) => Array.from({ length: 32 }, (_, i) => {
    const a = i * Math.PI / 16
    return fn(round(Math.cos(a)), round(Math.sin(a)))
  })
  const foot = (scale, d) => ring((u, v) => {
    const x = -0.699 + scale * (0.059 * u - 0.006 * v)
    const y = 1.109 + scale * (0.026 * v + 0.004 * u)
    return [x, y, s * (side(x, y) + d)]
  })
  loft(m.black, [foot(0.99, -0.0006), foot(1, 0.002), foot(0.995, 0.005)])
  // Rotate each section from the door normal into a horizontal pivot.
  const arm = (x, y, z, rx, ry, rz) => ring((u, v) => [
    (x + rx * u - ry * 0.23 * v) / 1000,
    (y + ry * v + ry * 0.17 * u) / 1000,
    s * (z - rz * v) / 1000,
  ])
  loft(m.dark, [
    foot(0.955, 0.004), foot(0.955, 0.009), foot(0.932, 0.014),
    arm(-695, 1113, 874, 52, 24, 22),
    arm(-684, 1129, 896, 46, 23, 26),
    arm(-674, 1145, 913, 42, 19, 31),
    arm(-669, 1156, 918, 40, 10, 32),
    arm(-667, 1164, 921, 38, 4, 32),
    arm(-665, 1174, 923, 35, 0, 31),
  ])
}

export function addMirror(kit, s) {
  const { m, grid, strip } = kit
  const center = mirrorCenter(s)
  // The common body shaping pass trims 11 mm here, including at the glass.
  // The rear bezel toes in with the glass. Both forward faces have the
  // same curvature, independent of the passenger glass's steeper angle.
  function point({ x: w, y: depth, z: h }) {
    const toe = (s < 0 ? 0.43 : 0.23) * w * (1 - MathUtils.smoothstep(depth, 0, 144))
    return [
      center.x + (toe - depth) / 1000,
      center.y + h / 1000,
      center.z + s * (w + 11) / 1000,
    ]
  }
  pedestal(kit, s)
  // Five intervals per span. The repeater starts just inboard of the
  // nose and tapers to a point two intervals short of the rear bezel.
  const n = 50
  const lensStart = 23
  const lensSteps = n - 2 - lensStart
  const arcs = (row) => new CatmullRomCurve3(row.map((p) => new Vector3(...p)), false, 'catmullrom')
  const seam = arcs(belt).getPoints(n)
  const reach = (i) => {
    const t = MathUtils.clamp((i - lensStart) / lensSteps, 0, 1)
    return (1 - (1 - t) ** 2.25) * MathUtils.smoothstep(1 - t, 0, 0.26)
  }
  // Reserve the opening in the shell itself so the smoked indicator
  // wraps around the end without floating above the lacquer.
  const shell = (rows, finish, sign) => {
    const curves = rows.map(arcs)
    const ribs = seam.map((p, i) => {
      const start = p.clone()
      start.z += sign
      const curve = new CubicBezierCurve3(start, ...curves.map((c) => c.getPoint(i / n)))
      const cut = (sign > 0 ? 13 : -3) * reach(i)
      const t = cut / (3 * (curve.v1.z - curve.v0.z))
      return (v) => curve.getPoint(mix(t, 1, v))
    })
    const steps = sign > 0 ? 16 : 10
    grid(finish, n, steps, (u, v) => point(ribs[Math.round(u * n)](v)))
    return {
      seam: ribs.map((rib) => rib(0)),
      // Walk the three edges against the glass in a single continuous loop.
      rim: [
        ...samples(steps, ribs[0]).slice(0, -1),
        ...ribs.map((rib) => rib(1)),
        ...samples(steps, ribs[n]).reverse().slice(1),
      ],
      ribs,
    }
  }
  const cap = shell(upper, m.gloss, 1)
  const bowl = shell(lower, m.dark, -1)
  // Pivot joint between the fixed foot and the moving shell.
  const joint = samples(10, (v) => {
    const i = 16 + 3 * MathUtils.smoothstep(v, 0.08, 0.46)
    const k = Math.floor(i)
    return point(bowl.ribs[k](v).lerp(bowl.ribs[k + 1](v), i - k))
  })
  kit.line(m.black, joint, 0.001)
  const edge = [...cap.rim, ...bowl.rim.reverse()]
  edge.push(edge[0])
  function rim(width, height, depth) {
    return edge.map(({ x, z }) => point(new Vector3(x * width, depth, z * height)))
  }
  const lip = rim(1, 1, 3)
  const roll = rim(0.994, 0.99, -3)
  const face = rim(0.98, 0.97, -6)
  const seal = rim(0.928, 0.9, -4.5)
  const opening = rim(0.9, 0.866, 1.7)
  strip(m.black, lip, roll)
  strip(m.black, roll, face)
  strip(m.black, face, seal)
  strip(m.dark, seal, opening)
  const glass = mirrorGlass(s)
  const middle = rim(0.55, 0.515, 0.6)
  strip(glass, opening, middle)
  kit.mesh(
    glass,
    [point(new Vector3()), ...middle],
    middle.slice(1).flatMap((_, i) => [0, i + 1, i + 2]),
  )

  function band(i, t, relief) {
    const p = bowl.seam[i].clone().lerp(cap.seam[i], t)
    const a = MathUtils.smoothstep(i, 31, 43) * Math.PI / 2
    p.x += relief * Math.sin(a)
    p.y += relief * Math.cos(a)
    return point(p)
  }
  strip(m.black, bowl.seam.map(point), cap.seam.map(point))
  const lens = (t, d) => samples(lensSteps, (u) => {
    const i = lensStart + Math.round(u * lensSteps)
    return band(i, t, d * Math.sqrt(reach(i)))
  })
  strip(m.smoke, lens(0, 0), lens(0.14, 1.4))
  strip(m.mirror, lens(0.14, 1.4), lens(0.25, 1.65))
  strip(m.smoke, lens(0.25, 1.65), lens(0.73, 1.9))
  strip(m.gunmetal, lens(0.73, 1.9), lens(0.82, 1.75))
  strip(m.smoke, lens(0.82, 1.75), lens(1, 0))
  // Fine vertical flutes inside the smoked wrap catch grazing light.
  const flutes = [0.28, 0.7].map((t) => lens(t, 2.04))
  for (let i = 10; i < 21; i++) {
    const rib = (f) => flutes.map((row) => row[i].map((v, j) => mix(v, row[i + 1][j], f)))
    strip(m.gunmetal, rib(0.42), rib(0.54))
  }
  strip(m.turn[s], lens(0.22, 2.2), lens(0.74, 2.6))
  m.turn[s].userData.mirrorEmitters = [band(31, 0.48, 6), band(39, 0.48, 6)]
}
