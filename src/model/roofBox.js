import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { barTop, barX, boxCenter, boxSize, boxModel, roofPose } from '../roofKit.js'
import { ease } from '../rack.js'
import { makeRoofTent } from './roofTent.js'
import { makeTentRack } from './trailRoof.js'
import { makeRoofBars } from './roofBars.js'
import { makeBoxLid } from './boxLid.js'

// Longitudinal sections in mm from the nose. Half beam, crown, shoulder,
// bottom edge of lid and floor. The ends drop below the bar tops.
const L = boxSize.length * 1000
const W = boxSize.width * 500
const H = boxSize.rise * 1000
const stations = [
  [0, 0, 91, 89, 80, 77],
  [3, 88, 95, 91, 71, 66],
  [14, 177, 103, 96, 62, 55],
  [28, 235, 114, 105, 55, 47],
  [38, 253, 122, 109, 53, 44],
  [43, 257, 126, 110, 52, 37],
  [46, 260, 128, 111, 52, -15],
  [58, 275, 136, 117, 49, -26],
  [149, 356, 192, 146, 37, -38],
  [169, 373, 197, 148, 35, -42],
  [203, 399, 199, 153, 33, -45],
  [232, 410, 208, 163, 32, -47],
  [327, 414, 234, 185, 38, -49],
  [486, 420, 267, 213, 51, 10],
  [724, 426, 293, 240, 52, 13],
  [995, 429, 304, 253, 52, 13],
  [1102, 429, H, 255, 52, 13],
  [1352, 428, 301, 253, 52, 13],
  [1580, 423, 292, 249, 52, 13],
  [1662, 421, 288, 246, 52, -12],
  [1815, 413, 278, 236, 52, -30],
  [1912, 406, 270, 224, 58, -29],
  [2012, 394, 256, 204, 81, -5],
  [2057, 371, 248, 197, 117, 7],
  [2069, 357, 245, 195, 132, 20],
  [2119, 286, 220, 191, 152, 108],
  [2136, 258, 211, 194, 156, 135],
  [2138, 256, 210, 194, 157, 149],
  [2148, 222, 204, 195, 158, 154],
  [L, 0, 201, 194, 162, 158],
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
  const factor = Math.min(1, w / 340, (top - seam) / 65)
  const overhang = ease(x, 20, 95) * (1 - ease(x, 2058, 2143))
  // The side scallop rises to a point at the nose, levels off along
  // the handle, then climbs into the short second facet ahead of the tail.
  const ramp = (a, b) => T.MathUtils.clamp((x - a) / (b - a), 0, 1)
  const panel = ease(x, 326, 358) * (1 - ease(x, 1845, 1918))
  const belt = 0.774 - 0.3 * ramp(347, 454) + 0.35 * ramp(1590, 1838)
  const lower = belt - 0.36 * (1 - ramp(206, 340)) - 0.4 * ramp(1866, 1990)
  const flank = (from, depth) => [T.MathUtils.lerp(seam, edge, from), w - depth * factor]
  const lip = (height, depth) => [seam + height * factor, w - depth * factor]
  const crown = (fraction, depth = 0) => [
    top - (top - edge) * fraction ** 2.5 - depth * factor,
    fraction * w,
  ]
  // The nose has a flat cap ahead of the two outer shoulders. Sweep the
  // returns diagonally into the narrower tail. The paired grooves on
  // top split around the middle of the lid and meet on the rear cap.
  const shoulder = 0.632 - 0.041 * ease(x, 1940, 2040)
  const cap = ease(x, 155, 203) * (1 - ease(x, 2032, 2100))
  const rib = 0.194 + 0.104 * ease(x, 1410, 1490)
  const depth = 3.3 * ease(x, 806, 939) * (1 - ease(x, 2060, 2072))
  const lid = [
    crown(0),
    crown(0.129),
    crown(rib - 0.012),
    crown(rib, depth),
    crown(rib + 0.014),
    crown(0.43),
    crown(0.55),
    crown(shoulder - 0.017),
    crown(shoulder, cap * 3.9),
    crown(shoulder + 0.021, cap * 7.5),
    crown(0.77, cap * 10),
    crown(0.917, cap * 11),
    flank(0.99, 22),
    flank(0.958, 19),
    flank(0.937, 19),
    flank(0.923, 18 + panel * 5),
    flank(0.902, 17 + panel * 11),
    flank(lower + 0.059, 7 + panel * 25),
    flank(lower + 0.045, 6 + panel * 24),
    flank(lower, 5 + panel * 4),
    flank(lower - 0.009, 3),
    flank(lower - 0.026, 2),
    flank(0.14, 1),
    lip(5, 0),
    lip(2, 1),
    lip(0, 4),
  ]
  const tubEdge = (part, depth) => [T.MathUtils.lerp(floor, seam, part), w - factor * depth]
  const bevel = 1 - 0.79 * overhang
  const tub = [
    lip(0, 4),
    tubEdge(0.964, 10),
    tubEdge(0.915, 13),
    tubEdge(0.897, 11),
    tubEdge(0.878, 12 + 13 * bevel),
    tubEdge(0.62, 20 + 10 * bevel),
    tubEdge(0.28, 35 + 5 * bevel),
    tubEdge(0.08, 68),
    [floor, w * 0.69],
    [floor + 3 * factor, w * 0.32],
    [floor + 4 * factor, 0],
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
  const dark = 0x101114
  add(
    emboss(
      [
        [-291, 144],
        [-252, 168],
        [252, 168],
        [289, 144],
        [240, 88],
        [-237, 88],
      ],
      19,
      2,
    ),
    dark,
    0,
    0,
    W - 22,
  )
  add(
    emboss(
      [
        [-278, 146],
        [-250, 164],
        [245, 164],
        [274, 146],
        [246, 128],
        [-248, 128],
      ],
      10,
      2,
    ),
    0x303236,
    0,
    0,
    W - 12,
  )
  const handles = parts.splice(0)
  add(
    emboss(
      [
        [-211, 44],
        [-146, -35],
        [-138, -36],
        [140, -36],
        [148, -35],
        [202, 44],
      ],
      36,
      4,
    ),
    0x17191c,
    0,
    0,
    365,
  )
  add(
    emboss(
      [
        [-114, 35],
        [-93, -12],
        [95, -12],
        [112, 35],
      ],
      6,
      2,
    ),
    0x08090c,
    0,
    0,
    402,
  )
  add(new T.CylinderGeometry(8, 8, 4, 16).rotateX(Math.PI / 2), 0xbcc2cb, -75, 11, 410)
  const lower = mergeGeometries(parts)
  parts.length = 0
  parts.push(...handles)
  // Strokes on the grip, in units of a millimetre.
  const strokes = [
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
  ]
  for (const [u, v, w, h] of strokes)
    add(new T.BoxGeometry(w, h, 0.9), 0xf6f7fb, 145 + u + w / 2, 101 + v + h / 2, W - 0.9)
  for (const [x, y, z] of [
    [-805, 111, 413],
    [-744, 111, 415],
    [722, 119, 412],
    [787, 119, 409],
  ]) {
    add(new T.CylinderGeometry(3.7, 3.7, 5, 12).rotateX(Math.PI / 2), 0x64676b, x, y, z)
  }
  const half = mergeGeometries(parts)
  parts.length = 0
  // The small rear badge follows the cutback below the trailing lip.
  add(
    emboss(
      [
        [-86, 21],
        [-64, -25],
        [64, -25],
        [86, 21],
      ],
      17,
      3,
    ),
    dark,
    0,
    0,
    -17,
  )
  add(new T.BoxGeometry(164, 5, 11), 0x30343c, 0, 18, 1)
  for (const [u, v, w, h] of strokes)
    add(new T.BoxGeometry(w, h, 0.95), 0xf6f7fb, u + w / 2 - 34, v + h / 2 - 10, 3.4)
  const rear = mergeGeometries(parts)
    .rotateX(0.49)
    .rotateY(Math.PI / 2)
    .translate(L / 2 - 24, 118, 0)
  return {
    moving: mergeGeometries([half, half.clone().rotateY(Math.PI)]),
    fixed: mergeGeometries([lower, lower.clone().rotateY(Math.PI), rear]),
  }
}

export function makeMotionBox() {
  const root = new T.Group()
  root.name = boxModel
  root.position.set(boxCenter, barTop, 0)
  root.scale.setScalar(0.001)
  const rows = []
  for (let i = 0; i < stations.length - 1; i++) {
    const count = Math.max(4, Math.ceil((stations[i + 1][0] - stations[i][0]) / 18))
    for (let j = 0; j < count; j++) rows.push(section(profile(i, j / count)))
  }
  rows.push(section(stations.at(-1)))
  const gloss = new T.MeshPhysicalMaterial({
    name: 'Gloss black lid',
    color: 0x101114,
    roughness: 0.145,
    metalness: 0.32,
    clearcoat: 0.5,
    clearcoatRoughness: 0.08,
    envMapIntensity: 0.84,
    side: T.FrontSide,
  })
  const base = new T.MeshStandardMaterial({
    color: 0x141517,
    roughness: 0.32,
    metalness: 0.17,
    side: T.DoubleSide,
  })
  const grip = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.315, metalness: 0.32 })
  const trim = fittings()
  root.add(new T.Mesh(shell(rows, 'tub'), base), new T.Mesh(trim.fixed, grip))
  const lid = new T.Group()
  lid.name = 'Motion 3 lid'
  const skin = shell(rows, 'lid')
  lid.add(new T.Mesh(skin, gloss), new T.Mesh(trim.moving, grip))
  root.add(lid)
  const openLid = makeBoxLid(root, lid, skin, rows, base)
  const feet = [],
    jaws = []
  const jawDepth = (boxSize.height - boxSize.rise) * 1000
  const jaw = emboss(
    [
      [0, 8],
      [10, 8],
      [10, -26],
      [4, -38],
      [-18, -jawDepth + 1],
      [-30, -jawDepth + 1],
      [-30, -34],
      [-5, -29],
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
  function pose(drop, lock, opening = 0) {
    root.visible = drop > 0
    root.position.y = barTop + 0.5 * (1 - drop)
    root.rotation.z = 0.034 * (1 - drop)
    for (const claw of jaws) claw.rotation.z = 0.81 * (1 - lock)
    openLid(drop === 1 && lock === 1 ? opening : 0, drop)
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
  const rack = makeRoofBars()
  const box = makeMotionBox()
  body.add(rack.root, box.root)
  let prior, priorKind, priorDeploy, priorLid, priorHeight, priorLit, tent, platform
  const empty = []
  function pose(time, kind = 'box', deploy = 0, lid = 0, rideHeight = 0, lit = true) {
    const height = kind === 'tent' && deploy ? rideHeight : 0
    if (
      time === prior &&
      kind === priorKind &&
      deploy === priorDeploy &&
      lid === priorLid &&
      height === priorHeight &&
      lit === priorLit
    )
      return
    prior = time
    priorKind = kind
    priorDeploy = deploy
    priorLid = lid
    priorHeight = height
    priorLit = lit
    const p = roofPose(time)
    const camping = kind === 'tent' && time > 0
    if (camping && !tent) {
      platform = makeTentRack()
      platform.inspectionRoots = [platform.root]
      tent = makeRoofTent()
      body.add(platform.root, tent.root)
    }
    // Keep a stable identity until the installed roof changes. The tent
    // itself is already a separate, selectable assembly in inspection.
    pose.inspectionRoots = camping ? platform.inspectionRoots : empty
    if (camping) rack.pose(0, 0, 0)
    else rack.pose(p.front, p.rear, p.fasten)
    platform?.update(camping ? time : 0, lit)
    box.pose(camping ? 0 : p.box, p.lock, lid)
    tent?.pose(camping ? p.box : 0, p.lock, deploy, height)
  }
  pose.inspectionRoots = empty
  pose.detach = () => {
    const removed = new T.Group().add(rack.root, box.root)
    if (tent) removed.add(platform.root, tent.root)
    return removed
  }
  return pose
}
