import { smokedPane } from './glazing.js'
import { at, mix, samples } from './parts'
import { addAwdBadge } from './lettering.js'
import { addMirror } from './mirrors'
import { addDoorTrim } from './doorTrim'

// Aperture edges on the stamped body from rocker to glass. Share the same
// stations across the jambs, weatherstrips, painted skins and interior trim.
const profiles = [
  [
    [0.31, -0.76],
    [0.44, -0.792],
    [0.69, -0.836],
    [0.93, -0.841],
    [1.047, -0.859],
  ],
  [
    [0.31, 0.19],
    [0.44, 0.181],
    [0.72, 0.185],
    [1.019, 0.195],
    [1.047, 0.201],
  ],
  [
    [0.31, 0.766],
    [0.448, 0.8],
    [0.598, 0.845],
    [0.785, 0.923],
    [0.819, 0.967],
    [0.884, 1.082],
    [0.918, 1.202],
    [0.98, 1.211],
    [1.047, 1.194],
  ],
]
const joint = [-0.83, 0.227, 1.11]
const cutoff = 1.047
const seam = (i, y) => at(y, profiles[i])
const latchHeight = (index) => (index === 1 ? 0.835 : 0.745)
const name = (n, s) => (n ? 'rear' : 'front') + (s > 0 ? 'Left' : 'Right')
const clamp = (t) => Math.max(0, Math.min(1, t))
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
const trim = [
  [0.032, -0.002],
  [0.01, 0.008],
  [0.005, 0.009],
  [-0.005, 0.019],
  [0.39, 0.018],
  [0.351, 0.023],
  [0.282, 0.011],
  [0.27, -0.002],
]

// Pearl's painted side guards run uphill just below the shoulder. Keep the
// ends at the door gap square, with swept tips toward the two wheel arches.
function sideMolding({ m, strip, patch }, panel, rear) {
  const profile = [
    [0.015, -0.002],
    [0.015, 0.004],
    [0.012, 0.008],
    [-0.006, 0.013],
    [-0.009, 0.012],
    [-0.015, 0.005],
    [-0.015, -0.002],
  ]
  const rows = profile.map(([dy, depth]) => {
    const inset = Math.max(0, depth) * 0.32
    const jointX = seam(1, 0.84 + dy)
    const a = rear ? jointX + 0.006 : -0.789 - dy * 0.65
    const b = rear ? 0.89 + dy * 0.65 : jointX - 0.006
    return samples(22, (u) => {
      const x = mix(a + inset, b - inset, u)
      return panel(x, 0.833 + 0.038 * x + dy, depth)
    })
  })
  for (let j = 1; j < rows.length; j++) strip(m.paint, rows[j - 1], rows[j])
  for (const end of [0, -1]) patch(m.paint, rows.map((row) => row.at(end)))
}

