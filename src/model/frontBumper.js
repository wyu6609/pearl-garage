import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Locations in the service stack, in millimetres. Positive X points aft.
// Both sides of the grille, the cover and the spoiler must stay together.
const fascia = {
  frontBumperHeader: ['Upper bumper cover', -948, 877],
  frontBumperGarnish: ['Upper grille garnish', -1190, 824],
  frontBumperCover: ['Front bumper cover', -1060, 635],
  frontBumperGrille: ['SE radiator grille', -1390, 692],
  frontBumperEmblem: ['Toyota grille emblem', -1710, 794],
  frontBumperHeritage: ['Heritage grille badge', -1590, 726],
  frontBumperValance: ['Lower bumper cover', -1140, 442],
  frontBumperChin: ['Lower spoiler and satin trim', -1460, 220],
  frontBumperLowerGrille: ['Lower grille insert', -1480, 369],
  frontBumperSideInsert: ['Bumper side grille', -1380, 534, 182],
  nose: ['Front plate and mounting bracket', -1750, 500],
}

export function frontBumperMotion(assembly, s) {
  if (!Object.hasOwn(fascia, assembly)) return null
  const [label, x, y, out] = fascia[assembly]
  return {
    section: 'frontBumper',
    name: out ? (s > 0 ? 'Left' : 'Right') + ' · ' + label : label,
    offset: [x / 1000, y / 1000, out ? (out * s) / 1000 : 0],
  }
}

const eCoat = 0x434d57
const zinc = 0xbcc4cb
const alloy = 0x8e9da9
const polymer = 0x31353d
const foam = 0x53555a
const section = 'frontBumper'
const halfPi = Math.PI / 2

// Sweep a closed cross-section, optionally with cavities, from left to
// right. Shape the bend along the rail instead of bending a six-face box.
function sweep(outline, width, holes = [], steps = 1) {
  const vertices = (loop) => loop.map(([x, y]) => new T.Vector2(x, y))
  const profile = new T.Shape(vertices(outline))
  for (const hole of holes) profile.holes.push(new T.Path(vertices(hole)))
  return new T.ExtrudeGeometry(profile, { depth: width, bevelEnabled: false, steps }).translate(
    0,
    0,
    -width / 2,
  )
}

const bend = (z) => 79 * (z / 700) ** 2

function curved(geometry) {
  const p = geometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    p.setX(i, p.getX(i) + bend(p.getZ(i)))
  }
  geometry.computeVertexNormals()
  return geometry
}

