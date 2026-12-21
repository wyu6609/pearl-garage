import * as T from 'three'

// Local millimeters. Y is the spindle axis, with the back of the rim
// facing up so the molded tool insert can nest in the well.
const turn = Math.PI * 2
const polar = (r, a, y) => [r * Math.cos(a), y, r * Math.sin(a)]
const lathe = (rows, sides = 80) =>
  new T.LatheGeometry(
    rows.map(([r, y]) => new T.Vector2(r, y)),
    sides,
  )
const rubber = 0x26282a,
  treadBlack = 0x202225,
  enamel = 0x242930

function faces() {
  const xyz = [],
    index = []
  function quad(a, b, c, d) {
    const i = xyz.length / 3
    xyz.push(...a, ...b, ...c, ...d)
    index.push(i, i + 1, i + 2, i + 2, i + 3, i)
  }
  function finish() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    return g
  }
  return { quad, finish }
}

// A continuous center rib bordered by two pairs of staggered blocks.
// The shoulder tapers down to the sidewall. Each sipe goes through the
// crown, leaving an open channel down to the carcass.
function blocks() {
  const { quad, finish } = faces()
  const step = turn / 64
  for (const s of [-1, 1]) {
    for (let i = 0; i < 64; i++) {
      for (const outer of [false, true]) {
        const a = step * (i + (s > 0 ? 0.5 : 0) + (outer ? 0.31 : 0))
        const profile = outer
          ? [
              [35, 346, 0],
              [53, 344, -0.11],
              [63, 336, -0.31],
              [68, 326, -0.36],
            ]
          : [
              [12, 347.5, 0],
              [29.5, 346.5, 0.19],
            ]
        const slices = profile.map(([y, r, d]) => {
          const point = (off, depth) => polar(r - depth, a + (d + off) * step, y * s)
          return [point(0.055, 7), point(0.055, 0), point(0.945, 0), point(0.945, 7)]
        })
        for (let n = 1; n < slices.length; n++) {
          const p = slices[n - 1],
            q = slices[n]
          for (let j = 0; j < 3; j++) quad(p[j], q[j], q[j + 1], p[j + 1])
        }
        quad(...slices[0])
        quad(...slices.at(-1).slice().reverse())
      }
    }
  }
  return finish()
}

// Narrow raised sidewall markings. Render the characters as strips molded
// into the curved rubber, independent of textures and device pixel ratio.
const letters = {
  T: '0040 2026',
  1: '112026 0646',
  6: '400006464303',
  5: '400003434606',
  '/': '0640',
  8: '0006464000 0343',
  0: '0006464000',
  R: '06003041423303 2346',
  7: '004016',
  E: '40000646 0333',
  M: '0600234046',
  P: '06003041423303',
  O: '011030414536160501',
  A: '062046 1434',
  Y: '002340 2326',
  U: '000516364540',
  S: '400003434606',
  N: '06004640',
  L: '000646',
}

function marks() {
  const { quad, finish } = faces()
  for (const s of [-1, 1]) {
    for (const [text, angle, unit] of [
      ['T165/80R17', -Math.PI / 2, 3.45],
      ['TEMPORARY USE ONLY', Math.PI / 2, 2.55],
    ]) {
      const point = (x, y) => polar(285 - y, angle + (s * x) / 285, s * 82.5)
      for (let i = 0; i < text.length; i++) {
        const start = ((i - (text.length - 1) * 0.5) * 6 - 2) * unit
        for (const path of (letters[text[i]] || '').split(' ')) {
          for (let j = 2; j < path.length; j += 2) {
            const x = start + path[j - 2] * unit,
              y = (path[j - 1] - 3) * unit
            const dx = (path[j] - path[j - 2]) * unit,
              dy = (path[j + 1] - path[j - 1]) * unit
            const k = (unit * 0.448) / Math.hypot(dx, dy)
            const a = dx * k,
              b = dy * k
            quad(
              point(x - a - b, y - b + a),
              point(x + dx + a - b, y + dy + b + a),
              point(x + dx + a + b, y + dy + b - a),
              point(x - a + b, y - b - a),
            )
          }
        }
      }
    }
    for (let i = 0; i < 100; i++) {
      const a = (i * turn) / 100
      if (Math.abs(Math.cos(a)) < 0.57) continue
      quad(
        polar(276, a, 82.2 * s),
        polar(296, a + 0.02, 82.2 * s),
        polar(296, a + 0.029, 82.2 * s),
        polar(276, a + 0.009, 82.2 * s),
      )
    }
  }
  return finish()
}

// Pierce both parts of the stamped disc rather than painting black circles
// on its face. The rolled lips of each aperture meet the open ends.
function annulus(r0, r1, y, thickness, holes) {
  const shape = new T.Shape().absarc(0, 0, r1, 0, turn, false)
  shape.holes.push(new T.Path().absarc(0, 0, r0, 0, turn, true))
  for (const [x, z, r] of holes) shape.holes.push(new T.Path().absarc(x, -z, r, 0, turn, true))
  return new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 12 })
    .rotateX(-Math.PI / 2)
    .translate(0, y - thickness / 2, 0)
}

