import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const black = 0x101215,
  rubber = 0x222428,
  graphite = 0x383b41
const silver = 0xafb2b4,
  steel = 0x676b72,
  red = 0xe52828
const mast = 2.54,
  axle = 0.292,
  pivot = 1.281
const supports = [2.686, 2.906]
const armEnd = supports[1] + 0.06
const sides = [-1, 1]

// Fixtures are laid out in vehicle coordinates. Bake each independently
// moving assembly around its own pivot, using a single draw per assembly.
function casting(group, origin, finish) {
  const pieces = []
  function add(color, geometry) {
    const piece = geometry.index ? geometry.toNonIndexed() : geometry
    piece.deleteAttribute('uv')
    const count = piece.attributes.position.count
    const colors = new Float32Array(count * 3)
    const tint = new T.Color(color)
    for (let i = 0; i < count; i++) tint.toArray(colors, i * 3)
    piece.setAttribute('color', new T.BufferAttribute(colors, 3))
    pieces.push(piece)
    return piece
  }
  function box(color, xyz, size, r = 0) {
    const geo = r ? new RoundedBoxGeometry(...size, 1, r) : new T.BoxGeometry(...size)
    add(color, geo.translate(...xyz))
  }
  function pin(color, axis, xyz, radius, length, n = 16) {
    const part = new T.CylinderGeometry(radius, radius, length, n)
    if (axis === 'x') part.rotateZ(-Math.PI / 2)
    if (axis === 'z') part.rotateX(Math.PI / 2)
    add(color, part.translate(...xyz))
  }
  function bend(color, pts, radius) {
    const path = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)))
    add(color, new T.TubeGeometry(path, pts.length * 3, radius, 10))
  }
  function finishPart(name = '') {
    const geometry = mergeGeometries(pieces)
    geometry.translate(-origin.x, -origin.y, -origin.z)
    const mesh = new T.Mesh(geometry, finish)
    mesh.name = name
    group.add(mesh)
    for (const part of pieces) part.dispose()
  }
  return { add, box, pin, bend, finishPart }
}

// Red outline lettering on the rear flat of the gray powder-coated upright.
// Letter coordinates run along the spine from the top to the bottom.
function wordmark(add) {
  const a = [
    [0, 0],
    [3.3, 10],
    [7.1, 10],
    [10.5, 0],
    [7.5, 0],
    [6.95, 1.88],
    [3.45, 1.88],
    [2.9, 0],
  ]
  const letters = [
    [
      [0, 10],
      [3.4, 10],
      [5.2, 6.2],
      [7, 10],
      [10.4, 10],
      [6.7, 3.35],
      [6.7, 0],
      [3.7, 0],
      [3.7, 3.35],
    ],
    a,
    [
      [0, 0],
      [0, 10],
      [3, 10],
      [3, 6.2],
      [6.15, 10],
      [9.92, 10],
      [5.71, 5.29],
      [10.1, 0],
      [6.25, 0],
      [3, 4.07],
      [3, 0],
    ],
    [
      [0, 0],
      [0, 10],
      [3, 10],
      [3, 0],
    ],
    [
      [0, 0],
      [0, 10],
      [3.68, 10],
      [5.68, 4.89],
      [7.71, 10],
      [11.3, 10],
      [11.3, 0],
      [8.43, 0],
      [8.43, 5.79],
      [6.43, 1.03],
      [4.86, 1.03],
      [2.89, 5.79],
      [2.89, 0],
    ],
    a,
  ]
  let baseline = pivot - 0.23
  for (const outline of letters) {
    const rings = [outline]
    if (outline === a)
      rings.push([
        [4.1, 4.15],
        [6.32, 4.15],
        [5.2, 7.8],
      ])
    for (const ring of rings) {
      const points = ring.map(
        ([u, v]) => new T.Vector2(baseline - 0.0079 * (u + 0.065 * v), 0.005 * (5 - v)),
      )
      const edges = points.map((p, i) => points[(i + 1) % points.length].clone().sub(p).normalize())
      const pos = [],
        indices = []
      for (const [i, pt] of points.entries()) {
        const before = edges.at(i - 1),
          after = edges[i]
        const bisector = before.clone().add(after).normalize()
        const width = 0.00185 / Math.max(0.48, bisector.dot(before))
        for (const side of sides)
          pos.push(
            mast + 0.0407,
            pt.x - side * width * bisector.y,
            pt.y + side * width * bisector.x,
          )
        const j = i * 2,
          k = ((i + 1) % points.length) * 2
        indices.push(j, k, k + 1, j, k + 1, j + 1)
      }
      const glyph = new T.BufferGeometry()
      glyph.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      glyph.setIndex(indices)
      glyph.computeVertexNormals()
      add(red, glyph)
    }
    baseline -= (Math.max(...outline.map(([u]) => u)) + 0.98) * 0.0079
  }
}

