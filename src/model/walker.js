import * as T from 'three'
import { makeDriverHead } from './driverHead.js'
import { makeShoe } from './footwell.js'

const jacket = 0x17191e,
  rib = 0x24272d,
  piping = 0x393d43,
  shirt = 0x0d1014
const denim = 0x2a303c,
  seam = 0x20252f,
  skin = 0xd99e7e
const { cos, sin, PI } = Math
const round = (v, p) => Math.sign(v) * Math.abs(v) ** p

// One vertex-coloured mesh per rigid segment. Section dimensions here
// are millimetres; the joint positions and world transforms are metres.
function tailor(material, draw) {
  const points = [],
    colors = [],
    indices = []
  const pigment = new T.Color()
  function patch(color, n, m, sample, wrap = false) {
    const offset = points.length / 3,
      cols = wrap ? n : n + 1
    pigment.setHex(color)
    for (let j = 0; j <= m; j++) {
      for (let i = 0; i < cols; i++) {
        const [x, y, z, tone = 1] = sample(i / n, j / m)
        points.push(x * 0.001, y * 0.001, z * 0.001)
        colors.push(pigment.r * tone, pigment.g * tone, pigment.b * tone)
        if (i === n || j === m) continue
        const a = offset + j * cols + i,
          b = offset + j * cols + ((i + 1) % cols)
        indices.push(a, b, a + cols, b, b + cols, a + cols)
      }
    }
  }
  // Each row gives height, half depth, half width, fore/aft and lateral
  // offsets, and an optional shadow value for folds and seams.
  function loft(color, rows, p = 0.93, n = 16) {
    patch(
      color,
      n,
      rows.length - 1,
      (u, v) => {
        const [y, d, w, x = 0, z = 0, shade = 1] = rows[Math.round(v * (rows.length - 1))]
        return [x - d * round(cos(2 * PI * u), p), y, z + w * round(sin(2 * PI * u), p), shade]
      },
      true,
    )
  }
  draw(loft, patch)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return new T.Mesh(g, material)
}

function jacketFront(loft, patch) {
  const rows = [
    [-39, 0, 0],
    [-35, 107, 149],
    [-21, 115, 164],
    [10, 116, 165],
    [25, 124, 171],
    [40, 115, 162, -2, 0, 0.72],
    [54, 120, 168],
    [80, 116, 164],
    [148, 111, 158],
    [240, 112, 165, -2],
    [367, 117, 183, -6],
    [456, 118, 195, -6],
    [498, 110, 202, -3],
    [532, 95, 186],
    [555, 80, 142],
    [578, 66, 92],
    [581, 0, 0],
  ]
  loft(jacket, rows, 0.83, 40)
  const front = (y, z, raise = 0) => {
    const i = rows.findIndex((r) => r[0] >= y)
    const a = rows[i - 1],
      b = rows[i],
      t = (y - a[0]) / (b[0] - a[0])
    const at = (k) => T.MathUtils.lerp(a[k] || 0, b[k] || 0, t)
    const depth = at(1) * (1 - Math.min(1, Math.abs(z) / at(2)) ** (2 / 0.83)) ** (0.83 / 2)
    return [at(3) - depth - raise, y, z]
  }
  // Elastic waistband, open lapels and the small piece of red/white facing.
  loft(
    rib,
    [
      [-34, 111, 154],
      [-27, 117, 166],
      [6, 118, 167],
      [10, 116, 165],
    ],
    0.83,
    32,
  )
  patch(shirt, 18, 16, (u, v) => front(353 + 205 * v, (2 * u - 1) * (4 + 91 * v), 4))
  for (const side of [-1, 1]) {
    patch(rib, 4, 16, (u, v) =>
      front(352 + 206 * v, side * (2 + 92 * v + 11 * u), 5 + 4 * sin(PI * u)),
    )
    for (const [k, color] of [0xcc2637, 0xf2f0e9].entries()) {
      patch(color, 1, 6, (u, v) => front(495 + 54 * v, side * (65 + 25 * v - 4 * (u + k)), 7))
    }
    patch(rib, 2, 12, (u, v) =>
      front(68 + 160 * v, side * (141 - 46 * v + 8 * u), 3 + 2 * sin(PI * u)),
    )
  }
  loft(shirt, [
    [522, 82, 92, -7],
    [565, 75, 83, -5],
    [590, 70, 76],
  ])
  loft(
    skin,
    [
      [553, 66, 64, 0, 0, 0.6],
      [601, 64, 62, 0, 0, 0.67],
      [653, 61, 57, 0, 0, 0.52],
      [708, 48, 47, 0, 0, 0.53],
    ],
    1,
    20,
  )
  const collar = (u, v) => {
    const a = (u - 0.5) * 4.12
    return [101 * cos(a) - 9 * v, 535 + 59 * v + 17 * cos(a), (101 + 4 * v) * sin(a)]
  }
  patch(jacket, 24, 4, collar)
  patch(rib, 24, 1, (u, v) => collar(u, 0.93 + 0.08 * v))
  // Front zipper and embroidered patch match the driver in the cabin.
  patch(rib, 3, 48, (u, v) => front(-15 + 371 * v, 16 * (u - 0.5), 3))
  patch(0x54575d, 1, 48, (u, v) => front(-15 + 371 * v, 3 * (u - 0.5), 4))
  patch(0x85878c, 1, 3, (u, v) => front(334 + 22 * v, 8 * (u - 0.5), 5))
  for (const [z, y, w, h, color] of [
    [87, 396, 42, 23, 0x0d162a],
    [90, 401, 18, 13, 0xf2f0e9],
    [108, 401, 18, 13, 0xbd233c],
  ])
    patch(color, 4, 2, (u, v) => front(y + h * v, z + w * u, color === 0x0d162a ? 2 : 3))
}

