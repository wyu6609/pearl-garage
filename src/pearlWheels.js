import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { centerCap } from './model/wheelCap.js'

const turn = 2 * Math.PI
const polar = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z]
function quad(vertices, a, b, c, d) {
  vertices.push(...a, ...b, ...c, ...a, ...c, ...d)
}
function facets(vertices) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geo.computeVertexNormals()
  return geo
}

// Dimensions in millimetres. The axle is Z and the wheel face is on +Z.
function lathe(profile, sides = 64) {
  const curve = profile.map(([r, z]) => new THREE.Vector2(r, z))
  return new THREE.LatheGeometry(curve, sides).rotateX(Math.PI / 2)
}

// The tread and sidewall share one rubber finish. Bake the shadows inside
// the channels into the vertices once so they follow the rolling tire.
function rubber(geometry, shade) {
  const p = geometry.getAttribute('position')
  const colors = new Uint8Array(3 * p.count)
  for (let i = 0; i < p.count; i++) {
    const strength = shade(i, p)
    colors.fill(Math.round(255 * strength), 3 * i, 3 * i + 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3, true))
  return geometry
}

function tireCasing() {
  const shell = lathe([
    [224, -96],
    [244, -101],
    [282, -111],
    [309, -110],
    [330, -105],
    [348, -96],
    [354, -83],
    [354, 83],
    [349, 96],
    [340, 103],
    [324, 109],
    [316, 111],
    [313, 112],
    [310, 111.6],
    [305, 112.8],
    [280, 112.8],
    [267, 111],
    [264, 112],
    [261, 111],
    [250, 107],
    [243, 102],
    [230, 99],
    [224, 96],
  ])
  return rubber(shell, (i, p) => {
    const r = Math.hypot(p.getX(i), p.getY(i))
    return 0.72 - 0.62 * THREE.MathUtils.smoothstep(r, 310, 334)
  })
}

// Staggered chevrons down the centre. The long and short shoulder blocks
// take turns wrapping down the sidewall, with a step at the outer edge.
function tread() {
  const vertices = []
  const shades = []
  const count = 48
  const pitch = turn / count
  function face(value, a, b, c, d) {
    quad(vertices, a, b, c, d)
    shades.push(value, value, value, value, value, value)
  }
  function lug(a, stations) {
    let last
    for (const [z, r, skew, width] of stations) {
      const angle = a + skew * pitch
      const half = (width * pitch) / 2
      const base = Math.min(349, r - 6)
      const next = [
        polar(base, angle - half - 0.004, z * 0.93),
        polar(r, angle - half, z),
        polar(r, angle + half, z),
        polar(base, angle + half + 0.004, z * 0.93),
      ]
      if (last) {
        face(0.23, last[0], last[1], next[1], next[0])
        face(1, last[1], last[2], next[2], next[1])
        face(0.23, last[2], last[3], next[3], next[2])
      } else {
        face(0.22, ...next.slice().reverse())
      }
      last = next
    }
    face(0.22, ...last)
  }
  for (let i = 0; i < count; i++) {
    for (const side of [-1, 1]) {
      const long = side > 0 ? i % 2 === 0 : i % 2 === 1
      const block = (phase, rows) => {
        if (side < 0) rows.reverse()
        lug(
          pitch * (i + phase + side * 0.15),
          rows.map(([z, ...rest]) => [z * side, ...rest]),
        )
      }
      block(0, [
        [3, 364, 0, 0.76],
        [15, 364, 0.2, 0.85],
        [28, 364, 0.1, 0.71],
      ])
      block(0.48, [
        [34, 364, 0.12, 0.79],
        [54, 363, -0.1, 0.74],
      ])
      block(0.1, [
        [long ? 59 : 62, 363, -0.04, 0.7],
        [86, 362, 0.19, 0.82],
        [104, 355, 0.1, 0.78],
        [112, 343, -0.06, 0.69],
        [115, 334, long ? 0.06 : -0.16, 0.57],
        [114, long ? 318 : 326, long ? 0.14 : -0.05, 0.43],
      ])
    }
  }
  return rubber(facets(vertices), (i) => shades[i])
}