export function addDoorSkins(k, s, panel, levels, edges, nose, crown, outer) {
  const { m, strip, grid, box, line, belt, side } = k
  const heights = [
    ...new Set([
      ...levels,
      ...profiles.flat().map((p) => p[0]),
      ...samples(24, (u) => 0.462 + u * 0.312),
    ]),
  ].sort((a, b) => a - b)
  // Each row crosses the fixed front fender, both doors, and rear quarter.
  function bounds(i, y) {
    if (i === -1) return edges(y)[1][0]
    if (i === 3) return edges(y)[1][1]
    return seam(i, y)
  }
  // Distribute vertices evenly across each fixed fender, including
  // the join above the axle where the two lower panels meet.
  const columns = (i) => {
    if (i === 0 || i === 1) return 39
    const [a, b] = edges(crown)[i < 0 ? 0 : 2]
    return Math.round(outer * (bounds(i + 1, crown) - bounds(i, crown)) / (b - a))
  }
  const span = (i, lo, hi, mat) => {
    const h = heights.filter((y) => y >= lo && y <= hi)
    const n = columns(i)
    const sheet = grid(mat, n, h.length - 1, (u, v) => {
      const y = h[Math.round((h.length - 1) * v)]
      return panel(mix(bounds(i, y), bounds(i + 1, y), u), y)
    })
    if ((i < 0 || i === 2) && mat === m.paint) sheet.geometry.userData.fender = true
  }
  const rise = (i, v) => mix(seam(i, cutoff), joint[i], v)
  function shoulder(i) {
    const x0 = (v) => (i < 0 ? nose : rise(i, v))
    const x1 = (v) => (i === 2 ? 2.152 : rise(i + 1, v))
    // From the wheel opening to the beltline the fender is one continuous
    // sheet. Splitting it at the axle produced a step in the reflection.
    const rows = i < 0 || i === 2 ? heights.filter((y) => y >= crown && y < cutoff) : []
    const n = rows.length + 10
    const width = rows.length ? outer + columns(i) : columns(i)
    const sheet = grid(m.paint, width, n, (u, t) => {
      const row = Math.round(n * t)
      if (row < rows.length) {
        const y = rows[row]
        if (row === 0) {
          const col = Math.round(u * width)
          const [a, b, c] = i < 0
            ? [...edges(y)[0], seam(0, y)]
            : [seam(2, y), ...edges(y)[2]]
          const split = i < 0 ? outer : width - outer
          const x = col < split ? mix(a, b, col / split) : mix(b, c, (col - split) / (width - split))
          return panel(x, y)
        }
        const a = i < 0 ? edges(y)[0][0] : seam(2, y)
        const b = i < 0 ? seam(0, y) : edges(y)[2][1]
        return panel(mix(a, b, u), y)
      }
      const v = (row - rows.length) / 10
      const x = mix(x0(v), x1(v), u)
      const y = mix(cutoff, belt(x), v)
      return panel(x + (k.quarterEnd(y) - 2.152) * clamp((x - 1.89) / 0.262), y)
    })
    if (rows.length) sheet.geometry.userData.fender = true
  }
  function scuff(i) {
    const rows = trim.map(([h, d], j) =>
      samples(i === -1 || i === 2 ? 10 : 32, (u) => {
        const y = (x) => (j < 4 ? at(x, crease) + h : h)
        const edge = (n) => {
          if (n < 0) return -0.885
          if (n === 3) return 0.887
          let x = seam(n, 0.405)
          for (let it = 0; it < 3; it++) x = seam(n, y(x))
          return x
        }
        const x = mix(edge(i), edge(i + 1), u)
        return panel(x, y(x), d)
      }),
    )
    for (let j = 0; j < rows.length - 1; j++) {
      const mat = [m.paint, m.seam, m.gloss, m.gloss, m.gloss, m.dark, m.black][j]
      if (i >= 0 && i <= 1 && j >= 5) {
        if (j === 5)
          strip(
            mat,
            rows[j],
            samples(32, (u) => panel(mix(seam(i, 0.31), seam(i + 1, 0.31), u), 0.31, 0.014)),
          )
        continue
      }
      strip(mat, rows[j], rows[j + 1])
    }
    return rows
  }
  for (const i of [-1, 2]) {
    span(i, 0.27, 0.405, m.gloss)
    span(i, 0.405, crown, m.paint)
    shoulder(i)
    k.assembly('chassisRockerEnd', () => scuff(i))
  }
  for (let i = 0; i < 2; i++) {
    const thresholdStart = k.body.children.length
    span(i, 0.27, 0.31, m.gloss)
    const threshold = (y, z) => samples(22, (u) => [mix(seam(i, 0.31), seam(i + 1, 0.31), u), y, s * z])
    strip(m.black, threshold(0.27, 0.615), threshold(0.27, 0.857))
    strip(m.dark, threshold(0.27, 0.857), threshold(0.31, 0.887))
    strip(m.dark, threshold(0.31, 0.887), threshold(0.314, 0.788))
    strip(m.paint, threshold(0.314, 0.788), threshold(0.413, 0.779))
    strip(m.paint, threshold(0.413, 0.779), threshold(0.425, 0.755))
    strip(m.dark, threshold(0.425, 0.755), threshold(0.425, 0.589))
    line(m.black, threshold(0.422, 0.774), 0.009)
    const center = i ? 0.474 : -0.255
    box(m.dark, [center, 0.432, s * 0.724], [i ? 0.397 : 0.69, 0.021, 0.094], 0.009)
    for (const dz of [-0.019, 0, 0.019])
      box(m.seam, [center, 0.443, s * (0.725 + dz)], [i ? 0.353 : 0.641, 0.002, 0.002], 0)
    for (const piece of k.body.children.slice(thresholdStart)) piece.userData.assembly = 'chassisThreshold'
    k.section(name(i, s), () => {
      span(i, 0.31, 0.405, m.gloss)
      span(i, 0.405, cutoff, m.paint)
      shoulder(i)
      let rocker
      k.assembly('doorGarnish', () => { rocker = scuff(i) })
      k.assembly('sideMolding', () => sideMolding(k, panel, i === 1))
      if (i === 1) {
        const badgeY = 0.534
        k.assembly('awd', () => addAwdBadge(k, panel, s, seam(2, badgeY) - 0.125, badgeY))
      }
      // Narrow perimeter welds return from the outer skin into the door.
      const wall = (j, d = 0) => {
        // Follow the actual rocker edge. Its height varies along the car,
        // so a fixed offset buries the door gap under the raised trim.
        const edge = rocker.map((row) => row.at(j === i ? 0 : -1))
        const cross = trim[1][1] / (trim[1][1] - trim[0][1])
        const flush = edge[1].map((v, n) => mix(v, edge[0][n], cross))
        const p = [panel(seam(j, 0.31), 0.31, 0.014 + d)]
        for (const [x, y, z] of [...edge.slice(1, 6).reverse(), flush])
          p.push([x, y, z + s * d])
        for (const y of heights)
          if (y > flush[1]) p.push(panel(seam(j, y), y, d))
        for (let n = 1; n <= 10; n++) {
          const x = rise(j, n / 10)
          p.push(panel(x, mix(cutoff, belt(x), n / 10), d))
        }
        return p
      }
      for (const j of [i, i + 1]) {
        const p = wall(j)
        const back = p.map(([x, y, z]) => [
          x + (j === i ? 0.024 : -0.024),
          y,
          s * Math.min(0.807, Math.abs(z) - 0.033),
        ])
        strip(m.paint, p, back)
        line(m.seam, wall(j, 0.001), 0.0022)
        line(m.black, back, 0.0045).userData.assembly = 'doorEdgeSeal'
      }
      // Fit the edge latch to the slanted rear return of each door.
      const latch = (dy, t, d) => {
        const y = latchHeight(i + 1) + dy
        const x = seam(i + 1, y)
        return [x - 0.024 * (1 - t) + d, y, s * mix(0.807, side(x, y), t)]
      }
      const plate = (mat, height, start, end, depth) =>
        strip(
          mat,
          [start, end].map((t) => latch(-height, t, depth)),
          [start, end].map((t) => latch(height, t, depth)),
        )
      const latchStart = k.body.children.length
      plate(m.gunmetal, 0.034, 0.015, 0.422, 0.0012)
      plate(m.black, 0.011, 0, 0.377, 0.002)
      for (const dy of [-0.023, 0.023]) {
        k.patch(
          m.metal,
          samples(6, (t) =>
            latch(
              dy + 0.004 * Math.cos(2 * Math.PI * t),
              0.257 + 0.04 * Math.sin(2 * Math.PI * t),
              0.002,
            ),
          ).slice(0, 6),
        )
      }
      for (const piece of k.body.children.slice(latchStart)) piece.userData.assembly = 'doorLatch'
      const bottom = (d) => samples(24, (u) => panel(mix(seam(i, 0.31), seam(i + 1, 0.31), u), 0.31, d))
      strip(m.dark, bottom(0.016), bottom(-0.061))
      const beltline = (d) =>
        samples(24, (u) => {
          const x = mix(joint[i], joint[i + 1], u)
          return panel(x, belt(x), d)
        })
      strip(m.dark, beltline(0.001), beltline(-0.052))
      const x = i ? 1.01 : 0.046,
        y = belt(x) - 0.117,
        z = side(x, y)
      k.oval(m.gunmetal, [x, y, s * z], [0.092, 0.036, 0.007])
      k.oval(m.paint, [x, y + 0.002, s * (z + 0.004)], [0.091, 0.034, 0.007])
      k.oval(m.dark, [x, y, s * (z + 0.009)], [0.077, 0.016, 0.008])
      // Black handle covers sit proud of the pearl-painted finger recess.
      k.assembly('handle', () => {
        for (const end of [-1, 1])
          k.oval(
            m.gloss,
            [x + end * 0.078, y + 0.004 + end * 0.005, s * (z + 0.01)],
            [0.026, 0.017, 0.021],
          )
        const grip = box(m.gloss, [x, y + 0.004, s * (z + 0.024)], [0.199, 0.036, 0.033], 0.016)
        grip.rotation.z = 0.06
        box(m.gunmetal, [x + 0.066, y + 0.009, s * (z + 0.041)], [0.013, 0.005, 0.002], 0.001)
      })
      if (i === 0) k.assembly('mirror', () => addMirror(k, s))
      k.assembly('doorCard', () => liner(k, s, i, heights, rise))
    })
  }
  // Fixed, stepped door jambs and centre pillar. The dark inner edge follows
  // the seals, with a painted channel visible when either door swings away.
  for (let j = 0; j < 3; j++) {
    const wall = heights.filter((y) => y >= 0.31).map((y) => [seam(j, y), y])
    for (let v = 1; v <= 10; v++) {
      const x = rise(j, v / 10)
      wall.push([x, mix(cutoff, belt(x), v / 10)])
    }
    const p = (offset, z) =>
      wall.map(([x, y]) => {
        // Keep the inner stamping clear of the wheel tubs.
        const [front, rear] = edges(y)[1]
        return [Math.max(front + 0.02, Math.min(rear - 0.02, x + offset)), y, s * z]
      })
    const out = wall.map(([x, y]) => panel(x, y, -0.001))
    if (j === 0 || j === 2) strip(m.paint, out, p(0, 0.796))
    const lo = -0.058,
      hi = 0.058
    strip(m.paint, p(lo, 0.796), p(hi, 0.796))
    for (const x of [lo, hi]) {
      strip(m.paint, p(x, 0.796), p(x, 0.759))
      strip(m.dark, p(x, 0.759), p(x, 0.699))
      line(m.black, p(x, 0.763), 0.009)
    }
    strip(m.dark, p(lo, 0.699), p(hi, 0.699))
    if (j < 2) {
      for (const y of [0.55, 0.918]) {
        const x = seam(j, y)
        k.assembly('doorHingeBase:' + name(j, s), () => {
          box(m.paint, [x, y, s * 0.811], [0.06, 0.074, 0.045], 0.005)
          box(m.gunmetal, [x + 0.013, y, s * 0.836], [0.033, 0.046, 0.009], 0.003)
        })
      }
    }
    if (j > 0) {
      const y = latchHeight(j)
      const x = seam(j, y)
      const striker = 'doorStriker:' + name(j - 1, s)
      box(m.gunmetal, [x - 0.021, y, s * 0.8], [0.036, 0.056, 0.011], 0.004).userData.assembly = striker
      line(
        m.metal,
        [
          [x - 0.026, y - 0.016, s * 0.804],
          [x - 0.026, y - 0.016, s * 0.825],
          [x - 0.026, y + 0.016, s * 0.825],
          [x - 0.026, y + 0.016, s * 0.804],
        ],
        0.003,
      ).userData.assembly = striker
    }
  }
}

