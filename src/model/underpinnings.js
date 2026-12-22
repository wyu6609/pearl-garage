import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Model-space millimetres, including the separation vectors. X points aft.
// The existing wheel assembly supplies the front struts, rotors and calipers.
// The rear motor drives its own two half-shafts, leaving the centre tunnel
// free for the exhaust. No transfer case or longitudinal propeller shaft.
const steel = 0x87919b,
  bright = 0xcbd0d4,
  iron = 0x565e66,
  coated = 0x323b46
const resin = 0x292d34,
  rubber = 0x15181d,
  blue = 0x0079ef
const hot = 0xaa8864,
  inox = 0xb9b0a3
const sides = [-1, 1]
const up = new T.Vector3(0, 1, 0)

function shapes(add, section, offset) {
  function part(name, color, geometry, move = [0, 0, 0]) {
    const soft = color === rubber || color === resin
    add(
      section,
      name,
      geometry.scale(0.001, 0.001, 0.001),
      color,
      offset.map((n, i) => (n + move[i]) * 0.001),
      soft ? 0.05 : color === bright ? 0.72 : 0.47,
      soft ? 0.69 : color === bright ? 0.24 : 0.38,
    )
  }
  function box(name, color, at, dims, r, move) {
    const g = r ? new RoundedBoxGeometry(...dims, 1, r) : new T.BoxGeometry(...dims)
    part(name, color, g.translate(...at), move)
  }
  function link(name, color, a, b, radius, move, sides = 14, end = radius) {
    const p = new T.Vector3(...a),
      q = new T.Vector3(...b)
    const dir = q.clone().sub(p)
    const g = new T.CylinderGeometry(end, radius, dir.length(), sides)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, dir.normalize()))
    part(name, color, g.translate(...p.lerp(q, 0.5).toArray()), move)
  }
  function path(name, color, points, r, move, steps = points.length * 3) {
    const line = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    part(name, color, new T.TubeGeometry(line, steps, r, 10), move)
  }
  // Pressed plates lie in XZ and may have open service holes.
  function plate(name, color, outline, y, h, move, holes = []) {
    const shape = new T.Shape(outline.map(([x, z]) => new T.Vector2(x, -z)))
    for (const opening of holes) {
      if (Array.isArray(opening[0])) {
        shape.holes.push(new T.Path(Array.from(opening, ([u, v]) => new T.Vector2(u, -v))))
        continue
      }
      const [x, z, r] = opening
      const hole = new T.Path()
      hole.absarc(x, -z, r, 0, Math.PI * 2, true)
      shape.holes.push(hole)
    }
    const g = new T.ExtrudeGeometry(shape, {
      depth: h - 2,
      curveSegments: 7,
      bevelSize: 1,
      bevelThickness: 1,
      bevelSegments: 1,
    })
    part(name, color, g.rotateX(-Math.PI / 2).translate(0, y - h / 2 + 1, 0), move)
  }
  function bolt(x, y, z, move = [0, 0, 0], r = 11) {
    const lift = (d) => [move[0], move[1] + d, move[2]]
    link('Mounting bolt', bright, [x, y - 5, z], [x, y + 27, z], r * 0.54, move, 10)
    link('Flange washer', steel, [x, y - 4, z], [x, y, z], r * 1.38, lift(8), 16)
    link('Hex head', bright, [x, y - 14, z], [x, y - 4, z], r, move, 6)
  }
  return { part, box, link, path, plate, bolt }
}

