import { at, batchParts, makeKit, mix, samples } from './parts'
import { makeWheels } from '../pearlWheels'
import { addRear } from '../pearlRear'
import { addCabin } from './cabin'
import { addNose } from './nose'

// An original, approximate XA50 exterior. Profiles are shared by adjacent
// panels so that the hood, fenders and greenhouse meet along the same curves.
const front = (y, z) =>
  at(y, [
    [0.27, -2.16],
    [0.31, -2.199],
    [0.405, -2.212],
    [0.52, -2.19],
    [0.74, -2.198],
    [0.86, -2.18],
    [0.98, -2.156],
    [1.047, -2.143],
  ]) +
  0.164 * (Math.abs(z) / 0.82) ** 3.6
const rear = (y, z) =>
  at(y, [
    [0.25, 2.145],
    [0.39, 2.25],
    [0.5, 2.262],
    [0.58, 2.23],
    [0.67, 2.214],
    [1.12, 2.235],
    [1.29, 2.225],
    [1.57, 1.8666],
  ]) -
  0.073 * (Math.abs(z) / 0.87) ** 3
const nose = front(1.047, 0.82)
const belt = (x) =>
  at(x, [
    [nose, 1.047],
    [-1.63, 1.092],
    [-0.96, 1.16],
    [-0.4, 1.129],
    [1.4, 1.258],
    [2.152, 1.29],
  ])
const sill = (x) =>
  at(x, [
    [nose, 0.82],
    [-1.73, 0.83],
    [-0.96, 0.825],
    [-0.4, 0.826],
    [1.4, 0.827],
    [1.83, 0.839],
    [2.152, 0.87],
  ])