// Carry the inner door trim on the same hinges as the painted skins.
function liner(k, s, i, heights, rise) {
  const { m, strip, belt } = k
  const rows = heights.filter((y) => y >= 0.31).map((y) => [seam(i, y), seam(i + 1, y), y])
  for (let v = 1; v <= 10; v++) rows.push([rise(i, v / 10), rise(i + 1, v / 10), 0, v / 10])
  function section(u, z, pad = 0.054) {
    return rows.map(([left, right, y, v]) => {
      const x = mix(left + pad, right - pad, u)
      return [x, y || mix(cutoff, belt(x), v), s * z]
    })
  }
  const inset = (u, z) => section(u, z, 0.021)
  // In inspection the actual perforated inner pressing takes this sheet's place.
  strip(m.paint, inset(0, 0.805), inset(1, 0.805)).userData.assembly = 'occlusion'
  const trim = (u, z, pad) => section(u, z, pad).slice(2)
  for (const n of [0, 1]) {
    strip(m.dark, trim(n, 0.807, 0.036), trim(n, 0.772, 0.054))
    strip(m.dark, trim(n, 0.772, 0.054), trim(n, 0.755, 0.062))
  }
  strip(m.dark, trim(0, 0.755, 0.062), trim(1, 0.755, 0.062))
  const across = (end, z) => samples(14, (u) => trim(u, z, 0.054).at(end))
  strip(m.dark, across(-1, 0.807), across(-1, 0.752))
  strip(m.dark, across(0, 0.807), across(0, 0.752))
  addDoorTrim(k, s, !!i)
}

