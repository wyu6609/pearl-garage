import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// The upper pair steps in under the sloping back glass. All four doors
// face the liftgate. Bed anchors stay in metres, independent of the shell.
const mounts = [
  [1.565, 1.05, 0.185],
  [1.565, 1.05, -0.185],
  [1.62, 0.75, 0.185],
  [1.62, 0.75, -0.185],
]
const sides = [-1, 1]
const ivory = 0xe6dcd2
// Hatch view, left to right on the upper tier, then the lower tier.
const finishes = [0x83c6e6, 0x999fa7, 0xf48b3e, ivory]
const taupe = 0x948479
const rubber = 0x4c443f
const steel = 0xc3bfb9
const bedHeight = 0.028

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

// Open-ended cross sections of the tray and cover. Their front lips return
// around the wire gate. The wide belt at the join narrows to a flat crown.
function shell(upper, rim) {
  const p = new T.Shape()
  if (upper) {
    const base = rim ? 141 : 258
    const edge = rim ? 159 : 135
    const w = rim ? 134 : 129
    const y = rim ? 274 : 286
    p.moveTo(-edge, base)
    p.lineTo(-135, 259)
    p.quadraticCurveTo(-129, 292, -99, 292)
    p.lineTo(99, 292)
    p.quadraticCurveTo(129, 292, 135, 259)
    p.lineTo(edge, base)
    p.lineTo(w, base)
    p.lineTo(rim ? 112 : w, 258)
    p.quadraticCurveTo(rim ? 109 : w - 4, y, 96, y)
    p.lineTo(-96, y)
    p.quadraticCurveTo(rim ? -109 : -w + 4, y, rim ? -112 : -w, 258)
    p.lineTo(-w, base)
  } else {
    const y = rim ? 25 : 13
    const w = rim ? 134 : 153
    p.moveTo(-159, 141)
    p.lineTo(-135, 41)
    p.quadraticCurveTo(-128, 7, -96, 7)
    p.lineTo(96, 7)
    p.quadraticCurveTo(128, 7, 135, 41)
    p.lineTo(159, 141)
    p.lineTo(w, 141)
    p.lineTo(w - 21, 41)
    p.quadraticCurveTo(w - 24, y, 96, y)
    p.lineTo(-96, y)
    p.quadraticCurveTo(-w + 24, y, -w + 21, 41)
    p.lineTo(-w, 141)
  }
  return p
}

function vents() {
  const side = new T.Shape()
  roundRect(side, -231, 0, 462, 123, 4)
  // The slots fan out under the raised ends of the molded shoulder.
  for (let i = -8; i <= 8; i++) {
    const x = i * 23
    const arch = Math.pow(i / 8, 2)
    const slot = new T.Path()
    const lean = -i * 1.35
    const h = 96 + 15 * arch
    slot.moveTo(x - 5.5, 25)
    slot.lineTo(x + 5.5, 25)
    slot.lineTo(x + 5.5 + lean, h)
    slot.lineTo(x - 5.5 + lean, h)
    slot.closePath()
    side.holes.push(slot)
  }
  return side
}

// Contact on the quilt follows the two extended forelegs and tucked haunches.
// Use the same vertex density for every mat, including at smaller view sizes.
function cushion() {
  const g = new T.PlaneGeometry(456, 250, 40, 24).rotateX(-Math.PI / 2)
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
    const depth = 0.42 + 0.58 * smoothstep(x, -185, 245)
    const side = 1 - 0.5 * smoothstep(Math.abs(z), 87, 124)
    const k = Math.max(0.085, 1 - shade) * depth * side
    colors.setXYZ(i, tint.r * k, tint.g * k, tint.b * k)
    const roll = smoothstep(Math.abs(z), 86, 126)
    points.setXYZ(i, x, 28.1 + roll * (2 + 1.3 * Math.sin(x * 0.071)), z)
  }
  g.setAttribute('color', colors)
  g.computeVertexNormals()
  g.deleteAttribute('uv')
  return g.toNonIndexed()
}