function buildTongue(group, material) {
  const { box, pin, finishPart } = casting(group, group.position, material)
  // Two-inch tongue, hitch pin and the molded tilt joint.
  box(black, [2.342, 0.232, 0], [0.404, 0.0505, 0.0505], 0.003)
  box(graphite, [2.39, 0.232, 0], [0.147, 0.061, 0.061], 0.004)
  pin(steel, 'z', [2.173, 0.232, 0], 0.0079, 0.115)
  pin(red, 'z', [2.173, 0.232, 0.06], 0.013, 0.012)
  pin(black, 'z', [mast, axle, 0], 0.091, 0.111, 28)
  for (const s of sides) {
    pin(graphite, 'z', [mast, axle, s * 0.061], 0.073, 0.011, 24)
    pin(black, 'z', [mast, axle, s * 0.068], 0.057, 0.006, 20)
    pin(steel, 'z', [mast, axle, s * 0.072], 0.017, 0.005, 6)
    pin(black, 'z', [mast, axle, s * 0.075], 0.008, 0.003, 6)
  }
  // Scalloped red locking knob and keyed insert.
  pin(black, 'x', [2.581, 0.232, 0], 0.041, 0.117)
  pin(red, 'x', [2.646, 0.232, 0], 0.033, 0.036, 24)
  for (let i = 0; i < 7; i++) {
    const t = (2 * Math.PI * i) / 7
    pin(red, 'x', [2.646, 0.232 + 0.031 * Math.cos(t), 0.031 * Math.sin(t)], 0.0075, 0.031, 8)
  }
  pin(black, 'x', [2.664, 0.232, 0], 0.015, 0.005)
  pin(silver, 'x', [2.667, 0.232, 0], 0.009, 0.003)
  box(black, [2.669, 0.232, 0], [0.002, 0.003, 0.011])
  finishPart('Fixed hitch tongue')
}

function buildMast(group, material) {
  const { add, box, pin, finishPart } = casting(group, group.position, material)
  box(rubber, [mast, 0.335, 0], [0.154, 0.203, 0.12], 0.032)
  box(black, [mast, 0.41, 0], [0.103, 0.088, 0.109], 0.018)
  // Extend the upright from the fixed hitch joint to the folding head.
  const bottom = 0.427,
    top = pivot - 0.08
  box(silver, [mast, (top + bottom) / 2, 0], [0.08, top - bottom, 0.101], 0.023)
  wordmark(add)
  box(black, [mast, pivot - 0.098, 0], [0.108, 0.063, 0.124], 0.018)
  box(rubber, [mast, pivot - 0.016, 0], [0.146, 0.198, 0.159], 0.039)
  pin(black, 'z', [mast, pivot, 0], 0.084, 0.166, 28)
  for (const s of sides) {
    pin(graphite, 'z', [mast, pivot, s * 0.085], 0.055, 0.009, 24)
    pin(black, 'z', [mast, pivot, s * 0.091], 0.032, 0.007)
    pin(steel, 'z', [mast, pivot, s * 0.096], 0.012, 0.004, 6)
    pin(graphite, 'z', [mast, pivot - 0.076, s * 0.08], 0.009, 0.005, 6)
  }
  box(black, [mast + 0.071, pivot - 0.015, 0], [0.021, 0.097, 0.072], 0.01)
  box(graphite, [mast + 0.08, pivot + 0.007, 0], [0.016, 0.034, 0.048], 0.008)
  for (let i = -1; i <= 1; i++)
    box(black, [mast + 0.089, pivot + 0.007 + i * 0.007, 0], [0.003, 0.002, 0.034])
  box(black, [mast, pivot + 0.078, 0], [0.105, 0.028, 0.121], 0.012)
  box(red, [mast + 0.005, pivot + 0.094, 0], [0.077, 0.023, 0.103], 0.008)
  for (let i = -2; i <= 2; i++)
    box(0xff4234, [mast + 0.008 * i, pivot + 0.106, 0], [0.003, 0.002, 0.071])
  finishPart('RidgeBack mast and tilt hinge')
}

