import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// The upper pair steps in under the sloping back glass. All four doors
// face the liftgate. Bed anchors stay in metres, independent of the shell.
const mounts = [
  [1.54, 1.08, 0.238],
  [1.54, 1.08, -0.238],
  [1.62, 0.75, 0.238],
  [1.62, 0.75, -0.238],
]
const sides = [-1, 1]
const ivory = 0xd8d5cb
const graphite = 0x353d46
const rubber = 0x131921
const steel = 0x646c77
const trim = 0x979eaa

function roundRect(path, x, y, w, h, r) {
  const u = x + w,
    v = y + h
  path.moveTo(x + r, y)
  path.lineTo(u - r, y)
  path.quadraticCurveTo(u, y, u, y + r)
  path.lineTo(u, v - r)
  path.quadraticCurveTo(u, v, u - r, v)
  path.lineTo(x + r, v)
  path.quadraticCurveTo(x, v, x, v - r)
  path.lineTo(x, y + r)
  path.quadraticCurveTo(x, y, x + r, y)
  return path
}

// The shells are U sections, open all the way through the front. A second,
// deeper return around the door hides the ends of the perforated side walls.
function shell(upper, rim) {
  const p = new T.Shape()
  if (upper) {
    const base = rim ? 133 : 252
    const edge = rim ? 221 : 210
    const w = rim ? 196 : 202
    const y = rim ? 303 : 321
    p.moveTo(-edge, base)
    p.lineTo(-210, 264)
    p.bezierCurveTo(-206, 309, -187, 330, -143, 330)
    p.lineTo(143, 330)
    p.bezierCurveTo(187, 330, 206, 309, 210, 264)
    p.lineTo(edge, base)
    p.lineTo(w, base)
    p.lineTo(w, 253)
    p.quadraticCurveTo(w, y, 150, y)
    p.lineTo(-150, y)
    p.quadraticCurveTo(-w, y, -w, 253)
    p.lineTo(-w, base)
  } else {
    const y = rim ? 33 : 18
    const w = rim ? 196 : 211
    p.moveTo(-221, 133)
    p.lineTo(-214, 62)
    p.quadraticCurveTo(-208, 9, -156, 9)
    p.lineTo(156, 9)
    p.quadraticCurveTo(208, 9, 214, 62)
    p.lineTo(221, 133)
    p.lineTo(w, 133)
    p.lineTo(w - 5, 69)
    p.quadraticCurveTo(w - 6, y, 151, y)
    p.lineTo(-151, y)
    p.quadraticCurveTo(-w + 6, y, -w + 5, 69)
    p.lineTo(-w, 133)
  }
  return p
}

function vents() {
  const side = new T.Shape()
  // Sweep the open slots around the seam clips.
  roundRect(side, -255, 0, 510, 124, 3)
  for (let i = -9; i <= 9; i++) {
    const x = i * 25
    const start = Math.abs(Math.abs(x) - 150) < 22 ? 48 : 19
    side.holes.push(roundRect(new T.Path(), x - 7, start, 14, 107 - start, 7))
  }
  return side
}

// Contact on the quilt follows the two extended forelegs and tucked haunches.
// Use the same vertex density for every mat, including at smaller view sizes.
function cushion() {
  const g = new T.PlaneGeometry(481, 370, 44, 36).rotateX(-Math.PI / 2)
  const points = g.attributes.position
  const tint = new T.Color(0xb9ab9c)
  const colors = new T.BufferAttribute(new Float32Array(points.count * 3), 3)
  const falloff = (x, z) => Math.exp(-x * x - z * z)
  const { smoothstep } = T.MathUtils
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i) + 3,
      z = points.getZ(i)
    const paw = (Math.abs(z) - 39) / 31
    const shade =
      0.74 * falloff((x + 34) / 175, z / 105) +
      0.69 * falloff((x - 122) / 70, paw) +
      0.63 * falloff((x - 177) / 34, paw)
    const depth = 0.38 + 0.62 * smoothstep(x, -185, 245)
    const side = 1 - 0.5 * smoothstep(Math.abs(z), 123, 184)
    const k = Math.max(0.085, 1 - shade) * depth * side
    colors.setXYZ(i, tint.r * k, tint.g * k, tint.b * k)
    const roll = smoothstep(Math.abs(z), 100, 180)
    points.setXYZ(i, x, 42.1 + roll * (2 + 1.3 * Math.sin(x * 0.071)), z)
  }
  g.setAttribute('color', colors)
  g.computeVertexNormals()
  g.deleteAttribute('uv')
  return g.toNonIndexed()
}