function axle(add, x, s) {
  const front = x < 0
  const { part, link, box } = shapes(add, 'suspension', [0, -532, s * 688])
  const shift = (z, y = 0) => [0, y, s * z]
  const p = (z) => [x, 364, z * s]
  const barrel = (name, color, z1, z2, r, move, segments) =>
    link(name, color, p(z1), p(z2), r, move, segments)
  const start = front ? (s < 0 ? -70 : 220) : 258
  barrel('Splined output shaft', steel, start, 295, 18, shift(-12))
  barrel('Inner tripod housing', iron, 280, 343, 44, shift(0), 18)
  barrel('Retaining ring', bright, 325, 334, 46, shift(0))
  barrel('Half-shaft', steel, 339, 620, 18, shift(42), 16)
  barrel('Vibration damper', rubber, 455, 500, 32, shift(47))
  for (const [z, dir, spread] of [
    [343, 1, 12],
    [623, -1, 82],
  ]) {
    const profile = [
      [38, 0],
      [42, 0],
      [42, 9],
    ]
    for (let i = 0; i < 6; i++) {
      const y = 10 + i * 13,
        r = 45 - i * 3.9
      profile.push([r, y], [r, y + 5], [r - 10, y + 10])
    }
    profile.push([22, 88], [22, 98], [18, 98], [18, 0], [38, 0])
    const bellows = new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      16,
    )
    part(
      'CV joint gaiter',
      rubber,
      bellows.rotateX((s * dir * Math.PI) / 2).translate(...p(z)),
      shift(spread),
    )
    barrel('Gaiter band', bright, z + dir * 2, z + dir * 8, 43, shift(spread))
    barrel('Shaft clip', bright, z + dir * 89, z + dir * 96, 23, shift(spread))
  }
  barrel('Outer CV joint', iron, 620, 672, 53, shift(112), 20)
  barrel('Axle stub', steel, 658, 833, 23, shift(62))
  const knuckle = shift(118)
  box('Hub carrier', iron, [x, 363, s * 685], [112, 130, 64], 24, knuckle)
  link('Ball joint support', steel, [x, 363, s * 690], [x, 265, s * 658], 30, knuckle)
  // Align the mating stack to the wheel centreline at 805 mm. The
  // 12 mm disc hat brings the flange out to the 835 mm rim seat.
  barrel('Bearing carrier', iron, 714, 771, 58, knuckle, 24)
  barrel('Wheel bearing', bright, 771, 809, 55, shift(143), 24)
  barrel('Hub flange', iron, 809, 823, 78, shift(165), 28)
  barrel('Axle nut', bright, 833, 856, 22, shift(224), 6)
  for (let i = 0; i < 5; i++) {
    const a = ((i + 0.5) / 5) * 2 * Math.PI,
      u = x + 57.15 * Math.sin(a),
      v = 364 + 57.15 * Math.cos(a)
    link('Wheel stud', bright, [u, v, s * 808], [u, v, s * 874], 6, shift(191), 10)
  }
}

function controlArms(add, x, s) {
  const front = x < 0
  const { link, plate, box, bolt } = shapes(add, 'suspension', [0, -541, s * 599])
  const point = (dx, y, z) => [x + dx, y, s * z]
  const bushing = (dx, z, y, move) => {
    link('Pivot eye', coated, point(dx - 31, y, z), point(dx + 31, y, z), 34, move)
    link('Control arm bushing', rubber, point(dx - 33, y, z), point(dx + 33, y, z), 26, move)
    link('Bushing sleeve', bright, point(dx - 39, y, z), point(dx + 39, y, z), 12, move)
  }
  if (front) {
    const arm = [
      [-95, 325],
      [-60, 303],
      [-30, 316],
      [12, 443],
      [146, 369],
      [185, 375],
      [213, 419],
      [158, 456],
      [54, 588],
      [20, 668],
      [-20, 668],
      [-33, 563],
    ]
    const move = [0, -66, s * 46]
    plate(
      'Front lower wishbone',
      iron,
      arm.map(([d, z]) => [x + d, z * s]),
      275,
      37,
      move,
      [[x + 21, 496 * s, 29]],
    )
    bushing(-66, 328, 276, move)
    bushing(184, 407, 276, move)
    link('Steering arm', iron, point(0, 354, 685), point(142, 362, 648), 21, [0, -11, s * 219])
  } else {
    const trail = [-71, -77, s * 47]
    link('Trailing arm', iron, point(-425, 320, 614), point(0, 291, 674), 37, trail, 10, 28)
    bushing(-423, 618, 320, trail)
    for (const [u, v, y, dy, z, move] of [
      [-106, -34, 314, -17, 295, [-31, -140, s * 32]],
      [114, 34, 280, 7, 267, [36, -96, s * 83]],
      [58, 15, 490, -59, 332, [16, 103, s * 101]],
    ]) {
      link('Rear lateral link', steel, point(u, y, z), point(v, y + dy, 670), 21, move, 12, 30)
      bushing(u, z, y, move)
      bushing(v, 670, y + dy, move)
    }
    box('Trailing arm bracket', coated, point(-416, 360, 615), [125, 23, 95], 6, trail)
    for (const d of [-1, 1]) bolt(...point(-415 + d * 43, 349, 615), [-71, -117, s * 47])
  }
  link('Ball joint', bright, point(0, 248, 663), point(0, 302, 663), 17, [0, -70, s * 176])
  link('Dust seal', rubber, point(0, 266, 663), point(0, 291, 663), 30, [0, -55, s * 176], 16, 20)
}