const frontWindow = [
  [-0.83, 1.158],
  [-0.699, 1.246],
  [-0.501, 1.363],
  [-0.297, 1.475],
  [-0.18, 1.523],
  [-0.064, 1.553],
  [0.07, 1.576],
  [0.227, 1.588],
]
const rearWindow = [
  [0.227, 1.588],
  [0.46, 1.596],
  [0.85, 1.601],
  [1.09, 1.598],
  [1.11, 1.597],
]
const quarter = [
  [1.11, 1.597],
  [1.17, 1.59],
  [1.216, 1.569],
  [1.318, 1.509],
  [1.438, 1.436],
  [1.509, 1.389],
  [1.534, 1.366],
  [1.543, 1.341],
  [1.536, 1.32],
  [1.505, 1.292],
  [1.461, 1.274],
  [1.428, 1.267],
]
// Auto Clover C029. Each external visor seats against the frame, curves
// out over the glass and rolls under at the free edge. Its flat upper
// flange follows the seal, leaving the painted A-pillar and roof exposed.
function rainGuard(kit, p, edge, depths) {
  const first = depths[0][0], last = depths.at(-1)[0]
  const rows = samples(Math.ceil((last - first) / 0.014), (t) => {
    const x = mix(first, last, t)
    // Blend the breaks between the straight window stations.
    const y = (at(x - 0.032, edge) + 2 * at(x, edge) + at(x + 0.032, edge)) / 4
    const depth = at(x, depths)
    const bow = Math.min(1, depth / 0.058)
    const curve = (h, out) => p(x, y - depth * h, 0.011 + bow * out)
    return [
      p(x, y, 0.006),
      curve(0, 0.001),
      curve(0.045, 0.003),
      curve(0.21, 0.005),
      curve(0.32, 0.011),
      curve(0.51, 0.017),
      curve(0.82, 0.021),
      curve(0.97, 0.021),
      curve(1, 0.02),
      curve(1, 0.017),
      curve(0.78, 0.017),
      curve(0.51, 0.013),
      curve(0.32, 0.007),
      p(x, y - depth * 0.21, 0.006),
    ]
  })
  kit.assembly('visor', () => kit.loft(kit.m.visor, rows))
}

