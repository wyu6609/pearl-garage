// One merged, vertex-coloured body per vehicle, with a rotating mesh for
// each axle. Dimensions are in metres, measured from the longitudinal centre.
import * as T from 'three'

const paint = -1
const black = 0x10151c,
  rubber = 0x22262a,
  trim = 0x414c56,
  alloy = 0x9ba6b2,
  chrome = 0xe0e5ea
const glass = 0x213145,
  led = 0xe3f7ff,
  red = 0xe11828,
  amber = 0xff9a25
const sides = [-1, 1]
const specs = {
  semi: {
    name: 'Interstate tractor and 53 ft dry van',
    radius: 0.51,
    width: 2.48,
    axles: [-9.23, -5.32, -4.02, 7.67, 8.97],
  },
  box: { name: 'Cab-over delivery truck', radius: 0.439, width: 2.24, axles: [-2.96, 2.33] },
  pickup: { name: 'Crew cab pickup', radius: 0.402, width: 2.02, axles: [-1.82, 1.79] },
  van: { name: 'High roof cargo van', radius: 0.363, width: 2.03, axles: [-2.13, 1.71] },
}

// Centres of the lamp lenses, just outboard of the static optics.
export const truckLights = {
  semi: { front: [-10.44, 1.06, 0.99], rear: [10.5, 0.94, 1.11], brake: [10.5, 0.94, 0.94] },
  box: { front: [-3.965, 0.945, 0.975], rear: [4, 0.81, 1.04], brake: [4, 0.81, 0.87] },
  pickup: { front: [-2.797, 1.035, 0.865], rear: [2.795, 0.885, 0.91], brake: [2.795, 1.06, 0.91] },
  van: { front: [-3.095, 0.93, 0.852], rear: [3.095, 1.37, 0.911], brake: [3.095, 1.205, 0.911] },
}

function shell() {
  const xyz = [],
    colors = [],
    indices = [],
    painted = []
  const rgb = new T.Color()
  function strip(color, a, b) {
    const start = xyz.length / 3
    rgb.setHex(color === paint ? 0xffffff : color)
    for (let i = 0; i < a.length; i++) {
      const n = start + 2 * i
      xyz.push(...a[i], ...b[i])
      colors.push(rgb.r, rgb.g, rgb.b, rgb.r, rgb.g, rgb.b)
      if (color === paint) painted.push(n, n + 1)
      if (i) indices.push(n - 2, n - 1, n, n, n - 1, n + 1)
    }
  }
  function box(color, x, y, z, l, h, w) {
    const a = x - l / 2,
      b = x + l / 2,
      c = y - h / 2,
      d = y + h / 2,
      e = z - w / 2,
      f = z + w / 2
    for (const xx of [a, b])
      strip(
        color,
        [
          [xx, c, e],
          [xx, c, f],
        ],
        [
          [xx, d, e],
          [xx, d, f],
        ],
      )
    for (const yy of [c, d])
      strip(
        color,
        [
          [a, yy, e],
          [a, yy, f],
        ],
        [
          [b, yy, e],
          [b, yy, f],
        ],
      )
    for (const zz of [e, f])
      strip(
        color,
        [
          [a, c, zz],
          [b, c, zz],
        ],
        [
          [a, d, zz],
          [b, d, zz],
        ],
      )
  }
  // Vertical decals on the sides and the flat front or rear panels.
  function side(color, z, x, y, w, h, lean = 0) {
    strip(
      color,
      [
        [x - w / 2, y - h / 2, z],
        [x + w / 2, y - h / 2, z],
      ],
      [
        [x - w / 2 + lean, y + h / 2, z],
        [x + w / 2 + lean, y + h / 2, z],
      ],
    )
  }
  function end(color, x, y, z, w, h) {
    strip(
      color,
      [
        [x, y - h / 2, z - w / 2],
        [x, y - h / 2, z + w / 2],
      ],
      [
        [x, y + h / 2, z - w / 2],
        [x, y + h / 2, z + w / 2],
      ],
    )
  }
  function finish() {
    const geometry = new T.BufferGeometry()
    geometry.setIndex(indices)
    geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.computeVertexNormals()
    return { geometry, painted }
  }
  return { strip, box, side, end, finish }
}