function rearSpring(add, s) {
  // Separate coil and damper on the rear multi-link assembly.
  const { path, link } = shapes(add, 'suspension', [0, -511, 622 * s])
  const center = 543 * s
  const base = (y) => [1432, y, center]
  const coil = Array.from({ length: 97 }, (_, i) => {
    const t = i / 96,
      angle = t * Math.PI * 11
    const r = 64 - 10 * Math.abs(2 * t - 1) ** 8
    return [1432 + r * Math.cos(angle), 322 + 263 * t, center + r * Math.sin(angle)]
  })
  path('Rear SE coil spring', blue, coil, 8.6, [0, 22, 0], 100)
  for (const d of sides) {
    const y = d < 0 ? 320 : 586
    link('Rubber spring isolator', rubber, base(y), base(y + d * 14), 73, [0, 22 + 28 * d, 0], 24)
    link(
      'Rear spring seat',
      coated,
      base(y + d * 13),
      base(y + d * 28),
      87,
      [0, 22 + 49 * d, 0],
      24,
      76,
    )
  }
  const shock = (y) => [1523 - (y - 301) * 0.18, y, s * (631 - (y - 301) * 0.062)]
  const damper = (name, color, start, end, r, h) =>
    link(name, color, shock(start), shock(end), r, [64, h, 153 * s], 18)
  damper('Gas damper', blue, 303, 530, 26, -28)
  damper('Damper collar', iron, 507, 535, 29, -28)
  damper('Damper piston rod', bright, 532, 752, 10, 4)
  damper('Dust cover', rubber, 561, 712, 28, 48)
  damper('Upper shock mount', iron, 712, 738, 44, 82)
  damper('Damper bushing', rubber, 738, 756, 36, 103)
  damper('Shock retaining nut', steel, 756, 767, 15, 128)
  link('Lower shock mount', coated, [1497, 303, 631 * s], [1547, 303, 631 * s], 31, [
    64,
    -37,
    153 * s,
  ])
}