export function addDoorGlass(k, s, { side, aPillar, roofY, nose, upper }) {
  const { strip, line, m, belt, grid } = k
  const p = (x, y, d = 0) => side(x, y, s, d)
  const top = [...frontWindow, ...rearWindow.slice(1)]
  // The tops of the door frames meet painted fixed roof rails.
  const roof = (x) => (x < nose ? aPillar(x) : roofY(x))
  const joins = [...upper.map(([x]) => x), ...top.map(([x]) => x)].sort((a, b) => a - b)
  const between = (lo, hi) => [lo, ...joins.filter((x, j) => x > lo && x < hi && x !== joins[j - 1]), hi]
  function fixed(points, base) {
    const row = (v, d) => points.map(([x, y]) => p(x, mix(base(x), y, v), d))
    for (let j = 0; j < 7; j++) {
      const a = j / 7,
        b = (j + 1) / 7
      strip(m.paint, row(a, 0), row(b, 0))
      strip(m.dark, row(a, -0.029), row(b, -0.029))
    }
    strip(m.dark, row(0, 0), row(0, -0.03))
    strip(m.dark, row(1, 0), row(1, -0.03))
  }
  fixed(
    between(upper[0][0], joint[0]).map((x) => [x, roof(x)]),
    belt,
  )
  const rail = between(joint[0], joint[2]).map((x) => [x, roof(x)])
  fixed(rail, (x) => at(x, top))
  const pillar = [[joint[2], roof(joint[2])], ...upper.filter(([x]) => x > joint[2])]
  fixed(pillar, belt)
  // Return the shoulder behind the pillar where their differently sampled
  // curves meet so no pinholes appear along the beltline at high zoom.
  const fold = (dy) => pillar.map(([x]) => p(x, belt(x) + dy, -0.004))
  strip(m.paint, fold(-0.012), fold(0.012))
  for (const i of [0, 2]) {
    const x = joint[i]
    const y0 = belt(x),
      y1 = at(x, top)
    const row = (d) => samples(9, (v) => p(x, mix(y0, y1, v), d))
    strip(m.dark, row(0), row(-0.032))
  }
  // Fixed B pillar under the overlapping black door mouldings.
  const post = (dx, d) =>
    samples(12, (v) => p(0.227 + dx, mix(belt(0.227) - 0.012, 1.599, v), d - 0.069 * (1 - v)))
  strip(m.dark, post(-0.044, -0.044), post(0.044, -0.044))
  strip(m.dark, post(-0.044, -0.016), post(0.044, -0.016))
  for (const sign of [-1, 1]) {
    strip(m.black, post(sign * 0.044, -0.016), post(sign * 0.044, -0.044))
    line(m.black, post(sign * 0.044, -0.017), 0.006)
  }
  // Offset the panes from the seals so daylight reaches open doors.
  for (const i of [0, 1])
    k.section(name(i, s), () => {
      const front = i === 0
      rainGuard(k, p, top, front ? [
        [-0.818, 0.007], [-0.768, 0.026], [-0.61, 0.054], [-0.32, 0.071],
        [-0.12, 0.073], [0.063, 0.068], [joint[1] - 0.004, 0.066],
      ] : [
        [joint[1] + 0.004, 0.066], [0.53, 0.065], [0.85, 0.063], [joint[2] - 0.004, 0.061],
      ])
      const xs = samples(46, (t) => mix(joint[i], joint[i + 1], t))
      const upperEdge = (x) => Math.max(belt(x) + 0.006, at(x, top))
      const flanks = front ? [-0.762, 0.149] : [0.314, 1.02]
      const glass = smokedPane(front ? 0.77 : 0.88)
      const topAt = (x, d) => p(x, upperEdge(x), d)
      const baseAt = (x, d) => p(x, belt(x) + 0.006, d)
      const glassLo = (x) => belt(x) + 0.026
      const glassHi = (x) => Math.max(glassLo(x), upperEdge(x) - 0.029)
      const glassXs = between(...flanks)
      function trim(d) {
        const left = between(joint[i], flanks[0]),
          right = between(flanks[1], joint[i + 1])
        for (const cut of [left, right]) {
          grid(m.gloss, cut.length - 1, 6, (u, v) => {
            const x = cut[Math.round(u * (cut.length - 1))]
            return p(x, mix(belt(x) + 0.006, upperEdge(x), v), d)
          })
        }
        strip(
          m.gloss,
          glassXs.map((x) => p(x, glassHi(x), d)),
          glassXs.map((x) => topAt(x, d)),
        )
        strip(
          m.gloss,
          glassXs.map((x) => baseAt(x, d)),
          glassXs.map((x) => p(x, glassLo(x), d)),
        )
      }
      const frameStart = k.body.children.length
      trim(0.006)
      trim(-0.019)
      const cap = (x, d) => samples(11, (v) => p(x, mix(belt(x) + 0.006, upperEdge(x), v), d))
      for (const x of [joint[i], joint[i + 1]]) strip(m.black, cap(x, 0.006), cap(x, -0.019))
      for (const piece of k.body.children.slice(frameStart)) piece.userData.assembly = 'doorFrame'
      for (const x of flanks) {
        strip(m.dark, cap(x, 0.006), cap(x, -0.019))
        line(m.black, cap(x, 0.008), 0.004).userData.assembly = 'glassRun'
      }
      const contour = between(joint[i], joint[i + 1])
      strip(
        m.black,
        contour.map((x) => topAt(x, 0.006)),
        contour.map((x) => topAt(x, -0.019)),
      )
      line(
        m.black,
        contour.map((x) => topAt(x, 0.006)),
        0.006,
      ).userData.assembly = 'doorEdgeSeal'
      line(
        m.gloss,
        xs.map((x) => baseAt(x, 0.007)),
        0.008,
      ).userData.assembly = 'beltMolding'
      for (const h of [glassLo, glassHi]) {
        const row = (d) => glassXs.map((x) => p(x, h(x), d))
        strip(m.dark, row(0.006), row(-0.019))
        line(m.black, row(0.007), 0.005).userData.assembly = 'glassRun'
      }
      // Split the continuous reflection at the actual division bar. Both
      // panes retain the same bent glass profile and shared surface shader.
      const cut = (v) => front ? -0.605 : mix(0.919, 0.929, v)
      const point = (x, v, d) => p(x, mix(glassLo(x), glassHi(x), v), d)
      for (const leading of [true, false]) {
        const xs = leading
          ? [...glassXs.filter((x) => x < cut(0)), cut(0)]
          : [cut(1), ...glassXs.filter((x) => x > cut(1))]
        const pane = grid(glass, xs.length - 1, 8, (u, v) => {
          const index = Math.round(u * (xs.length - 1))
          const x = index === (leading ? xs.length - 1 : 0) ? cut(v) : xs[index]
          return point(x, v, 0.003)
        })
        pane.userData.assembly = front === leading ? 'fixedPane' : 'doorPane'
      }
      line(
        m.black,
        samples(10, (v) => point(cut(v), v, 0.008)),
        front ? 0.006 : 0.008,
      ).userData.assembly = 'divisionBar'
    })
  // Fixed aft quarter light and floating roof trim remain with the body.
  function panel(mat, depth, rows) {
    // Shared vertices make the reflection flow across the entire pane.
    const n = rows.length - 1
    grid(mat, 3 * n, 12, (u, v) => {
      const j = Math.min(n - 1, Math.floor(u * n))
      const a = rows[j], b = rows[j + 1]
      const t = u * n - j
      return p(mix(a[0], b[0], t), mix(mix(a[1], b[1], t), mix(a[2], b[2], t), v), depth)
    })
  }
  const topEdge = quarter.slice(0, 8)
  // Only the little upswept end stays above the fixed quarter window.
  rainGuard(k, p, topEdge, [
    [joint[2] + 0.004, 0.061], [1.164, 0.057], [1.216, 0.047],
    [1.26, 0.031], [1.29, 0.016], [1.302, 0.006],
  ])
  const lowerEdge = quarter.slice(7).reverse()
  const sections = quarter.map(([x]) => x).sort((a, b) => a - b)
  panel(m.gloss, 0.006, sections.map((x) => [
    x, x < lowerEdge[0][0] ? belt(x) + 0.003 : at(x, lowerEdge), at(x, topEdge),
  ]))
  line(
    m.black,
    quarter.map(([x, y]) => p(x, y, 0.009)),
    0.006,
  )
  line(
    m.gloss,
    samples(17, (t) => {
      const x = mix(joint[2], 1.433, t)
      return p(x, belt(x) + 0.007, 0.007)
    }),
    0.008,
  )
  panel(smokedPane(1, 'quarter-glass'), 0.011, [
    [1.122, 1.55, 1.562],
    [1.164, 1.264, 1.554],
    [1.216, 1.267, 1.533],
    [1.32, 1.274, 1.479],
    [1.421, 1.279, 1.412],
    [1.467, 1.293, 1.383],
    [1.5, 1.316, 1.357],
    [1.509, 1.333, 1.342],
  ])
  return panel
}