function axle(kind, dual) {
  const { strip, finish } = shell()
  const { radius: r, width } = specs[kind]
  const heavy = kind === 'semi' || kind === 'box'
  for (const s of sides) {
    const point = (f, a, d) => [
      f * r * Math.cos(a),
      f * r * Math.sin(a),
      s * (width / 2 - 0.024 + d),
    ]
    const ring = (f, d, n = 16) =>
      Array.from({ length: n + 1 }, (_, i) => point(f, (Math.PI * 2 * i) / n, d))
    const tread = heavy ? 0.265 : 0.225
    if (dual) {
      strip(black, ring(1, -2 * tread - 0.04), ring(1, -tread - 0.045))
      strip(rubber, ring(1, -tread - 0.045), ring(0.5, -tread - 0.045))
    }
    strip(black, ring(1, -tread), ring(1, -0.038))
    strip(rubber, ring(1, -0.038), ring(0.926, 0))
    strip(rubber, ring(0.926, 0), ring(0.665, 0.004))
    strip(chrome, ring(0.665, 0.004), ring(0.622, 0.016))
    strip(alloy, ring(0.622, 0.016), ring(0.577, -0.01))
    strip(heavy ? alloy : black, ring(0.577, -0.01), ring(0.18, -0.012))
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      const slot = (f, d, spread) => [point(f, a - spread, d), point(f, a + spread, d)]
      strip(
        heavy ? black : alloy,
        slot(heavy ? 0.375 : 0.14, -0.001, 0.178),
        slot(heavy ? 0.52 : 0.625, 0.003, 0.116),
      )
    }
    strip(trim, ring(0.23, -0.008, 8), ring(0.178, 0.028, 8))
    strip(chrome, ring(0.178, 0.028, 8), ring(0, 0.03, 8))
  }
  return finish().geometry
}

// Sculpt the lower cab around circular wheel wells. The horizontal sections
// narrow at the rocker and shoulder to keep highlights on the panel creases.
function lowerCab(mesh, kind, x0, x1, y0, y1, rise = 0) {
  const { strip, side, box } = mesh
  const { width, radius: r, axles } = specs[kind]
  const w = width / 2,
    arch = r + 0.074
  const cutouts = axles.filter((x) => x > x0 && x < x1)
  const height = (x) => y1 - rise * Math.max(0, 1 - (x - x0) / 1.35)
  const xs = [x0, x1]
  for (const x of cutouts) {
    xs.push(x - arch - 0.003, x + arch + 0.003)
    for (let i = 0; i <= 10; i++) xs.push(x - arch * Math.cos((Math.PI * i) / 10))
  }
  xs.sort((a, b) => a - b)
  function sill(x) {
    const dx = Math.min(...cutouts.map((a) => Math.abs(x - a)))
    return dx > arch + 0.0001 ? y0 : r + Math.sqrt(Math.max(0, arch ** 2 - dx ** 2))
  }
  for (const s of sides) {
    const row = (h, d) => xs.map((x) => [x, Math.max(sill(x), h(x)), s * (w + d)])
    const foot = row(() => y0, -0.05),
      rocker = row(() => y0 + 0.105, -0.012)
    const hip = row((x) => height(x) - 0.14, 0),
      belt = row((x) => height(x) - 0.045, -0.006),
      cap = row(height, -0.046)
    strip(trim, foot, rocker)
    strip(paint, rocker, hip)
    strip(paint, hip, belt)
    strip(paint, belt, cap)
    strip(
      paint,
      cap,
      row((x) => height(x) + 0.034, -0.29),
    )
    strip(
      paint,
      row((x) => height(x) + 0.034, -0.29),
      row((x) => height(x) + 0.02, -w),
    )
    for (const x of cutouts) {
      const arc = (d, z) => [
        [x - d, y0, s * z],
        ...Array.from({ length: 11 }, (_, i) => [
          x - d * Math.cos((i * Math.PI) / 10),
          r + d * Math.sin((i * Math.PI) / 10),
          s * z,
        ]),
        [x + d, y0, s * z],
      ]
      strip(black, arc(arch, w - 0.32), arc(arch, w + 0.01))
      strip(kind === 'semi' ? paint : rubber, arc(arch, w + 0.01), arc(arch + 0.055, w + 0.013))
      side(black, s * (w - 0.31), x, (y0 + r + arch) / 2, 2 * arch, r + arch - y0)
    }
  }
  for (const x of [x0, x1]) {
    const line = (h, d) => sides.map((s) => [x, h, s * (w - d)])
    strip(trim, line(y0, 0.05), line(y0 + 0.105, 0.012))
    strip(paint, line(y0 + 0.105, 0.012), line(height(x) - 0.14, 0))
    strip(paint, line(height(x) - 0.14, 0), line(height(x) - 0.045, 0.006))
    strip(paint, line(height(x) - 0.045, 0.006), line(height(x), 0.046))
    strip(paint, line(height(x), 0.046), line(height(x) + 0.034, 0.29))
  }
  box(black, (x0 + x1) / 2, y0 + 0.068, 0, x1 - x0 - 0.025, 0.14, width - 0.68)
}