function cradle(add, x) {
  const front = x < 0
  const { plate, path, link, bolt, box } = shapes(add, 'suspension', [front ? -32 : 56, -881, 0])
  // The axle opening runs through the centre of the stamped subframe.
  for (const s of sides) {
    const span = front ? 302 : 259
    const z = 369 * s
    const outline = [
      [-span, 407],
      [-span + 20, 302],
      [-95, 275],
      [84, 274],
      [span, 296],
      [span + 21, 370],
      [span - 46, 401],
      [0, 368],
    ]
    plate(
      front ? 'Front crossmember rail' : 'Rear cradle rail',
      coated,
      outline.map(([d, w]) => [x + d, s * w]),
      290,
      66,
      [0, 0, 80 * s],
      [
        [x - 115, 325 * s, 20],
        [x + 97, 320 * s, 22],
      ],
    )
    for (const d of sides) {
      const px = x + (span - 35) * d
      const m = [0, 23, 80 * s]
      link('Subframe mount', iron, [px, 264, z], [px, 345, z], 44, m)
      link('Isolation bushing', rubber, [px, 344, z], [px, 394, z], 41, [0, 61, 80 * s])
      link('Mounting collar', bright, [px, 364, z], [px, 404, z], 21, [0, 94, 80 * s])
      bolt(px, 264, z, [0, -52, 80 * s], 17)
    }
    const cx = x + s * (span - 26)
    box('Crossmember', iron, [cx, 295, 0], [87, 59, 680], 13, [56 * s, 0, 0])
    for (const z of [-250, -126, 126, 250])
      box('Pressed strengthening rib', coated, [cx, 265, z], [76, 13, 37], 6, [56 * s, 0, 0])
  }
  const direction = front ? 1 : -1
  const near = x + direction * 174
  const edge = [
    [x + 46 * direction, 476, 608],
    [near, 401, 514],
    [near, 379, 334],
    [near, 368, 158],
  ]
  path(
    'Anti-roll bar',
    steel,
    [
      ...edge,
      ...edge
        .slice()
        .reverse()
        .map(([u, y, z]) => [u, y, -z]),
    ],
    front ? 12.75 : 11.75,
    [0, 81, 0],
  )
  for (const s of sides) {
    box('Stabilizer clamp', rubber, [near, 381, s * 325], [47, 44, 43], 9, [0, 82, 0])
    link(
      'Stabilizer end link',
      bright,
      [x + 46 * direction, 476, 608 * s],
      [x + 47 * direction, front ? 650 : 314, 631 * s],
      9,
      [0, 68, 71 * s],
    )
    for (const y of [476, front ? 650 : 314])
      link(
        'Link ball joint',
        iron,
        [x + 42 * direction, y, 606 * s],
        [x + 42 * direction, y, 640 * s],
        18,
        [0, 68, 71 * s],
      )
  }
}

function steering(add) {
  const { link, path, box } = shapes(add, 'suspension', [226, -749, 0])
  const centre = (z) => [-1160, 365, z]
  link('Steering rack', steel, centre(-354), centre(354), 32)
  link('Electric steering assist', iron, [-1096, 369, -203], [-1096, 369, 84], 54, [71, 10, 0], 20)
  box('Assist reduction housing', steel, [-1118, 375, 88], [157, 113, 77], 17, [32, 6, 0])
  for (let i = 0; i < 7; i++)
    box('Cooling fin', bright, [-1093, 372, -164 + 32 * i], [105, 98, 6], 2, [71, 10, 0])
  for (const s of sides) {
    const move = [0, 0, 144 * s]
    link('Inner tie rod', bright, centre(314 * s), centre(553 * s), 11, move)
    for (let i = 0; i < 10; i++) {
      const z = 336 + 11 * i
      link(
        'Steering rack boot fold',
        rubber,
        centre(z * s),
        centre((z + 11) * s),
        31 - i * 1.2,
        move,
        12,
        22 - i * 0.96,
      )
    }
    path('Tie rod end', iron, [centre(542 * s), [-1170, 363, 607 * s], [-1203, 362, 648 * s]], 15, [
      0,
      0,
      237 * s,
    ])
    link('Outer tie-rod joint', bright, [-1203, 346, 648 * s], [-1203, 389, 648 * s], 23, [
      0,
      0,
      237 * s,
    ])
  }
  path(
    'Steering intermediate shaft',
    steel,
    [centre(338), [-1101, 544, 358], [-933, 811, 397]],
    14,
    [0, 45, 0],
  )
  for (let h = 0; h < 3; h++)
    link(
      'Pinion coupling',
      iron,
      [-1162 + h * 24, 369 + h * 49, 338],
      [-1148 + h * 24, 398 + h * 49, 338],
      28,
      [0, 14 * h, 0],
    )
}