// A rubber strap wraps over the top tube. Anchor the scale origin at the
// saddle so the restraint closes independently for each bike.
function restraint(parent, x, material) {
  const base = new T.Vector3(x, pivot + 0.04, 0)
  const group = new T.Group()
  group.position.copy(base).sub(parent.position)
  parent.add(group)
  const { add, box, finishPart } = casting(group, base, material)
  for (const s of sides) {
    const z = s * 0.159
    const arch = new T.CylinderGeometry(0.023, 0.023, 0.025, 14, 1, true, 0, Math.PI)
    arch.rotateX(-Math.PI / 2).rotateZ(Math.PI / 2)
    add(black, arch.translate(x, pivot + 0.059, z))
    for (const sign of sides) {
      box(black, [x + sign * 0.023, pivot + 0.049, z], [0.005, 0.022, 0.025])
      box(graphite, [x + sign * 0.026, pivot + 0.047, z], [0.009, 0.011, 0.032], 0.002)
    }
    for (let j = -3; j <= 3; j++) {
      const a = 0.318 * j
      const rib = new T.BoxGeometry(0.003, 0.003, 0.024)
      rib.rotateZ(-a)
      add(graphite, rib.translate(x + 0.023 * Math.sin(a), pivot + 0.059 + 0.023 * Math.cos(a), z))
    }
  }
  finishPart('Upper cradle straps')
  return group
}

export function makeYakima() {
  const rack = new T.Group()
  rack.name = 'Yakima RidgeBack 2'
  const upright = new T.Group()
  upright.name = 'Tilting mast'
  upright.position.set(mast, axle, 0)
  rack.add(upright)
  const arms = new T.Group()
  arms.name = 'Folding support arms'
  arms.position.set(mast, pivot, 0)
  upright.add(arms)
  const finish = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.19,
    roughness: 0.43,
    side: T.DoubleSide,
  })
  buildTongue(rack, finish)
  buildMast(upright, finish)
  const { box, pin, bend, finishPart } = casting(arms, arms.position, finish)
  for (const s of sides) {
    const z = s * 0.159
    bend(
      silver,
      [
        [mast, pivot, 0.058 * s],
        [mast, pivot, 0.092 * s],
        [2.554, pivot, 0.13 * s],
        [2.581, pivot, 0.152 * s],
        [2.613, pivot, z],
        [2.679, pivot, z],
      ],
      0.0155,
    )
    const start = 2.674
    pin(silver, 'x', [(armEnd + start) / 2, pivot, z], 0.0155, armEnd - start)
    pin(black, 'x', [armEnd + 0.007, pivot, z], 0.018, 0.038)
    pin(graphite, 'x', [armEnd + 0.027, pivot, z], 0.015, 0.004)
    pin(black, 'x', [armEnd + 0.03, pivot, z], 0.009, 0.003)
    for (const [i, x] of supports.entries()) {
      pin(black, 'x', [x, pivot, z], 0.029, 0.084)
      pin(graphite, 'x', [x, pivot, z], 0.031, 0.069)
      box(rubber, [x, pivot + 0.025, z], [0.079, 0.029, 0.058], 0.009)
      box(black, [x, pivot + 0.036, z], [0.061, 0.01, 0.045], 0.004)
      for (const sign of sides) {
        const edge = x + sign * 0.032
        box(black, [edge, pivot + 0.04, z], [0.013, 0.032, 0.044], 0.005)
        box(steel, [edge, pivot + 0.046, z + s * 0.022], [0.007, 0.004, 0.003])
      }
      if (s === (i === 0 ? 1 : -1)) {
        const tip = 0.165 * s
        bend(
          black,
          [
            [x, pivot, z],
            [x, pivot - 0.028, s * 0.161],
            [x, pivot - 0.049, tip],
          ],
          0.012,
        )
        pin(rubber, 'x', [x, pivot - 0.049, tip], 0.019, 0.054)
        pin(graphite, 'x', [x + 0.029, pivot - 0.049, tip], 0.01, 0.005, 8)
      }
    }
  }
  finishPart('Support arms and cradles')
  const straps = supports.map((x) => restraint(arms, x, finish))
  // Build in vehicle space first, then locate the folding head on the mast.
  arms.position.sub(upright.position)
  return { rack, upright, arms, straps }
}