function steelWheel(emit) {
  // 17-inch bead seat diameter and 4-inch spacing between the rim flanges.
  // The barrel wall doubles back through a stepped drop center.
  emit(
    lathe([
      [221, -61],
      [225, -61],
      [227, -58],
      [226, -55],
      [219, -53],
      [216, -50.8],
      [215, -32],
      [216, -27],
      [214, -22],
      [201, -13],
      [200, -8],
      [200, 9],
      [203, 14],
      [215, 23],
      [216, 31],
      [216, 50.8],
      [219, 54],
      [226, 56],
      [227, 60],
      [224, 62],
      [220, 61],
      [214, 56],
      [212, 51],
      [212, 25],
      [199, 17],
      [196, 12],
      [196, -13],
      [211, -25],
      [212, -50],
      [217, -58],
      [221, -61],
    ]),
    enamel,
  )
  const bores = (n, r, h) =>
    Array.from({ length: n }, (_, i) => {
      const [x, , z] = polar(r, (turn * (i + 0.5)) / n, 0)
      return [x, z, h]
    })
  const lugs = bores(5, 57.15, 8.5),
    vents = bores(15, 154, 16)
  // The mounting face sits 42 mm below the tire center.
  emit(annulus(30, 81, -39.5, 5, lugs), enamel)
  emit(
    lathe(
      [
        [30, -42],
        [30, -32],
        [32, -31],
        [34, -32],
        [35, -37],
      ],
      48,
    ),
    enamel,
  )
  for (const [x, z] of lugs) {
    emit(
      lathe(
        [
          [8.5, -37],
          [8.5, -35],
          [11, -33],
          [15, -34],
          [17, -37],
        ],
        16,
      ).translate(x, 0, z),
      enamel,
    )
  }
  emit(
    lathe([
      [80, -42],
      [92, -42],
      [100, -46],
      [113, -46],
      [124, -39],
      [131, -27],
      [134, -24],
      [134, -20],
      [129, -22],
      [120, -35],
      [111, -41],
      [103, -41],
      [96, -37],
      [80, -37],
      [80, -42],
    ]),
    enamel,
  )
  emit(annulus(132, 177, -22, 4, vents), enamel)
  for (const [x, z] of vents)
    emit(
      lathe(
        [
          [16, -20],
          [16, -18],
          [17, -17],
          [19, -18],
          [20, -20],
        ],
        20,
      ).translate(x, 0, z),
      enamel,
    )
  emit(
    lathe([
      [175, -24],
      [182, -22],
      [190, -13],
      [197, -12],
      [197, 4],
      [193, 3],
      [192, -9],
      [187, -10],
      [180, -18],
      [175, -20],
      [175, -24],
    ]),
    enamel,
  )
  // Short valve on the outboard face. Keep the tool insert clear above.
  const valve = (r, h, y, color) =>
    emit(new T.CylinderGeometry(r, r, h, 12).translate(198, y, 0), color, true)
  valve(10, 10, -26, treadBlack)
  valve(5, 26, -43, rubber)
  valve(6, 11, -60, treadBlack)
  // Plating wear at the two rim edges, and the formed bead seating line.
  for (const s of [-1, 1])
    emit(
      lathe([
        [222, 61.1 * s],
        [224, 62.1 * s],
        [225, 61.65 * s],
      ]),
      0x434951,
    )
}

export function addSpareWheel(add) {
  const emit = (geometry, color, soft = false) => {
    geometry.scale(0.001, 0.001, 0.001).translate(1.638, 0.638, 0)
    add(
      'spareWheel',
      'Compact spare · 17 in',
      geometry,
      color,
      [0, 0, 0],
      soft ? 0.025 : 0.52,
      soft ? 0.77 : 0.31,
    )
  }
  const wall = [
    [215, 47],
    [224, 54],
    [232, 64],
    [245, 72],
    [265, 79],
    [269, 81.5],
    [271, 80.5],
    [277, 81.4],
    [300, 81.4],
    [305, 80],
    [307, 81.2],
    [311, 80.4],
    [321, 75],
    [329, 68],
    [337, 56],
    [339, 47],
    [340, 34],
    [341, 19],
    [341, 8],
    [347, 8],
    [348, 6],
  ]
  emit(
    lathe(
      [
        ...wall
          .slice()
          .reverse()
          .map(([r, h]) => [r, -h]),
        ...wall,
      ],
      96,
    ),
    rubber,
    true,
  )
  emit(blocks(), treadBlack, true)
  emit(marks(), 0x3b3c3d, true)
  steelWheel(emit)
}
