import * as T from 'three'

// Left and right doors use the same stations. Stacks are ordered from
// the interior card out through the stamping, guide rails, beam and skin.
// Offsets are metres from each part's installed position, before mirroring.
const layers = {
  doorCard: ['Interior trim panel', 0.23, -0.15],
  doorSpeaker: ['Door speaker', 0.41, -0.12],
  doorSpeakerBolt: ['Speaker fastener', 0.34, -0.12],
  wire: ['Door harness and grommet', 0.48, 0.045],
  actuator: ['Latch actuator and cable', 0.53, 0, 0.05],
  doorEdgeSeal: ['Door weatherstrip', 0.61, 0.04],
  inner: ['Stamped inner door panel', 0.78],
  regulator: ['Window regulator', 0.96, -0.07],
  motor: ['Window lift motor', 0.87, -0.09],
  doorPane: ['Sliding window glass', 1.025, 0.39],
  fixedPane: ['Fixed door glass', 1.025, 0.39],
  divisionBar: ['Window division bar', 1.19, 0.32],
  glassRun: ['Glass run channel', 0.79, 0.25],
  doorFrame: ['Upper door frame', 1.33, 0.085],
  beltMolding: ['Outer belt molding', 1.56, 0.14],
  visor: ['Auto Clover rain guard', 1.67, 0.24],
  beam: ['Side impact beam', 1.155, -0.095],
  doorLatch: ['Edge latch plate', 1.14, 0, 0.095],
  doorHingeBase: ['Body hinge bracket', 0.85, 0, -0.21],
  hinge: ['Door hinge leaf', 1.08, 0, -0.11],
  pin: ['Hinge pin', 1.08, 0.103, -0.11],
  bolt: ['Hinge bolt', 0.72, 0, -0.21],
  check: ['Check strap', 0.96, 0.04, -0.18],
  doorStriker: ['Lock striker', 0.82, 0, 0.17],
  doorGarnish: ['Lower door molding', 1.57, -0.21],
  clip: ['Garnish retainer', 1.46, -0.105],
  sideMolding: ['Body side molding', 1.58, -0.035],
  awd: ['AWD emblem', 1.65, -0.04],
  handle: ['Exterior handle', 1.73, 0.025],
  mirror: ['Door mirror', 1.8, 0.02],
}
const labels = {
  frontLeft: 'Driver door',
  frontRight: 'Front passenger door',
  rearLeft: 'Left rear door',
  rearRight: 'Right rear door',
}

export function sideDoorMotion(panel, assembly, s) {
  // Keep the frame side of each hinge and its striker on the actual jamb
  // when driving. Only the inspection view carries these with the door.
  if (typeof assembly === 'string' && (assembly.startsWith('doorHingeBase:') || assembly.startsWith('doorStriker:')))
    [assembly, panel] = assembly.split(':')
  if (!Object.hasOwn(labels, panel)) return null
  const rear = panel.startsWith('rear')
  const [name, out, up = 0, along = 0] = layers[assembly] ?? ['Outer door skin', 1.33]
  const fixed = assembly === 'fixedPane' ? (rear ? 0.135 : -0.135) : 0
  return {
    section: panel,
    name: labels[panel] + ' · ' + name,
    offset: [(rear ? 0.31 : -0.26) + along + fixed, 1.02 + up, s * out],
  }
}

const steel = 0x8995a4
const enamel = 0xdfe3e4
const edge = 0xbfc8cc
const nylon = 0x2d3238
const rubber = 0x16191f
const zinc = 0xc9d1d5

// Profiles of the inner stampings inside the folded hem. Rounded cutouts
// are true openings, leaving the regulator and side beam visible behind.
const front = [
  [-0.73, 0.331], [0.16, 0.331], [0.15, 0.45], [0.168, 1.02],
  [0.198, 1.15], [-0.4, 1.105], [-0.802, 1.128], [-0.811, 0.83], [-0.786, 0.57],
]
const back = [
  [0.217, 0.331], [0.746, 0.331], [0.792, 0.526], [0.898, 0.803],
  [0.955, 0.846], [1.178, 0.94], [1.161, 1.06], [1.086, 1.214],
  [0.25, 1.151], [0.22, 1.043], [0.212, 0.433],
]