function hand(loft) {
  // Palm is on the +X side. The thumb points inwards at the top of the wave.
  loft(
    skin,
    [
      [12, 19, 22],
      [0, 20, 26],
      [-25, 18, 35],
      [-48, 19, 41],
      [-74, 15, 42],
      [-89, 12, 37],
      [-99, 2, 24],
    ],
    0.8,
  )
  for (const [base, splay, len, r] of [
    [-29, -12, 79, 10],
    [-9, -3, 88, 10],
    [11, 6, 82, 9.5],
    [30, 15, 64, 8],
  ]) {
    loft(
      skin,
      [
        [-75, r, r, 0, base],
        [-92, r, r, 0, base],
        [-89 - len * 0.45, r * 0.89, r * 0.9, 1, base + 0.45 * splay, 0.93],
        [-89 - len * 0.71, r * 0.85, r * 0.85, 4, base + 0.71 * splay],
        [-89 - len + 4, r * 0.75, r * 0.78, 7, base + splay],
        [-89 - len, 0, 0, 8, base + splay],
      ],
      1,
      8,
    )
  }
  loft(
    skin,
    [
      [-19, 0, 0, 3, -16],
      [-33, 15, 17, 6, -27],
      [-48, 14, 16, 10, -41],
      [-65, 12, 14, 13, -56],
      [-87, 9, 10, 18, -67],
      [-94, 0, 0, 19, -69],
    ],
    1,
    10,
  )
}

function joint(parent, x, y, z) {
  const part = new T.Group()
  part.position.set(x, y, z)
  parent.add(part)
  return part
}

