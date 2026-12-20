// Original exterior meshes for background traffic. Dimensions in metres,
// nose at -X. Axle locations, overhangs and greenhouse sections vary by model.
// Each roof station gives X, height at the crown, and half-width at the rail.
import * as T from 'three'

const models = [
  {
    name: 'Toyota Camry XV80',
    length: 4.92,
    width: 1.84,
    wheelbase: 2.825,
    radius: 0.337,
    sill: 0.15,
    nose: 0.745,
    cowl: 0.91,
    tail: 1.01,
    roof: [
      [-1.22, 0.91, 0.81],
      [-0.55, 1.325, 0.671],
      [-0.35, 1.403, 0.65],
      [0.14, 1.445, 0.652],
      [0.61, 1.424, 0.65],
      [0.93, 1.356, 0.628],
      [1.76, 1.005, 0.786],
    ],
  },
  {
    name: 'Honda Accord XI',
    length: 4.97,
    width: 1.86,
    wheelbase: 2.83,
    radius: 0.337,
    sill: 0.155,
    nose: 0.791,
    cowl: 0.922,
    tail: 1.028,
    roof: [
      [-1.145, 0.922, 0.805],
      [-0.48, 1.335, 0.671],
      [-0.254, 1.405, 0.646],
      [0.14, 1.447, 0.64],
      [0.62, 1.425, 0.63],
      [0.895, 1.368, 0.626],
      [1.953, 1.028, 0.78],
    ],
  },
  {
    name: 'Honda CR-V VI',
    length: 4.695,
    width: 1.866,
    wheelbase: 2.7,
    radius: 0.371,
    sill: 0.206,
    nose: 0.991,
    cowl: 1.072,
    tail: 1.116,
    roof: [
      [-1.183, 1.072, 0.84],
      [-0.564, 1.595, 0.708],
      [-0.393, 1.668, 0.707],
      [0.14, 1.685, 0.714],
      [1.459, 1.675, 0.72],
      [1.924, 1.627, 0.73],
      [2.232, 1.116, 0.819],
    ],
  },
  {
    name: 'Ford Focus Mk4',
    length: 4.39,
    width: 1.825,
    wheelbase: 2.7,
    radius: 0.319,
    sill: 0.143,
    nose: 0.737,
    cowl: 0.922,
    tail: 0.982,
    roof: [
      [-1.24, 0.922, 0.79],
      [-0.567, 1.375, 0.657],
      [-0.314, 1.436, 0.646],
      [0.15, 1.473, 0.64],
      [1.135, 1.456, 0.666],
      [1.599, 1.405, 0.635],
      [2.063, 0.982, 0.796],
    ],
  },
]

const black = 0x10141b,
  rubber = 0x1d2025,
  trim = 0x343a43,
  silver = 0xaab4c0
const glass = 0x203143,
  lamp = 0x721122,
  red = 0xff1526,
  led = 0xe0f6ff
const paint = -1
const mix = (a, b, t) => a + t * (b - a)
const sides = [-1, 1]

// Index vertices along each band for continuous curvature, and split them
// at the panel creases. Store a paint mask to share normals across liveries.
function buildMesh() {
  const xyz = [],
    colors = [],
    triangles = [],
    painted = []
  const rgb = new T.Color()
  function strip(color, a, b) {
    const start = xyz.length / 3
    if (color !== paint) rgb.setHex(color)
    for (let i = 0; i < a.length; i++) {
      const n = start + i * 2
      xyz.push(...a[i], ...b[i])
      if (color === paint) painted.push(n, n + 1)
      if (color === glass) {
        // A light sky reflection across smoked glass without a transparency pass.
        for (const [, height] of [a[i], b[i]]) {
          const light = Math.max(0, height - 0.86) * 0.13
          colors.push(rgb.r + light * 0.45, rgb.g + light * 0.71, rgb.b + light)
        }
      } else colors.push(rgb.r, rgb.g, rgb.b, rgb.r, rgb.g, rgb.b)
      if (i) triangles.push(n - 2, n - 1, n, n, n - 1, n + 1)
    }
  }
  function finish() {
    const geometry = new T.BufferGeometry()
    geometry.setIndex(triangles)
    geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.computeVertexNormals()
    return { geometry, painted }
  }
  return { strip, finish }
}