// Ten blades cast in five pairs. Each section gives the radial distance,
// inner and outer offsets from the fork axis, crown position and heights.
// The narrow valley opens abruptly at the shoulder, leaving a hooked tip.
function spokes() {
  const stations = [
    // radius, inner, outer, crest, inner Z, ridge Z, outer Z
    [52, 0.1, 12, 4, 79, 80, 78],
    [60, 0.1, 16, 5, 82, 84, 81],
    [66, 2.1, 20, 7, 84, 86, 82],
    [78, 3.3, 28, 10, 87, 90, 85],
    [97, 5.5, 36, 16, 91, 94, 89],
    [146, 13.4, 57, 33, 99.5, 104, 91],
    [182, 19, 76, 49, 102.5, 109, 88],
    [186, 20, 79, 51, 102.5, 110.5, 88],
    [189, 22, 81, 53, 102, 111, 86],
    [193, 27, 84, 54, 102, 108, 85],
    [210, 47, 99, 64, 101, 105, 83],
    [223, 61, 113, 74, 102.5, 104, 80],
    [231, 67, 117, 81, 99, 101, 79],
  ]
  const points = [],
    indices = []
  for (let i = 0; i < 5; i++) {
    const angle = Math.PI / 2 + (i * turn) / 5
    for (const side of [-1, 1]) {
      const start = points.length / 3
      for (const [r, inner, outer, crest, low, high, edge] of stations) {
        const arch = THREE.MathUtils.smoothstep(r, 54, 154)
        const profile = [
          [inner - 0.4, low - 37],
          [inner, low - 7],
          [inner + 0.42, low - 2.3],
          [inner + 1.43, low - 0.4],
          [inner + 2.6, low + 0.38],
          [(inner + 2.6 + crest) / 2, (low + high) / 2 + arch * 1.46],
          [crest - 0.9, high - 0.24],
          [crest, high],
          [crest + 0.85, high - 0.44],
          [crest + (outer - crest) * 0.28, high * 0.72 + edge * 0.28 - arch * 2.3],
          [crest + (outer - crest) * 0.68, high * 0.32 + edge * 0.68 - arch * 1.9],
          [outer - 3, edge + 2.15],
          [outer - 0.85, edge],
          [outer, edge - 2],
          [outer + 0.6, edge - 31],
        ]
        const n = profile.length
        const base = points.length / 3
        for (const [offset, z] of profile)
          points.push(...polar(r, angle + side * Math.asin(offset / r), z))
        if (base === start) continue
        for (let j = 0; j < n; j++) {
          const a = base + j,
            b = base + ((j + 1) % n)
          if (side > 0) indices.push(a - n, a, b, a - n, b, b - n)
          else indices.push(a - n, b, a, a - n, b - n, b)
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// The narrow opening between each pair terminates in a recessed shelf.
// The five wider windows between pairs stay open to the brake disc.
function shoulders() {
  const vertices = []
  for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 + (i * turn) / 5
    let last
    for (const [r, half, z] of [
      [195, 33, 36],
      [194, 34, 62],
      [196, 35, 75],
      [199, 38, 79],
      [215, 55, 83],
      [219, 59, 94],
      [223, 63, 96],
    ]) {
      const row = []
      for (let j = 0; j <= 12; j++) {
        const t = (j - 6) / 6
        row.push(polar(r + 6 * t * t, a + Math.asin((half * t) / r), z + 2 * t * t))
        if (last && j) quad(vertices, last[j - 1], row[j - 1], row[j], last[j])
      }
      last = row
    }
  }
  return facets(vertices)
}

const boltCircle = 57.15
const lugAngle = (i) => Math.PI / 2 + ((i + 0.5) * turn) / 5

// Dish the center casting around five drilled seats on the 114.3 mm bolt circle.
function wheelHub() {
  const contour = new THREE.Shape()
  const walls = []
  let last
  for (let i = 0; i <= 120; i++) {
    const a = Math.PI / 2 + (turn * i) / 120
    const arc = Math.min(i % 24, 24 - (i % 24))
    const radius = [61, 65, 73, 77, 78, 79][Math.min(5, arc)]
    const edge = polar(radius, a, 82)
    if (!i) contour.moveTo(edge[0], edge[1])
    else contour.lineTo(edge[0], edge[1])
    const row = [
      edge,
      polar(radius + 1, a, 81),
      polar(radius + 2, a, 78),
      polar(radius - 4, a, 55),
      polar(radius - 9, a, 30),
    ]
    if (last)
      for (let j = 1; j < row.length; j++) quad(walls, last[j - 1], last[j], row[j], row[j - 1])
    last = row
  }
  for (let i = 0; i < 5; i++) {
    const [x, y] = polar(boltCircle, lugAngle(i), 0)
    const hole = new THREE.Path()
    hole.absarc(x, y, 18.5, 0, turn, true)
    contour.holes.push(hole)
  }
  return [new THREE.ShapeGeometry(contour, 16).translate(0, 0, 82), facets(walls)]
}

// Small raised lettering follows the curvature of each sidewall.
function sidewallType() {
  const strokes = {
    A: ['062046', '1434'],
    D: ['06003041453606'],
    E: ['40000646', '0333'],
    F: ['400006', '0333'],
    I: ['2026'],
    K: ['0006', '400346'],
    L: ['000646'],
    N: ['06004640'],
    P: ['06003041423303'],
    R: ['06003041423303', '2346'],
    W: ['0016233640'],
    '/': ['0640'],
    T: ['0040', '2026'],
  }
  const vertices = []
  function arc(text, side, unit) {
    function point(x, y) {
      const a = side * (Math.PI / 2 - x / 292)
      return polar(292 - side * y, a, 113.3)
    }
    for (let i = 0; i < text.length; i++) {
      const start = ((i - (text.length - 1) / 2) * 6 - 2) * unit
      for (const path of strokes[text[i]] || []) {
        for (let j = 2; j < path.length; j += 2) {
          const x = start + path[j - 2] * unit,
            y = (path[j - 1] - 3) * unit
          const dx = (path[j] - path[j - 2]) * unit,
            dy = (path[j + 1] - path[j - 1]) * unit
          const scale = (0.47 * unit) / Math.hypot(dx, dy)
          const a = scale * dx,
            b = scale * dy
          quad(
            vertices,
            point(x - b - a, y + a - b),
            point(x + dx - b + a, y + dy + a + b),
            point(x + dx + b + a, y + dy - a + b),
            point(x + b - a, y - a - b),
          )
        }
      }
    }
  }
  arc('FALKEN', 1, 3.7)
  arc('WILDPEAK A/T TRAIL', -1, 2.8)
  return facets(vertices)
}

// One draw per finish. Cloned wheel and suspension assemblies share buffers.
function partBuilder(group) {
  return (name, color, roughness, metalness, parts, finish = {}) => {
    const geometry = mergeGeometries(
      parts.map((part) => (part.index ? part.toNonIndexed() : part).deleteAttribute('uv')),
    )
    geometry.scale(0.001, 0.001, 0.001)
    const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...finish })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    group.add(mesh)
  }
}

// Front MacPherson strut, in millimetres relative to the axle. The tube runs
// inboard of the tire, with the flared spring seat just above the tread.
function frontStrut() {
  const strut = new THREE.Group()
  const add = partBuilder(strut)
  // The pressed spring pan reaches out over the shoulder, while the narrow
  // lower tube stays behind the sidewall and clears the full tread width.
  const perchOffset = 47
  const profile = (points) => {
    const part = new THREE.LatheGeometry(
      points.map(([r, y]) => new THREE.Vector2(r, y)),
      40,
      Math.PI,
    )
    const p = part.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const flare = THREE.MathUtils.smoothstep(p.getY(i), 373, 397)
      p.setZ(i, p.getZ(i) + flare * perchOffset)
    }
    part.computeVertexNormals()
    return part
  }
  const helix = Array.from({ length: 73 }, (_, i) => {
    const t = i / 72
    const a = turn * (1.95 * t + 0.05)
    return new THREE.Vector3(67 * Math.cos(a), 411 + 64 * t, perchOffset + 67 * Math.sin(a))
  })
  add('Blue front damper and spring perch', 0x0086f8, 0.24, 0.16, [
    profile([
      [0, 52],
      [28, 52],
      [30, 57],
      [30, 373],
      [33, 378],
      [58, 385],
      [79, 392],
      [82, 396],
      [82, 404],
      [79, 407],
      [74, 407],
      [72, 401],
      [0, 401],
    ]),
    new THREE.BoxGeometry(63, 82, 38).translate(0, 102, 16),
  ])
  add('SE front coil', 0x007bfb, 0.22, 0.16, [
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix), 72, 9.5, 12),
  ])
  add('Front strut boot and mounts', 0x20232a, 0.55, 0.2, [
    profile([
      [0, 401],
      [73, 401],
      [73, 406],
      [0, 406],
    ]),
    profile(Array.from({ length: 17 }, (_, i) => [i % 2 ? 34 : 29, 406 + 4 * i])),
    profile([
      [0, 468],
      [74, 468],
      [77, 472],
      [77, 485],
      [0, 485],
    ]),
    new THREE.BoxGeometry(53, 150, 52).translate(0, 45, 0),
    lathe(
      [
        [0, -158],
        [32, -158],
        [32, 10],
        [0, 10],
      ],
      24,
    ).translate(0, 0, 158),
  ])
  strut.position.set(0, 0, -0.137)
  strut.rotation.x = -0.042
  return strut
}

