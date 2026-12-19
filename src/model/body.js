import { addMirror } from './mirrors'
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
  0.036 * (Math.abs(z) / 0.87) ** 2 -
  0.037 * (Math.abs(z) / 0.87) ** 12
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
    [0.405, 0.892],
    [0.444, 0.89],
    [0.535, 0.878],
    [0.685, 0.893],
    [0.844, 0.901],
    [0.926, 0.906],
    [0.98, 0.902],
    [1.047, 0.889],
  ])
  const f = clamp((x - front(y, 0.82)) / 0.266),
    b = clamp((rear(y, 0.87) - x) / 0.265)
  // The lower door crease rises sharply towards the rear wheel.
  const door = clamp((0.85 - Math.abs(x)) / 0.27)
  const dy = y - (0.598 + 0.115 * x)
  const fold = at(dy, [
    [-0.11, 0],
    [-0.047, -0.012],
    [-0.016, -0.016],
    [0.016, 0.003],
    [0.072, 0.006],
    [0.21, 0],
  ])
  const flank = shoulder + 0.024 * fender + (door > 0 ? door * fold : 0)
  const z = mix(0.87, mix(0.82, flank, 1 - (1 - f) ** 2), 1 - (1 - b) ** 3)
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
  0.5,
  0.522,
  0.535,
  0.58,
  0.63,
  0.667,
  0.685,
  0.74,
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
      const skin = [0.405, 0.405, 0.522][n]
      const joints = levels.indexOf(skin)
      const part = (mat, heights) => {
        const count = heights.length - 1
        grid(mat, n === 1 ? 88 : 20, count, (u, v) => {
          const y = heights[Math.round(v * count)]
          const x = mix(...edges(y)[n], u)
          return panel(x, y)
        })
      }
      part(m.gloss, levels.slice(0, joints + 1))
      const heights = levels.slice(joints)
      if (n === 1) {
        // Resolve the diagonal fold without adding vertices to the bumpers.
        for (let j = 0; j < 25; j++) heights.push(0.462 + j * 0.013)
        heights.sort((a, b) => a - b)
        for (let i = heights.length - 1; i > 0; i--)
          if (heights[i] - heights[i - 1] < 0.0001) heights.splice(i, 1)
      }
      part(m.paint, heights)
    }
    // Shoulder panels rise gradually towards the rear lamp.
    grid(m.paint, 144, 9, (u, v) => {
      const x = mix(nose, 2.152, u)
      const y = mix(1.047, belt(x), v)
      return panel(x + (rear(y, 0.87) - 2.152) * clamp((x - 1.89) / 0.262), y)
    })
    for (const cx of centers) {
      const lip = levels.filter((y) => y < 0.844).map((y) => [y, at(y, openArch)])
      const contour = lip
        .map(([h, w]) => [cx - w, h])
        .concat(
          [[cx, 0.844]],
          lip
            .slice()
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
      strip(m.dark, ring(0.068, 0.011), ring(0.077, 0.001))
      strip(m.paint, ring(0.077, 0.001), ring(0.109, -0.003))
      strip(m.dark, ring(0, 0.009), ring(-0.004, -0.018))
      line(m.dark, ring(0.073, 0.009), 0.003)
    }
    // Lower scuff guards and the rising crease across the two doors.
    const crease = [
      [-0.885, 0.416],
      [-0.826, 0.419],
      [-0.765, 0.439],
      [-0.651, 0.473],
      [-0.532, 0.481],
      [0.427, 0.502],
      [0.522, 0.502],
      [0.577, 0.493],
      [0.684, 0.451],
      [0.836, 0.435],
      [0.887, 0.422],
    ]
    const edge = (dy, d, fixed = false) => crease.map(([x, y]) => panel(x, (fixed ? 0 : y) + dy, d))
    strip(m.paint, edge(0.032, -0.002), edge(0.01, 0.008))
    strip(m.seam, edge(0.01, 0.008), edge(0.005, 0.009))
    strip(m.gloss, edge(0.005, 0.009), edge(-0.005, 0.019))
    strip(m.gloss, edge(-0.005, 0.019), edge(0.39, 0.018, true))
    strip(m.gloss, edge(0.39, 0.018, true), edge(0.351, 0.023, true))
    strip(m.dark, edge(0.351, 0.023, true), edge(0.282, 0.011, true))
    strip(m.black, edge(0.282, 0.011, true), edge(0.27, -0.002, true))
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
    addMirror(k, s)
    // The smoked lenses turn the rear corner, including the clear outer
    // seam between the lamp and painted quarter panel.
    const lamp = (mat, d, rows, top, bottom) => {
      const arc = (y) =>
        samples(7, (t) => [
          rear(y, 0.87) + d * Math.sin((t * Math.PI) / 2),
          y,
          s * (0.87 + d * Math.cos((t * Math.PI) / 2)),
        ])
      const edge = (i, y) => rows.map((row) => panel(row[0], row[i], d)).concat(arc(y))
      strip(mat, edge(1, top), edge(2, bottom))
    }
    lamp(
      m.black,
      0.008,
      [
        [1.766, 1.083, 1.082],
        [1.878, 1.197, 1.086],
        [1.922, 1.232, 1.088],
        [1.967, 1.247, 1.09],
        [2.04, 1.253, 1.093],
        [2.12, 1.251, 1.097],
      ],
      1.25,
      1.1,
    )
    lamp(
      m.smoke,
      0.011,
      [
        [1.803, 1.095, 1.095],
        [1.899, 1.197, 1.098],
        [1.96, 1.236, 1.1],
        [2.028, 1.242, 1.103],
        [2.12, 1.242, 1.107],
      ],
      1.24,
      1.11,
    )
    lamp(
      m.ruby,
      0.014,
      [
        [1.924, 1.137, 1.137],
        [1.989, 1.212, 1.142],
        [2.014, 1.228, 1.145],
        [2.053, 1.23, 1.144],
        [2.13, 1.23, 1.144],
      ],
      1.23,
      1.143,
    )
    lamp(
      m.red,
      0.019,
      [
        [1.947, 1.153, 1.153],
        [2.006, 1.206, 1.159],
        [2.033, 1.214, 1.163],
        [2.08, 1.214, 1.17],
        [2.123, 1.214, 1.174],
      ],
      1.214,
      1.175,
    )
    strip(
      m.ruby,
      [panel(2.045, 1.216, 0.021), panel(2.085, 1.216, 0.021)],
      [panel(2.109, 1.126, 0.022), panel(2.145, 1.126, 0.021)],
    )
    line(m.gunmetal, [panel(1.903, 1.109, 0.014), panel(2.087, 1.119, 0.014)], 0.002)
    // Small rear mudguards and the return of the bumper skirt.
    grid(m.gloss, 14, 7, (u, v) => {
      const y = mix(0.325, 0.521, v)
      return panel(mix(1.829, rear(y, 0.87), u), y, 0.001 + 0.013 * Math.sin(u * Math.PI))
    })
    strip(
      m.dark,
      [panel(1.805, 0.39, 0.018), panel(1.867, 0.355, 0.011)],
      [panel(1.795, 0.22, 0.001), panel(1.871, 0.232, 0.001)],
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
      [0.38 + 0.11 * t, -0.007],
      [0.435 + 0.11 * t, 0.0],
      [0.51 + 0.11 * t, 0.041],
      [0.55 + 0.11 * t, 0.043],
      [0.74 + 0.065 * t, 0.047],
      [0.852 + 0.054 * t, 0.033],
      [0.94, 0.023],
      [1, 0],
    ])
    const y =
      belt(along) +
      0.021 * t * (1 - u * u) +
      Math.sin(t * Math.PI) ** 0.78 * (0.014 * (1 - u * u) + ridge)
    return [x, y, z]
  }
  grid(m.paint, 108, 24, (i, t) => hood(i * 2 - 1, t))
  line(
    m.seam,
    samples(60, (t) => hood(t * 2 - 1, 0)),
    0.003,
  )
  for (const s of [-1, 1])
    line(
      m.seam,
      samples(32, (t) => hood(s * (0.78 + 0.16 * t), t)),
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