function coachwork(index) {
  const { strip, finish } = buildMesh()
  const { length, width, wheelbase, radius, sill, nose, cowl, tail, roof } = models[index]
  const suv = index === 2,
    hatch = index >= 2
  const half = length * 0.5,
    w = width * 0.5,
    axle = wheelbase * 0.5
  const start = roof[0][0],
    end = roof.at(-1)[0]
  const belt = (x) =>
    x < start
      ? mix(nose, cowl, Math.pow((x + half) / (start + half), 0.68))
      : mix(cowl, tail, Math.min(1, (x - start) / (end - start)))
  // Wrap the bumper, hood and lights around the same rounded corner.
  const shell = (x, y, z) => {
    const corner = Math.max(0, 1 - (half - Math.abs(x)) / 0.57)
    return [x - Math.sign(x) * corner * (0.219 * (z / w) ** 4 + 0.19 * (y - 0.55) ** 2), y, z]
  }
  const arch = radius + (suv ? 0.047 : 0.037)
  const cutout = (x) => {
    const dx = Math.abs(Math.abs(x) - axle)
    return dx > arch + 0.0001 ? sill : radius + Math.sqrt(Math.max(0, arch ** 2 - dx ** 2))
  }
  const xs = [-half, -half + 0.2, -half + 0.45, start, 0, end, half - 0.3, half]
  for (const sign of sides) {
    const x = sign * axle
    for (let i = 0; i <= 12; i++) xs.push(x + arch * Math.cos((Math.PI * i) / 12))
    xs.push(x - arch - 0.005, x + arch + 0.005)
  }
  xs.sort((a, b) => a - b)

  for (const s of sides) {
    const side = (x, y, z = 0) => shell(x, y, s * (w + z))
    const band = (y, z) => xs.map((x) => side(x, Math.max(cutout(x), y(x)), z))
    const foot = band(() => sill, -0.041)
    const lower = band(() => sill + (suv ? 0.102 : 0.048), -0.018)
    const hip = band((x) => belt(x) - 0.156, -0.009)
    const ridge = band((x) => belt(x) - 0.058, 0)
    const shoulder = band(belt, -0.043)
    strip(
      black,
      foot,
      xs.map((x) => shell(x, cutout(x), s * (w - 0.303))),
    )
    strip(suv ? rubber : trim, foot, lower)
    strip(
      paint,
      lower,
      band(() => sill + 0.148, 0),
    )
    strip(
      paint,
      band(() => sill + 0.148, 0),
      hip,
    )
    strip(paint, hip, ridge)
    strip(paint, ridge, shoulder)
    // Black arch liners and a distinct painted fender lip or SUV cladding.
    for (const sign of sides) {
      const lip = (size, z) => {
        const points = [side(sign * axle - size, sill, z)]
        for (let j = 0; j <= 12; j++) {
          const a = (Math.PI * j) / 12
          points.push(side(sign * axle - size * Math.cos(a), radius + size * Math.sin(a), z))
        }
        points.push(side(sign * axle + size, sill, z))
        return points
      }
      strip(black, lip(arch, -0.23), lip(arch, 0.01))
      const back = lip(arch, -0.23)
      strip(
        black,
        back,
        back.map((p) => [p[0], sill, p[2]]),
      )
      strip(suv ? rubber : paint, lip(arch, 0.01), lip(arch + (suv ? 0.06 : 0.026), 0.006))
    }
    const hood = xs.filter((x) => x <= start)
    const trunk = xs.filter((x) => x >= end)
    for (const section of [hood, trunk]) {
      const row = (z, rise) => section.map((x) => side(x, belt(x) + rise, z - w))
      strip(paint, row(0, 0.021), row(0.59, 0.026))
      strip(paint, row(0.59, 0.026), row(0.69, 0.043))
      strip(paint, row(0.69, 0.043), row(w - 0.043, 0))
    }
    // The sloping glass, its surround, and roof use common edge stations.
    const base = (x) => side(x, belt(x), -0.043)
    const rail = ([x, y, z]) => shell(x, y - 0.037, s * z)
    const top = (station, u) => {
      const [x, y, z] = station
      return shell(x, y + 0.021 - 0.058 * u ** 3, s * z * u)
    }
    const windowRow = (station, t) => {
      const a = base(station[0]),
        b = rail(station)
      return a.map((v, i) => mix(v, b[i], t))
    }
    for (let j = 1; j < roof.length; j++) {
      const a = roof[j - 1],
        b = roof[j]
      const outer = j === 1 || j === roof.length - 1
      const face = (station, from, to) => [from, (from + to) / 2, to].map((u) => top(station, u))
      const boundary = outer && j !== 1 ? 0.855 : 0.935
      strip(outer ? glass : paint, face(a, 0, boundary), face(b, 0, boundary))
      strip(paint, face(a, boundary, 1), face(b, boundary, 1))
      const column = (station) => [0.04, 0.908].map((t) => windowRow(station, t))
      const inset = outer ? (j === 1 ? 0.088 : hatch ? 0.44 : 0.35) : 0
      const split = j === 1 ? inset : 1 - inset
      const left = column(a),
        right = column(b)
      const middle = left.map((p, i) => p.map((v, k) => mix(v, right[i][k], split)))
      strip(glass, j === 1 ? middle : left, j === 1 ? right : middle)
      if (outer) strip(paint, middle, j === 1 ? left : right)
      strip(suv ? trim : silver, [base(a[0]), base(b[0])], [left[0], right[0]])
      strip(paint, [left[1], right[1]], [rail(a), rail(b)])
    }
    if (hatch) {
      // Small roof spoiler with a dark underside at the top of the hatch.
      const [x, y, z] = roof[5]
      if (suv) {
        // The CR-V's lamps extend up the outside of the rear window.
        const vertical = (u, depth) => {
          const ends = [top(roof[5], u), top(roof[6], u)]
          ends.push(shell(half, 1.04, s * u * 0.89))
          return ends.map(([x, y, z]) => [x + depth, y, z])
        }
        strip(lamp, vertical(0.854, 0.012), vertical(1, 0.012))
        strip(red, vertical(0.906, 0.019), vertical(0.98, 0.019))
      }
      const blade = (dx, dy) => [
        [x + dx, y + dy, 0],
        [x + dx, y + dy - 0.048, s * z],
      ]
      const join = [top(roof[5], 1), blade(-0.032, 0.031)[1], blade(0.162, 0.038)[1]]
      strip(rubber, join, [top(roof[5], 1), blade(-0.013, -0.027)[1], blade(0.145, -0.019)[1]])
      strip(paint, blade(-0.032, 0.031), blade(0.162, 0.038))
      strip(black, blade(0.162, 0.038), blade(0.145, -0.019))
      strip(black, blade(0.145, -0.019), blade(-0.013, -0.027))
      strip(
        red,
        [
          [x + 0.163, y + 0.023, 0],
          [x + 0.163, y + 0.013, s * 0.218],
        ],
        [
          [x + 0.163, y + 0.007, 0],
          [x + 0.163, y - 0.003, s * 0.218],
        ],
      )
    }
    for (const k of hatch ? [3, 4] : [3]) {
      const [x, y, z] = roof[k],
        edge = Math.min(0.91, (w - z) / (y - belt(x)))
      const post = (dx) => [
        side(x + dx, belt(x), -0.036),
        [x + dx + edge * 0.16, y - 0.067, s * (z + 0.022)],
      ]
      strip(black, post(-0.047), post(0.047))
    }
    // Belt-line hardware and door mirrors.
    for (const x of [0.026, hatch ? 1.035 : 1.077]) {
      const y = belt(x) - 0.111
      strip(
        trim,
        [side(x - 0.087, y, 0.009), side(x + 0.077, y, 0.009)],
        [side(x - 0.077, y + 0.029, 0.014), side(x + 0.079, y + 0.029, 0.014)],
      )
    }
    for (const [x, shift] of [
      [start + 0.32, -0.013],
      [0.116, 0.04],
      [1.143, -0.307],
    ]) {
      const seam = (dx) => [
        side(x + dx, belt(x) - 0.022, -0.024),
        side(x + dx, belt(x) - 0.064, 0.003),
        side(x + dx, belt(x) - 0.152, -0.006),
        side(x + dx + shift, 0.438, 0.001),
        side(x + dx + shift, sill + 0.145, 0.002),
      ]
      strip(trim, seam(-0.003), seam(0.003))
    }
    // Continue lamp graphics into the side panel behind each corner.
    const sideLight = (dir, color, depth, height, y, z) => {
      const p = (dx, dy, dz = 0) => side(dir * (half - dx), y + dy, z + dz)
      const outer = shell(dir * half, y, s * w * 0.943)
      const tip = p(depth, 0.01, -0.015)
      strip(
        color,
        [[outer[0] + dir * 0.022, y - height * 0.5, outer[2]], p(0.011, -height * 0.5), tip],
        [[outer[0] + dir * 0.022, y + height * 0.5, outer[2]], p(0.011, height * 0.5, -0.008), tip],
      )
    }
    sideLight(-1, black, 0.39, 0.057, nose - 0.052, 0.004)
    sideLight(1, lamp, 0.457, 0.097, tail - 0.087, 0.007)
    sideLight(1, red, 0.365, 0.03, tail - 0.076, 0.011)
    const x = start + 0.357,
      y = belt(x) + 0.071
    const mirror = (dz, dy) => [side(x - 0.065, y + dy, dz), side(x + 0.068, y + dy, dz)]
    strip(rubber, mirror(-0.061, -0.056), mirror(0.114, -0.02))
    strip(paint, mirror(-0.041, 0.042), mirror(0.103, 0.034))
    for (const d of [-0.065, 0.068]) {
      const edge = (dy) => [side(x + d, y + dy, -0.041), side(x + d, y + dy, 0.108)]
      strip(d < 0 ? paint : silver, edge(-0.025), edge(0.037))
    }
    strip(rubber, mirror(0.114, -0.02), mirror(0.103, 0.034))
  }
  strip(
    black,
    [
      [-half + 0.21, sill, -w + 0.07],
      [half - 0.21, sill, -w + 0.07],
    ],
    [
      [-half + 0.21, sill, w - 0.07],
      [half - 0.21, sill, w - 0.07],
    ],
  )
  fascias(strip, shell, index, half, w, sill, nose, tail)
  return finish()
}