// A shared raked windscreen, window posts and doors. Roof stations above
// the glass can rise independently into either a sleeper fairing or high roof.
function cabin(mesh, kind, start, top, back, belt, height, roof) {
  const { strip, box, side, end } = mesh
  const w = specs[kind].width / 2 - 0.046
  const rail = w - (kind === 'pickup' ? 0.102 : 0.058)
  const pillar = top + (kind === 'pickup' ? 0.91 : kind === 'semi' ? 0.83 : 0.89)
  const door = pillar + 0.09
  const edge = (x, h, z) => [
    [x, h, -z],
    [x, h, z],
  ]
  const rows = [[start, belt, w], [top, height, rail], ...roof]
  for (let i = 1; i < rows.length; i++) {
    const [x0, h0, w0] = rows[i - 1],
      [x1, h1, w1] = rows[i]
    if (i === 1) {
      // A dark frit band under the windshield and lighter sky reflection above.
      const line = (t, d) => edge(x0 + (x1 - x0) * t, h0 + (h1 - h0) * t, w0 + (w1 - w0) * t - d)
      strip(black, line(0, 0.081), line(0.105, 0.081))
      strip(glass, line(0.105, 0.081), line(0.68, 0.081))
      strip(0x374e63, line(0.68, 0.081), line(0.95, 0.081))
      strip(black, line(0.95, 0.081), line(1, 0.081))
    } else strip(paint, edge(x0, h0, w0), edge(x1, h1, w1))
    for (const s of sides) {
      const col = (x, y, z) => [x, y, s * z]
      if (i === 1) {
        strip(
          paint,
          [col(start, belt, w), col(top, height, rail)],
          [col(start, belt, w - 0.081), col(top, height, rail - 0.081)],
        )
      } else {
        strip(
          paint,
          [col(x0, h0, w0), col(x1, h1, w1)],
          [col(x0, height, rail), col(x1, height, rail)],
        )
      }
    }
  }
  const [xe, he, we] = rows.at(-1)
  strip(paint, edge(xe, he, we), edge(back, height, rail))
  strip(paint, edge(back, height, rail), edge(back, belt, w))
  if (kind === 'pickup')
    end(glass, back + 0.009, (belt + height) / 2, 0, rail * 1.87, (height - belt) * 0.84)
  for (const s of sides) {
    const pane = (color, a, b, c, d) => {
      strip(
        color,
        [
          [a, belt, s * w],
          [b, height, s * rail],
        ],
        [
          [c, belt, s * w],
          [d, height, s * rail],
        ],
      )
    }
    pane(paint, start, top, start + 0.13, top + 0.12)
    pane(glass, start + 0.13, top + 0.12, pillar, pillar)
    pane(black, pillar, pillar, door, door)
    if (kind === 'pickup') {
      pane(glass, door, door, back - 0.12, back - 0.14)
      pane(paint, back - 0.12, back - 0.14, back, back)
    } else pane(paint, door, door, back, back)
    const mirrorX = start + 0.23
    const mirrorY = belt + 0.115
    box(black, mirrorX, mirrorY - 0.084, s * (w + 0.085), 0.13, 0.052, 0.29)
    const heavy = kind === 'semi' || kind === 'box'
    const mirrorHeight = heavy ? 0.445 : 0.195
    box(rubber, mirrorX, mirrorY + 0.06, s * (w + 0.232), 0.159, mirrorHeight, 0.213)
    end(alloy, mirrorX + 0.081, mirrorY + 0.06, s * (w + 0.232), 0.177, mirrorHeight - 0.045)
    const lower = kind === 'semi' ? 1.07 : kind === 'box' ? 1.02 : 0.47
    for (const x of kind === 'pickup' ? [start + 0.21, door, back] : [start + 0.21, door])
      side(trim, s * (w + 0.05), x, (belt + lower) / 2, 0.012, belt - lower)
    for (const x of kind === 'pickup' ? [pillar - 0.085, back - 0.198] : [pillar - 0.085])
      box(black, x, belt - 0.116, s * (w + 0.042), 0.176, 0.042, 0.042)
  }
}

