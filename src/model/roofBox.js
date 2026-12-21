import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { barTop, barX, boxCenter, boxSize, roofPose } from '../roofKit.js'
import { ease } from '../rack.js'
import { makeRoofBars } from './roofBars.js'

// Longitudinal sections in mm from the nose. Half beam, crown, shoulder,
// bottom edge of lid and floor. The raised ends clear the roof and antenna.
const L = boxSize.length * 1000
const W = boxSize.width * 500
const H = boxSize.rise * 1000
const stations = [
  [0, 0, 143, 141, 132, 130],
  [5, 112, 149, 145, 123, 116],
  [17, 221, 161, 151, 116, 27],
  [35, 290, 174, 163, 110, 6],
  [60, 325, 191, 170, 107, 5],
  [172, 411, 248, 202, 102, 8],
  [210, 420, 263, 213, 102, 18],
  [320, 425, 299, 252, 101, 42],
  [515, 430, 340, 296, 101, 43],
  [810, 432, 370, 327, 101, 41],
  [985, 432, 378, 336, 101, 41],
  [1145, 432, H, 341, 101, 41],
  [1420, 431, 375, 338, 101, 41],
  [1590, 427, 366, 329, 101, 34],
  [1700, 425, 357, 321, 102, 8],
  [1780, 424, 347, 311, 104, 10],
  [1830, 412, 330, 299, 109, 22],
  [1904, 325, 263, 243, 136, 71],
  [1923, 292, 237, 216, 154, 113],
  [1937, 200, 217, 205, 173, 145],
  [L, 0, 202, 200, 196, 194],
]

// Slope-limited cubic interpolation avoids ripples along the silhouette
// and keeps every station inside the published envelope.
function profile(i, f) {
  const a = stations[i],
    b = stations[i + 1]
  const slope = (k, c) =>
    (stations[k + 1][c] - stations[k][c]) / (stations[k + 1][0] - stations[k][0])
  const tangent = (k, c) => {
    if (!k) return slope(0, c)
    if (k === stations.length - 1) return slope(k - 1, c)
    const left = slope(k - 1, c),
      right = slope(k, c)
    return left * right <= 0 ? 0 : (2 * left * right) / (left + right)
  }
  return a.map(
    (v, c) =>
      T.MathUtils.lerp(v, b[c], ease(f)) +
      (b[0] - a[0]) * f * (1 - f) * ((1 - f) * tangent(i, c) - f * tangent(i + 1, c)),
  )
}

function section([x, w, top, edge, seam, floor]) {
  const factor = Math.min(1, w / 406, (top - seam) / 95, (seam - floor) / 19)
  // The molded side recess sweeps up at both ends of the grip.
  const panel = ease(x, 300, 345) * (1 - ease(x, 1715, 1763))
  const cut = ease(x, 320, 467) * (1 - ease(x, 1570, 1735))
  const lower = 0.75 - 0.51 * cut
  const flank = (from, depth) => [T.MathUtils.lerp(seam, edge, from), w - depth * factor]
  const lip = (height, depth) => [seam + height * factor, w - depth * factor]
  const crown = (fraction, depth = 0) => [
    top - (top - edge) * fraction ** 2.5 - depth * factor,
    fraction * w,
  ]
  // Twin stiffening ridges kink outward toward the squared-off rear.
  const rib = 0.21 + 0.11 * ease(x, 1230, 1310)
  const rise = 3.8 * ease(x, 808, 926) * (1 - ease(x, 1830, 1910))
  const lid = [
    crown(0),
    crown(0.13),
    crown(rib - 0.016),
    crown(rib, rise),
    crown(rib + 0.019),
    crown(0.46),
    crown(0.56),
    crown(0.64),
    crown(0.653, 2.1),
    crown(0.69, 5),
    crown(0.75, 8),
    crown(0.82, 10),
    crown(0.87, 11),
    flank(0.91, 30),
    flank(0.875, 24),
    flank(0.85, 21),
    flank(0.843, 21 + panel * 5),
    flank(0.815, 20 + panel * 11),
    flank(lower + 0.04, 6 + panel * 20),
    flank(lower + 0.015, 6 + panel * 17),
    flank(lower, 5 + panel * 10),
    flank(lower - 0.022, 4),
    flank(lower - 0.046, 3),
    flank(0.14, 2),
    lip(5, 1),
    lip(2, 3),
    lip(0, 6),
  ]
  const tub = [
    lip(0, 6),
    lip(-2, 11),
    lip(-5, 11),
    lip(-7, 8),
    lip(-11, 8),
    [floor + (seam - floor) * 0.52, w - 15 * factor],
    [floor + (seam - floor) * 0.27, w - 30 * factor],
    [floor + (seam - floor) * 0.13, w - 48 * factor],
    [floor + (seam - floor) * 0.05, w - 73 * factor],
    [floor, w * 0.73],
    [floor, 0],
  ]
  return { x, lid, tub }
}