function exhaust(add) {
  const { link, box, path, part } = shapes(add, 'exhaust', [0, -1440, 0])
  const tube = (name, points, move) => path(name, inox, points, 27, move)
  const at = (x) => [x, 287, 0]
  // Spread the pipe sections forward from the fixed rear outlets.
  const flex = [-123, 0, 0]
  const centre = [-41, 0, 0]
  tube(
    'Downpipe',
    [[-1297, 616, -138], [-1241, 485, -122], [-1195, 309, -59], at(-1034)],
    [-236, 0, 0],
  )
  const can = (name, start, end, r, move) => {
    link(name, hot, at(start), at(end), r, move, 24)
    link('Inlet cone', inox, at(start - 57), at(start), 27, move, 24, r)
    link('Outlet cone', inox, at(end), at(end + 57), r, move, 24, 27)
    for (const x of [start, end])
      link('Rolled end seam', bright, at(x - 4), at(x + 4), r + 4, move, 24)
  }
  can('Catalyst housing', -975, -730, 64, [-181, 0, 0])
  link('Front flex pipe', iron, at(-673), at(-416), 27, flex)
  for (let i = 0; i < 12; i++) {
    const x = -628 + i * 11
    link('Flex coupling braid', steel, at(x), at(x + 7), 36, flex)
  }
  can('Centre resonator', -359, 71, 49, [-83, 0, 0])
  tube(
    'Exhaust centre pipe',
    [
      at(128),
      at(745),
      [913, 283, -63],
      [1149, 284, -309],
      [1334, 313, -341],
      [1532, 319, -318],
      [1640, 303, -246],
      [1741, 296, -200],
    ],
    centre,
  )
  for (const x of [-457, 294, 696]) {
    link('Pipe joint', iron, at(x), at(x + 12), 39, x < 0 ? flex : centre)
    for (const d of sides) {
      link(
        'Joint stud',
        bright,
        [x - 17, 287 + d * 33, 0],
        [x + 29, 287 + d * 33, 0],
        5,
        x < 0 ? flex : centre,
        8,
      )
    }
  }
  // Oval silencer, folded end plates, twin outlets. The rolled tips are
  // already part of the rear fascia, starting at x=1.98, z=+/-0.611.
  const oval = (z, r, len, color, name, move) => {
    const g = new T.CylinderGeometry(r, r, len, 32).rotateX(Math.PI / 2).scale(1, 0.52, 1)
    part(name, color, g.translate(1885, 298, z), move)
  }
  oval(0, 149, 864, inox, 'Rear silencer')
  for (const s of sides) {
    oval(s * 431, 154, 14, bright, 'Crimped silencer flange', [0, 0, 14 * s])
    oval(s * 437, 142, 8, steel, 'Silencer end plate', [0, 0, 32 * s])
    tube('Rear outlet', [
      [1874, 298, s * 432],
      [1876, 298, s * 501],
      [1898, 290, s * 581],
      [1987, 279, s * 611],
    ])
    box('Exhaust hanger', rubber, [1911, 362, s * 553], [38, 68, 31], 9, [0, 81, s * 66])
    link('Hanger pin', iron, [1912, 323, 518 * s], [1912, 370, 573 * s], 8, [0, 81, s * 66])
    for (const z of [121, 316]) oval(s * z, 152, 10, steel, 'Silencer bead')
  }
  const shield = shapes(add, 'floor', [0, -1360, 0])
  shield.box('Silencer heat shield', steel, [1885, 400, 0], [342, 14, 931], 7)
  for (let z = -400; z <= 400; z += 80)
    shield.box('Heat shield bead', bright, [1885, 393, z], [270, 8, 17], 3)
  const corners = [
    [-1030, 99],
    [-1139, 37],
    [-1011, -92],
    [733, -92],
    [1114, -398],
    [1524, -398],
    [1777, -260],
    [1758, -157],
    [1509, -243],
    [1170, -243],
    [797, 99],
  ]
  shield.plate('Exhaust tunnel insulator', steel, corners, 371, 9)
  for (const s of sides) {
    shield.path(
      'Heat shield return',
      bright,
      [
        [-1000, 366, 88 * s],
        [417, 366, 88 * s],
        [781, 366, 88 * s],
        [1158, 366, -324 + 73 * s],
        [1517, 366, -324 + 73 * s],
        [1758, 366, -212 + s * 48],
      ],
      6,
    )
    for (const x of [-890, -380, 41, 592]) shield.bolt(x, 364, 68 * s, [0, -39, 0], 7)
  }
}