export function makeWalker() {
  const root = new T.Group()
  root.name = 'walking-driver'
  const material = new T.MeshStandardMaterial({
    roughness: 0.85,
    side: T.DoubleSide,
    vertexColors: true,
  })
  const spine = joint(root, 0, 0, 0),
    neck = joint(spine, 0, 0.65, 0)
  const face = makeDriverHead()
  face.position.set(-0.085, 0.089, 0)
  face.scale.z = 1.035
  neck.add(face)
  spine.add(tailor(material, jacketFront))
  root.add(
    tailor(material, (loft) =>
      loft(
        denim,
        [
          [-114, 0, 0, 9],
          [-95, 77, 113, 7],
          [-61, 100, 155, 6],
          [-20, 108, 161],
          [27, 104, 153],
          [44, 0, 0],
        ],
        0.85,
        24,
      ),
    ),
  )

  // Rounded ends overlap the next sleeve or trouser section so the
  // silhouette stays continuous at full knee and elbow flexion.
  const upper = tailor(material, (loft) =>
    loft(jacket, [
      [65, 0, 0],
      [56, 40, 31],
      [31, 72, 55],
      [-10, 83, 68],
      [-54, 81, 68],
      [-109, 74, 60],
      [-220, 63, 57],
      [-256, 68, 59],
      [-266, 62, 56, 0, 0, 0.75],
      [-283, 66, 59],
      [-314, 60, 55],
      [-345, 49, 43],
      [-369, 0, 0],
    ]),
  )
  const lower = tailor(material, (loft) => {
    loft(jacket, [
      [54, 0, 0],
      [34, 48, 42],
      [0, 58, 53],
      [-34, 61, 56],
      [-82, 60, 55],
      [-151, 50, 48],
      [-184, 52, 48],
      [-195, 44, 42, 0, 0, 0.65],
      [-212, 50, 47],
      [-227, 39, 37],
      [-240, 0, 0],
    ])
    loft(rib, [
      [-219, 40, 40],
      [-227, 41, 38],
      [-259, 33, 33],
      [-265, 32, 32],
      [-266, 19, 22],
    ])
    loft(piping, [
      [-255, 35, 34],
      [-258, 34, 34],
    ])
  })
  const palm = tailor(material, hand)
  const thigh = tailor(material, (loft) =>
    loft(
      denim,
      [
        [68, 0, 0],
        [38, 76, 65],
        [0, 99, 80],
        [-79, 102, 84],
        [-145, 94, 83],
        [-247, 85, 76],
        [-335, 73, 68],
        [-378, 78, 68],
        [-392, 72, 64, 0, 0, 0.74],
        [-409, 76, 66],
        [-427, 70, 64],
        [-467, 55, 50],
        [-491, 0, 0],
      ],
      0.88,
    ),
  )
  const calf = tailor(material, (loft) => {
    loft(denim, [
      [60, 0, 0],
      [36, 54, 51],
      [0, 68, 62],
      [-46, 66, 62],
      [-114, 71, 65, 7],
      [-168, 69, 62, 9],
      [-264, 56, 53, 4],
      [-302, 55, 53],
      [-321, 59, 55],
      [-332, 54, 53, 0, 0, 0.7],
      [-347, 60, 54],
      [-362, 51, 50],
      [-385, 48, 47],
    ])
    loft(seam, [
      [-359, 53, 51],
      [-376, 52, 49],
      [-387, 48, 47],
      [-389, 36, 36],
    ])
    loft(shirt, [
      [-374, 41, 39],
      [-433, 41, 38],
    ])
  })
  const shoe = makeShoe(material)
  shoe.position.set(0.055, -0.083, 0)
  const side = (s) => {
    const shoulder = joint(spine, 0, 0.504, 0.194 * s)
    const elbow = joint(shoulder, 0, -0.315, 0)
    const wrist = joint(elbow, 0, -0.265, 0)
    const hip = joint(root, 0, 0, 0.091 * s)
    const knee = joint(hip, 0, -0.425, 0)
    const ankle = joint(knee, 0, -0.412, 0)
    for (const [pivot, mesh] of [
      [shoulder, upper],
      [elbow, lower],
      [wrist, palm],
      [hip, thigh],
      [knee, calf],
      [ankle, shoe],
    ]) {
      const copy = mesh.clone()
      copy.scale.z = s
      pivot.add(copy)
    }
    return { shoulder, elbow, wrist, hip, knee, ankle }
  }
  return { root, spine, neck, face, left: side(1), right: side(-1) }
}