// Matte contact shadows keep the two tiers planted without a second
// shadow map. The upper patch lies on the flat of the lower lid.
function footprint(upper) {
  const g = new T.PlaneGeometry(upper ? 440 : 510, upper ? 242 : 364, 24, 20).rotateX(-Math.PI / 2)
  const { position } = g.attributes
  const colors = new T.BufferAttribute(new Float32Array(position.count * 4), 4)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i)
    const d = Math.hypot(
      Math.max(0, Math.abs(x + (upper ? 55 : 0)) - (upper ? 192 : 164)),
      Math.max(0, Math.abs(z) - (upper ? 57 : 85)),
    )
    if (upper) {
      const corner = Math.max(0, Math.abs(z) - 99)
      position.setY(i, -0.009 * corner * corner)
    }
    const opacity = upper
      ? (1 - T.MathUtils.smoothstep(d, 24, 64)) * 0.76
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
    bed.position.set(x, y + bedHeight, z)
    root.add(bed)
    return bed
  })

  // Tool each finish once in millimetres, then instance across the four
  // mounts. Bake depth shading into the cavity instead of adding lights.
  const plastic = [],
    hardware = [],
    metal = [],
    fabric = [cushion()],
    handles = []
  function add(group, geo, color, cavity = false) {
    const mesh = geo.index ? geo.toNonIndexed() : geo
    mesh.deleteAttribute('uv')
    const c = new T.Color(color)
    const pos = mesh.attributes.position
    const colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
    for (let i = 0; i < pos.count; i++) {
      const n = mesh.attributes.normal
      const inner = n.getZ(i) * pos.getZ(i) + n.getY(i) * (pos.getY(i) - 149) < -85
      const depth = T.MathUtils.smoothstep(pos.getX(i), -220, 229)
      let k = !cavity ? 1 : inner ? 0.058 + 0.28 * depth : 0.4 + 0.6 * depth
      // The inside edges of each open vent fall into shade.
      if (cavity === 'vents' && Math.abs(n.getZ(i)) < 0.61) k *= 0.095
      if (cavity === 'back') k = n.getX(i) > 0.65 ? 0.05 : 1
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
  // The tray and brow both sweep back toward the ends. The front wire
  // follows the same bow so the cat's paws sit behind its bottom rail.
  const bow = (y) => ((y - 143) / 124) ** 2
  function taper(g) {
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      p.setX(i, x - (x / 243) * 12 * bow(p.getY(i)))
    }
    g.computeVertexNormals()
    return g
  }
  for (const upper of [false, true]) {
    const color = upper ? ivory : taupe
    const section = (rim, depth, x) =>
      taper(
        extrude(shell(upper, rim), depth, 1.5)
          .rotateY(Math.PI / 2)
          .translate(x, 0, 0),
      )
    add(plastic, section(false, 466, -241), color, true)
    add(plastic, section(true, 18, 224), color)
  }
  const wall = vents()
  for (const s of sides) {
    const side = extrude(wall, 6, 0.65)
    side
      .translate(0, 0, -3)
      .rotateX(-s * 0.202)
      .translate(-6, 141, s * 156)
    add(plastic, taper(side), ivory, 'vents')
  }

  // Interior backing with vertical stiffeners. Split the outside face by
  // material, matching the edge of the two halves at the belt.
  for (const upper of [true, false]) {
    const cap = new T.Shape()
    cap.moveTo(-158, 141)
    if (upper) {
      cap.lineTo(-134, 259).quadraticCurveTo(-128, 291, -99, 291)
      cap.lineTo(99, 291).quadraticCurveTo(128, 291, 134, 259)
    } else {
      cap.lineTo(-133, 40).quadraticCurveTo(-126, 8, -96, 8)
      cap.lineTo(96, 8).quadraticCurveTo(126, 8, 133, 40)
    }
    cap.lineTo(158, 141)
    const back = taper(
      extrude(cap, 6, 1)
        .rotateY(Math.PI / 2)
        .translate(-243, 0, 0),
    )
    add(plastic, back, upper ? ivory : taupe, 'back')
  }
  for (const s of sides) {
    for (const z of [36, 84]) {
      add(
        hardware,
        taper(new RoundedBoxGeometry(9, 213, 8, 1, 2).translate(-235, 151, z * s)),
        0x34302e,
      )
    }
    // Snap clips with separate pivot, thumb plate and lower release.
    box(plastic, taupe, 0, 135, 160 * s, 486, 9, 13, 3)
    box(plastic, ivory, 0, 146, 160 * s, 486, 12, 13, 3)
    box(hardware, rubber, 0, 140, 160 * s, 482, 1.5, 12)
    for (const x of [-164, 164]) {
      box(hardware, rubber, x, 141, 162 * s, 48, 40, 12, 4)
      box(hardware, 0x847971, x, 140, 167 * s, 45, 27, 12, 4)
      box(hardware, 0x9b9086, x, 155, 166 * s, 44, 12, 9, 2)
      box(hardware, rubber, x, 4, 77 * s, 39, 8, 27, 4)
    }
    // Recess over the vents, following the dipped shoulder.
    const contour = new T.CatmullRomCurve3(
      [
        [-218, 155],
        [-198, 224],
        [-164, 261],
        [0, 248],
        [164, 261],
        [198, 224],
        [218, 155],
      ].map(([x, y]) => new T.Vector3(x, y, (161 - (y - 141) * 0.205) * s)),
    )
    add(plastic, new T.TubeGeometry(contour, 42, 3.2, 6, false), 0xd5c9bb)
    // Stacking runners meet the rubber feet despite the upper setback.
    box(plastic, 0xcfc3b6, -9, 296, 77 * s, 429, 8, 23, 3.5)
  }

  // A recessed, folding handle. Only the unobstructed pair can stand up.
  for (const side of sides) {
    box(hardware, rubber, side * 68, 294, 0, 20, 7, 31, 2)
  }
  const grip = new T.Shape()
  grip.moveTo(-76, 0).lineTo(-76, 29).quadraticCurveTo(-76, 54, -52, 54)
  grip.lineTo(52, 54).quadraticCurveTo(76, 54, 76, 29).lineTo(76, 0)
  grip.lineTo(61, 0).lineTo(61, 24).quadraticCurveTo(61, 39, 46, 39)
  for (let j = 1; j <= 5; j++) grip.quadraticCurveTo(46 - (j - 0.5) * 18.4, 42, 46 - j * 18.4, 39)
  grip.quadraticCurveTo(-61, 39, -61, 24).lineTo(-61, 0)
  add(handles, extrude(grip, 6, 1).translate(0, 0, -3), rubber)
  box(fabric, 0x7a7166, 3, 20, 0, 457, 15, 253, 6)
  for (const s of sides) box(fabric, 0x877a6d, 2, 28, 122 * s, 451, 10, 10, 4)

  // Fine stainless steel lattice. The central pitch is widened to give a
  // sightline to the eyes and nose while retaining full-height wires.
  const wireX = (y) => 243 - 12 * bow(y)
  const wireZ = (y) => 134 - 20 * Math.abs((y - 143) / 124)
  for (const s of sides) {
    const edge = new T.CatmullRomCurve3(
      [
        [0, 27],
        [101, 27],
        [114, 32],
        [120, 57],
        [134, 143],
        [118, 246],
        [111, 267],
        [99, 272],
        [0, 272],
      ].map(([z, y]) => new T.Vector3(wireX(y), y, z * s)),
    )
    add(metal, new T.TubeGeometry(edge, 42, 1.9, 7, false), steel)
    for (const z of [0, 50, 71, 92, 112]) {
      if (!z && s < 0) continue
      const line = new T.CatmullRomCurve3(
        [27, 74, 143, 213, 272].map(
          (y) => new T.Vector3(wireX(y), y, s * z * (0.994 - 0.075 * bow(y))),
        ),
      )
      add(metal, new T.TubeGeometry(line, 10, z === 0 ? 0.6 : 0.72, 6, false), steel)
    }
  }
  for (const y of [34, 73, 99, 122, 215, 239, 261])
    bar(wireX(y) + 1.25, y, 0, 2 * wireZ(y), 0.83, 'z')
  for (const y of [53, 243]) {
    const x = wireX(y)
    for (const s of sides) {
      box(plastic, y > 140 ? ivory : taupe, x - 1, y, 124 * s, 14, 15, 18, 4)
      bar(x + 4, y, 119 * s, 22, 2.5)
    }
  }
  bar(243, 147, -111, 181, 2.3)
  box(hardware, rubber, 246, 147, -109, 16, 73, 31, 5)
  box(hardware, 0x8b8179, 253, 147, -109, 8, 69, 28, 4)
  for (const z of [-115, -103]) {
    box(hardware, 0x453e38, 257, 147, z, 2, 51, 8, 1)
    bar(259, 147, z, 51, 1.45)
  }

  function batch(name, group, options) {
    const g = mergeGeometries(group).scale(0.001, 0.001, 0.001)
    const mat = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, ...options })
    const part = new T.InstancedMesh(g, mat, mounts.length)
    part.name = name
    mounts.forEach((at, i) => part.setMatrixAt(i, new T.Matrix4().makeTranslation(...at)))
    root.add(part)
    return part
  }
  // Tint only the molded pieces. Relative to the original ivory, this
  // keeps the darker trays, vent shading and the beige finish intact.
  const resin = { roughness: 0.46, metalness: 0.055 }
  const shells = batch('Carrier shells', plastic, resin)
  const base = new T.Color(ivory)
  finishes.forEach((finish, i) => {
    const { r, g, b } = new T.Color(finish)
    shells.setColorAt(i, new T.Color(r / base.r, g / base.g, b / base.b))
  })
  batch('Carrier hardware', hardware, resin)
  batch('Wire doors', metal, { roughness: 0.32, metalness: 0.48 })
  batch('Padded mats', fabric, { roughness: 0.93 })
  const carrying = batch('Folding handles', handles, { roughness: 0.52 })
  mounts.forEach(([x, y, z], i) => {
    const hinge = new T.Matrix4().makeRotationX(i < 2 ? 0.43 : Math.PI / 2)
    carrying.setMatrixAt(i, hinge.setPosition(x, y + 0.296, z))
  })
  const shadows = []
  for (const s of sides) {
    shadows.push(footprint(false).translate(1620, 750.9, s * 185))
    shadows.push(footprint(true).translate(1620, 1044.7, s * 185))
  }
  root.add(
    new T.Mesh(
      mergeGeometries(shadows).scale(0.001, 0.001, 0.001),
      new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
    ),
  )
  return {
    root,
    beds,
    gateOffset: new T.Vector3(0.244, 0.122, 0),
    gateSize: new T.Vector3(0.048, 0.285, 0.332),
  }
}
