import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// A single wraparound cover, two painted returns, the under-garnish and
// reflectors use Pearl's exterior surfaces. Separate at the molded seams.
const trim = {
  rearBumperCover: ['Rear bumper cover', 0.985, 0.62],
  rearBumperCorner: ['Bumper corner cover', 0.86, 0.82, 0.32],
  rearBumperValance: ['Lower bumper garnish', 1.36, 0.39],
  rearBumperReflector: ['Reflex reflector', 1.365, 0.687, 0.04],
  rearBumperSeal: ['Loading sill seal', 0.92, 0.787],
}
const side = (s) => (s > 0 ? 'Left · ' : 'Right · ')

export function rearBumperMotion(assembly, s) {
  if (!Object.hasOwn(trim, assembly)) return null
  const [name, x, y, out] = trim[assembly]
  return {
    section: 'rearBumper',
    name: out ? side(s) + name : name,
    offset: [x, y, out ? s * out : 0],
  }
}

const zinc = 0xaeb6bd
const steel = 0x667481
const nylon = 0x2c333d
const plastic = 0x414a54
const halfPi = Math.PI / 2
const beamMove = [0.29, 0.68, 0]
const bow = (z) => 74 * (z / 704) ** 2

// Fabricate the two-cell reinforcement from a closed extrusion. Rotate
// the end sections along the sweep so the hollow ends retain their depth.
function reinforcement() {
  const section = (x, y) => new T.Vector2(x, y)
  const outline = (path) => path.map(([x, y]) => section(x, y))
  const profile = new T.Shape(
    outline([
      [-24, -53],
      [20, -53],
      [25, -48],
      [25, -12],
      [21, -7],
      [21, 7],
      [25, 12],
      [25, 48],
      [20, 53],
      [-24, 53],
      [-26, 51],
      [-26, -51],
    ]),
  )
  for (const s of [-1, 1]) {
    profile.holes.push(
      new T.Path(
        outline([
          [-23, 2 * s],
          [18, 2 * s],
          [18, 8 * s],
          [22, 13 * s],
          [22, 46 * s],
          [18, 50 * s],
          [-23, 50 * s],
        ]),
      ),
    )
  }
  const g = new T.ExtrudeGeometry(profile, { depth: 1408, bevelEnabled: false, steps: 28 })
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i) - 704
    const angle = Math.atan((148 * z) / 704 ** 2)
    const x = p.getX(i)
    p.setXYZ(i, 2191 - bow(z) + x * Math.cos(angle), 504 + p.getY(i), z + x * Math.sin(angle))
  }
  g.computeVertexNormals()
  return g
}