function optics(mesh, kind) {
  const { box, end } = mesh
  const {
    front: [fx, fy, fz],
    rear: [rx, ry, rz],
    brake: [bx, by, bz],
  } = truckLights[kind]
  const heavy = kind === 'semi' || kind === 'box'
  for (const s of sides) {
    box(black, fx + 0.05, fy, s * (fz - 0.124), 0.077, 0.222, 0.463)
    end(amber, fx + 0.005, fy, s * fz, 0.144, 0.102)
    end(led, fx + 0.005, fy, s * (fz - 0.205), 0.226, 0.093)
    end(led, fx + 0.005, fy + 0.079, s * (fz - 0.11), 0.38, 0.022)
    if (heavy) box(trim, rx - 0.065, ry, s * (rz - 0.085), 0.113, 0.229, 0.408)
    else box(0x6b1222, rx - 0.06, (ry + by) / 2, s * rz, 0.097, 0.425, 0.189)
    end(heavy ? red : chrome, rx - 0.005, ry, s * rz, 0.139, 0.102)
    end(red, bx - 0.005, by, s * bz, 0.15, heavy ? 0.106 : 0.16)
  }
}

// Dry van body. The guard, lock rods, retroreflective tape and side livery
// are part of the same draw as the cab and chassis.
function cargo(mesh, kind, variant) {
  const { box, end, side } = mesh
  const semi = kind === 'semi',
    x0 = semi ? -5.69 : -1.88,
    x1 = semi ? 10.43 : 3.935
  const bottom = semi ? 1.24 : 1.045,
    top = semi ? 4.08 : 3.535,
    w = semi ? 1.29 : 1.19
  const h = top - bottom,
    l = x1 - x0,
    x = (x1 + x0) / 2,
    y = (top + bottom) / 2
  const stripe = variant ? 0x164a72 : 0x1d3550,
    accent = variant ? 0x1aaeb6 : 0xef622c
  box(0xe2e3df, x, y, 0, l, h, 2 * w)
  for (const level of [bottom, top]) box(alloy, x, level, 0, l + 0.02, 0.088, 2 * w + 0.032)
  box(black, x, bottom - 0.136, 0, l - 0.042, 0.219, 2 * w - 0.1)
  const tail = truckLights[kind].rear[0]
  box(trim, tail - 0.117, bottom - 0.278, 0, 0.202, 0.205, 2 * w - 0.08)
  box(alloy, tail - 0.081, 0.449, 0, 0.154, 0.115, 2 * w - 0.092)
  box(black, tail - 0.067, bottom - 0.28, -0.42, 0.112, 0.176, 0.37)
  end(0xf6e5b7, tail - 0.004, bottom - 0.28, -0.42, 0.316, 0.127)
  end(trim, x1 + 0.006, y, 0, 0.039, h - 0.08)
  for (let j = -1; j <= 1; j++) end(red, x1 + 0.013, top, 0.171 * j, 0.094, 0.048)
  for (const s of sides) {
    box(alloy, x1 + 0.031, (bottom + 0.22) / 2, s * 0.714, 0.065, bottom - 0.643, 0.095)
    for (const xx of [x0 + 0.054, x1 - 0.054]) {
      box(chrome, xx, y, s * w, 0.125, h, 0.046)
      side(amber, s * (w + 0.031), xx, top - 0.096, 0.096, 0.052)
    }
    // Three angular, offset speed stripes taper into the trailer side.
    for (const scale of [1, 0.79, 0.58]) {
      side(
        stripe,
        s * (w + 0.012),
        x0 + 0.09 + l * scale * 0.41,
        bottom + 0.37 + (1 - scale) * 0.63,
        l * scale * 0.82,
        0.084,
      )
    }
    const center = x + (semi ? 1 : 0.08),
      spread = semi ? 1.35 : 0.71
    for (let k = 0; k < 3; k++) {
      const origin = center + (k - 1.5) * spread
      const color = k === 1 ? accent : stripe
      side(color, s * (w + 0.018), origin, y - 0.27, spread * 0.77, 0.725, spread * 0.52)
      side(
        color,
        s * (w + 0.018),
        origin + spread * 0.52,
        y + 0.455,
        spread * 0.77,
        0.725,
        -spread * 0.52,
      )
    }
    for (let i = 0; i < (semi ? 24 : 9); i++) {
      const ux = (i + 0.5) / (semi ? 24 : 9)
      side(i % 2 ? red : chrome, s * (w + 0.024), x0 + ux * l, bottom, 0.43, 0.057)
      if (i % 4 === 1) side(amber, s * (w + 0.024), x0 + ux * l, bottom + 0.102, 0.138, 0.054)
    }
    end(red, x1 + 0.02, top - 0.082, s * (w - 0.108), 0.132, 0.058)
    end(chrome, x1 + 0.018, y, s * (w - 0.042), 0.08, h - 0.081)
    for (let i = 0; i < 4; i++)
      end(alloy, x1 + 0.027, bottom + 0.32 + (i * (h - 0.64)) / 3, s * (w - 0.122), 0.212, 0.073)
    for (const offset of [0.24, 0.86]) {
      box(alloy, x1 + 0.018, y, s * offset, 0.036, h - 0.129, 0.04)
      for (const level of [bottom + 0.2, top - 0.21])
        end(0x58626d, x1 + 0.04, level, s * offset, 0.081, 0.089)
      end(trim, x1 + 0.041, bottom + 0.54, s * (offset - 0.083), 0.21, 0.054)
    }
    for (let j = 0; j < 5; j++)
      end(j % 2 ? red : chrome, tail, 0.45, s * (j + 0.5) * 0.22, 0.216, 0.062)
    end(stripe, x1 + 0.012, y + 0.225, s * 0.55, 0.49, 0.234)
    end(accent, x1 + 0.014, y + 0.03, s * 0.55, 0.49, 0.068)
  }
}