const cowl = (u) => [-1.12 + 0.16 * u * u, 1.16 + 0.021 * (1 - u * u), 0.825 * u]
const bottom = 0.27
const clamp = (t) => Math.max(0, Math.min(1, t))
function side(x, y) {
  const fender = Math.exp(-(((Math.abs(x) - 1.38) / 0.47) ** 4))
  const shoulder = at(y, [
    [0.27, 0.848],
    [0.31, 0.873],
    [0.418, 0.898],
    [0.442, 0.889],
    [0.456, 0.87],
    [0.53, 0.875],
    [0.635, 0.896],
    [0.675, 0.904],
    [0.93, 0.906],
    [1.045, 0.892],
  ])
  const f = clamp((x - front(y, 0.82)) / 0.266),
    b = clamp((rear(y, 0.87) - x) / 0.265)
  const z = mix(0.87, mix(0.82, shoulder + 0.022 * fender, 1 - (1 - f) ** 2), 1 - (1 - b) ** 2)
  return mix(z, sill(x), clamp((y - 0.98) / (belt(x) - 0.98)) ** 1.65)
}
const openArch = [
  [0.27, 0.449],
  [0.405, 0.451],
  [0.535, 0.426],
  [0.685, 0.369],
  [0.785, 0.3],
  [0.819, 0.238],
  [0.841, 0.125],
  [0.844, 0],
]
const levels = [
  bottom,
  0.31,
  0.405,
  0.42,
  0.444,
  0.459,
  0.522,
  0.535,
  0.63,
  0.667,
  0.685,
  0.73,
  0.785,
  0.819,
  0.841,
  0.844,
  0.877,
  0.926,
  0.98,
  1.015,
  1.047,
]
const centers = [-1.345, 1.345]
function shell(k) {
  const { grid, strip, line, m, box, patch } = k
  const row = (f, w, y) => samples(54, (u) => [f(y, (2 * u - 1) * w), y, (2 * u - 1) * w])
  const cap = (f, w, ys, split) => {
    for (let j = 1; j < ys.length; j++)
      strip(ys[j] <= split ? m.gloss : m.paint, row(f, w, ys[j - 1]), row(f, w, ys[j]))
  }
  cap(front, 0.82, levels, 0.405)
  cap(rear, 0.87, [...levels, 1.12, 1.225, 1.29], 0.522)
  box(m.black, [0, 0.313, 0], [4.14, 0.136, 1.234], 0.04)
  for (const s of [-1, 1]) {
    // Split side panels at the wheel openings. Continue above both arches.
    const panel = (x, y, off = 0) => [x, y, s * (side(x, y) + off)]
    const edges = (y) => {
      const w = at(y, openArch)
      return [
        [front(y, 0.82), -1.345 - w],
        [-1.345 + w, 1.345 - w],
        [1.345 + w, rear(y, 0.87)],
      ]
    }
    for (let n = 0; n < 3; n++) {
      for (let j = 1; j < levels.length; j++) {
        const y = levels[j],
          a = levels[j - 1]
        const skin = n === 0 ? 0.405 : n === 1 ? 0.444 : 0.522
        const edge = (h) => samples(n === 1 ? 68 : 18, (u) => panel(mix(...edges(h)[n], u), h))
        strip(y <= skin ? m.gloss : m.paint, edge(a), edge(y))
      }
    }
    // Shoulder panels rise gradually towards the rear lamp.
    grid(m.paint, 144, 9, (u, v) => {
      const x = mix(nose, 2.152, u)
      const y = mix(1.047, belt(x), v)
      return panel(x + (rear(y, 0.87) - 2.152) * clamp((x - 1.89) / 0.262), y)
    })
    for (const cx of centers) {
      const contour = openArch
        .slice(0, -1)
        .map(([h, w]) => [cx - w, h])
        .concat(
          [[cx, 0.844]],
          openArch
            .slice(0, -1)
            .reverse()
            .map(([h, w]) => [cx + w, h]),
        )
      const ring = (width, d) =>
        contour.map(([x, y]) => {
          const a = Math.atan2(y - 0.355, x - cx)
          return panel(x + width * Math.cos(a), y + width * Math.max(0, Math.sin(a)), d)
        })
      const inner = contour.map(([x, y]) => [x, y, s * 0.594])
      strip(m.black, inner, ring(0, 0.009))
      patch(m.black, inner)
      strip(m.gloss, ring(0, 0.009), ring(0.022, 0.021))
      strip(m.gloss, ring(0.022, 0.021), ring(0.068, 0.011))
      strip(m.dark, ring(0.068, 0.011), ring(0.077, -0.01))
      strip(m.dark, ring(0, 0.009), ring(-0.004, -0.018))
      line(m.dark, ring(0.073, 0.009), 0.003)
    }
    // Lower scuff guards and the rising crease across the two doors.
    const crease = [
      [-0.92, 0.4],
      [-0.81, 0.43],
      [-0.675, 0.46],
      [-0.35, 0.469],
      [0.52, 0.493],
      [0.635, 0.485],
      [0.77, 0.449],
      [0.9, 0.438],
    ]
    strip(
      m.gloss,
      crease.map(([x, y]) => panel(x, y, 0.014)),
      crease.map(([x]) => panel(x, 0.346, 0.017)),
    )
    strip(
      m.dark,
      crease.map(([x]) => panel(x, 0.346, 0.017)),
      crease.map(([x]) => panel(x, 0.287, 0.007)),
    )
    strip(
      m.paint,
      crease.map(([x, y]) => panel(x, y + 0.009, 0.016)),
      crease.map(([x, y]) => panel(x, y + 0.034, 0.004)),
    )
    for (const path of [
      [
        [-0.96, 1.16],
        [-0.87, 1.032],
        [-0.841, 0.93],
        [-0.837, 0.693],
        [-0.817, 0.44],
        [-0.764, 0.32],
      ],
      [
        [0.231, belt(0.231)],
        [0.195, 1.019],
        [0.185, 0.72],
        [0.181, 0.44],
        [0.19, 0.32],
      ],
      [
        [1.17, belt(1.17)],
        [1.214, 1.143],
        [1.231, 0.98],
        [1.218, 0.918],
        [1.082, 0.884],
        [0.948, 0.809],
        [0.86, 0.598],
        [0.801, 0.448],
        [0.767, 0.344],
      ],
    ]) {
      for (let i = 1; i < path.length; i++) {
        const [x, y] = path[i - 1],
          [x1, y1] = path[i]
        line(
          m.seam,
          samples(10, (u) => {
            const py = mix(y, y1, u)
            return panel(mix(x, x1, u), py, py < 0.466 ? 0.018 : 0.002)
          }),
          0.0025,
        )
      }
    }
    for (const x of [0.046, 1.01]) {
      const y = belt(x) - 0.117,
        z = side(x, y)
      k.oval(m.gunmetal, [x, y, s * z], [0.092, 0.036, 0.007])
      k.oval(m.paint, [x, y + 0.002, s * (z + 0.004)], [0.091, 0.034, 0.007])
      k.oval(m.dark, [x, y, s * (z + 0.009)], [0.077, 0.016, 0.008])
      const grip = box(m.paint, [x, y + 0.004, s * (z + 0.021)], [0.199, 0.031, 0.031], 0.015)
      grip.rotation.z = 0.06
      box(m.gloss, [x + 0.066, y + 0.009, s * (z + 0.037)], [0.013, 0.005, 0.002], 0.001)
    }
    // Body-colour mirrors on gloss black plinths.
    line(
      m.gloss,
      [
        [-0.71, 1.105, s * 0.849],
        [-0.686, 1.16, s * 0.923],
        [-0.656, 1.181, s * 0.971],
      ],
      0.032,
    )
    k.oval(m.gloss, [-0.669, 1.198, s * 0.979], [0.091, 0.069, 0.122])
    k.oval(m.paint, [-0.678, 1.225, s * 0.979], [0.086, 0.053, 0.116])
    k.oval(m.gloss, [-0.612, 1.209, s * 0.981], [0.028, 0.06, 0.106])
    k.oval(m.metal, [-0.604, 1.211, s * 0.981], [0.04, 0.053, 0.097])
    line(
      m.metal,
      samples(15, (t) => [
        -0.669 - 0.094 * Math.cos(t * 1.34),
        1.196 + 0.006 * t,
        s * (0.977 + 0.121 * Math.sin(t * 1.34)),
      ]),
      0.006,
    )
    // Smoked wrap-around lamps.
    const band = (mat, rows, d) => {
      const points = (i) => rows.map(([x, a, b]) => panel(x, i === 1 ? a : b, d))
      strip(mat, points(1), points(2))
    }
    band(
      m.black,
      [
        [1.811, 1.078, 1.078],
        [1.919, 1.19, 1.083],
        [1.982, 1.24, 1.087],
        [2.05, 1.251, 1.092],
        [2.116, 1.251, 1.098],
        [2.164, 1.25, 1.1],
      ],
      0.008,
    )
    band(
      m.ruby,
      [
        [1.906, 1.116, 1.112],
        [1.987, 1.218, 1.121],
        [2.067, 1.23, 1.132],
        [2.125, 1.234, 1.13],
        [2.166, 1.23, 1.147],
      ],
      0.014,
    )
    band(
      m.red,
      [
        [1.966, 1.187, 1.18],
        [2.034, 1.212, 1.184],
        [2.122, 1.214, 1.178],
        [2.17, 1.214, 1.175],
      ],
      0.02,
    )
    if (s === -1)
      line(
        m.seam,
        samples(48, (t) => {
          const q = t * Math.PI * 2
          const f = (a) => Math.sign(a) * Math.pow(Math.abs(a), 0.39)
          return panel(1.54 + 0.121 * f(Math.cos(q)), 1.105 + 0.078 * f(Math.sin(q)), 0.003)
        }),
        0.002,
      )
  }
  // Crown and pressed ridges of the bonnet.
  const hood = (u, t) => {
    const w = Math.abs(u),
      c = cowl(u)
    const x = mix(front(1.047, 0.82 * u), c[0], t)
    const along = mix(nose, -0.96, t)
    const z = sill(along) * u
    const ridge = at(w, [
      [0, 0],
      [0.45, 0],
      [0.57, 0.028],
      [0.75, 0.036],
      [0.85, 0.032],
      [0.93, 0.024],
      [1, 0],
    ])
    const y =
      belt(along) + 0.021 * t * (1 - u * u) + Math.sin(t * Math.PI) * (0.019 * (1 - u * u) + ridge)
    return [x, y, z]
  }
  grid(m.paint, 72, 22, (i, t) => hood(i * 2 - 1, t))
  line(
    m.seam,
    samples(60, (t) => hood(t * 2 - 1, 0)),
    0.003,
  )
  for (const s of [-1, 1])
    line(
      m.seam,
      samples(32, (t) => hood(s * 0.93, t)),
      0.003,
    )
}
export function makePearl() {
  const kit = { ...makeKit(), front, rear, belt, sill, cowl, side }
  shell(kit)
  addCabin(kit)
  addNose(kit)
  addRear(kit)
  const model = batchParts(kit.body)
  model.add(makeWheels())
  return model
}