// Work from each bumper centreline outward. Lamps follow the sharp hood
// corners, even at grazing angles. Widths are fractions of half the body.
function fascias(strip, shell, index, half, w, sill, nose, tail) {
  const suv = index === 2,
    camry = index === 0,
    focus = index === 3
  for (const s of sides) {
    for (const front of [true, false]) {
      const dir = front ? -1 : 1
      const high = front ? nose : tail
      const point = (u, y, offset = 0) => {
        const p = shell(dir * half, y, u * w * s)
        p[0] += dir * offset
        return p
      }
      const edge = (y, scale) =>
        [0, 0.35, 0.52, 0.65, 0.743, 0.82, 0.886, 0.946, 1].map((u) => point(u * scale, y))
      const base = sill + (suv ? 0.102 : 0.048)
      const bumper = edge(base, 0.98),
        shoulder = edge(high - 0.058, 1)
      const middle = edge(sill + 0.148, 1)
      const hip = edge(high - 0.156, 1 - 0.009 / w)
      strip(trim, edge(sill, 1 - 0.041 / w), bumper)
      strip(paint, bumper, middle)
      strip(paint, middle, hip)
      strip(paint, hip, shoulder)
      strip(paint, shoulder, edge(high + 0.021, 1 - 0.043 / w))
      const band = (color, stations, depth = 0.016) => {
        // Follow the corner curve instead of bridging it with one flat decal.
        const samples = [stations[0]]
        for (let n = 1; n < stations.length; n++) {
          const a = stations[n - 1],
            b = stations[n]
          const count = Math.ceil((b[0] - a[0]) / (a[0] < 0.4 ? 0.27 : 0.125))
          for (let segment = 1; segment <= count; segment++)
            samples.push(a.map((v, i) => mix(v, b[i], segment / count)))
        }
        strip(
          color,
          samples.map(([u, y]) => point(u, y, depth)),
          samples.map(([u, , y]) => point(u, y, depth)),
        )
      }
      if (front) {
        if (camry) {
          band(black, [
            [0, 0.227, 0.569],
            [0.41, 0.222, 0.562],
            [0.575, 0.211, 0.548],
            [0.709, 0.213, 0.226],
          ])
          for (let i = 0; i < 4; i++) {
            const y = 0.266 + i * 0.066
            band(
              trim,
              [
                [0, y, y + 0.015],
                [0.4, y, y + 0.013],
                [0.679 - i * 0.027, y, y + 0.009],
              ],
              0.027,
            )
          }
          band(black, [
            [0, 0.643, 0.67],
            [0.39, 0.637, 0.689],
            [0.56, 0.592, 0.677],
            [0.78, 0.615, 0.72],
            [0.96, 0.673, 0.724],
          ])
          band(
            led,
            [
              [0.4, 0.666, 0.684],
              [0.56, 0.604, 0.626],
              [0.79, 0.641, 0.674],
              [0.951, 0.697, 0.71],
            ],
            0.032,
          )
          band(black, [
            [0.69, 0.526, 0.533],
            [0.817, 0.262, 0.495],
            [0.914, 0.251, 0.434],
          ])
        } else {
          const y = nose - 0.049
          const low = focus ? 0.428 : suv ? 0.54 : 0.505
          const mid = focus ? 0.544 : 0.493
          band(black, [
            [0, low, y],
            [mid - 0.144, low, y],
            [mid, low + 0.106, y - 0.014],
            [mid + 0.073, y - 0.066, y - 0.049],
          ])
          band(black, [
            [mid - 0.075, y - 0.065, y],
            [0.685, y - 0.089, y - 0.008],
            [0.841, y - 0.081, y],
            [0.966, y - 0.016, y + 0.026],
          ])
          band(
            led,
            [
              [mid - 0.018, y - 0.029, y - 0.009],
              [0.67, y - 0.033, y - 0.011],
              [0.824, y - 0.047, y - 0.015],
              [0.938, y + 0.002, y + 0.019],
            ],
            0.031,
          )
          band(
            suv ? silver : trim,
            [
              [0, y - 0.012, y + 0.01],
              [mid, y - 0.022, y + 0.006],
            ],
            0.029,
          )
          band(rubber, [
            [0, sill + 0.039, sill + 0.153],
            [0.55, sill + 0.042, sill + 0.149],
            [0.671, sill + 0.049, sill + 0.05],
          ])
          band(black, [
            [0.648, sill + 0.175, sill + 0.182],
            [0.788, sill + 0.094, low + 0.015],
            [0.912, sill + 0.102, low - 0.02],
          ])
          band(
            silver,
            [
              [0.71, sill + 0.166, sill + 0.18],
              [0.876, sill + 0.166, sill + 0.184],
            ],
            0.032,
          )
        }
      } else {
        const h = tail - 0.073
        if (suv) {
          band(rubber, [
            [0.565, h - 0.128, h - 0.031],
            [0.688, h - 0.135, h + 0.042],
            [0.894, h - 0.101, h + 0.066],
            [0.978, h - 0.051, h + 0.018],
          ])
          band(
            red,
            [
              [0.582, h - 0.1, h - 0.073],
              [0.708, h - 0.113, h - 0.052],
              [0.855, h - 0.084, h + 0.059],
              [0.961, h - 0.032, h + 0.012],
            ],
            0.031,
          )
        } else {
          const inner = focus ? 0.414 : camry ? 0.323 : 0
          band(lamp, [
            [inner, h - 0.044, h + 0.043],
            [0.49, h - 0.109, h + 0.04],
            [0.74, h - 0.097, h + 0.049],
            [0.964, h - 0.027, h + 0.04],
          ])
          band(
            red,
            [
              [inner, h - 0.014, h + 0.014],
              [0.49, h - 0.015, h + 0.025],
              [0.74, h - 0.011, h + 0.038],
              [0.958, h + 0.004, h + 0.031],
            ],
            0.033,
          )
          band(
            red,
            [
              [0.741, h - 0.081, h - 0.048],
              [0.833, h - 0.07, h + 0.027],
              [0.949, h - 0.024, h + 0.026],
            ],
            0.038,
          )
          band(
            silver,
            [
              [0.514, h - 0.074, h - 0.051],
              [0.74, h - 0.061, h - 0.038],
            ],
            0.036,
          )
        }
        band(black, [
          [0, sill + 0.045, sill + 0.114],
          [0.73, sill + 0.042, sill + 0.134],
          [0.932, sill + 0.034, sill + 0.05],
        ])
        band(lamp, [
          [0.644, sill + 0.154, sill + 0.18],
          [0.9, sill + 0.163, sill + 0.197],
        ])
        const y = tail - 0.248
        band(
          rubber,
          [
            [0, y - 0.085, y + 0.085],
            [0.189, y - 0.085, y + 0.085],
          ],
          0.048,
        )
        band(
          0xe6e6d7,
          [
            [0, y - 0.068, y + 0.068],
            [0.172, y - 0.068, y + 0.068],
          ],
          0.06,
        )
      }
      const y = front ? (camry ? 0.677 : focus ? 0.594 : nose - 0.123) : tail - 0.087
      const logo = (color, scale, depth) =>
        band(
          color,
          [
            [0, y - 0.06 * scale, y + 0.06 * scale],
            [0.061 * scale, y - 0.049 * scale, y + 0.049 * scale],
            [0.084 * scale, y - 0.025 * scale, y + 0.025 * scale],
          ],
          depth,
        )
      logo(silver, 1, 0.043)
      logo(focus ? 0x0d3166 : black, 0.78, 0.05)
      if (camry) {
        band(
          silver,
          [
            [0, y - 0.038, y + 0.035],
            [0.009, y - 0.038, y + 0.035],
          ],
          0.054,
        )
        band(
          silver,
          [
            [0, y + 0.002, y + 0.012],
            [0.05, y + 0.018, y + 0.027],
          ],
          0.054,
        )
      }
      if (index === 1 || suv) {
        band(
          silver,
          [
            [0.025, y - 0.03, y + 0.03],
            [0.039, y - 0.03, y + 0.03],
          ],
          0.054,
        )
        band(
          silver,
          [
            [0, y - 0.005, y + 0.008],
            [0.029, y - 0.005, y + 0.008],
          ],
          0.054,
        )
      }
    }
  }
}