function truck(mesh, kind, variant) {
  const { box, side, end } = mesh
  const semi = kind === 'semi'
  if (semi) {
    lowerCab(mesh, kind, -10.395, -5.99, 0.36, 1.91, 0.359)
    cabin(mesh, kind, -8.55, -7.913, -5.99, 1.91, 2.87, [
      [-7.721, 3.02, 1.081],
      [-7.11, 3.55, 1.065],
      [-6.625, 3.78, 1.068],
      [-5.99, 3.833, 1.096],
    ])
    box(trim, -6.48, 0.729, 0, 6.39, 0.279, 1.64)
    box(alloy, -10.434, 0.514, 0, 0.132, 0.3, 2.356)
    box(trim, -10.433, 1.154, 0, 0.084, 0.986, 1.228)
    end(black, -10.479, 1.154, 0, 1.122, 0.92)
    for (let i = 0; i < 13; i++) end(alloy, -10.485, 1.154, (i - 6) * 0.085, 0.035, 0.913)
    end(red, -10.49, 1.359, 0, 0.184, 0.072)
    for (let i = -2; i <= 2; i++) box(amber, -7.815, 2.958, i * 0.45, 0.087, 0.036, 0.081)
    for (const s of sides) {
      side(trim, s * 1.248, -8.88, 1.423, 0.374, 0.18, 0.087)
      for (let i = -1; i <= 1; i++)
        side(black, s * 1.25, -8.88 + i * 0.099, 1.42, 0.046, 0.153, 0.08)
      side(glass, s * 1.16, -6.419, 2.409, 0.455, 0.452)
      box(alloy, -7.054, 0.61, s * 1.082, 1.407, 0.418, 0.318)
      for (const x of [-7.529, -6.58]) box(trim, x, 0.614, s * 1.084, 0.053, 0.424, 0.329)
      for (const y of [0.389, 0.621, 0.848]) box(chrome, -8.087, y, s * 1.16, 0.665, 0.044, 0.282)
      box(black, -3.378, 0.673, s * 0.941, 0.06, 0.853, 0.537)
      box(alloy, 0.27, 0.87, s * 0.895, 0.139, 0.623, 0.16)
      box(trim, 0.27, 0.557, s * 0.895, 0.317, 0.069, 0.271)
      box(black, 9.617, 0.638, s * 0.967, 0.055, 0.843, 0.572)
    }
  } else {
    lowerCab(mesh, kind, -3.885, -2.04, 0.347, 1.46)
    cabin(mesh, kind, -3.86, -3.595, -2.04, 1.46, 2.453, [
      [-3.47, 2.56, 1.007],
      [-3.044, 2.882, 0.997],
      [-2.04, 3.032, 1.016],
    ])
    box(black, 0.464, 0.655, 0, 6.5, 0.267, 1.668)
    box(alloy, -3.93, 0.474, 0, 0.14, 0.255, 2.204)
    box(trim, -3.92, 1.022, 0, 0.107, 0.685, 1.238)
    for (let i = 0; i < 5; i++) end(black, -3.983, 0.803 + i * 0.112, 0, 1.182, 0.081)
    end(chrome, -3.988, 1.157, 0, 0.312, 0.075)
    for (const s of sides) {
      box(trim, -0.85, 0.644, s * 0.905, 1.44, 0.513, 0.309)
      box(alloy, 0.664, 0.594, s * 1.009, 1.281, 0.09, 0.062)
      box(black, 2.864, 0.535, s * 0.867, 0.054, 0.689, 0.513)
      side(amber, s * 1.129, -3.655, 0.937, 0.145, 0.066)
    }
  }
  cargo(mesh, kind, variant)
}