function tank(add) {
  const { plate, link, path, box, bolt } = shapes(add, 'floor', [0, -1184, 0])
  // The tank sits below the rear seat and straddles the exhaust recess.
  const cap = [
    [321, 489],
    [275, 354],
    [311, 103],
    [791, 104],
    [878, 192],
    [902, 379],
    [822, 522],
    [508, 568],
  ]
  plate(
    'Fuel tank bridge',
    resin,
    [
      [322, 180],
      [322, -180],
      [765, -180],
      [765, 180],
    ],
    398,
    32,
  )
  for (const s of sides) {
    const mirror = (u = 1) => cap.map(([x, z]) => [565 + (x - 565) * u, s * (330 + (z - 330) * u)])
    const move = [0, 0, 51 * s]
    plate('Moulded fuel tank', coated, mirror(0.94), 303, 151, move)
    plate('Tank flange', iron, mirror(), 334, 11, move)
    plate('Tank upper shell', resin, mirror(0.967), 369, 57, move)
    for (const z of [171, 210, 252, 411, 455]) {
      box('Tank stiffener', resin, [585, 228, s * z], [424, 14, 21], 6, move)
    }
    for (const x of [336, 815]) {
      box('Tank support strap', steel, [x, 221, s * 311], [31, 10, 305], 4, [0, -74, s * 51])
      for (const z of [162, 460]) {
        box('Strap ear', steel, [x, 299, z * s], [31, 160, 9], 4, [0, -74, s * 51])
        bolt(x, 214, s * z, [0, -119, 51 * s], 8)
      }
    }
    const z = 339 * s
    link('Fuel sender seal', rubber, [585, 396, z], [585, 412, z], 83, [0, 24, 51 * s], 24)
    link('Fuel sender retaining ring', steel, [585, 410, z], [585, 423, z], 73, [0, 41, 51 * s], 24)
    link('Fuel sender cover', resin, [585, 421, z], [585, 427, z], 58, [0, 41, 51 * s], 24)
    for (let j = 0; j < 6; j++) {
      const a = (j * Math.PI) / 3,
        px = 585 + 64 * Math.cos(a),
        pz = z + 64 * Math.sin(a)
      link('Sender screw', bright, [px, 423, pz], [px, 432, pz], 6, [0, 59, s * 51], 6)
    }
  }
  const filler = [
    [846, 377, 420],
    [938, 389, 520],
    [994, 528, 590],
    [1102, 761, 603],
    [1438, 892, 609],
    [1573, 1008, 724],
    [1587, 1111, 881],
  ]
  path('Fuel filler neck', iron, filler, 23, [0, -32, 51])
  path(
    'Vapour return',
    rubber,
    filler.map(([x, y, z]) => [x - 34, y + 16, z]),
    9,
    [-23, -32, 51],
  )
  for (let i = 0; i < 2; i++) {
    path(
      i ? 'Evaporation line' : 'Fuel supply line',
      i ? rubber : steel,
      [
        [585, 426, 339],
        [336, 390, 581 + i * 27],
        [-641, 325, 572 + i * 27],
        [-995, 389, 469 + i * 27],
        [-1168, 571, 350 + i * 27],
      ],
      7,
      [0, 37 + i * 39, 51],
    )
  }
}