// Sweep both halves with continuous normals across the crown.
function shell(rows, key) {
  const pos = [],
    idx = []
  rows.forEach(({ x, [key]: half }, i) => {
    const mirrored = half.map(([y, z]) => [y, -z]).reverse()
    const ring =
      key === 'lid' ? mirrored.slice(0, -1).concat(half) : half.slice(0, -1).concat(mirrored)
    ring.forEach(([y, z], j) => {
      const n = pos.length / 3
      pos.push(x - L / 2, y, z)
      if (!i || !j) return
      const a = n - ring.length
      idx.push(a - 1, a, n, n, n - 1, a - 1)
    })
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function emboss(points, depth, bevel = 1) {
  const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
  return new T.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: !!bevel,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
  })
}

// Raised grip, silver key barrel, lock indicator and white THULE wordmark.
// The same tooling faces out on both sides of the dual-opening lid.
function fittings() {
  const parts = []
  function add(g, color, x, y, z) {
    g.translate(x, y, z)
    const piece = g.index ? g.toNonIndexed() : g
    piece.deleteAttribute('uv')
    const tint = new T.Color(color)
    const rgb = new Float32Array(piece.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i)
    piece.setAttribute('color', new T.BufferAttribute(rgb, 3))
    parts.push(piece)
  }
  const dark = 0x111216
  add(
    emboss(
      [
        [-270, 133],
        [-246, 155],
        [249, 155],
        [272, 132],
        [227, 82],
        [-222, 82],
      ],
      19,
      2,
    ),
    dark,
    0,
    0,
    412,
  )
  add(
    emboss(
      [
        [-258, 135],
        [-234, 151],
        [232, 151],
        [259, 135],
        [240, 121],
        [-242, 121],
      ],
      10,
      2,
    ),
    0x303236,
    0,
    0,
    W - 12,
  )
  add(
    emboss(
      [
        [-208, 87],
        [-156, 11],
        [161, 11],
        [201, 87],
      ],
      36,
      4,
    ),
    0x17191c,
    0,
    0,
    369,
  )
  add(
    emboss(
      [
        [-112, 76],
        [-93, 28],
        [96, 28],
        [112, 76],
      ],
      6,
      2,
    ),
    0x08090c,
    0,
    0,
    412,
  )
  add(new T.BoxGeometry(65, 26, 5), 0x40434a, 7, 52, 419)
  add(new T.BoxGeometry(10, 22, 3), 0xa7afb7, 46, 52, 419)
  add(new T.CylinderGeometry(8, 8, 4, 16).rotateX(Math.PI / 2), 0xbcc2cb, -75, 52, 420)
  add(new T.BoxGeometry(2, 10, 1), dark, -75, 52, 422)
  // Strokes on the grip, in units of a millimetre.
  for (const [u, v, w, h] of [
    [0, 12, 13, 3],
    [5, 0, 4, 14],
    [15, 0, 4, 15],
    [23, 0, 4, 15],
    [18, 6, 6, 3],
    [29, 2, 4, 13],
    [37, 2, 4, 13],
    [30, 0, 10, 4],
    [44, 0, 4, 15],
    [46, 0, 9, 3],
    [57, 0, 4, 15],
    [60, 12, 8, 3],
    [60, 6, 7, 3],
    [60, 0, 8, 3],
  ])
    add(new T.BoxGeometry(w, h, 0.9), 0xf6f7fb, 129 + u + w / 2, 96 + v + h / 2, 433.4)
  for (const x of [-740, -686, 692, 742]) {
    add(new T.CylinderGeometry(3.5, 3.5, 6, 10).rotateX(Math.PI / 2), 0x555962, x, 133, 422)
  }
  const half = mergeGeometries(parts)
  return mergeGeometries([half, half.clone().rotateY(Math.PI)])
}

export function makeMotionBox() {
  const root = new T.Group()
  root.name = 'Thule Motion 3 L'
  root.position.set(boxCenter, barTop, 0)
  root.scale.setScalar(0.001)
  const rows = []
  for (let i = 0; i < stations.length - 1; i++) {
    const count = Math.max(4, Math.ceil((stations[i + 1][0] - stations[i][0]) / 18))
    for (let j = 0; j < count; j++) rows.push(section(profile(i, j / count)))
  }
  rows.push(section(stations.at(-1)))
  const gloss = new T.MeshStandardMaterial({
    color: 0x16171a,
    roughness: 0.177,
    metalness: 0.36,
    side: T.DoubleSide,
  })
  const base = new T.MeshStandardMaterial({
    color: 0x191a1e,
    roughness: 0.44,
    metalness: 0.17,
    side: T.DoubleSide,
  })
  const grip = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.315, metalness: 0.32 })
  root.add(
    new T.Mesh(shell(rows, 'lid'), gloss),
    new T.Mesh(shell(rows, 'tub'), base),
    new T.Mesh(fittings(), grip),
  )
  const feet = [],
    jaws = []
  const jawDepth = (boxSize.height - boxSize.rise) * 1000
  const jaw = emboss(
    [
      [0, 8],
      [10, 8],
      [10, -24],
      [5, -32],
      [-18, -jawDepth + 1],
      [-30, -jawDepth + 1],
      [-30, -32],
      [-5, -25],
      [0, -16],
    ],
    27,
    1,
  ).translate(0, 0, -13.5)
  for (const bar of barX)
    for (const side of [-1, 1]) {
      const x = (bar - boxCenter) * 1000,
        z = side * 290
      feet.push(
        emboss(
          [
            [-91, 55],
            [-64, 1],
            [65, 1],
            [93, 55],
          ],
          70,
          1,
        ).translate(x, 0, z - 35),
      )
      for (const dir of [-1, 1]) {
        const claw = new T.Mesh(jaw, base)
        claw.position.set(x + dir * 43, 0, z)
        claw.rotation.y = dir < 0 ? Math.PI : 0
        root.add(claw)
        jaws.push(claw)
      }
    }
  root.add(new T.Mesh(mergeGeometries(feet), base))
  function pose(drop, lock) {
    root.visible = drop > 0
    root.position.y = barTop + 0.5 * (1 - drop)
    root.rotation.z = 0.034 * (1 - drop)
    for (const claw of jaws) claw.rotation.z = 0.81 * (1 - lock)
    const alpha = ease(drop, 0, 0.135)
    for (const m of [gloss, grip, base]) {
      m.transparent = alpha < 1
      m.depthWrite = alpha === 1
      m.opacity = alpha
    }
  }
  pose(0, 0)
  return { root, pose }
}

export function makeRoofKit(body) {
  const rack = makeRoofBars(),
    box = makeMotionBox()
  body.add(rack.root, box.root)
  let prior
  return (time) => {
    if (time === prior) return
    prior = time
    const p = roofPose(time)
    rack.pose(p.front, p.rear, p.fasten)
    box.pose(p.box, p.lock)
  }
}
