import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const gloss = 0x121419
const alloy = 0xc3c8cf
const up = new T.Vector3(0, 1, 0)
// The taller tire raises the body by 25 mm. Deepen the lower edges
// while leaving the flanges bolted to the same bumper and sill points.
const lipDrop = 25

// Each station follows a different cross-section of the bumper. Join the
// rings along their length, with distinct normals across each molded crease.
function loft(rows, flip, emit) {
  const n = rows[0].length
  for (let i = 0; i < n; i++) {
    const points = []
    const faces = []
    const next = (i + 1) % n
    for (const row of rows) {
      const v = points.length / 3
      points.push(...row[i], ...row[next])
      if (v) faces.push(v - 2, v - 1, v, v, v - 1, v + 1)
    }
    // Mirroring a strip reverses its winding. Keep the same diagonals and
    // let the creases catch the light instead of painting gray edge bands.
    if (flip) faces.reverse()
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.setIndex(faces)
    g.computeVertexNormals()
    emit(gloss, g.toNonIndexed())
  }
  for (const [end, neighbor] of [[rows[0], rows[1]], [rows.at(-1), rows.at(-2)]]) {
    // Signed width keeps the rolled nose intact. Project from outside so
    // the two caps face away from their respective neighboring stations.
    const [x, , z] = end[0]
    const [nx, , nz] = neighbor[0]
    const contour = end.map(([u, y, w]) => new T.Vector2((u - x) * (z - nz) - (w - z) * (x - nx), y))
    const points = T.ShapeUtils.triangulateShape(contour, []).flatMap((face) =>
      face.flatMap((i) => end[i]),
    )
    const cap = new T.BufferGeometry()
    cap.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    cap.computeVertexNormals()
    emit(gloss, cap)
  }
}

// Station dimensions in millimetres: outer edge, inboard landing, low point,
// mounting lip height. A thin rolled nose rises to a stepped seating flange.
function lip(stations, side, emit) {
  const rows = stations.map(([x, z, u, w, low, h]) => {
    const y = low - lipDrop
    const point = (r, v) => [x + (u - x) * r, v, side * (z + (w - z) * r)]
    return [
      point(0.04, y),
      point(0, y + 4),
      point(0.006, y + 17),
      point(0.035, y + 21),
      point(0.36, y + 23),
      point(0.65, h - 6),
      point(0.72, h),
      point(1, h),
      point(1, h - 12),
      point(0.65, y + 12),
      point(0.35, y + 6),
    ]
  })
  loft(rows, side > 0, emit)
}

// Upturned blades taper to the leading edge and curl back into the lip.
function blade(stations, side, emit) {
  const rows = stations.map(([x, z, low, h, r]) => {
    const y = low - lipDrop
    const point = (a, b) => [x, b, side * (z - a)]
    return [
      point(r, y),
      point(2, y),
      point(0, y + 2),
      point(2, h - 2),
      point(4, h),
      point(9, h),
      point(12, h - 3),
      point(r, y + 3),
    ]
  })
  loft(rows, side > 0, emit)
}

function pin(emit, color, center, radius, length, direction = up, segments = 16) {
  const g = new T.CylinderGeometry(radius, radius, length, segments)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, direction))
  emit(color, g.translate(...center).toNonIndexed())
}

function splitter(emit, mode = 'full') {
  const center = [
    [-2344, 0, -2157, 0, 198, 255],
    [-2343, 180, -2155, 180, 198, 255],
    [-2338, 345, -2148, 345, 198, 255],
    [-2327, 452, -2136, 452, 198, 255],
    [-2309, 548, -2119, 548, 198, 259],
    [-2294, 590, -2103, 590, 199, 265],
  ]
  // The two guard rails run below the bumper at +/-315 mm. Keep the
  // Sport lip intact except when pulling out its two short infills.
  const reflect = rows => rows.slice().reverse().map(([x, z, u, w, y, h]) => [x, -z, u, -w, y, h])
  const station = z => center[1].map((v, i) => T.MathUtils.lerp(v, center[2][i], (z - 180) / 165))
  if (mode === 'inserts') {
    const strip = [station(286), station(344)]
    lip(strip, 1, emit)
    lip(reflect(strip), 1, emit)
    return
  }
  let bridge = center
  if (mode === 'slotted') {
    const outside = [station(344), ...center.slice(2)]
    lip(outside, 1, emit)
    lip(reflect(outside), 1, emit)
    bridge = [center[0], center[1], station(286)]
  }
  lip([...reflect(bridge.slice(1)), ...bridge], 1, emit)
  for (const sign of [-1, 1]) {
    for (const w of [228, 414]) pin(emit, gloss, [-2192, 255, sign * w], 9, 7, up, 8)
  }
}

