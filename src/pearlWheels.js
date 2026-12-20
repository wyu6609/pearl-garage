import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { badgeFinish } from './model/parts'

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
    [224, -96], [244, -101], [282, -111], [309, -110], [330, -105],
    [348, -96], [354, -83], [354, 83], [349, 96], [340, 103],
    [324, 109], [316, 111], [313, 112], [310, 111.6],
    [305, 112.8], [280, 112.8], [267, 111], [264, 112],
    [261, 111], [250, 107], [243, 102], [230, 99], [224, 96],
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

// Five concave, forked spokes, with a chamfer catching light on each edge.
function spokes() {
  const vertices = []
  for (let i = 0; i < 5; i++) {
    const angle = Math.PI / 2 + (i * turn) / 5
    for (const side of [-1, 1]) {
      let previous
      for (const [r, offset, halfWidth, depth] of [
        [59, 17, 16, 83],
        [94, 22, 19, 92],
        [142, 31, 16, 98],
        [190, 45, 16, 100],
        [213, 53, 21, 97],
      ]) {
        const w = halfWidth
        const section = [
          [-w, -29],
          [-w, -7],
          [5 - w, 0],
          [w - 5, -2],
          [w, -9],
          [w, -29],
        ].map(([t, dz]) => {
          const v = t + side * offset
          return [
            r * Math.cos(angle) - v * Math.sin(angle),
            r * Math.sin(angle) + v * Math.cos(angle),
            depth + dz,
          ]
        })
        if (previous) {
          for (let j = 0; j < section.length; j++) {
            const k = (j + 1) % section.length
            quad(vertices, previous[j], section[j], section[k], previous[k])
          }
        }
        previous = section
      }
    }
  }
  return facets(vertices)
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

function badge() {
  const vertices = []
  function oval(w, h, y, z, size) {
    const p = (a, inset, lift) => [(w - inset) * Math.cos(a), y + (h - inset) * Math.sin(a), z + lift]
    const profile = [
      [0, -1.6],
      [0.35, 0],
      [size - 0.35, 0],
      [size, -1.6],
    ]
    for (let i = 0; i < 24; i++) {
      const a = (turn * i) / 24,
        b = (turn * (i + 1)) / 24
      for (let j = 1; j < profile.length; j++) {
        const outer = profile[j - 1],
          inner = profile[j]
        quad(vertices, p(a, ...outer), p(b, ...outer), p(b, ...inner), p(a, ...inner))
      }
    }
  }
  oval(22, 14.8, 0, 98, 2.1)
  oval(7.6, 14, 0, 98.3, 2.9)
  oval(16.3, 6.9, 6.7, 98.6, 2.4)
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
      points.map(([r, y]) => new THREE.Vector2(r, y)), 40, Math.PI,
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
      [0, 52], [28, 52], [30, 57], [30, 373], [33, 378],
      [58, 385], [79, 392], [82, 396], [82, 404], [79, 407],
      [74, 407], [72, 401], [0, 401],
    ]),
    new THREE.BoxGeometry(63, 82, 38).translate(0, 102, 16),
  ])
  add('SE front coil', 0x007bfb, 0.22, 0.16, [
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix), 72, 9.5, 12),
  ])
  add('Front strut boot and mounts', 0x20232a, 0.55, 0.2, [
    profile([[0, 401], [73, 401], [73, 406], [0, 406]]),
    profile(Array.from({ length: 17 }, (_, i) => [i % 2 ? 34 : 29, 406 + 4 * i])),
    profile([[0, 468], [74, 468], [77, 472], [77, 485], [0, 485]]),
    new THREE.BoxGeometry(53, 150, 52).translate(0, 45, 0),
    lathe([[0, -158], [32, -158], [32, 10], [0, 10]], 24).translate(0, 0, 158),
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
    lathe([
      [208, -88],
      [224, -99],
      [235, -98],
      [235, -92],
      [226, -82],
      [227, 88],
      [236, 93],
      [236, 99],
      [232, 103],
      [224, 103],
      [220, 100],
      [217, 93],
      [210, 85],
      [207, 73],
      [207, -84],
      [208, -88],
    ]),
    spokes(),
    lathe(
      [
        [0, 30],
        [65, 30],
        [77, 56],
        [77, 73],
        [71, 81],
        [65, 83],
        [40, 83],
        [34, 93],
        [0, 93],
      ],
      40,
    ),
    lathe(
      [
        [0, 92],
        [31, 92],
        [31, 95],
        [28, 97],
        [0, 97],
      ],
      32,
    ),
  ]
  const metal = []
  for (let i = 0; i < 5; i++) {
    const [x, y] = polar(57.15, ((i + 0.5) * turn) / 5 + Math.PI / 2, 0)
    alloy.push(
      lathe(
        [
          [0, 82],
          [15, 82],
          [15, 85],
          [13, 88],
          [10, 86],
          [0, 86],
        ],
        16,
      ).translate(x, y, 0),
    )
    metal.push(
      lathe(
        [
          [0, 85],
          [10.5, 85],
          [10.5, 94],
          [8, 96],
          [0, 96],
        ],
        6,
      ).translate(x, y, 0),
    )
  }
  add('Black alloy', 0x1c1c1f, 0.185, 0.27, alloy)
  add('Lug nuts', 0x64656a, 0.28, 0.58, metal)
  const capLogo = new THREE.Mesh(badge().scale(0.001, 0.001, 0.001), badgeFinish())
  capLogo.name = 'Gloss black centre emblem'
  wheel.add(capLogo)
  add('Brake rotor', 0x505359, 0.47, 0.72, [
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
  add('Caliper', 0x43454b, 0.52, 0.45, [
    new THREE.BoxGeometry(44, 98, 57).translate(146, 0, 17),
    new THREE.BoxGeometry(27, 120, 43).translate(146, 0, 17),
  ])
  return mount
}

export function makeWheels() {
  const group = new THREE.Group()
  group.name = '18-inch SE wheels'
  const radius = 0.364
  const wheel = buildWheel()
  const mount = wheelMount()
  const strut = frontStrut()
  const rolling = []
  for (const x of [-1.345, 1.345]) {
    for (const side of [-1, 1]) {
      const hub = mount.clone()
      const rim = wheel.clone()
      hub.add(rim)
      rolling.push({ rim, side })
      if (x < 0) {
        const front = strut.clone()
        // Positive caster sets both top mounts slightly aft of the hubs.
        front.rotation.z = -side * 0.112
        hub.add(front)
      }
      hub.position.set(x, radius, 0.805 * side)
      if (side < 0) hub.rotation.y = Math.PI
      group.add(hub)
    }
  }
  let previous = 0
  group.userData.roll = (distanceMeters) => {
    if (distanceMeters === previous) return
    previous = distanceMeters
    // Forward is -X. The mirrored hubs have opposite local Z axes.
    const angle = (distanceMeters / radius) % turn
    for (const { rim, side } of rolling) rim.rotation.z = side * angle
  }
  return group
}