function buildWheel() {
  const wheel = new THREE.Group()
  const add = partBuilder(wheel)

  add('All-terrain tread and casing', 0x333335, 0.91, 0, [tireCasing(), tread()], {
    vertexColors: true,
    envMapIntensity: 0.48,
  })
  add('Molded tire lettering', 0x343436, 0.8, 0, [sidewallType()])

  const alloy = [
    // Rolled rim flange, inner barrel and step down to the spoke windows.
    lathe(
      [
        [220, 76],
        [227, 88],
        [236, 92],
        [237.5, 98],
        [237, 101],
        [235.5, 103],
        [232, 103],
        [230, 102],
        [228, 99],
        [224, 98],
        [222, 97],
        [220, 94],
        [218, 88],
        [214, 82],
        [213, 76],
        [220, 76],
      ],
      96,
    ),
    spokes(),
    shoulders(),
    ...wheelHub(),
    lathe([
      [29, 81],
      [36.5, 81],
      [35, 83],
      [33, 87],
      [32, 90],
      [30.8, 91],
      [30, 90],
      [29.5, 89],
      [29, 89],
      [29, 94.8],
      [28, 96],
      [0, 96],
    ]),
  ]
  const metal = []
  for (let i = 0; i < 5; i++) {
    const [x, y] = polar(boltCircle, lugAngle(i), 0)
    alloy.push(
      lathe(
        [
          [19, 81.5],
          [18.5, 82],
          [17, 81],
          [16, 79],
          [15.5, 76],
          [14, 63],
          [13, 61],
          [0, 61],
        ],
        32,
      ).translate(x, y, 0),
    )
    metal.push(
      lathe(
        [
          [0, 63],
          [13, 63],
          [13.5, 67],
          [13, 70],
          [11.5, 71],
          [0, 71],
        ],
        20,
      ).translate(x, y, 0),
      lathe(
        [
          [0, 70],
          [12.15, 70],
          [12.15, 82.5],
          [11.85, 83.5],
          [9.5, 85.4],
          [8.7, 85.5],
          [0, 85.5],
        ],
        6,
      )
        .rotateZ(lugAngle(i))
        .translate(x, y, 0),
    )
  }
  // One angled valve per rim, anchored inside the well.
  alloy.push(
    lathe(
      [
        [0, 0],
        [7, 0],
        [6, 7],
        [4.5, 10],
        [4, 23],
        [4.6, 24],
        [4.6, 30],
        [0, 30],
      ],
      12,
    )
      .rotateY(-0.78)
      .rotateZ(lugAngle(3))
      .translate(...polar(213, lugAngle(3), 57)),
  )
  add('Black alloy', 0x23252a, 0.145, 0.29, alloy, { envMapIntensity: 2.18 })
  add('Lug nuts', 0x85848a, 0.235, 0.61, metal, { envMapIntensity: 1.3 })
  add('Toyota center cap and bezel', 0xe3e5e8, 0.19, 0.45, [centerCap()])
  // Keep the recessed barrel and brake shield in the shadow of the lip.
  add(
    'Inner barrel and brake shield',
    0x191b20,
    0.49,
    0.26,
    [
      lathe(
        [
          [209, -89],
          [225, -99],
          [235, -98],
          [235, -92],
          [226, -82],
          [224, 80],
          [213, 80],
          [209, 53],
          [209, -89],
        ],
        80,
      ),
      lathe(
        [
          [0, -7],
          [166, -7],
          [170, -5],
          [170, -3],
          [166, 0],
          [0, 0],
        ],
        64,
      ),
    ],
    { envMapIntensity: 0.38 },
  )
  add('Brake rotor', 0x666668, 0.5, 0.65, [
    lathe(
      [
        [0, 3],
        [150, 3],
        [151, 6],
        [151, 26],
        [148, 28],
        [144, 28],
        [143, 27],
        [141, 27],
        [139, 28],
        [130, 28],
        [129.2, 27.86],
        [128.4, 28],
        [117, 28],
        [116.35, 27.9],
        [115.7, 28],
        [107, 28],
        [106.3, 27.92],
        [105.6, 28],
        [96, 28],
        [95, 27],
        [94, 26],
        [89, 27],
        [86, 28],
        [78, 28],
        [72, 35],
        [0, 35],
      ],
      48,
    ),
  ])
  return wheel
}