// XA50 two-piece lower cover. The forward panel fits under the radiator
// support. The separate rear tray has one access door below both oil points.
function engineShields(add, guard, frontOnly = false) {
  const { part, plate, link, box, bolt } = shapes(add, 'underCover', [0, -1669, 0])
  const nose = [-143, 46, 0]
  const cover = [0, -141, -142]
  const offset = ([x, y, z], dy) => [x, y + dy, z]
  const mirror = (edge) => [
    ...edge,
    ...edge
      .slice()
      .reverse()
      .map(([x, z]) => [x, -z]),
  ]
  const lower = [0, 0, 0]
  // Tapered flutes are formed into the tray. Three faces along the length
  // give each rib a bevel, a flat crest and a short ramp at either end.
  function flute(x, z, length, width, y, depth, move, across = false) {
    const points = [],
      indices = []
    for (const [u, k] of [
      [0, 0],
      [0.13, 1],
      [0.78, 1],
      [1, 0],
    ]) {
      for (const [w, h] of [
        [-0.5, 0],
        [-0.25, 1],
        [0.25, 1],
        [0.5, 0],
      ]) {
        const a = u * length,
          b = width * w * (0.63 + 0.37 * k)
        points.push(x + (across ? -b : a), y - k * h * depth, z + (across ? a : b))
      }
    }
    for (let i = 0; i < 12; i++) {
      if (i % 4 !== 3) indices.push(i, i + 4, i + 1, i + 1, i + 4, i + 5)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.setIndex(indices)
    const flat = g.toNonIndexed()
    flat.computeVertexNormals()
    part('Moulded air channel', 0x363e48, flat, move)
  }
  function clip(x, z, motion) {
    const m = offset(motion, -68)
    link('Undercover clip collar', rubber, [x, 210, z], [x, 215, z], 11, m)
    link('Expanding clip', resin, [x, 215, z], [x, 233, z], 5, m, 8, 3)
    link('Clip centre pin', coated, [x, 207, z], [x, 223, z], 5, offset(m, -20), 10)
  }
  if (!guard) {
    const forward = mirror([
      [-2165, 183],
      [-2151, 382],
      [-2103, 582],
      [-2064, 661],
      [-1897, 615],
      [-1897, 416],
      [-1919, 398],
      [-1919, 132],
      [-2029, 82],
    ])
    plate('Radiator support splash shield', resin, forward, 228, 8, nose)
    for (const sign of sides) {
      for (const x of [-2080, -2031, -1982]) {
        flute(x, sign < 0 ? -522 : 168, 354, 37, 224, 13, nose, true)
      }
      for (const [x, z] of [
        [-2130, 161],
        [-2115, 362],
        [-2075, 557],
        [-1944, 153],
      ]) {
        bolt(x, 224, z * sign, offset(nose, -57), 7)
      }
    }
  }
  if (frontOnly) return
  const tray = mirror([
    [-1908, 378],
    [-1886, 405],
    [-1886, 473],
    [-1790, 473],
    [-1764, 447],
    [-1490, 447],
    [-1435, 416],
    [-1168, 416],
    [-1141, 462],
    [-977, 462],
    [-954, 329],
    [-1029, 106],
    [-1098, 77],
  ])
  const door = [
    [-1864, -320],
    [-1829, -350],
    [-1626, -350],
    [-1518, -288],
    [-1518, 49],
    [-1560, 88],
    [-1717, 88],
    [-1741, 53],
    [-1864, 53],
  ]
  const aperture = door.map(([x, z]) => [-1691 + (x + 1691) * 0.83, -131 + (z + 131) * 0.87])
  const clips = [
    [-1873, 313],
    [-1821, -438],
    [-1498, -415],
    [-1442, 375],
    [-1133, -364],
    [-1133, 364],
    [-1134, 0],
  ]
  const screws = [
    [-1849, -263],
    [-1533, -236],
    [-1586, 74],
    [-1810, 41],
  ]
  const holes = [...clips, ...screws].map(([x, z]) => [x, z, 6])
  const vents = []
  for (const x of [-1790, -1730, -1670, -1610]) {
    vents.push([
      [x, 154],
      [x + 19, 165],
      [x + 19, 326],
      [x, 337],
    ])
    flute(x - 9, 146, 199, 19, 215, 11, lower, true)
  }
  plate('Engine lower cover', resin, tray, 219, 8, lower, [aperture, ...vents, ...holes])
  for (const [x, z] of clips) clip(x, z, lower)
  for (const z of [-374, 374]) bolt(-1675, 215, z, [0, -71, 0], 7)
  bolt(-1552, 215, 190, [0, -71, 0], 6)
  for (const z of [-287, -212, -137, -62, 54, 144, 234, 324]) {
    flute(-1480, z, Math.abs(z) < 115 ? 321 : 412, 46, 215, 11, lower)
  }
  plate('Oil service access door', coated, door, 211, 8, cover, holes.slice(clips.length))
  for (const [x, z] of screws) {
    bolt(x, 207, z, offset(cover, -73), 6)
    box('Service door screw receptacle', rubber, [x, 228, z], [19, 10, 18], 2, [0, 34, 0])
  }
  for (const z of [-256, -170, -84, 2]) flute(-1822, z, 232, 39, 207, 7, cover)
  for (const z of [-180, -95]) {
    box('Service door locator', resin, [-1868, 211, z], [31, 5, 29], 2, cover)
  }
  for (const s of sides) {
    const move = [0, -16, 212 * s]
    const side = [
      [-1885, 483],
      [-1786, 483],
      [-1760, 457],
      [-1488, 457],
      [-1433, 426],
      [-1176, 426],
      [-1149, 478],
      [-1027, 478],
      [-1027, 539],
      [-1364, 495],
      [-1658, 536],
      [-1766, 632],
      [-1885, 617],
    ]
    plate(
      'Engine bay side deflector',
      resin,
      side.map(([x, z]) => [x, z * s]),
      219,
      8,
      move,
    )
    // Turn up the outside lip ahead of the wheel, keeping the rear legs
    // clear of the lower control arms. Each end tapers into the flat flange.
    const lip = [
      [-1884, 580, 45],
      [-1774, 594, 62],
      [-1664, 509, 33],
      [-1372, 478, 13],
      [-1050, 514, 17],
    ]
    for (let i = 1; i < lip.length; i++) {
      const [x, z, h] = lip[i - 1],
        [u, v, k] = lip[i]
      const g = new T.BoxGeometry(Math.hypot(u - x, v - z) + 1, 1, 5)
      const p = g.attributes.position
      for (let j = 0; j < p.count; j++) {
        p.setY(j, p.getY(j) > 0 ? (p.getX(j) < 0 ? h : k) : 0)
      }
      g.computeVertexNormals()
      g.rotateY(-Math.atan2(s * (v - z), u - x)).translate((x + u) / 2, 223, (s * (z + v)) / 2)
      part('Wheelhouse air guide', resin, g, move)
    }
    flute(-1825, 519 * s, 127, 36, 215, 12, move)
    for (const [x, z] of [
      [-1851, 539],
      [-1550, 478],
      [-1102, 495],
    ])
      clip(x, s * z, move)
  }
}

// Reuse the same moulding and fastener locations in the service animation.
export function addRadiatorShield(add) {
  engineShields(add, false, true)
}

function undertrays(add, guard) {
  engineShields(add, guard)
  const { plate, box, bolt } = shapes(add, 'floor', [0, -1669, 0])
  for (const s of sides) {
    const rail = [
      [-932, 198],
      [-794, 128],
      [149, 123],
      [241, 262],
      [206, 590],
      [162, 704],
      [-805, 702],
      [-931, 594],
    ]
    const move = [0, 0, s * 87]
    plate(
      'Floor aerodynamic shield',
      coated,
      rail.map(([x, z]) => [x, z * s]),
      230,
      22,
      move,
    )
    box('Sill reinforcement', iron, [-87, 311, s * 721], [1547, 88, 53], 11, [0, 287, 77 * s])
    for (let i = 0; i < 4; i++) {
      box('Undertray channel', iron, [-337, 218, s * (217 + 119 * i)], [856, 12, 25], 6, move)
    }
    for (const [x, z] of [
      [-788, 183],
      [-718, 638],
      [-267, 661],
      [105, 570],
      [94, 179],
    ])
      bolt(x, 218, s * z, [0, -62, s * 87], 8)
  }
}

export function addUnderpinnings(add, guard = false) {
  for (const x of [-1345, 1345]) {
    cradle(add, x)
    for (const s of sides) {
      axle(add, x, s)
      controlArms(add, x, s)
      if (x > 0) rearSpring(add, s)
    }
  }
  steering(add)
  exhaust(add)
  tank(add)
  undertrays(add, guard)
}
