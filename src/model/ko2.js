import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { centerCap } from './wheelCap.js'

// The carrier and both mirrored knuckles use the same wheel. Positive local
// Z is outboard. Place its center 18 mm farther out on the driven wheels.
export const ko2Radius = 0.387
export const ko2Width = 0.245
export const ko2Offset = 0.018
const turn = 2 * Math.PI
const polar = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z]
const angle = (i) => Math.PI / 2 + ((i + 0.5) * turn) / 5
export const ko2Lugs = Array.from({ length: 5 }, (_, i) => polar(0.05715, angle(i), 0.068))

// Geometry is authored in millimetres. Batch colors by surface finish before
// cloning the assembly so the full set, including the spare, shares buffers.
function lathe(profile, n = 64) {
  return new T.LatheGeometry(
    profile.map(([r, z]) => new T.Vector2(r, z)),
    n,
  ).rotateX(Math.PI / 2)
}

function sheets() {
  const points = [],
    colors = []
  const color = new T.Color()
  function quad(tint, a, b, c, d) {
    points.push(...a, ...b, ...c, ...a, ...c, ...d)
    color.setHex(tint)
    for (let i = 0; i < 6; i++) colors.push(color.r, color.g, color.b)
  }
  function build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.computeVertexNormals()
    return g
  }
  return { quad, build }
}

function tire() {
  // A crowned tread bed, rounded sidewalls and the fine raised rings on
  // either side of the lettering. Shoulder blocks wrap down over the bed.
  const side = [
    [372, 0],
    [371, 65],
    [368, 88],
    [360, 100],
    [340, 111],
    [318, 117],
    [312, 118],
    [311, 120],
    [309, 120],
    [308, 119],
    [303, 120],
    [298, 121],
    [275, 121],
    [270, 120],
    [268, 121],
    [266, 121],
    [265, 119],
    [254, 116],
    [249, 115],
    [246, 115.5],
    [243, 113],
    [234, 109],
    [219, 105],
  ]
  const casing = lathe(
    [
      ...side
        .slice(1)
        .reverse()
        .map(([r, z]) => [r, -z]),
      ...side,
    ],
    64,
  )
  const { quad, build } = sheets()
  const pitch = turn / 40
  const face = 0x3b3b3b,
    flank = 0x1d1c1e
  // Each tread station gives radius, lateral distance, skew and width.
  // Sloped block walls meet in the deep channels between the three rows
  // of interlocking center blocks and the alternating shoulder lugs.
  function block(i, sign, rows) {
    let last
    const phase = i % 1 === 0 ? -1 : 1
    for (const [r, z, skew, width] of rows) {
      const a = (i + sign * skew) * pitch
      const half = (sign * width * pitch) / 2
      const point = (k, d) => {
        const theta = a + k * half * (1 + d * 0.1)
        // Offset the edges in step with the adjacent row, breaking up
        // the longitudinal grooves as the blocks key into one another.
        const wave = Math.abs(z) < 90 ? 4 * Math.sin(40 * theta) : 0
        return polar(r - d * (z > 109 ? 4 : 17), theta, (sign * z + wave) * (1 - d * 0.08))
      }
      // Fine zig-zag siping stays flush with the cap and ends at the
      // shoulder. Use shared edges rather than overlapping decal strips.
      const slot = phase * 0.15 * Math.sin(0.2 * z) - 0.46 * skew
      const row = [
        point(-1, 1),
        point(-1, 0),
        point(slot - 0.038, 0),
        point(slot + 0.038, 0),
        point(1, 0),
        point(1, 1),
      ]
      if (last) {
        quad(flank, last[0], last[1], row[1], row[0])
        if (r > 365) {
          quad(face, last[1], last[2], row[2], row[1])
          quad(0x141416, last[2], last[3], row[3], row[2])
          quad(face, last[3], last[4], row[4], row[3])
        } else quad(face, last[1], last[4], row[4], row[1])
        quad(flank, last[4], last[5], row[5], row[4])
      } else quad(flank, row[5], row[4], row[1], row[0])
      last = row
    }
    quad(flank, last[0], last[1], last[4], last[5])
  }
  for (let i = 0; i < 40; i++) {
    const parity = i % 2 ? -1 : 1
    block(i, 1, [
      [386, -21, -0.13, 0.6],
      [387, -11, 0.01, 0.74],
      [387, 0, 0.18, 0.8],
      [387, 9, 0.13, 0.62],
      [386, 18, -0.07, 0.78],
      [386, 20, -0.16, 0.59],
    ])
    for (const sign of [-1, 1]) {
      const long = sign === parity
      block(i + 0.46 * sign, sign, [
        [386, 25, 0.18, 0.62],
        [386, 34, -0.05, 0.8],
        [385, 42, -0.21, 0.6],
        [385, 51, -0.1, 0.72],
        [384, 62, 0.12, 0.63],
      ])
      block(i + 0.2 * sign, sign, [
        [383, long ? 67 : 71, -0.1, 0.6],
        [382, 81, 0.03, 0.79],
        [380, 99, 0.19, 0.69],
        [375, 108, 0.14, 0.7],
        [365, 115, 0.1, 0.72],
        [355, 118, 0.18, 0.6],
        [348, 119, 0.1, 0.68],
        [337, 121, -0.08, 0.6],
        [long ? 317 : 329, 122.5, long ? 0.05 : -0.12, long ? 0.43 : 0.32],
      ])
      // A second stepped rib protects the recess between the long lugs.
      if (long)
        block(i + 0.65 * sign, sign, [
          [347, 117, 0.07, 0.19],
          [330, 121, -0.02, 0.29],
          [321, 122, 0.06, 0.18],
        ])
    }
  }
  lettering(quad)
  const tint = new T.Color()
  const p = casing.attributes.position
  const color = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getY(i))
    tint.setHex(r > 315 ? 0x111113 : r < 239 ? 0x161618 : 0x2b2b2b)
    color.setXYZ(i, tint.r, tint.g, tint.b)
  }
  casing.setAttribute('color', color)
  return [casing, build()]
}

