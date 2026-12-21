import * as T from 'three'
import { at, samples } from './parts.js'
import { shape } from './surface.js'
import { panels } from '../inspection.js'

// Shared datum for the exterior skin, service panels and rear glass.
export const rear = (y, z) =>
  at(y, [
    [0.25, 2.145],
    [0.39, 2.25],
    [0.5, 2.262],
    [0.58, 2.23],
    [0.67, 2.214],
    [1.12, 2.235],
    [1.29, 2.225],
    [1.57, 1.8666],
  ]) -
  0.036 * (Math.abs(z) / 0.87) ** 2 -
  0.037 * (Math.abs(z) / 0.87) ** 12

// Disassemble along the local mounting direction. The glass, frit and
// defogger traces must travel together. The handle and badge lift off after
// the applique, and the roof cap's high-mounted stop lamp pulls rearward.
const skin = [1.2, 1.55, 0]
const frame = [0.96, 1.55, 0]
const glass = [1.39, 1.81, 0]
const motor = [0.81, 1.64, 0]
const trim = [0.68, 1.46, 0]
const seal = [0.43, 1.58, 0]
const items = {
  gateGlass: ['Liftgate glass and defogger', glass],
  gateGlassSeal: ['Lower glass moulding', [1.34, 1.67, 0]],
  gateWiper: ['Rear wiper arm and blade', [1.69, 1.85, 0]],
  gateRoofCap: ['Liftgate roof cap', [1.27, 2.06, 0]],
  gateSpoiler: ['Roof spoiler', [1.38, 2.35, 0]],
  gateStopLamp: ['High-mounted stop lamp', [1.62, 2.07, 0]],
  gateBrow: ['Liftgate outside garnish', [1.6, 1.55, 0]],
  gateEmblem: ['Rear emblem', [1.86, 1.55, 0]],
  gateCamera: ['Backup camera', [1.74, 1.52, 0]],
  gateBadge: ['Liftgate lettering', [1.47, 1.52, 0]],
  gatePlate: ['License plate and frame', [1.62, 1.4, 0]],
  gateLiner: ['Liftgate trim panel', trim],
}

export function liftgateMotion(assembly, s, center, source) {
  let [name, offset] = items[assembly] ?? ['Liftgate outer skin', skin]
  if (assembly === 'gateLiner') {
    const { x, y, z } = center
    const w = Math.abs(z)
    if (source?.material?.name === 'pearl-paint') {
      name = 'Liftgate hem flange'
      offset = skin
    } else if (y < 0.722 && w < 0.05) {
      name = 'Liftgate lock'
      offset = [1.02, 1.32, 0]
    } else if (y < 0.76 && Math.abs(w - 0.48) < 0.035) {
      name = 'Rubber cushion'
      offset = [0.86, 1.34, 0.05 * s]
    } else if (y > 1.53 && w < 0.5 && w > 0.41) {
      name = 'Hinge cover'
      offset = [0.65, 1.73, 0.08 * s]
    } else if (y > 1.45 && w > 0.57 && x < 1.96) {
      name = 'Lift support ball stud'
      offset = [0.83, 1.55, 0.27 * s]
    } else if (y > 0.9 && y < 1 && w > 0.37 && w < 0.5) {
      name = 'Lamp access cover'
      offset = [0.52, 1.42, 0.05 * s]
    } else if (y > 0.74 && y < 0.81 && w > 0.24 && w < 0.39) {
      name = s < 0 ? 'Pull handle' : 'Power liftgate switch'
      offset = [0.55, 1.33, 0]
    }
  }
  return { section: 'liftgate', name, offset }
}

const paint = 0xd4d9dd
const alloy = 0x939ca7
const steel = 0x57606c
const rubber = 0x191c23
const black = 0x30343c
const copper = 0x92664c
const v = (p) => new T.Vector3(...p)
const pt = (z, y, d = 0) => shape(rear(y, z) + d, y, z)

// Form the steel pressings in the Z/Y plane. ShapeGeometry would span
// through the service openings if the cutouts were drawn as dark decals.
function pressing(outline, holes, d) {
  const points = (contour) => contour.map(([z, y]) => new T.Vector2(z, y))
  const sheet = new T.Shape(points(outline))
  for (const h of holes) sheet.holes.push(new T.Path(points(h)))
  const g = new T.ExtrudeGeometry(sheet, {
    depth: 0.003,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.0015,
    bevelThickness: 0.001,
  })
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, ...pt(pos.getX(i), pos.getY(i), d - pos.getZ(i)))
  }
  g.computeVertexNormals()
  return g
}