function wing(s, emit) {
  lip(
    [
      [-2293, 591, -2102, 591, 199, 265],
      [-2268, 665, -2062, 645, 199, 277],
      [-2223, 754, -2006, 712, 201, 287],
      [-2166, 824, -1966, 756, 203, 288],
      [-2115, 862, -1935, 770, 205, 283],
      [-2061, 893, -1900, 777, 208, 279],
      [-1996, 913, -1865, 781, 211, 275],
      [-1915, 924, -1834, 781, 218, 275],
      [-1840, 921, -1819, 785, 228, 275],
    ],
    s,
    emit,
  )
  blade(
    [
      [-2084, 878, 216, 229, 16],
      [-2044, 902, 220, 242, 27],
      [-1995, 915, 222, 264, 34],
      [-1945, 924, 225, 291, 41],
      [-1880, 931, 232, 324, 47],
      [-1855, 930, 239, 331, 44],
      [-1843, 926, 246, 266, 31],
    ],
    s,
    emit,
  )
}

function stay(s, emit) {
  const lower = new T.Vector3(-2296, 231 - lipDrop, s * 502)
  const upper = new T.Vector3(-2293, 430, s * 373)
  const axis = upper.clone().sub(lower).normalize()
  const length = upper.distanceTo(lower)
  const center = upper.clone().lerp(lower, 0.5)
  pin(emit, gloss, center, 6.3, length - 64, axis)
  // Threaded metal rod ends and lock nuts around the black center sleeve.
  for (const [origin, dir] of [
    [lower, 1],
    [upper, -1],
  ]) {
    for (const [d, r, h, n] of [
      [17, 4.7, 31, 12],
      [28, 8.4, 6, 6],
      [34, 7, 5, 16],
    ]) {
      pin(emit, alloy, origin.clone().addScaledVector(axis, d * dir), r, h, axis, n)
    }
    emit(alloy, new T.SphereGeometry(10, 14, 8).translate(...origin).toNonIndexed())
  }
  pin(emit, gloss, [-2296, 222 - lipDrop, s * 502], 14, 10)
  pin(emit, alloy, [-2296, 227 - lipDrop, s * 502], 11, 3)
  pin(emit, gloss, [-2285, 430, s * 373], 14, 10, new T.Vector3(1, 0, 0))
}

function skirt(s, emit) {
  lip(
    [
      [-879, 901, -879, 807, 221, 277],
      [-826, 926, -826, 806, 210, 277],
      [-707, 936, -707, 805, 206, 274],
      [-450, 928, -450, 805, 205, 274],
      [-120, 925, -120, 805, 205, 274],
      [255, 932, 255, 805, 205, 274],
      [524, 945, 524, 805, 205, 274],
      [770, 951, 770, 805, 205, 274],
      [865, 940, 865, 806, 209, 276],
      [884, 933, 884, 815, 218, 276],
    ],
    s,
    emit,
  )
  blade(
    [
      [128, 929, 214, 229, 19],
      [337, 937, 216, 240, 28],
      [525, 947, 217, 264, 43],
      [690, 952, 217, 285, 53],
      [820, 951, 218, 303, 54],
      [859, 947, 221, 304, 47],
      [876, 939, 224, 268, 36],
    ],
    s,
    emit,
  )
  for (const x of [-744, -335, 65, 476, 753]) pin(emit, gloss, [x, 241, s * 825], 9, 12, up, 8)
}