// Raised white sidewall type. Bend each individual stroke onto the tire
// so the words stay readable even on the spare, without loading a font.
function lettering(quad) {
  const strokes = {
    A: ['083068', '1555'],
    B: ['08004051524303', '035364675808'],
    F: ['080060', '0343'],
    G: ['61501001071858686434'],
    T: ['0060', '3038'],
    K: ['0008', '600468'],
    O: ['105061675818070110'],
    2: ['011050616343072868'],
    l: ['1018'],
    r: ['0308', '051343'],
    i: ['1318', '1011'],
    a: ['031343545818071656'],
    n: ['0308', '0413435458'],
    o: ['134354574818070413'],
    e: ['58481807041343545606'],
    d: ['5058', '531304071858'],
    c: ['531304071858'],
    h: ['0008', '0413435458'],
    '-': ['0545'],
    '/': ['0860'],
  }
  function word(text, bearing, unit, color) {
    const width = (c) => (c === 'l' || c === 'i' ? 4.5 : c === ' ' ? 4.4 : c === 'r' ? 6.7 : 8.1)
    let start = -[...text].reduce((sum, c) => sum + width(c), 0) / 2
    for (const c of text) {
      const point = (u, v) =>
        polar(287 + (4 - v) * unit, bearing - ((start + u - 0.17 * v) * unit) / 287, 122)
      for (const path of strokes[c] || []) {
        for (let j = 2; j < path.length; j += 2) {
          const x = +path[j - 2],
            y = +path[j - 1]
          const dx = +path[j] - x,
            dy = +path[j + 1] - y
          const w = 0.88 / Math.hypot(dx, dy)
          const a = dx * w,
            b = dy * w
          quad(
            color,
            point(x - b - a * 0.63, y + a - b * 0.63),
            point(x + dx - b + a * 0.63, y + dy + a + b * 0.63),
            point(x + dx + b + a * 0.63, y + dy - a + b * 0.63),
            point(x + b - a * 0.63, y - a - b * 0.63),
          )
        }
      }
      start += width(c)
    }
  }
  word('All-Terrain T/A', Math.PI / 2, 3.2, 0xeeeae1)
  word('BFGoodrich', -Math.PI / 2, 3.25, 0xeeeae1)
  word('KO2', 0.71, 2.15, 0xaaa59d)
}

// The mounting face is 12 mm from the center plane. With the new offset
// this puts the pad against the existing rotor at its original 30 mm.
function alloy() {
  const { quad, build } = sheets()
  const bronze = 0x806044,
    bevel = 0x9a7959,
    shadow = 0x423221
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.25) * turn) / 10
    let last
    for (const [r, w, z] of [
      [76, 23, 55],
      [85, 21, 57],
      [105, 19, 64],
      [146, 17.5, 79],
      [170, 20, 83],
      [183, 25, 84],
      [194, 32, 84],
    ]) {
      const point = (d, h) => polar(r, a + d / r, z + h)
      const relief = Math.max(0, 1 - ((r - 135) / 59) ** 2)
      const row = [
        point(-w, -24),
        point(-w, -4),
        point(3 - w, 0),
        point(-10 * relief, 0),
        point(-7 * relief, -4 * relief),
        point(7 * relief, -4 * relief),
        point(10 * relief, 0),
        point(w - 3, 0),
        point(w, -4),
        point(w, -24),
      ]
      if (last) {
        const finish = [shadow, bevel, bronze, shadow, bronze, bevel, bronze, bevel, shadow, shadow]
        for (let j = 0; j < row.length; j++) {
          const k = (j + 1) % row.length
          quad(finish[j], last[j], row[j], row[k], last[k])
        }
      }
      last = row
    }
  }
  return build()
}