// The ordinary car already carries its complete exterior. Build these
// concealed parts only once, when the inspection batches are requested.
export function addFrontBumperParts(add) {
  function part(label, color, geometry, travel) {
    const plastic = color === polymer || color === foam
    add(
      section,
      label,
      geometry.scale(0.001, 0.001, 0.001),
      color,
      travel.map((n) => n / 1000),
      plastic ? 0.05 : 0.47,
      plastic ? 0.69 : 0.38,
    )
  }

  function block(label, color, position, dims, travel, radius = 0) {
    const g = radius ? new RoundedBoxGeometry(...dims, 1, radius) : new T.BoxGeometry(...dims)
    part(label, color, g.translate(...position), travel)
  }

  // X-axis bolts at rail ends and Y-axis push retainers at the cover lips.
  function pin(name, color, center, radius, length, travel, n = 12, vertical = false) {
    const g = new T.CylinderGeometry(radius, radius, length, n)
    if (!vertical) g.rotateZ(halfPi)
    part(name, color, g.translate(...center), travel)
  }

  const beam = [-488, 921, 0]
  const reinforcement = 'Front bumper reinforcement'
  // Two open box cells with a center web and a recessed waist. Leave
  // the ends open so both chambers are visible from the service angle.
  const extrusion = sweep(
    [
      [-36, -68],
      [36, -68],
      [40, -64],
      [40, 64],
      [36, 68],
      [-36, 68],
      [-40, 64],
      [-40, 21],
      [-34, 15],
      [-34, -15],
      [-40, -21],
      [-40, -64],
    ],
    1410,
    [-1, 1].map((s) =>
      [
        [-30, 2],
        [36, 2],
        [36, 64],
        [-36, 64],
        [-36, 23],
        [-30, 17],
      ].map(([x, y]) => [x, y * s]),
    ),
    28,
  )
  part(reinforcement, alloy, curved(extrusion.translate(-2090, 560, 0)), beam)
  for (const y of [516, 604]) {
    const bead = new T.BoxGeometry(3, 8, 1340, 1, 1, 28).translate(-2131, y, 0)
    part(reinforcement, zinc, curved(bead), beam)
  }
  // Expanded foam follows the reinforcement. The bridge connects the
  // castellated pads as one molded insert, even at full separation.
  const absorber = 'Front energy absorber'
  const pads = [-752, 802, 0]
  const bridge = sweep(
    [
      [-2168, 493],
      [-2147, 493],
      [-2134, 503],
      [-2134, 624],
      [-2144, 632],
      [-2168, 632],
    ],
    1230,
    [],
    24,
  )
  part(absorber, foam, curved(bridge), pads)
  for (let j = -5; j <= 5; j++) {
    const z = 110 * j
    const h = Math.abs(j) > 3 ? 608 : 650
    const foot = [
      [-2167, 498],
      [-2202, 498],
      [-2216, 512],
      [-2216, 570],
      [-2207, 579],
      [-2207, h - 10],
      [-2197, h],
      [-2167, h],
    ]
    part(absorber, foam, curved(sweep(foot, j ? 91 : 101, [], 3).translate(0, 0, z)), pads)
  }

  for (const s of [-1, 1]) {
    const side = s > 0 ? 'Left · ' : 'Right · '
    const z = 465 * s
    const blockTravel = [-236, 988, 55 * s]
    const crash = side + 'Crush box and mounting flange'
    // A drilled octagonal end plate seats against the corresponding
    // longitudinal rail at X = -1874, Y = 560, Z = ±465 mm.
    const plate = new T.Shape(
      [
        [-58, -84],
        [58, -84],
        [71, -71],
        [71, 71],
        [58, 84],
        [-58, 84],
        [-71, 71],
        [-71, -71],
      ].map(([u, v]) => new T.Vector2(u, v)),
    )
    for (const dy of [-63, 63]) {
      for (const dz of [-50, 50]) {
        const hole = new T.Path()
        hole.absarc(-dz, dy, 7, 0, 2 * Math.PI, true)
        plate.holes.push(hole)
        const bolt = side + 'Rail flange bolt'
        const move = [-289, 988 + dy * 0.72, 55 * s + dz * 0.72]
        pin(bolt, zinc, [-1867, 560 + dy, z + dz], 5.8, 42, move)
        pin(bolt, zinc, [-1894, 560 + dy, z + dz], 10.5, 12, move, 6)
        pin(bolt, alloy, [-1887, 560 + dy, z + dz], 14, 3, move)
      }
    }
    const g = new T.ExtrudeGeometry(plate, { depth: 12, bevelEnabled: false, curveSegments: 5 })
    part(crash, eCoat, g.rotateY(halfPi).translate(-1886, 560, z), blockTravel)
    // Folded walls carry concertina ribs. The beam saddle follows the bow.
    const contact = -2050 + bend(z)
    const length = -1886 - contact
    const shell = sweep(
      [
        [-42, -42],
        [-32, -51],
        [32, -51],
        [42, -42],
        [42, 42],
        [32, 51],
        [-32, 51],
        [-42, 42],
      ],
      length - 7,
    )
    part(
      crash,
      eCoat,
      shell.rotateY(halfPi).translate(-1886 - (length - 7) / 2, 560, z),
      blockTravel,
    )
    for (const k of [0.28, 0.52, 0.76]) {
      block(crash, alloy, [contact + k * length, 560, z], [10, 105, 88], blockTravel, 4)
    }
    const saddle = new T.BoxGeometry(8, 124, 120, 1, 1, 5).translate(-2046, 560, z)
    part(crash, alloy, curved(saddle), blockTravel)
    for (const dy of [-39, 39]) {
      const move = [-607, 921 + dy * 0.65, 0]
      const label = side + 'Reinforcement bolt'
      const face = -2130 + bend(z)
      pin(label, zinc, [face + 45, 560 + dy, z], 6, 100, move)
      pin(label, zinc, [face - 8, 560 + dy, z], 11, 12, move, 6)
      pin(label, eCoat, [face - 2, 560 + dy, z], 14, 4, move)
    }
    // The side mounting track has a molded lower flange and snap teeth.
    const retainer = side + 'Bumper side retainer'
    const track = [-713, 646, s * 223]
    block(retainer, polymer, [-1844, 820, s * 855], [211, 40, 12], track, 4)
    block(retainer, polymer, [-1844, 802, s * 842], [211, 6, 29], track)
    for (const x of [-1928, -1886, -1844, -1802, -1760]) {
      block(retainer, eCoat, [x, 831, 861 * s], [23, 10, 9], track, 2)
    }
    // Duct wall and return behind the radiator grille.
    const duct = side + 'Radiator air guide'
    const guide = [-638, 770, 116 * s]
    const panel = sweep(
      [
        [-2111, 662],
        [-1983, 688],
        [-1983, 897],
        [-2128, 905],
        [-2148, 870],
      ],
      6,
    )
    part(duct, polymer, panel.translate(0, 0, 427 * s), guide)
    block(duct, polymer, [-2058, 894, 404 * s], [142, 6, 45], guide)
    for (const x of [-2055, -2011]) {
      pin(side + 'Air guide clip', polymer, [x, 897, 401 * s], 9, 5, [-638, 846, 116 * s], 12, true)
    }
    const stay = side + 'Lower bumper stay'
    const drop = [-796, 439, s * 85]
    block(stay, alloy, [-2048, 333, s * 560], [160, 6, 50], drop)
    block(stay, alloy, [-1971, 386, s * 560], [6, 109, 50], drop)
    block(stay, alloy, [-2125, 301, s * 560], [6, 68, 50], drop)
    pin(side + 'Stay bolt', zinc, [-2070, 319, 560 * s], 9, 10, [-796, 360, s * 85], 6, true)
  }
  // Six fasteners pass through the turned-under edge of the chin.
  // Thread and flanged head stay together while the U-nuts remain on the lip.
  for (const z of [-529, -371, -175, 175, 371, 529]) {
    const x = -2164 + bend(z)
    const lip = [-1460, 220, 0]
    const screw = [-1460, 142, 0]
    block('Lower spoiler clip nut', eCoat, [x, 267, z], [19, 9, 22], lip, 2)
    pin('Lower spoiler screw', alloy, [x, 263, z], 3, 20, screw, 8, true)
    pin('Lower spoiler screw', zinc, [x, 253, z], 9, 2, screw, 12, true)
    pin('Lower spoiler screw', alloy, [x, 250, z], 6, 5, screw, 6, true)
  }
  // Header flange and push-pin line along the shallow hood return.
  const support = 'Upper bumper retainer'
  const upper = [-690, 942, 0]
  part(
    support,
    polymer,
    curved(new T.BoxGeometry(54, 8, 938, 1, 1, 20).translate(-2128, 968, 0)),
    upper,
  )
  const weatherstrip = sweep(
    [
      [-2154, 980],
      [-2148, 982],
      [-2145, 996],
      [-2153, 1001],
      [-2159, 997],
      [-2159, 985],
    ],
    882,
    [],
    20,
  )
  part('Upper bumper seal', polymer, curved(weatherstrip), [-866, 990, 0])
  for (const z of [-418, -260, -132, 132, 260, 418]) {
    const x = -2128 + bend(z)
    block(support, eCoat, [x + 16, 958, z], [19, 20, 31], upper)
    pin('Upper cover push pin', polymer, [x, 974, z], 10, 4, [-690, 1032, 0], 12, true)
    pin('Upper cover push pin', polymer, [x, 965, z], 4, 14, [-690, 1032, 0], 8, true)
  }
}