// The caliper and suspension stay on the upright as the disc and rim turn.
function wheelMount() {
  const mount = new THREE.Group()
  const add = partBuilder(mount)
  const casting = [
    new RoundedBoxGeometry(42, 108, 59, 2, 9).translate(150, 0, 14),
    new RoundedBoxGeometry(38, 84, 18, 2, 6).translate(136, 0, 40),
  ]
  for (const sign of [-1, 1]) {
    casting.push(
      new RoundedBoxGeometry(46, 26, 50, 1, 5).rotateZ(0.28 * sign).translate(133, 51 * sign, 14),
      lathe(
        [
          [0, 33],
          [9, 33],
          [8.5, 44],
          [7, 46],
          [0, 46],
        ],
        12,
      ).translate(123, 51 * sign, 0),
    )
  }
  add('Caliper', 0x646668, 0.5, 0.44, casting)
  return mount
}

export function makeWheels() {
  const group = new THREE.Group()
  group.name = '18-inch SE wheels'
  const radius = 0.364
  const wheelbase = 2.69
  const halfTrack = 0.805
  const wheel = buildWheel()
  const mount = wheelMount()
  const strut = frontStrut()
  const rolling = []
  const steering = []
  for (const x of [-wheelbase / 2, wheelbase / 2]) {
    for (const side of [-1, 1]) {
      const hub = mount.clone()
      const rim = wheel.clone()
      hub.add(rim)
      hub.position.set(x, radius, halfTrack * side)
      if (side < 0) hub.rotation.y = Math.PI
      rolling.push({ rim, side })
      if (x < 0) {
        steering.push({ hub, straight: hub.rotation.y })
        const front = strut.clone()
        // Positive caster sets both top mounts slightly aft of the hubs.
        front.rotation.z = -side * 0.112
        hub.add(front)
      }
      group.add(hub)
    }
  }
  let previous = 0
  let previousSteer = 0
  group.userData.roll = (distanceMeters, steer = 0) => {
    if (steer !== previousSteer) {
      // Ackermann steering. Both front axles point to the same turn centre
      // on the rear axle line. Positive steer turns toward +Z (driver side).
      const sin = Math.sin(steer)
      const cos = Math.cos(steer)
      for (const { hub, straight } of steering) {
        hub.rotation.y = straight + Math.atan2(sin, cos - (hub.position.z / wheelbase) * sin)
      }
      previousSteer = steer
    }
    if (distanceMeters === previous) return
    previous = distanceMeters
    // Forward is -X. The mirrored hubs have opposite local Z axes.
    const angle = (distanceMeters / radius) % turn
    for (const { rim, side } of rolling) rim.rotation.z = side * angle
  }
  return group
}