// One pair of tires and rims per axle, rotated as a unit about local Z.
function axleMesh({ radius: r, width }, index) {
  const { strip, finish } = buildMesh()
  const spokes = [8, 5, 6, 5][index],
    n = 16
  for (const s of sides) {
    const face = width / 2 - 0.013
    const polar = (f, a, z) => [r * f * Math.cos(a), r * f * Math.sin(a), s * (face + z)]
    const ring = (f, z, count = n) =>
      Array.from({ length: count + 1 }, (_, i) => polar(f, (i * Math.PI * 2) / count, z))
    strip(black, ring(1, -0.218), ring(1, -0.03))
    strip(rubber, ring(1, -0.03), ring(0.92, 0))
    strip(rubber, ring(0.92, 0), ring(0.716, 0.003))
    strip(silver, ring(0.716, 0.003), ring(0.672, 0.006))
    strip(black, ring(0.672, 0.006), ring(0, 0.006))
    for (let i = 0; i < spokes; i++) {
      const a = (Math.PI * 2 * i) / spokes
      const bar = (f, angle, delta) => [
        polar(f, a + angle - delta, 0.011),
        polar(f, a + angle + delta, 0.011),
      ]
      strip(index === 2 ? trim : silver, bar(0.126, 0, 0.48), bar(0.69, 0.14, 0.09))
      strip(silver, bar(0.16, 0, 0.215), bar(0.66, -0.165, 0.048))
    }
    strip(trim, ring(0.194, 0.014, 8), ring(0, 0.014, 8))
    strip(silver, ring(0.1, 0.017, 6), ring(0, 0.017, 6))
  }
  return finish().geometry
}