function lightDuty(mesh, kind) {
  const { box, side, end } = mesh
  const van = kind === 'van'
  const rear = van ? 3.039 : 2.738,
    front = van ? -3.02 : -2.723
  const belt = 1.281
  lowerCab(mesh, kind, front, rear, van ? 0.216 : 0.31, belt, van ? 0.168 : 0.065)
  if (van) {
    cabin(mesh, kind, -2.48, -1.706, rear, belt, 2.088, [
      [-1.573, 2.344, 0.829],
      [-1.44, 2.459, 0.819],
      [rear, 2.469, 0.827],
    ])
    end(trim, rear + 0.016, 1.449, 0, 0.027, 1.947)
    end(black, rear + 0.019, 1.202, -0.521, 0.176, 0.05)
    end(red, rear + 0.016, 2.394, 0, 0.396, 0.038)
    for (const s of sides) {
      end(glass, rear + 0.02, 1.752, s * 0.418, 0.693, 0.67)
      box(rubber, 2.374, 0.602, s * 0.977, 1.257, 0.158, 0.082)
      box(rubber, -0.245, 0.601, s * 0.988, 2.858, 0.162, 0.07)
      side(trim, s * 1.02, 1.067, 0.929, 0.011, 0.689)
      box(alloy, 1.941, 1.202, s * 1.015, 1.796, 0.025, 0.014)
      box(black, -0.469, 1.171, s * 1.012, 0.152, 0.046, 0.041)
      // Sliding door cut line and two stamped cargo panels on the sloping side.
      const panel = (color, x0, x1, a, b) => {
        const edge = (y) => [
          [x0, y, s * (0.974 - ((y - belt) * 0.058) / (2.088 - belt))],
          [x1, y, s * (0.974 - ((y - belt) * 0.058) / (2.088 - belt))],
        ]
        mesh.strip(color, edge(a), edge(b))
      }
      panel(trim, 1.054, 1.071, belt, 2.088)
      for (const [a, b] of [
        [-0.56, 0.952],
        [1.206, 2.854],
      ]) {
        panel(alloy, a, b, 1.395, 1.41)
        panel(alloy, a, b, 2.015, 2.03)
        panel(alloy, a, a + 0.014, 1.41, 2.015)
        panel(alloy, b - 0.014, b, 1.41, 2.015)
      }
    }
  } else {
    cabin(mesh, kind, -1.411, -0.868, 1.108, belt, 1.898, [
      [-0.713, 1.981, 0.836],
      [0.871, 1.986, 0.835],
      [1.108, 1.942, 0.848],
    ])
    // An open bed with a dark liner and a ribbed tailgate.
    box(black, 1.936, 1.335, 0, 1.527, 0.074, 1.852)
    box(trim, 2.715, 1.398, 0, 0.078, 0.177, 1.885)
    box(paint, 2.762, 1.241, 0, 0.03, 0.393, 1.644)
    end(black, 2.781, 1.325, 0, 0.305, 0.08)
    end(chrome, 2.783, 1.136, 0, 0.164, 0.07)
    end(red, 1.121, 1.867, 0, 0.331, 0.036)
    for (const s of sides) {
      box(paint, 1.961, 1.345, s * 0.935, 1.603, 0.192, 0.12)
      for (const x of [1.319, 2.62]) side(black, s * 1.016, x, 1.227, 0.179, 0.046)
      end(trim, 2.778, 1.246, s * 0.488, 0.532, 0.026)
      box(rubber, 1.961, 1.449, s * 0.932, 1.603, 0.031, 0.142)
      box(trim, -0.052, 0.307, s * 0.994, 2.396, 0.094, 0.18)
      box(black, -1.348, 1.019, s * 1.01, 0.167, 0.099, 0.022)
      side(trim, s * 1.016, 1.148, 0.897, 0.014, 1.003)
    }
  }
  const half = van ? 3.125 : 2.825
  box(van ? rubber : alloy, -half + 0.064, 0.453, 0, 0.124, 0.273, 1.926)
  box(van ? rubber : chrome, half - 0.079, 0.444, 0, 0.158, 0.222, 1.921)
  box(black, rear + 0.032, 0.73, 0, 0.069, 0.18, 0.392)
  end(0xffe8b6, rear + 0.071, 0.73, 0, 0.323, 0.144)
  box(van ? trim : chrome, front - 0.045, 0.878, 0, 0.093, van ? 0.449 : 0.551, 1.255)
  end(black, front - 0.094, 0.878, 0, 1.148, van ? 0.393 : 0.49)
  for (let i = 0; i < 4; i++)
    end(van ? trim : alloy, front - 0.097, 0.732 + 0.095 * i, 0, 1.129, 0.029)
  end(chrome, front - 0.099, 0.877, 0, 0.191, 0.088)
  end(black, -half, 0.434, 0, 1.253, 0.12)
}

