import { addDoorSkins } from './doors'
import { at, batchParts, makeKit, mix, samples } from './parts'
import { addRear, smokedOptics } from '../pearlRear'
import { addCabin } from './cabin'
import { addEngine } from './engine'
import { addDashboard } from './dashboard'
import { addSeats } from './seats'
import { addInterior } from './interior'
import { addNose } from './nose'
import { addPlate } from './plate'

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
  // The pressed crease rises from the back of the arch into the pointed
  // lens. Roll the facet below it inward as it approaches the bumper.
  const diagonal = 1.06 + (x - 1.797) * 0.98 - y
  const facet =
    0.018 * clamp((x - 1.52) / 0.14) * clamp((2.07 - x) / 0.27) *
    clamp(diagonal / 0.16) * clamp((0.41 - diagonal) / 0.22)
  const flank = shoulder + 0.024 * fender + (door > 0 ? door * fold : 0) - facet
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
function shell(k, optics) {
  const { grid, strip, line, m, box, patch } = k
  const row = (f, w, y) => samples(54, (u) => [f(y, (2 * u - 1) * w), y, (2 * u - 1) * w])
  const cap = (f, w, ys, split) => {
    for (let j = 1; j < ys.length; j++)
      strip(ys[j] <= split ? m.gloss : m.paint, row(f, w, ys[j - 1]), row(f, w, ys[j]))
  }
  cap(front, 0.82, levels, 0.405)
  cap(rear, 0.87, levels.filter((h) => h < 0.705).concat(0.705), 0.522)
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
    for (const n of [0, 2]) {
      const joints = levels.indexOf(n === 0 ? 0.405 : 0.522)
      const part = (mat, heights) => {
        const count = heights.length - 1
        grid(mat, 20, count, (u, v) => {
          const y = heights[Math.round(v * count)]
          return panel(mix(...edges(y)[n], u), y)
        })
      }
      part(m.gloss, levels.slice(0, joints + 1))
      part(m.paint, levels.slice(joints))
    }
    addDoorSkins(k, s, panel, levels, edges, nose)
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
    // The long, pointed side lens turns the corner into the tailgate lamp.
    // Sample the bulged quarter at each height so the trim hugs the paint.
    function lamp(mat, depth, rows, top, bottom) {
      const last = rows.length - 1
      const surface = (i, v, d = depth) => {
        if (i <= last) {
          const [x, hi, lo] = rows[i]
          return panel(x, mix(lo, hi, v), d)
        }
        const t = ((i - last - 1) * Math.PI) / 14
        const y = mix(bottom, top, v)
        return [rear(y, 0.87) + d * Math.sin(t), y, s * (0.87 + d * Math.cos(t))]
      }
      grid(mat, last + 8, 6, (u, v) => surface(Math.round(u * (last + 8)), v))
      if (mat === m.black) {
        for (const v of [0, 1]) {
          const edge = (d) => rows.map((_, i) => surface(i, v, d))
          strip(m.gloss, edge(-0.002), edge(depth))
        }
      }
    }
    lamp(
      m.black,
      0.008,
      [
        [1.797, 1.068, 1.067],
        [1.861, 1.117, 1.072],
        [1.925, 1.171, 1.081],
        [1.991, 1.224, 1.09],
        [2.016, 1.243, 1.094],
        [2.044, 1.252, 1.097],
        [2.082, 1.254, 1.099],
        [2.122, 1.252, 1.1],
      ],
      1.25,
      1.1,
    )
    lamp(
      optics.smoke,
      0.011,
      [
        [1.829, 1.083, 1.083],
        [1.891, 1.131, 1.084],
        [1.954, 1.185, 1.095],
        [2.012, 1.228, 1.104],
        [2.042, 1.241, 1.107],
        [2.085, 1.244, 1.109],
        [2.127, 1.241, 1.11],
      ],
      1.24,
      1.11,
    )
    // Diagonal red light pipe over the smoked lower reflector. The open
    // ends of these layers match the corresponding rear optic radii.
    lamp(
      optics.ruby,
      0.014,
      [
        [1.9, 1.121, 1.121],
        [1.961, 1.171, 1.127],
        [2.024, 1.217, 1.132],
        [2.053, 1.226, 1.136],
        [2.092, 1.23, 1.14],
        [2.131, 1.23, 1.142],
      ],
      1.23,
      1.143,
    )
    lamp(
      optics.marker,
      0.019,
      [
        [1.922, 1.133, 1.133],
        [1.985, 1.181, 1.138],
        [2.033, 1.211, 1.142],
        [2.057, 1.217, 1.143],
        [2.094, 1.215, 1.163],
        [2.128, 1.214, 1.175],
      ],
      1.214,
      1.175,
    )
    const blade = (mat, start, end, lo, hi, depth) => {
      const edge = (offset) =>
        samples(10, (u) => panel(mix(start, end, u), mix(lo, hi, u) + offset, depth))
      strip(mat, edge(-0.004), edge(0.004))
    }
    blade(optics.clear, 1.934, 2.033, 1.106, 1.118, 0.014)
    blade(optics.ruby, 1.89, 2.012, 1.128, 1.21, 0.015)
    blade(optics.ruby, 1.973, 2.063, 1.145, 1.21, 0.02)
    // Small rear mudguards and the return of the bumper skirt.
    grid(m.gloss, 14, 7, (u, v) => {
      const y = mix(0.325, 0.522, v)
      return panel(mix(1.829, rear(y, 0.87), u), y, 0.001 + 0.013 * Math.sin(u * Math.PI))
    })
    strip(
      m.dark,
      [panel(1.805, 0.39, 0.018), panel(1.867, 0.355, 0.011)],
      [panel(1.795, 0.22, 0.001), panel(1.871, 0.232, 0.001)],
    )
    // Flush fuel door. Its upper edge follows the beltline and its sides
    // lean aft with the adjoining rear door. Form the seam on the curved
    // skin itself, including the shallow rolled edge of the painted lid.
    if (s === 1) {
      const rim = (inset, d) =>
        samples(80, (t) => {
          const q = t * 2 * Math.PI
          const round = (a) => Math.sign(a) * Math.abs(a) ** 0.365
          const u = round(Math.cos(q))
          const v = round(Math.sin(q))
          const x = 1.594 + (0.111 - inset) * u + 0.014 * v
          const y = 1.119 + (0.076 - inset) * v + 0.006 * u
          return panel(x, y, d)
        })
      strip(m.seam, rim(0, 0.0015), rim(0.0027, 0.0015))
      strip(m.paint, rim(0.0027, 0.0015), rim(0.005, 0.0023))
      strip(m.paint, rim(0.005, 0.0023), rim(0.012, 0))
    }
  }
  // Crown and pressed ridges of the bonnet.
  const hood = (u, t) => {
    const w = Math.abs(u),
      c = cowl(u)
    const x = mix(front(1.047, 0.82 * u), c[0], t)
    const along = mix(nose, -0.96, t)
    const z = sill(along) * u
    // The outer rail and the moving panel share this exact boundary. Keep
    // its original section at the fender while blending in the hood stamping.
    const rail = at(w, [
      [0.64 + 0.04 * t, 0.041],
      [0.74 + 0.052 * t, 0.042],
      [0.808 + 0.052 * t, 0.039],
      [0.91 + 0.022 * t, 0.022],
      [0.973, 0.008],
      [1, 0],
    ])
    const edge =
      belt(along) +
      0.021 * t * (1 - u * u) +
      Math.sin(t * Math.PI) ** 0.86 *
        (0.014 * (1 - u * u) + rail) *
        (0.45 + 0.55 * clamp((t - 0.066) / 0.13))
    if (w >= 0.765) return [x, edge, z]

    // A shallow centre plane runs into two diagonal folds. The folds die
    // away at the front lip and feather back into the windscreen cowl.
    const arc = 4 * t * (1 - t)
    const crest = 0.486 + 0.183 * t
    const rise = clamp((w - crest + 0.135) / 0.135)
    const wash = clamp((w - crest) / (0.765 - crest))
    const radius = Math.min(1, w / (crest - 0.135))
    const centre = mix(1.047, c[1], t) + arc * (0.023 - 0.009 * radius ** 2)
    const taper = clamp((t - 0.03) / 0.19)
    const fold = 0.039 * arc * taper * taper * (3 - 2 * taper) * rise * rise * (2.39 - 1.39 * rise)
    const y = mix(centre + fold, edge, wash * wash * (3 - 2 * wash))
    return [x, y, z]
  }
  // Split the fenders from the moving bonnet on the two pressed seams.
  for (const sign of [-1, 1]) {
    grid(m.paint, 18, 24, (i, t) => hood(sign * mix(0.765, 1, i), t))
  }
  k.section('hood', () => {
    grid(m.paint, 116, 24, (i, t) => hood((i * 2 - 1) * 0.765, t))
    line(
      m.seam,
      samples(60, (t) => hood((t * 2 - 1) * 0.765, 0)),
      0.003,
    )
    for (const s of [-1, 1])
      line(
        m.seam,
        samples(48, (t) => hood(s * 0.765, t)),
        0.002,
      )
  })
  addEngine(k, hood)
}
export function makePearl() {
  const kit = { ...makeKit(), front, rear, belt, sill, cowl, side }
  const optics = smokedOptics(kit.m)
  shell(kit, optics)
  addCabin(kit, optics)
  addNose(kit)
  addPlate(kit, 'front')
  addRear(kit, optics)
  addInterior(kit)
  const updateDashboard = addDashboard(kit)
  addSeats(kit)
  return { body: batchParts(kit.body), updateDashboard }
}