export function createCars() {
  const finish = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.26,
    roughness: 0.37,
    side: T.DoubleSide,
  })
  const cache = []
  return (index, paintColor) => {
    const spec = models[index]
    const { geometry, painted, wheels, variants } = (cache[index] ??= {
      ...coachwork(index),
      wheels: axleMesh(spec, index),
      variants: new Map(),
    })
    if (!variants.has(paintColor)) {
      const paintedBody = new T.BufferGeometry()
      paintedBody.setIndex(geometry.index)
      for (const key of ['normal', 'position'])
        paintedBody.setAttribute(key, geometry.attributes[key])
      const colors = geometry.attributes.color.clone()
      const { r, g, b } = new T.Color(paintColor)
      for (const i of painted) colors.setXYZ(i, r, g, b)
      paintedBody.setAttribute('color', colors)
      variants.set(paintColor, paintedBody)
    }
    const car = new T.Group()
    car.name = spec.name
    car.add(new T.Mesh(variants.get(paintColor), finish))
    car.userData.radius = spec.radius
    car.userData.wheels = sides.map((s) => {
      const pair = new T.Mesh(wheels, finish)
      pair.position.set((s * spec.wheelbase) / 2, spec.radius, 0)
      car.add(pair)
      return pair
    })
    return car
  }
}