function roundSlot(z, y, width, height, r) {
  const points = []
  for (let i = 0; i < 4; i++) {
    const x0 = z + (i === 0 || i === 3 ? 1 : -1) * (width / 2 - r)
    const y0 = y + (i < 2 ? 1 : -1) * (height / 2 - r)
    for (let j = 0; j <= 3; j++) {
      const a = ((i + j / 3) * Math.PI) / 2
      points.push([x0 + Math.cos(a) * r, y0 + Math.sin(a) * r])
    }
  }
  return points
}

export function addLiftgateParts(add) {
  const part = (name, g, color, offset) => {
    const soft = color === rubber || color === black
    add('liftgate', name, g, color, offset, soft ? 0.08 : 0.45, soft ? 0.55 : 0.4, color === paint)
  }
  const block = (name, color, at, size, offset) =>
    part(name, new T.BoxGeometry(...size).translate(...at), color, offset)
  function rod(name, color, a, b, radius, offset, sides = 10) {
    const dir = v(b).sub(v(a))
    const g = new T.CylinderGeometry(radius, radius, dir.length(), sides)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()))
    part(name, g.translate(...v(a).lerp(v(b), 0.5)), color, offset)
  }
  function tube(name, color, points, radius, offset, closed = false) {
    const path = new T.CatmullRomCurve3(points.map(v), closed)
    const g = new T.TubeGeometry(path, points.length * 3, radius, 6, closed)
    part(name, g, color, offset)
  }
  const mirror = (rows) =>
    rows
      .slice()
      .reverse()
      .map(([z, y]) => [-z, y])
  const sides = [-1, 1]
  const lower = [
    [0.615, 0.717],
    [0.638, 0.732],
    [0.661, 0.828],
    [0.665, 1.175],
    [0.669, 1.268],
    [0.685, 1.29],
  ]
  const upper = [
    [0.685, 1.29],
    [0.743, 1.294],
    [0.686, 1.527],
    [0.656, 1.556],
    [0.594, 1.57],
  ]
  const slots = [
    roundSlot(0, 0.935, 0.378, 0.175, 0.027),
    ...sides.flatMap((s) => [
      roundSlot(s * 0.434, 0.964, 0.244, 0.212, 0.04),
      roundSlot(s * 0.542, 1.208, 0.126, 0.093, 0.036),
      roundSlot(s * 0.236, 1.166, 0.228, 0.061, 0.024),
      roundSlot(s * 0.34, 0.783, 0.183, 0.047, 0.018),
    ]),
  ]
  part('Stamped inner panel', pressing([...lower, ...mirror(lower)], slots, -0.039), paint, frame)
  for (const h of slots) {
    tube(
      'Pressed aperture flange',
      alloy,
      h.map(([z, y]) => pt(z, y, -0.042)),
      0.004,
      frame,
      true,
    )
  }

  // The two skins share the raked window aperture. Use a separate pressing
  // above the beltline so no triangle spans across the knee in the profile.
  const opening = [
    [0.601, 1.319],
    [0.648, 1.328],
    [0.667, 1.354],
    [0.617, 1.505],
    [0.58, 1.524],
  ]
  const surround = [...upper, ...mirror(upper)]
  const window = [...opening, ...mirror(opening)]
  part('Window reinforcement', pressing(surround, [window], -0.028), paint, frame)
  tube(
    'Glass bonding bead',
    rubber,
    window.map(([z, y]) => pt(z, y, -0.008)),
    0.006,
    [1.18, 1.71, 0],
    true,
  )
  for (let n = 0; n < 8; n++) {
    const y = 1.349 + 0.023 * n
    const w = 0.652 - 0.0055 * n
    const points = samples(12, (u) => pt(w * (2 * u - 1), y, 0.0027))
    tube('Defogger element', copper, points, 0.00065, glass)
  }
  const bulb = [
    [0.493, 0.74],
    [0.568, 0.75],
    [0.595, 0.805],
    [0.612, 1.104],
    [0.617, 1.274],
    [0.608, 1.353],
    [0.575, 1.485],
    [0.537, 1.522],
    [0.42, 1.531],
  ]
  const path = [...bulb, ...mirror(bulb)]
  tube(
    'Liftgate opening weatherstrip',
    rubber,
    path.map(([z, y]) => pt(z, y, -0.062)),
    0.011,
    seal,
    true,
  )
  tube(
    'Weatherstrip retaining lip',
    black,
    path.map(([z, y]) => pt(z, y, -0.074)),
    0.005,
    seal,
    true,
  )

  // The recesses behind the backup lamps carry circular wiring holes.
  // The upper garnish and plate lift off this flange during inspection.
  const panel = [
    [0.681, 1.118],
    [0.679, 1.222],
    [0.682, 1.287],
  ]
  const holes = sides.flatMap((s) => [
    roundSlot(s * 0.542, 1.206, 0.092, 0.073, 0.034),
    roundSlot(s * 0.242, 1.183, 0.143, 0.051, 0.02),
  ])
  part('Garnish mounting flange', pressing([...panel, ...mirror(panel)], holes, -0.004), paint, skin)
  const pivot = pt(-0.046, 1.322, -0.035)
  rod('Wiper gearbox', steel, pivot, pt(-0.046, 1.322, -0.009), 0.039, motor)
  rod(
    'Wiper drive spindle',
    alloy,
    pt(-0.046, 1.322, -0.009),
    pt(-0.046, 1.322, 0.028),
    0.008,
    [1.39, 1.82, 0],
  )
  rod('Wiper motor', black, pivot, pt(-0.168, 1.318, -0.034), 0.024, motor)
  block('Wiper electrical connector', rubber, pt(-0.167, 1.318, -0.035), [0.032, 0.041, 0.034], motor)
  rod(
    'Tailgate camera harness grommet',
    rubber,
    pt(0.077, 1.095, -0.017),
    pt(0.077, 1.095, 0.012),
    0.011,
    [1.44, 1.52, 0],
  )
  tube(
    'Latch wiring',
    rubber,
    [
      pt(0.029, 0.739, -0.047),
      pt(0.227, 0.805, -0.053),
      pt(0.244, 1.052, -0.053),
      pt(0.31, 1.119, -0.051),
      pt(0.246, 1.228, -0.046),
    ],
    0.005,
    [0.84, 1.49, 0],
  )
  block('Latch reinforcement', steel, pt(0, 0.736, -0.031), [0.032, 0.049, 0.131], frame)

  for (const s of sides) {
    // Use the same transverse hinge and support endpoints as the live
    // cargo rig. The head of each shoulder bolt follows its own axis.
    const z = s * 0.453
    const hinge = [0.91, 1.77, 0.08 * s]
    const hingePin = [0.91, 1.77, 0.177 * s]
    const leaf = [1.067, 1.79, 0.08 * s]
    const [hx, hy] = panels.hatch.pivot
    block('Roof hinge leaf', alloy, [hx - 0.041, hy - 0.006, z], [0.078, 0.009, 0.075], hinge)
    block('Liftgate hinge leaf', paint, [hx + 0.044, hy - 0.01, z], [0.092, 0.009, 0.067], leaf)
    rod('Hinge knuckle', steel, [hx, hy, z - 0.039], [hx, hy, z + 0.039], 0.013, hinge)
    rod('Hinge pin', alloy, [hx, hy, z - 0.047], [hx, hy, z + 0.047], 0.006, hingePin)
    for (const x of [hx - 0.059, hx + 0.072])
      for (const side of sides) {
        const w = z + 0.021 * side
        const shift = [x < hx ? hinge[0] : leaf[0], 1.84, hinge[2]]
        rod('Hinge bolt', steel, [x, hy - 0.023, w], [x, hy, w], 0.004, shift)
        rod('Hinge bolt head', alloy, [x, hy - 0.002, w], [x, hy + 0.004, w], 0.008, shift, 6)
      }
    const support = [0.83, 1.55, 0.27 * s]
    const anchor = v(shape(2.166, 1.124, 0.564 * s))
    const end = v(shape(1.912, 1.486, 0.613 * s))
    const direction = end.clone().sub(anchor).normalize()
    const along = (d) => anchor.clone().addScaledVector(direction, d).toArray()
    part('Support socket', new T.SphereGeometry(0.021, 10, 6).translate(...anchor), black, support)
    rod('Liftgate support barrel', black, along(0), along(0.322), 0.014, support)
    rod('Support sleeve', rubber, along(0.3), along(0.326), 0.016, support)
    rod('Support piston rod', alloy, along(0.318), end.toArray(), 0.006, support)
    part('Upper ball socket', new T.SphereGeometry(0.014, 10, 6).translate(...end), steel, support)
    // Pressed ribs wrap around the central license pocket and stop short
    // of the drain plugs and the light service hatches.
    for (const [a, b] of [
      [0.053, 0.319],
      [0.349, 0.593],
    ]) {
      tube(
        'Inner panel reinforcement rib',
        paint,
        samples(8, (t) => pt(s * (a + (b - a) * t), 1.096, -0.047)),
        0.009,
        frame,
      )
    }
    tube(
      'Vertical panel stiffener',
      paint,
      [
        pt(s * 0.202, 0.763, -0.046),
        pt(s * 0.236, 0.834, -0.047),
        pt(s * 0.249, 1.031, -0.047),
        pt(s * 0.273, 1.09, -0.047),
      ],
      0.009,
      frame,
    )
    tube(
      'Defogger bus bar',
      copper,
      samples(10, (u) => pt(s * (0.652 - 0.0385 * u), 1.349 + 0.161 * u, 0.0026)),
      0.0017,
      glass,
    )
    tube(
      'Liftgate harness',
      rubber,
      [
        pt(0.03 * s, 1.248, -0.059),
        pt(0.267 * s, 1.244, -0.049),
        pt(0.484 * s, 1.25, -0.047),
        pt(0.61 * s, 1.272, -0.053),
        pt(0.683 * s, 1.322, -0.053),
        pt(0.66 * s, 1.425, -0.041),
        pt(0.61 * s, 1.528, -0.039),
        pt(0.34 * s, 1.549, -0.044),
      ],
      0.005,
      [0.81, 1.56, 0],
    )
    tube(
      'Roof harness boot',
      black,
      [
        [1.803, 1.541, s * 0.34],
        [1.842, 1.56, s * 0.34],
        [1.884, 1.531, s * 0.34],
      ],
      0.012,
      [0.76, 1.69, 0],
    )

    for (const w of [0.139, 0.455]) {
      const shift = [1.13, 1.34, 0]
      rod('Drain hole plug', rubber, pt(s * w, 0.712, -0.014), pt(s * w, 0.744, -0.014), 0.008, shift)
      rod('Drain plug cap', black, pt(s * w, 0.711, -0.014), pt(s * w, 0.716, -0.014), 0.015, shift)
    }
    const latch = s * 0.041
    rod('Latch bolt', alloy, pt(latch, 0.701, -0.017), pt(latch, 0.738, -0.017), 0.004, [1.05, 1.23, 0])
    rod(
      'Latch bolt head',
      steel,
      pt(latch, 0.701, -0.017),
      pt(latch, 0.708, -0.017),
      0.009,
      [1.05, 1.23, 0],
      6,
    )
    for (const [w, h] of [
      [0.129, 1.133],
      [0.337, 1.152],
      [0.447, 1.123],
    ]) {
      rod('Garnish retainer', black, pt(s * w, h, 0.013), pt(s * w, h, 0.052), 0.004, [1.42, 1.56, 0])
      rod(
        'Garnish retaining washer',
        alloy,
        pt(s * w, h, 0.013),
        pt(s * w, h, 0.019),
        0.011,
        [1.42, 1.56, 0],
      )
    }
    for (const [w, h] of [
      [0.177, 0.824],
      [0.556, 0.798],
      [0.559, 1.09],
      [0.372, 1.228],
      [0.107, 1.231],
    ]) {
      rod(
        'Trim panel push clip',
        black,
        pt(s * w, h, -0.076),
        pt(s * w, h, -0.036),
        0.005,
        [0.76, 1.49, 0],
      )
      rod('Push clip head', rubber, pt(s * w, h, -0.076), pt(s * w, h, -0.07), 0.011, [0.76, 1.49, 0])
    }
    for (const w of [0.137, 0.386, 0.569]) {
      const shift = [1.22, 1.93, 0]
      const p = pt(s * w, 1.56, -0.002)
      const up = (dy) => [p[0], p[1] + dy, p[2]]
      rod('Roof cap retaining stud', steel, up(-0.012), up(0.031), 0.004, shift)
      rod('Roof cap flange nut', alloy, up(-0.009), up(-0.003), 0.009, shift, 6)
    }
  }
}