function body(kind, variant) {
  const mesh = shell()
  if (kind === 'semi' || kind === 'box') truck(mesh, kind, variant)
  else lightDuty(mesh, kind)
  optics(mesh, kind)
  return mesh.finish()
}

export function createTrucks() {
  const finish = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.27,
    roughness: 0.411,
    side: T.DoubleSide,
  })
  const cache = new Map(),
    axles = new Map()
  return (kind, hexPaint, variantIndex = 0) => {
    const spec = specs[kind]
    const variant = (kind === 'semi' || kind === 'box') && variantIndex & 1
    const key = kind + variant
    if (!cache.has(key)) cache.set(key, { ...body(kind, variant), variants: new Map() })
    const { geometry, painted, variants } = cache.get(key)
    if (!variants.has(hexPaint)) {
      const shell = new T.BufferGeometry()
      shell.setIndex(geometry.index)
      for (const attribute of ['position', 'normal'])
        shell.setAttribute(attribute, geometry.attributes[attribute])
      const colors = geometry.attributes.color.clone()
      const { r, g, b } = new T.Color(hexPaint)
      for (const i of painted) colors.setXYZ(i, r, g, b)
      shell.setAttribute('color', colors)
      variants.set(hexPaint, shell)
    }
    const car = new T.Group()
    car.name = spec.name
    car.add(new T.Mesh(variants.get(hexPaint), finish))
    car.userData.radius = spec.radius
    car.userData.wheels = spec.axles.map((x, i) => {
      const dual = i > 0 && (kind === 'semi' || kind === 'box')
      const axleKey = kind + dual
      if (!axles.has(axleKey)) axles.set(axleKey, axle(kind, dual))
      const wheels = new T.Mesh(axles.get(axleKey), finish)
      wheels.position.set(x, spec.radius, 0)
      car.add(wheels)
      return wheels
    })
    return car
  }
}