// Design stations in mm. A flanged plate at each rail end carries the
// reinforcement. External trim and small fixings have their own travel.
export function addRearBumperParts(add) {
  function emit(name, g, color, move) {
    const metal = color === zinc || color === steel
    add(
      'rearBumper',
      name,
      g.scale(0.001, 0.001, 0.001),
      color,
      move,
      metal ? 0.52 : 0.06,
      metal ? 0.35 : 0.51,
    )
  }
  function plate(name, points, holes, depth, origin, move) {
    const face = new T.Shape(points.map(([z, y]) => new T.Vector2(-z, y)))
    for (const [z, y, r] of holes) {
      const cutout = new T.Path()
      cutout.absarc(-z, y, r, 0, Math.PI * 2)
      face.holes.push(cutout)
    }
    const g = new T.ExtrudeGeometry(face, {
      depth: depth - 1.2,
      bevelSize: 0.7,
      bevelThickness: 0.6,
      bevelSegments: 1,
      curveSegments: 5,
    })
    emit(
      name,
      g
        .translate(0, 0, 0.6)
        .rotateY(halfPi)
        .translate(...origin),
      steel,
      move,
    )
  }
  const pad = (name, pos, dims, color, move, yaw = 0) => {
    const g = new RoundedBoxGeometry(...dims, 1, 1.6)
    emit(name, g.rotateY(yaw).translate(...pos), color, move)
  }
  function pin(name, pos, axis, move, metal = false) {
    const stem = metal ? 5 : 3.6
    const x = axis === 'X'
    for (const [r, h, d, n] of [
      [stem, 19, -9, 10],
      [stem + 5.5, 2, 1, 16],
      [stem + 2.8, metal ? 7 : 3, 3.5, metal ? 6 : 12],
    ]) {
      const g = new T.CylinderGeometry(r, r, h, n)
      if (x) g.rotateZ(-halfPi)
      g.translate(pos[0] + (x ? d : 0), pos[1] - (x ? 0 : d), pos[2])
      emit(name, g, metal ? zinc : nylon, move)
    }
  }
  emit('Rear impact reinforcement', reinforcement(), steel, beamMove)
  for (const s of [-1, 1]) {
    const label = side(s)
    const z = 488 * s
    const mount = [0.09, 0.625, 0]
    const bolts = [
      [-45, 49],
      [45, 49],
      [-45, -49],
      [45, -49],
    ]
    plate(
      label + 'Impact beam stay flange',
      [
        [-63, -54],
        [-52, -66],
        [51, -66],
        [63, -54],
        [63, 56],
        [49, 66],
        [-63, 66],
      ],
      [...bolts.map(([dz, dy]) => [dz, dy, 6]), [0, 0, 17]],
      4,
      [2095, 485, z],
      mount,
    )
    for (const [dz, dy] of bolts) {
      pin(
        label + 'Reinforcement mounting bolt',
        [2099, 485 + dy, z + dz],
        'X',
        [0.174, 0.625, 0],
        true,
      )
    }
    const bracket = label + 'Reinforcement stay'
    const stay = [0.145, 0.705, 0]
    // Cut the four sides of the stay to the changing tangent of the beam.
    for (const sign of [-1, 1]) {
      for (const [y, dz, h, w] of [
        [494, sign * 23, 77, 4],
        [494 + sign * 37, 0, 4, 43],
      ]) {
        const g = new RoundedBoxGeometry(1, h, w, 1, 0.4).translate(0.5, y, z + dz)
        const p = g.attributes.position
        for (let i = 0; i < p.count; i++) {
          const length = 2165 - bow(p.getZ(i)) - 2099
          p.setX(i, 2099 + p.getX(i) * length)
        }
        g.computeVertexNormals()
        emit(bracket, g, steel, stay)
      }
    }
    // Ribbed corner retainer and the split retainer under the outer lamp.
    const tabs = [0.59, 0.86, 0.19 * s]
    const carrier = label + 'Quarter panel retainer'
    pad(carrier, [1980, 795, 827 * s], [282, 35, 12], plastic, tabs, 0.28 * s)
    for (let i = -4; i <= 4; i++) {
      pad(carrier, [1980 + i * 32, 808, (834 - 9.2 * i) * s], [13, 27, 20], nylon, tabs, 0.28 * s)
    }
    const upper = label + 'Upper bumper retainer'
    pad(upper, [2119, 700, 689 * s], [56, 32, 120], plastic, [0.61, 0.75, 0.05 * s], -0.34 * s)
    for (const k of [-1, 0, 1]) {
      pad(upper, [2140 - k * 12, 702, (697 + k * 33) * s], [22, 38, 5], nylon, [
        0.61,
        0.75,
        0.05 * s,
      ])
    }
    pin(label + 'Reflector nut', [2245, 616, 538 * s], 'X', [0.776, 0.628, 0], true)
    for (let i = 0; i < 3; i++) {
      const u = 392 + i * 110
      const foot = label + 'Lower bumper support'
      pad(foot, [2153, 338, u * s], [88, 7, 33], plastic, [0.695, 0.425, 0])
      pad(foot, [2114, 364, u * s], [7, 52, 33], plastic, [0.695, 0.425, 0])
      pin(label + 'Lower cover push clip', [2182, 332, u * s], 'Y', [0.985, 0.43, 0])
    }
    for (const x of [1875, 1980, 2085])
      pin(label + 'Corner cover clip', [x, 804, (827 - (x - 1980) * 0.28) * s], 'Y', [
        0.72,
        0.69,
        s * 0.24,
      ])
  }
  for (const z of [-565, -365, -140, 140, 365, 565]) {
    const tag = 'Lower garnish locking tab'
    pad(tag, [2266 - bow(z) / 3, 579, z], [27, 14, 26], nylon, [1.36, 0.39, 0])
    pin('Garnish clip', [2255 - bow(z) / 3, 573, z], 'Y', [1.21, 0.41, 0])
  }
}