// Matte contact shadows keep the two tiers planted without a second
// shadow map. The upper patch lies on the flat of the lower lid.
function footprint(upper) {
  const g = new T.PlaneGeometry(upper ? 498 : 570, upper ? 352 : 470, 24, 20).rotateX(-Math.PI / 2)
  const { position } = g.attributes
  const colors = new T.BufferAttribute(new Float32Array(position.count * 4), 4)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i)
    const d = Math.hypot(
      Math.max(0, Math.abs(x + (upper ? 66 : 0)) - (upper ? 222 : 197)),
      Math.max(0, Math.abs(z) - (upper ? 108 : 158)),
    )
    if (upper) {
      const corner = Math.max(0, Math.abs(z) - 143)
      position.setY(i, -0.0046 * corner * corner)
    }
    const opacity = upper
      ? (1 - T.MathUtils.smoothstep(d, 24, 68)) * 0.76
      : (1 - T.MathUtils.smoothstep(d, 30, 77)) * 0.86
    colors.setXYZW(i, 0.002, 0.003, 0.006, opacity)
  }
  g.setAttribute('color', colors)
  g.deleteAttribute('uv')
  return g.toNonIndexed()
}

export function makeKennels() {
  const root = new T.Group()
  root.name = 'Travel carriers'
  const beds = mounts.map(([x, y, z], i) => {
    const bed = new T.Group()
    bed.name = 'Carrier bed ' + (i + 1)
    bed.position.set(x, y + 0.042, z)
    root.add(bed)
    return bed
  })

  // Tool each finish once in millimetres, then instance across the four
  // mounts. Bake depth shading into the cavity instead of adding lights.
  const plastic = [],
    metal = [],
    fabric = [cushion()],
    tabs = []
  function add(group, geo, color, cavity = false) {
    const mesh = geo.index ? geo.toNonIndexed() : geo
    mesh.deleteAttribute('uv')
    const c = new T.Color(color)
    const pos = mesh.attributes.position
    const colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
    for (let i = 0; i < pos.count; i++) {
      const n = mesh.attributes.normal
      const inner = n.getZ(i) * pos.getZ(i) + n.getY(i) * (pos.getY(i) - 165) < -85
      const depth = T.MathUtils.smoothstep(pos.getX(i), -234, 262)
      const k = !cavity ? 1 : inner ? 0.08 + 0.49 * depth : 0.29 + 0.71 * depth
      colors.setXYZ(i, c.r * k, c.g * k, c.b * k)
    }
    mesh.setAttribute('color', colors)
    group.push(mesh)
  }
  function box(group, color, x, y, z, dx, dy, dz, r = 0) {
    const g = r ? new RoundedBoxGeometry(dx, dy, dz, 1, r) : new T.BoxGeometry(dx, dy, dz)
    add(group, g.translate(x, y, z), color)
  }
  function bar(x, y, z, length, r, axis = 'y', color = steel) {
    const g = new T.CylinderGeometry(r, r, length, 8, 1, true)
    if (axis === 'z') g.rotateX(Math.PI / 2)
    if (axis === 'x') g.rotateZ(Math.PI / 2)
    add(metal, g.translate(x, y, z), color)
  }
  function extrude(shape, depth, bevel = 0) {
    return new T.ExtrudeGeometry(shape, {
      depth,
      curveSegments: 4,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
    })
  }
  for (const upper of [false, true]) {
    const color = upper ? ivory : graphite
    add(
      plastic,
      extrude(shell(upper, false), 500, 1.5)
        .rotateY(Math.PI / 2)
        .translate(-250, 0, 0),
      color,
      true,
    )
    add(
      plastic,
      extrude(shell(upper, true), 17, 2)
        .rotateY(Math.PI / 2)
        .translate(249, 0, 0),
      color,
    )
  }
  const wall = vents()
  box(plastic, graphite, -252, 134, 0, 18, 10, 454, 4)
  for (const s of sides) {
    const side = extrude(wall, 8)
    side
      .translate(0, 0, -4)
      .rotateX(-s * 0.084)
      .translate(0, 131, s * 217)
    add(plastic, side, ivory, true)
  }
  // Close the back to the same radii as the tray and upper shoulders.
  const cap = roundRect(new T.Shape(), -208, 14, 416, 311, 55)
  add(
    plastic,
    extrude(cap, 9, 1)
      .rotateY(Math.PI / 2)
      .translate(-251, 0, 0),
    0x36383a,
  )
  for (const s of sides) {
    box(plastic, 0x262a2e, -241, 165, 154 * s, 5, 209, 11, 2)
    box(plastic, 0x282d31, -242, 165, 108 * s, 6, 209, 11, 2)
  }
  // Small raised paw on each molded brow.
  function pad(y, z, ry, rz) {
    const g = new T.SphereGeometry(1, 10, 6).scale(1.6, ry, rz).translate(268, y, z)
    add(plastic, g, 0x727472)
  }
  pad(313, 0, 4, 6)
  for (const s of sides) {
    pad(317, s * 7.3, 2.3, 1.7)
    pad(321, s * 2.8, 2.8, 1.8)
  }
  for (const s of sides) {
    box(plastic, graphite, 4, 128, 224 * s, 525, 9, 13, 4)
    box(plastic, ivory, 4, 138, 224 * s, 525, 8, 13, 3)
    box(plastic, rubber, 4, 133, 224 * s, 525, 2, 12)
    for (const x of [-150, 150]) {
      box(plastic, rubber, x, 134, 225 * s, 42, 56, 12, 5)
      box(plastic, graphite, x, 131, 232 * s, 34, 44, 8, 4)
      box(plastic, 0x777d84, x, 149, 233 * s, 35, 7, 6, 2)
      box(plastic, rubber, x, 5, 122 * s, 45, 10, 37, 4)
    }
    // Recessed handgrip folded flat between the four contact pads.
    box(plastic, graphite, s * 81, 333, 0, 25, 7, 39, 3)
    box(plastic, steel, s * 81, 336, 0, 8, 4, 29, 2)
  }
  box(plastic, rubber, 0, 331, 0, 158, 3, 35, 1)
  box(plastic, graphite, 0, 334, 0, 156, 7, 24, 3)
  box(fabric, 0x7a7166, 3, 29, 0, 495, 24, 385, 11)
  for (const s of sides) box(fabric, 0x877a6d, 2, 42, 185 * s, 492, 15, 17, 7)
  box(fabric, 0xbcb3a7, 248, 36, 0, 7, 10, 357, 4)

  // Powder-coated wire door with a clear polycarbonate sight panel at
  // eye level. Leave the lower lattice open so the paws remain visible.
  const gate = roundRect(new T.Shape(), -192, 35, 384, 265, 42)
  gate.holes.push(roundRect(new T.Path(), -185, 42, 370, 251, 35))
  add(
    metal,
    extrude(gate, 5, 1.1)
      .rotateY(Math.PI / 2)
      .translate(259, 0, 0),
    steel,
  )
  for (const s of sides) {
    for (const z of [76, 112, 148, 175]) {
      bar(261, 167.5, s * z, z === 175 ? 233 : 251, 1.9)
    }
    for (const z of [18, 55]) {
      bar(261, 68, s * z, 58, 1.9)
      bar(261, 286, s * z, 20, 1.9)
    }
  }
  for (const y of [95, 277]) bar(264, y, 0, y === 95 ? 380 : 354, 2.1, 'z')
  for (const y of [76, 248]) {
    box(plastic, graphite, 266, y, 195, 18, 31, 23, 6)
    bar(272, y, 188, 39, 4.5, 'y', trim)
    box(metal, steel, 275, y, 197, 2, 7, 7, 1.5)
    box(metal, steel, 276, y, -195, 2, 7, 7, 1.5)
    box(plastic, graphite, 267, y, -193, 17, 21, 26, 6)
  }
  // Two locking pins with a spring handle at the outer edge.
  bar(272, 163, -182, 223, 3.6, 'y', trim)
  box(plastic, rubber, 270, 164, -174, 18, 86, 33, 8)
  box(plastic, graphite, 279, 164, -174, 11, 73, 29, 5)
  box(tabs, 0xffffff, 286, 164, -174, 6, 45, 20, 3)
  for (const y of [160, 165, 170]) box(plastic, graphite, 289, y, -174, 1, 1.5, 11)

  function batch(name, group, options) {
    const g = mergeGeometries(group).scale(0.001, 0.001, 0.001)
    const mat = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, ...options })
    const part = new T.InstancedMesh(g, mat, mounts.length)
    part.name = name
    mounts.forEach((at, i) => part.setMatrixAt(i, new T.Matrix4().makeTranslation(...at)))
    root.add(part)
    return part
  }
  batch('Carrier shells', plastic, { roughness: 0.46, metalness: 0.055 })
  batch('Wire doors', metal, { roughness: 0.32, metalness: 0.48 })
  batch('Padded mats', fabric, { roughness: 0.93 })
  const grips = batch('Gate catches', tabs, { roughness: 0.39 })
  ;[0xdf8a51, 0x6ba9ae, 0x95a882, 0xb58176].forEach((c, i) => grips.setColorAt(i, new T.Color(c)))
  const panes = []
  add(panes, new T.PlaneGeometry(150, 179).rotateY(Math.PI / 2).translate(262, 186, 0), 0xc8e4ef)
  batch('Clear inserts', panes, {
    roughness: 0.19,
    transparent: true,
    opacity: 0.045,
    depthWrite: false,
  })
  const shadows = []
  for (const s of sides) {
    shadows.push(footprint(false).translate(1620, 750.9, s * 238))
    shadows.push(footprint(true).translate(1620, 1082.6, s * 238))
  }
  root.add(
    new T.Mesh(
      mergeGeometries(shadows).scale(0.001, 0.001, 0.001),
      new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
    ),
  )
  return { root, beds }
}