export function makeKo2Wheel() {
  const group = new T.Group()
  group.name = 'BFGoodrich All-Terrain T/A KO2'
  function add(component, name, roughness, metalness, envMapIntensity, parts) {
    const geometries = parts.map(([g, hex]) => {
      const part = g.deleteAttribute('uv')
      if (!part.index) {
        const indices = new Uint16Array(part.attributes.position.count)
        for (let i = 0; i < indices.length; i++) indices[i] = i
        part.setIndex(new T.BufferAttribute(indices, 1))
      }
      if (hex !== undefined) {
        const c = new T.Color(hex)
        const a = new T.BufferAttribute(new Float32Array(part.attributes.position.count * 3), 3)
        for (let i = 0; i < a.count; i++) a.setXYZ(i, c.r, c.g, c.b)
        part.setAttribute('color', a)
      }
      return part
    })
    const geo = mergeGeometries(geometries).scale(0.001, 0.001, 0.001)
    const material = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness,
      metalness,
      envMapIntensity,
      side: T.DoubleSide,
    })
    const mesh = new T.Mesh(geo, material)
    mesh.name = name
    mesh.userData.ko2 = component
    group.add(mesh)
  }
  add(
    'tire',
    'KO2 tread, casing and raised white letters',
    0.88,
    0,
    0.55,
    tire().map((g) => [g]),
  )
  const satin = 0x806044,
    dark = 0x242529,
    steel = 0x85868b
  const pad = new T.Shape().absarc(0, 0, 82, 0, turn)
  pad.holes.push(new T.Path().absarc(0, 0, 30, 0, turn, true))
  for (const [x, y] of ko2Lugs)
    pad.holes.push(new T.Path().absarc(1000 * x, 1000 * y, 16.4, 0, turn, true))
  const hub = new T.ExtrudeGeometry(pad, {
    depth: 44,
    curveSegments: 10,
    bevelEnabled: false,
  }).translate(0, 0, 12)
  // Seat the cap inside the 60 mm bore. The backing sits just below the
  // bronze face at Z = 56, with room for the silver emblem's rolled edges.
  const capFace = 54.9
  const emblem = centerCap().scale(1, 1, 0.5).translate(0, 0, capFace - 96 * 0.5)
  const metal = [
    [alloy()],
    [
      lathe(
        [
          [204, -103],
          [222, -108],
          [225, -106],
          [225, -101],
          [216, -94],
          [214, 83],
          [222, 97],
          [204, 87],
          [197, 63],
          [198, -87],
          [204, -103],
        ],
        80,
      ),
      dark,
    ],
    [
      lathe(
        [
          [182, 49],
          [186, 48],
          [193, 64],
          [211, 79],
          [220, 98],
          [203, 98],
          [189, 87],
          [186, 83],
          [182, 49],
        ],
        80,
      ),
      satin,
    ],
    [
      lathe(
        [
          [192, 88],
          [198, 89],
          [206, 97],
          [221, 97],
          [225, 100],
          [225, 106],
          [223, 108],
          [202, 108],
          [199, 106],
          [195, 97],
          [192, 88],
        ],
        72,
      ),
      dark,
    ],
    [
      lathe(
        [
          [196, 97],
          [198, 101],
          [196, 104],
          [194, 102],
          [194, 98],
          [196, 97],
        ],
        96,
      ),
      satin,
    ],
    [hub, satin],
    [
      lathe([
        [0, 44],
        [29.5, 44],
        [29.5, 55.5],
        [29.2, 56],
        [29, 56],
        [29, capFace],
        [0, capFace],
      ]),
      dark,
    ],
    [emblem, 0xe1dfd7],
  ]
  // Recessed perimeter fasteners and one black valve stem.
  const washer = lathe(
    [
      [0, 107],
      [8, 107],
      [8, 109],
      [6, 110],
      [0, 110],
    ],
    8,
  )
  const bolt = lathe(
    [
      [0, 110],
      [5.3, 110],
      [5.3, 112],
      [4.8, 113],
      [0, 113],
    ],
    6,
  )
  for (let i = 0; i < 24; i++) {
    const [x, y] = polar(212, (turn * i) / 24)
    metal.push(
      [washer.clone().translate(x, y, 0), 0x101013],
      [bolt.clone().translate(x, y, 0), steel],
    )
  }
  metal.push([
    lathe(
      [
        [0, 72],
        [6, 72],
        [5, 86],
        [4, 102],
        [0, 102],
      ],
      10,
    ).translate(...polar(189, turn * 0.25, 0)),
    dark,
  ])
  const nuts = []
  for (const [x, y] of ko2Lugs) {
    const at = (g) => g.translate(x * 1000, y * 1000, 0)
    metal.push([
      at(
        lathe(
          [
            [7, 12],
            [16.7, 12],
            [16.7, 55],
            [18, 56],
            [17, 57],
            [15, 57],
            [13, 45],
            [7, 45],
            [7, 12],
          ],
          20,
        ),
      ),
      0x16171a,
    ])
    const nut = lathe(
      [
        [0, 45],
        [13, 45],
        [13, 51],
        [12.15, 52],
        [12.15, 65],
        [10, 68],
        [0, 68],
      ],
      6,
    ).toNonIndexed()
    nut.computeVertexNormals()
    nuts.push([at(nut), 0x9f9b96])
  }
  add('rim', '17-inch bronze alloy and bead ring', 0.36, 0.43, 1.35, metal)
  add('lugs', 'Lug nuts', 0.23, 0.63, 1.5, nuts)
  return group
}