function rounded(points, r) {
  const p = new T.Shape()
  const last = points.at(-1)
  p.moveTo((last[0] + points[0][0]) / 2, (last[1] + points[0][1]) / 2)
  points.forEach(([x, y], i) => {
    function towards([a, b]) {
      const f = Math.min(0.42, r / Math.hypot(a - x, b - y))
      return [x + f * (a - x), y + f * (b - y)]
    }
    p.lineTo(...towards(points.at(i - 1)))
    p.quadraticCurveTo(x, y, ...towards(points[(i + 1) % points.length]))
  })
  return p
}

function buildDoor(add, section, rear, s) {
  const motion = {}
  function emit(id, g, color) {
    const part = (motion[id] ??= sideDoorMotion(section, id, s))
    // Separate the painted pressing from its metal fasteners and hinge.
    const painted = color === enamel || (id === 'inner' && color === edge)
    const polymer = color === nylon || color === rubber || color === 0x356790
    if (s < 0) {
      g.scale(1, 1, -1)
      // Reflecting a mesh swaps winding. Restore front faces so both sides
      // receive the same light once merged into the common draw buffer.
      if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
      const indices = g.index.array
      for (let i = 0; i < indices.length; i += 3) {
        const first = indices[i]
        indices[i] = indices[i + 2]
        indices[i + 2] = first
      }
    }
    add(section, part.name, g, color, part.offset, polymer ? 0.08 : 0.43, polymer ? 0.56 : 0.34, painted)
  }
  function block(id, color, x, y, z, w, h, d, angle = 0) {
    emit(id, new T.BoxGeometry(w, h, d).rotateZ(angle).translate(x, y, z), color)
  }
  function disc(id, color, x, y, z, r, h, n = 12, axis = 'z') {
    const g = new T.CylinderGeometry(r, r, h, n)
    if (axis === 'z') g.rotateX(Math.PI / 2)
    if (axis === 'x') g.rotateZ(Math.PI / 2)
    emit(id, g.translate(x, y, z), color)
  }
  function pipe(id, color, pts, radius, closed = false) {
    const curve = new T.CatmullRomCurve3(pts.map((v) => new T.Vector3(...v)), closed)
    emit(id, new T.TubeGeometry(curve, pts.length * 3, radius, 6, closed), color)
  }
  function rim(path, color, z, radius, id = 'inner') {
    const pts = path.getPoints(3)
    // Keep the side of the forming bead tucked under the cut edge.
    const curve = new T.CurvePath()
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length]
      curve.add(new T.LineCurve3(new T.Vector3(a.x, a.y, z), new T.Vector3(b.x, b.y, z)))
    }
    emit(id, new T.TubeGeometry(curve, pts.length * 2, radius, 6, true), color)
  }
  const border = rear ? back : front
  const panel = rounded(border, 0.028)
  const speaker = rear ? 0.375 : -0.645
  function hole(x, y, r) {
    const cut = new T.Path()
    cut.absarc(x, y, r, 0, 2 * Math.PI)
    panel.holes.push(cut)
    return cut
  }
  rim(hole(speaker, 0.604, 0.079), edge, 0.802, 0.005)
  const apertures = rear ? [
    [[0.305, 0.98], [0.33, 1.086], [0.823, 1.124], [0.757, 0.972], [0.567, 0.956]],
    [[0.506, 0.735], [0.566, 0.563], [0.714, 0.537], [0.788, 0.744], [0.714, 0.81], [0.593, 0.799]],
    [[0.324, 0.775], [0.39, 0.732], [0.496, 0.844], [0.401, 0.904], [0.311, 0.883]],
    [[0.86, 0.931], [1.084, 0.985], [1.067, 1.045], [0.922, 1.034]],
  ] : [
    [[-0.658, 0.964], [-0.648, 1.039], [0.052, 1.078], [0.045, 0.959], [-0.224, 0.92]],
    [[-0.443, 0.566], [-0.292, 0.513], [-0.054, 0.558], [0.006, 0.714], [-0.223, 0.838], [-0.424, 0.717]],
    [[-0.69, 0.821], [-0.608, 0.728], [-0.462, 0.831], [-0.492, 0.892], [-0.661, 0.886]],
  ]
  for (const points of apertures) {
    const cut = rounded(points, 0.037)
    panel.holes.push(cut)
    rim(cut, edge, 0.802, 0.006)
  }
  const x0 = rear ? 0.259 : -0.699
  const x1 = rear ? 0.704 : 0.115
  for (let i = 0; i <= 5; i++) {
    const x = x0 + (x1 - x0) * i / 5
    hole(x, 0.38, 0.008)
    disc('clip', nylon, x, 0.385, 0.887, 0.007, 0.021, 8)
    disc('clip', nylon, x, 0.385, 0.898, 0.011, 0.003, 8)
    disc('inner', steel, x, 0.38, 0.799, 0.012, 0.003, 8)
  }
  const plate = new T.ExtrudeGeometry(panel, {
    depth: 0.003, curveSegments: 5, steps: 1, bevelEnabled: false,
  })
  emit('inner', plate.translate(0, 0, 0.804), enamel)
  rim(panel, edge, 0.805, 0.006)
  for (const y of [0.446, 0.476])
    pipe('inner', edge, [[x0 + 0.018, y, 0.804], [x0 + 0.13, y + 0.012, 0.799],
      [x1 - 0.104, y + 0.013, 0.799], [x1, y, 0.804]], 0.007)
  rim(panel, rubber, 0.795, 0.009, 'doorEdgeSeal')

  // A sloping tubular intrusion beam with saddles at the two ends.
  const bx = rear ? 0.256 : -0.753
  const ex = rear ? 0.835 : 0.121
  // Allow for the inward fold at the bottom of the pressed character line.
  const beamDepth = 0.847
  const angle = Math.atan2(0.139, ex - bx)
  emit('beam', new T.CylinderGeometry(0.018, 0.018, Math.hypot(0.139, ex - bx), 12)
    .rotateZ(angle - Math.PI / 2).translate((bx + ex) / 2, 0.6575, beamDepth), steel)
  for (const [x,y] of [[bx,0.588], [ex,0.727]]) {
    block('beam', zinc, x, y, beamDepth, 0.062, 0.088, 0.034, angle)
    for (const sy of [-1,1]) disc('beam', steel, x, y + sy * 0.031, beamDepth - 0.02, 0.008, 0.006, 6)
  }

  // Vertical guide, glass lift carriage, cable pulleys and geared motor.
  const rail = rear ? 0.564 : -0.257
  // Seat the lift clamps beneath the glass slot at the front door's lower beltline.
  const drop = rear ? 0 : 0.052
  for (const offset of [-0.017, 0, 0.017])
    block('regulator', offset ? steel : zinc, rail + offset, 0.825 - drop, offset ? 0.837 : 0.842,
      offset ? 0.005 : 0.039, 0.546, offset ? 0.014 : 0.004, 0.048)
  for (const sign of [-1,1]) {
    const x = rail - sign * 0.012
    const y = 0.825 - drop + sign * 0.249
    disc('regulator', nylon, x, y, 0.829, 0.021, 0.012, 16)
    disc('regulator', steel, x, y, 0.821, 0.007, 0.004, 6)
    block('regulator', nylon, x + sign * 0.147, 1.114 - drop, 0.825, 0.068, 0.043, 0.015)
    disc('regulator', zinc, x + sign * 0.147, 1.113 - drop, 0.816, 0.01, 0.005, 6)
    pipe('regulator', nylon, [[x, y, 0.828], [x - 0.06, y - sign*0.045, 0.827],
      [rail - 0.12, 0.855, 0.827]], 0.0035)
  }
  block('regulator', steel, rail, 1.092 - drop, 0.827, 0.36, 0.033, 0.009, 0.05)
  block('regulator', nylon, rail - 0.011, 1.043 - drop, 0.823, 0.063, 0.076, 0.014)
  disc('motor', nylon, rail - 0.12, 0.855, 0.82, 0.048, 0.026, 18)
  disc('motor', steel, rail - 0.12, 0.855, 0.805, 0.035, 0.004, 18)
  disc('motor', zinc, rail - 0.182, 0.835, 0.818, 0.022, 0.081, 12, 'x')
  block('motor', nylon, rail - 0.22, 0.834, 0.817, 0.022, 0.032, 0.027)

  // The cone faces inward into the grille on the door card.
  const cone = [[0, 0.792], [0.019, 0.797], [0.029, 0.804], [0.065, 0.787],
    [0.074, 0.784], [0.078, 0.79], [0.078, 0.801], [0.041, 0.828], [0, 0.828]]
  emit('doorSpeaker', new T.LatheGeometry(cone.map(([r,z]) => new T.Vector2(r,z)), 28)
    .rotateX(Math.PI / 2).translate(speaker, 0.604, 0), nylon)
  disc('doorSpeaker', steel, speaker, 0.604, 0.833, 0.039, 0.014, 20)
  emit('doorSpeaker', new T.TorusGeometry(0.069, 0.006, 6, 28).translate(speaker, 0.604, 0.787), rubber)
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3
    const x = speaker + 0.084 * Math.sin(a)
    const y = 0.604 + 0.084 * Math.cos(a)
    disc('doorSpeaker', nylon, x, y, 0.795, 0.013, 0.01)
    disc('doorSpeakerBolt', zinc, x, y, 0.788, 0.007, 0.011, 6)
  }

  const latchX = rear ? 0.877 : 0.154
  const latchY = rear ? 0.745 : 0.835
  block('actuator', nylon, latchX - 0.027, latchY, 0.833, 0.071, 0.117, 0.043)
  block('actuator', steel, latchX, latchY, 0.828, 0.03, 0.061, 0.05)
  pipe('actuator', rubber, [[latchX, latchY, 0.808], [latchX - 0.13, latchY + 0.055, 0.795],
    [rail, 0.985, 0.787], [rail - 0.115, 0.994, 0.773]], 0.004)
  pipe('wire', nylon, [[bx - 0.042, 0.754, 0.823], [bx + 0.04, 0.756, 0.798],
    [speaker, 0.742, 0.79], [rail, 0.734, 0.783], [latchX - 0.047, latchY, 0.823]], 0.007)
  for (const [x, y] of [[speaker, 0.69], [rail - 0.17, 0.815], [rail - 0.043, 0.906]]) {
    pipe('wire', nylon, [[x + 0.068, 0.738, 0.788], [x, (y + 0.73) / 2, 0.783],
      [x, y, 0.789]], 0.004)
    block('wire', 0x356790, x, y, 0.789, 0.028, 0.021, 0.023)
  }
  for (let i = 0; i < 8; i++)
    disc('wire', rubber, bx - 0.046 + i * 0.007, 0.754, 0.821, 0.018 - (i % 2) * 0.004, 0.007, 10, 'x')

  for (const y of [0.55, 0.918]) {
    const x = rear ? (y < 0.6 ? 0.183 : 0.192) : (y < 0.6 ? -0.812 : -0.841)
    block('hinge', steel, x + 0.047, y, 0.841, 0.061, 0.062, 0.008)
    disc('hinge', edge, x + 0.018, y, 0.846, 0.014, 0.056, 12, 'y')
    disc('pin', steel, x + 0.018, y, 0.846, 0.007, 0.079, 12, 'y')
    disc('pin', zinc, x + 0.018, y + 0.039, 0.846, 0.01, 0.005, 12, 'y')
    for (const dy of [-0.019, 0.019]) {
      disc('bolt', steel, x, y + dy, 0.799, 0.005, 0.036)
      disc('bolt', zinc, x, y + dy, 0.778, 0.01, 0.008, 6)
      disc('hinge', zinc, x + 0.058, y + dy, 0.834, 0.009, 0.008, 6)
    }
  }
  block('check', steel, bx - 0.027, 0.687, 0.83, 0.13, 0.017, 0.011)
  block('check', nylon, bx + 0.018, 0.687, 0.83, 0.05, 0.038, 0.036)
  disc('check', zinc, bx - 0.083, 0.687, 0.83, 0.008, 0.025, 10, 'y')
}

export function addSideDoorParts(add) {
  for (const section of Object.keys(labels))
    buildDoor(add, section, section.startsWith('rear'), section.endsWith('Left') ? 1 : -1)
}