function rearLip(s, emit) {
  lip(
    [
      [1857, 891, 1861, 782, 220, 275],
      [1925, 891, 1905, 769, 215, 276],
      [1983, 881, 1949, 744, 215, 278],
      [2036, 865, 1989, 728, 217, 279],
      [2079, 844, 2026, 702, 218, 285],
      [2112, 811, 2052, 685, 220, 295],
      [2141, 769, 2071, 673, 223, 304],
      [2163, 720, 2080, 663, 226, 307],
      [2173, 674, 2087, 658, 230, 309],
    ],
    s,
    emit,
  )
  blade(
    [
      [1867, 892, 228, 244, 17],
      [1914, 896, 224, 254, 27],
      [1977, 890, 224, 274, 32],
      [2023, 877, 226, 292, 38],
      [2055, 865, 229, 298, 39],
      [2079, 852, 231, 287, 33],
      [2096, 834, 237, 258, 24],
    ],
    s,
    emit,
  )
}

// Split the diffuser around the welded receiver. The two swept channels
// fit below the rear garnish and leave the slash-cut outlets unobstructed.
function diffuser(emit) {
  for (const s of [-1, 1]) {
    const rows = [87, 192, 311, 411, 507, 530].map((z) => {
      const curve = 24 * (z / 530) ** 2
      const p = (x, y) => [x - curve, y, s * z]
      return [
        p(2160, 262),
        p(2284, 293),
        p(2296, 300),
        p(2294, 311),
        p(2278, 316),
        p(2196, 311),
        p(2164, 300),
      ]
    })
    loft(rows, s < 0, emit)
    for (const z of [130, 346, 471]) pin(emit, gloss, [2215, 278, s * z], 8, 18, up, 8)
  }
  // Stiffening bridge above the receiver collar.
  emit(gloss, new T.BoxGeometry(82, 12, 178).translate(2226, 303, 0).toNonIndexed())
}

function strake(i, s, emit) {
  const z = [108, 291, 497][i] * s
  const plate = new T.Shape(
    [
      [2168, 270],
      [2186, 265],
      [2230, 227 - lipDrop],
      [2274, 206 - lipDrop],
      [2293, 205 - lipDrop],
      [2300, 223 - lipDrop],
      [2292, 298],
      [2230, 288],
      [2185, 279],
    ].map(([x, y]) => new T.Vector2(x, y)),
  )
  const blade = new T.ExtrudeGeometry(plate, {
    depth: 6,
    bevelSize: 1.6,
    bevelThickness: 1.5,
    bevelSegments: 2,
  })
  const position = blade.attributes.position
  for (let j = 0; j < position.count; j++) {
    const x = position.getX(j)
    position.setXYZ(
      j,
      x - 24 * (z / 530) ** 2,
      position.getY(j) + i * 3,
      z + position.getZ(j) - 3 + s * 0.09 * (x - 2175),
    )
  }
  blade.computeVertexNormals()
  emit(gloss, blade)
}

export function makeSportAero() {
  const root = new T.Group()
  root.name = 'Sport aero kit'
  const stages = []
  function geometryFor(build) {
    const geometries = []
    build((color, g) => {
      g.deleteAttribute('uv')
      const rgb = new T.Color(color)
      const attr = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
      for (let i = 0; i < attr.count; i++) attr.setXYZ(i, rgb.r, rgb.g, rgb.b)
      g.setAttribute('color', attr)
      geometries.push(g)
    })
    const geometry = mergeGeometries(geometries).scale(0.001, 0.001, 0.001)
    for (const g of geometries) g.dispose()
    return geometry
  }
  // Hardware for a single rigid part shares one draw and one service tag.
  function piece(section, name, offset, start, end, travel, build, guardTravel) {
    const geometry = geometryFor(build)
    const material = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.145,
      metalness: 0.34,
      envMapIntensity: 0.86,
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    mesh.userData.sportPart = { section, name, offset }
    root.add(mesh)
    stages.push({
      mesh,
      start,
      end,
      travel: new T.Vector3(...travel),
      guarded: guardTravel && new T.Vector3(...guardTravel),
    })
    return mesh
  }
  // Raise the splitter from below and slide the stays in behind the hoop
  // if fitting Sport to a car that already carries the guard.
  const front = piece(
    'sportFront',
    'Front splitter',
    [-1.72, -0.065, 0],
    0,
    0.21,
    [-0.61, -0.08, 0],
    splitter,
    [0, -0.135, 0],
  )
  piece(
    'sportRear',
    'Twin-channel diffuser',
    [1.49, -0.04, 0],
    0.677,
    0.899,
    [0.56, -0.067, 0],
    diffuser,
  )
  for (const s of [-1, 1]) {
    const label = s > 0 ? 'Left · ' : 'Right · '
    piece(
      'sportFront',
      label + 'Splitter winglet',
      [-1.72, -0.065, 0.29 * s],
      0.072,
      0.28,
      [-0.49, -0.067, 0.24 * s],
      (emit) => wing(s, emit),
    )
    piece(
      'sportFront',
      label + 'Adjustable splitter stay',
      [-1.94, 0.062, 0.025 * s],
      0.2,
      0.36,
      [-0.53, 0.036, 0.057 * s],
      (emit) => stay(s, emit),
      [0, 0.03, 0.078 * s],
    )
    piece(
      'sportSides',
      label + 'Side skirt',
      [0, -0.11, 1.42 * s],
      0.33,
      0.65,
      [0, -0.087, 0.66 * s],
      (emit) => skirt(s, emit),
    )
    piece(
      'sportRear',
      label + 'Rear skirt',
      [1.49, -0.04, 0.28 * s],
      0.62,
      0.854,
      [0.44, -0.068, 0.22 * s],
      (emit) => rearLip(s, emit),
    )
    for (let i = 0; i < 3; i++) {
      piece(
        'sportRear',
        label + 'Diffuser fin ' + (i + 1),
        [1.54, -0.205, s * 0.025 * i],
        0.79 + 0.03 * i,
        0.94 + 0.03 * i,
        [0.36, -0.131, 0],
        (emit) => strake(i, s, emit),
      )
    }
  }
  const original = front.geometry
  let previous, previousGap, slotted, inserts
  function update(progress, guard = 0) {
    const gap = T.MathUtils.smoothstep(guard, 0.06, 0.15)
    if (previous === progress && previousGap === gap) return
    previous = progress
    previousGap = gap
    root.visible = progress > 0
    if (gap > 0) slotted ??= geometryFor(emit => splitter(emit, 'slotted'))
    front.geometry = gap ? slotted : original
    if (gap > 0 && gap < 1) {
      if (!inserts) {
        inserts = new T.Mesh(geometryFor(emit => splitter(emit, 'inserts')), front.material.clone())
        inserts.name = 'Splitter infills'
        inserts.userData.sportPart = front.userData.sportPart
        inserts.material.transparent = true
      }
      if (!inserts.parent) root.add(inserts)
      inserts.position.set(-0.29 * gap, -0.022 * gap, 0)
      inserts.material.opacity = 1 - T.MathUtils.smoothstep(gap, 0.66, 1)
    } else inserts?.removeFromParent()
    for (const { mesh, start, end, travel, guarded } of stages) {
      const t = T.MathUtils.smoothstep(progress, start, end)
      mesh.visible = t > 0
      mesh.position.copy(gap && guarded ? guarded : travel).multiplyScalar(1 - t)
      const fade = T.MathUtils.smoothstep(t, 0, 0.14)
      mesh.material.transparent = fade < 1
      mesh.material.depthWrite = fade === 1
      mesh.material.opacity = fade
    }
  }
  function dispose() {
    root.removeFromParent()
    front.geometry = original
    slotted?.dispose()
    inserts?.geometry.dispose()
    inserts?.material.dispose()
    for (const { mesh } of stages) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
  update(0)
  return { root, update, dispose }
}
