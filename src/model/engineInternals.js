import * as T from 'three'

const { PI, sin, cos } = Math
const tau = PI * 2
const aluminum = 0xb7bfc4,
  cast = 0x818a92,
  steel = 0x58636d,
  polished = 0xdce0e4
const dark = 0x2c343d,
  seal = 0x14191d,
  brass = 0xd7a34e,
  copper = 0xde6c31,
  orange = 0xff6813

// Geometry is authored in millimetres. The crank, transmission input and
// motor shafts all run across the car, along Z. Y is the cylinder axis.
const box = (x, y, z) => new T.BoxGeometry(x, y, z)
function disk(r, depth, segments = 24) {
  return new T.CylinderGeometry(r, r, depth, segments).rotateX(PI / 2)
}
function annulus(outer, inner, depth, n = 24) {
  const d = depth / 2
  const outline = [
    [inner, -d],
    [outer, -d],
    [outer, d],
    [inner, d],
    [inner, -d],
  ]
  return new T.LatheGeometry(
    outline.map(([x, y]) => new T.Vector2(x, y)),
    n,
  ).rotateX(PI / 2)
}
function hole(shape, x, y, r) {
  shape.holes.push(new T.Path().absarc(x, y, r, 0, tau, true))
}
function plate(shape, depth) {
  return new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 12 }).translate(
    0,
    0,
    -depth / 2,
  )
}
function gear(teeth, radius, depth, bore, inside = false) {
  const toothDepth = Math.min(5, (3.5 * radius) / teeth)
  const teethPath = new T.Shape()
  for (let i = 0; i < teeth; i++) {
    for (const [f, h] of [
      [0, 0],
      [0.21, 1],
      [0.57, 1],
      [0.78, 0],
    ]) {
      const a = (tau * (i + f)) / teeth
      const r = radius + toothDepth * (inside ? 1 : -1) * (0.5 - h)
      if (!i && !f) teethPath.moveTo(r, 0)
      else teethPath.lineTo(r * cos(a), r * sin(a))
    }
  }
  teethPath.closePath()
  if (inside) {
    const ring = new T.Shape()
    ring.absarc(0, 0, bore, 0, tau, false)
    ring.holes.push(teethPath)
    return plate(ring, depth)
  }
  hole(teethPath, 0, 0, bore)
  return plate(teethPath, depth)
}

function machinedCase(width, length, r) {
  const x = width / 2,
    y = length / 2
  const edge = new T.Shape()
  edge.moveTo(-x + r, -y)
  edge.lineTo(x - r, -y)
  edge.quadraticCurveTo(x, -y, x, -y + r)
  edge.lineTo(x, y - r)
  edge.quadraticCurveTo(x, y, x - r, y)
  edge.lineTo(-x + r, y)
  edge.quadraticCurveTo(-x, y, -x, y - r)
  edge.lineTo(-x, -y + r)
  edge.quadraticCurveTo(-x, -y, -x + r, -y)
  return edge
}

// Width and depth of the cut faces and their spread are illustrative.
// The bore, throw and valve layout follow the 2.5 L A25A-FXS.
const bore = 87.5 / 2,
  stroke = 103.48
const journals = [-200, -100, 0, 100, 200]
const cylinders = [-150, -50, 50, 150]
function deck(height, diameter, passage, wall) {
  const shape = machinedCase(wall, 440, 19)
  for (const z of cylinders) hole(shape, 0, z, diameter / 2)
  for (const s of [-1, 1]) {
    for (const z of journals) hole(shape, 55 * s, z, 6.3)
    if (passage) for (const z of cylinders) hole(shape, 64 * s, z, 8)
  }
  return plate(shape, height).rotateX(PI / 2)
}

function engine(part) {
  // These local coordinates share the existing engine cover's centreline.
  // Adding a common translation to a layer keeps seals, bores and caps coaxial.
  const put = (name, g, c, x, y, z, dy, dx = 0, dz = 0) =>
    part(name, g, c, x - 1583, y, z - 145, dx - 97, dy, dz - 405)
  put('Cylinder block', deck(186, 93, true, 185), cast, 0, 660, 0, -998)
  put('Deck face', deck(6, 93, true, 185), aluminum, 0, 756, 0, -998)
  put('Head gasket', deck(3, 89, true, 172), dark, 0, 761, 0, -560)
  put('Cylinder head', deck(70, 83, false, 208), aluminum, 0, 798, 0, -506)
  put('Cam carrier', deck(15, 79, false, 218), cast, 0, 841, 0, -499)
  for (const s of [-1, 1]) {
    for (const y of [596, 714]) {
      put('Jacket flange', box(15, 12, 412), aluminum, s * 95, y, 0, -998, s * 11)
    }
    for (const z of journals) {
      const spread = 0.2 * z
      for (const y of [596, 714]) {
        put('Core plug boss', disk(13, 13, 16).rotateY(PI / 2), steel, s * 103, y, z, -998, s * 13)
        put('Core plug', disk(10, 6, 16).rotateY(PI / 2), brass, s * 110, y, z, -998, s * 16)
      }
      put('Water jacket rib', box(19, 185, 14), cast, s * 95, 661, z, -998, s * 8)
      put(
        'Head bolt',
        disk(5.7, 123, 10).rotateX(PI / 2),
        steel,
        s * 55,
        790,
        z,
        -486,
        70 * s,
        spread,
      )
      put(
        'Head bolt washer',
        annulus(11, 6, 3, 12).rotateX(PI / 2),
        dark,
        s * 55,
        853,
        z,
        -469,
        70 * s,
        spread,
      )
      put(
        'Hex flange',
        disk(9, 9, 6).rotateX(PI / 2),
        polished,
        s * 55,
        859,
        z,
        -464,
        70 * s,
        spread,
      )
      put('Cam journal', annulus(20, 11, 17, 16), aluminum, 54 * s, 882, z, -237, s * 112, spread)
      put('Bearing cap', box(54, 12, 19), cast, 54 * s, 898, z, -212, s * 112, spread)
      for (const sign of [-1, 1]) {
        put(
          'Cam cap screw',
          disk(5.5, 14, 6).rotateX(PI / 2),
          steel,
          54 * s + sign * 20,
          907,
          z,
          -197,
          s * 112,
          spread,
        )
      }
      put(
        'Crank ladder bolt',
        disk(9, 37, 6).rotateX(PI / 2),
        polished,
        s * 55,
        442,
        z,
        -1195,
        23 * s,
        0.2 * z,
      )
    }
    // Two overhead cams with separate intake and exhaust lobes and phasers.
    put(
      s < 0 ? 'Intake camshaft' : 'Exhaust camshaft',
      disk(10, 434),
      steel,
      s * 54,
      882,
      0,
      -237,
      s * 112,
    )
    put('Timing sprocket', gear(36, 46, 13, 14), steel, s * 54, 882, -224, -237, s * 112, -106)
    put(
      s < 0 ? 'Electric intake phaser' : 'Hydraulic exhaust phaser',
      annulus(41, 12, 27),
      cast,
      s * 54,
      882,
      -247,
      -237,
      s * 112,
      -125,
    )
    put('Phaser centre bolt', disk(14, 17, 6), brass, s * 54, 882, -264, -237, s * 112, -142)
    for (let j = 0; j < 5; j++) {
      const a = (j * tau) / 5
      put(
        'Phaser bolt',
        disk(5, 7, 6),
        polished,
        s * 54 + 29 * cos(a),
        882 + 29 * sin(a),
        -264,
        -237,
        s * 112,
        -145,
      )
    }
    for (const [i, z] of cylinders.entries()) {
      put(
        s > 0 ? 'Exhaust port' : 'Intake port',
        annulus(27, 19, 39).rotateY(PI / 2),
        steel,
        s * 104,
        800,
        z,
        -512,
        65 * s,
        0.2 * z,
      )
      put(
        'Runner flange',
        annulus(34, 22, 7).rotateY(PI / 2),
        aluminum,
        s * 123,
        800,
        z,
        -512,
        92 * s,
        0.2 * z,
      )
      put(
        'Block side web',
        box(14, 127, 30).rotateZ(s * (i % 2 ? 0.42 : -0.42)),
        steel,
        s * 93,
        662,
        z,
        -998,
        s * 10,
      )
      for (const gap of [-18, 18]) {
        const centre = z + gap,
          dz = 0.2 * z + 0.28 * gap,
          dx = s * 92
        const angle = (i * PI) / 2 + (s > 0 ? 0.71 : 0)
        put(
          'Cam lobe',
          disk(16, 13, 16).scale(1, 1.36, 1).translate(0, 5, 0).rotateZ(angle),
          polished,
          54 * s,
          882,
          centre,
          -237,
          s * 112,
          dz,
        )
        put(
          'Hydraulic lifter',
          disk(11, 15, 12).rotateX(PI / 2),
          steel,
          s * 35,
          859,
          centre,
          -283,
          dx,
          dz,
        )
        put(
          'Spring retainer',
          disk(12, 5, 12).rotateX(PI / 2),
          brass,
          s * 35,
          848,
          centre,
          -294,
          dx,
          dz,
        )
        const coil = Array.from({ length: 37 }, (_, j) => [
          10 * cos((j * tau) / 9),
          (j * 43) / 36,
          10 * sin((j * tau) / 9),
        ])
        put('Valve spring', tube(coil, 2.15, 36, 5), steel, s * 35, 802, centre, -303, dx, dz)
        put(
          'Valve stem',
          disk(3.6, 83, 10).rotateX(PI / 2),
          polished,
          s * 35,
          807,
          centre,
          -322,
          dx,
          dz,
        )
        put(
          s < 0 ? 'Intake valve' : 'Exhaust valve',
          new T.CylinderGeometry(6, s < 0 ? 16 : 14, 7, 20),
          steel,
          s * 35,
          766,
          centre,
          -322,
          dx,
          dz,
        )
      }
    }
  }
  for (const [i, z] of cylinders.entries()) {
    const dz = 0.28 * z
    put(
      'Cast-in cylinder liner',
      annulus(46.5, bore, 170, 32).rotateX(PI / 2),
      steel,
      0,
      674,
      z,
      -984,
    )
    put('Bore lip', annulus(46.5, bore, 4, 32).rotateX(PI / 2), polished, 0, 757, z, -981)
    put('Spark plug insulator', disk(7.5, 51, 12).rotateX(PI / 2), 0xf8f4e4, 0, 854, z, -359, 0, dz)
    put('Spark plug shell', disk(10, 19, 6).rotateX(PI / 2), steel, 0, 822, z, -365, 0, dz)
    put('Spark plug electrode', disk(5.8, 32, 12).rotateX(PI / 2), brass, 0, 797, z, -369, 0, dz)
    const throwY = ((i === 0 || i === 3 ? 1 : -1) * stroke) / 2
    const crank = 511,
      pin = crank + throwY,
      wrist = pin + 159
    put('Piston skirt', annulus(43.35, 36, 57).rotateX(PI / 2), aluminum, 0, wrist, z, -625, 0, dz)
    put('Piston crown', disk(43.35, 8).rotateX(PI / 2), polished, 0, wrist + 31, z, -620, 0, dz)
    put('Piston bowl', annulus(42.8, 27.5, 3).rotateX(PI / 2), cast, 0, wrist + 36, z, -618, 0, dz)
    for (let j = 0; j < 3; j++) {
      put(
        j < 2 ? 'Compression ring' : 'Oil control ring',
        annulus(bore, 41, 3, 32).rotateX(PI / 2),
        j === 2 ? brass : steel,
        0,
        wrist + 23 - 6 * j,
        z,
        -625,
        0,
        dz,
      )
    }
    put('Wrist pin', annulus(11, 6.3, 86, 16), steel, 0, wrist, z, -644, 0, dz)
    put('Small end', annulus(17, 11, 17), cast, 0, wrist, z, -663, 0, dz)
    put('Connecting rod web', box(11, 127, 17), steel, 0, pin + 84, z, -663, 0, dz)
    for (const k of [-1, 1])
      put('Rod flange', box(4, 130, 23), aluminum, k * 8, pin + 84, z, -663, 0, dz)
    put('Big end', annulus(32, 25, 21), steel, 0, pin, z, -663, 0, dz)
    put('Rod bearing shell', annulus(25, 22, 20), brass, 0, pin, z, -663, 0, dz)
    put('Crankpin', disk(23, 38), polished, 0, pin, z, -1107, 0, dz)
    for (const k of [-1, 1]) {
      put(
        'Crank web',
        box(52, stroke / 2, 16),
        steel,
        0,
        crank + throwY / 2,
        z + 27 * k,
        -1107,
        0,
        dz,
      )
      put(
        'Crank counterweight',
        disk(35, 16, 16).scale(1.28, 1, 1),
        cast,
        0,
        crank - throwY * 0.62,
        z + 27 * k,
        -1107,
        0,
        dz,
      )
    }
  }
  for (const z of journals) {
    put('Main journal', disk(28, 36), polished, 0, 511, z, -1107, 0, 0.28 * z)
    put('Main bearing', annulus(34, 28, 19), brass, 0, 511, z, -1107, 0, 0.28 * z)
    put('Main bearing cap', box(121, 26, 29), cast, 0, 461, z, -1171, 0, 0.2 * z)
  }
  put('Crank pulley', annulus(72, 19, 30), dark, 0, 511, -241, -1107, 0, -134)
  for (let i = 0; i < 3; i++)
    put('Pulley groove', annulus(76, 71, 4), steel, 0, 511, -251 + 10 * i, -1107, 0, -134)
  put('Crank pulley bolt', disk(19, 30, 6), polished, 0, 511, -271, -1107, 0, -164)
  // Timing chain and guides come off together at the accessory end.
  const chain = new T.CatmullRomCurve3(
    [
      [-99, 877],
      [-83, 917],
      [-52, 927],
      [51, 927],
      [83, 917],
      [99, 877],
      [64, 678],
      [23, 507],
      [16, 494],
      [0, 488],
      [-16, 494],
      [-23, 507],
      [-67, 697],
    ].map(([x, y]) => new T.Vector3(x, y, 0)),
    true,
  )
  const chainPoints = chain.getSpacedPoints(104)
  for (const sign of [-1, 1]) {
    put(
      'Cam chain rail',
      new T.TubeGeometry(chain, 95, 3.7, 6, true),
      steel,
      0,
      0,
      -224 + sign * 5,
      -755,
      0,
      -264,
    )
    put(
      'Chain guide',
      box(13, 249, 21).rotateZ(-sign * 0.2),
      dark,
      sign * 67,
      683,
      -224,
      -755,
      sign * 49,
      -262,
    )
  }
  for (const point of chainPoints.slice(0, -1)) {
    put('Timing chain roller', disk(4.4, 13, 8), aluminum, point.x, point.y, -224, -755, 0, -264)
  }
  put('Crank timing gear', gear(18, 23, 13, 14), brass, 0, 511, -224, -1107, 0, -100)
  for (const sign of [-1, 1]) {
    const z = sign * 219
    put(
      'Block end plate',
      plate(machinedCase(147, 153, 23), 10),
      aluminum,
      0,
      666,
      z,
      -998,
      0,
      sign * 14,
    )
    for (const x of [-56, 56])
      for (const y of [608, 722]) {
        put('End plate fastener', disk(8, 13, 6), steel, x, y, z + sign * 9, -998, 0, sign * 43)
      }
    put('Auxiliary bearing', annulus(49, 35, 19), cast, 0, 667, z + sign * 8, -998, 0, sign * 24)
    put('Bearing seal', annulus(35, 22, 20), dark, 0, 667, z + sign * 10, -998, 0, sign * 35)
  }
  // The sump opens downward away from the oil pickup and bearing ladder.
  put('Oil pickup screen', disk(48, 16).rotateX(PI / 2), steel, 0, 347, -68, -1140)
  put(
    'Oil pickup pipe',
    tube(
      [
        [0, 355, -68],
        [0, 388, -50],
        [40, 394, 30],
        [42, 449, 125],
      ],
      10,
      16,
    ),
    brass,
    0,
    0,
    0,
    -1140,
  )
  const gasket = machinedCase(265, 437, 30)
  gasket.holes.push(machinedCase(224, 397, 28))
  put('Oil pan gasket', plate(gasket, 5).rotateX(PI / 2), seal, 0, 426, 0, -1260)
  put('Oil pan flange', plate(gasket, 13).rotateX(PI / 2), cast, 0, 417, 0, -1293)
  const pan = machinedCase(232, 408, 34)
  pan.holes.push(machinedCase(216, 392, 30))
  put('Oil sump walls', plate(pan, 83).rotateX(PI / 2), steel, 0, 369, 0, -1293)
  put('Oil sump', plate(machinedCase(230, 405, 35), 11).rotateX(PI / 2), cast, 0, 323, 0, -1293)
  for (let i = -4; i <= 4; i++) put('Sump fin', box(195, 9, 7), steel, 0, 314, i * 38, -1293)
  put('Drain plug', disk(12, 14, 6).rotateX(PI / 2), brass, -57, 312, 125, -1333)
  for (const s of [-1, 1]) {
    for (let i = -3; i <= 3; i++)
      put(
        'Sump screw',
        disk(7, 26, 6).rotateX(PI / 2),
        polished,
        s * 122,
        405,
        i * 54,
        -1326,
        s * 12,
      )
  }
  put(
    'Oil filter adapter',
    annulus(42, 14, 38).rotateY(PI / 2),
    aluminum,
    -126,
    445,
    -118,
    -1264,
    -41,
    -87,
  )
  put('Oil filter', disk(37, 90).rotateY(PI / 2), dark, -190, 445, -118, -1264, -75, -87)
}

function tube(path, r, steps, n = 8) {
  return new T.TubeGeometry(
    new T.CatmullRomCurve3(path.map((v) => new T.Vector3(...v))),
    steps,
    r,
    n,
    false,
  )
}

// Two parallel motor axes. A separate, rigid laminated stack and end
// windings slide off the permanent-magnet rotor along each shaft.
function electricMachine(put, label, x, y, z, dx, dy, r, length) {
  const axis = (name, g, c, X, Y, Z, shift, spreadX = 0, spreadY = 0) =>
    put(label + ' ' + name, g, c, x + X, y + Y, z + Z, dx + spreadX, dy + spreadY, shift, label)
  const n = label === 'MG1' ? 24 : 32
  const rotor = r * 0.57
  axis('shaft', disk(17, 225), polished, 0, 0, -16, 130)
  axis('rotor', annulus(rotor, 17, length, 32), steel, 0, 0, 0, 248)
  axis('stator', annulus(r, r * 0.72, length, 36), cast, 0, 0, 0, 535)
  axis('case', annulus(r + 12, r + 2, length + 15, 36), aluminum, 0, 0, 0, 782)
  for (let i = 0; i < 6; i++) {
    const offset = length * (i / 5 - 0.5)
    axis('rotor lamination', annulus(rotor + 2, rotor, 3), dark, 0, 0, offset, 248)
    axis('case cooling fin', annulus(r + 17, r + 10, 4, 36), cast, 0, 0, offset, 782)
  }
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * tau) / 8
    axis(
      'magnet',
      box(16, 5, length - 12).rotateZ(a),
      0x294c63,
      -(rotor + 1) * sin(a),
      (rotor + 1) * cos(a),
      0,
      248,
      -sin(a) * 10,
      cos(a) * 10,
    )
  }
  for (const sign of [-1, 1]) {
    axis(
      'rotor end ring',
      annulus(rotor, 22, 7),
      aluminum,
      0,
      0,
      sign * (length / 2 + 4),
      248 + sign * 21,
    )
    axis(
      'shaft bearing',
      annulus(31, 17, 15),
      dark,
      0,
      0,
      sign * (length / 2 + 17),
      248 + sign * 41,
    )
    axis(
      'bearing shield',
      annulus(28, 19, 3),
      polished,
      0,
      0,
      sign * (length / 2 + 25),
      248 + sign * 43,
    )
    axis(
      'stator ring',
      annulus(r + 3, r * 0.9, 9, 36),
      steel,
      0,
      0,
      sign * (length / 2 + 3),
      535 + sign * 13,
    )
    for (let i = 0; i < 6; i++) {
      const a = (tau * i) / 6
      axis(
        'rotor screw',
        disk(4.5, 10, 6),
        brass,
        0.44 * r * cos(a),
        0.44 * r * sin(a),
        sign * (length / 2 + 8),
        248 + sign * 26,
      )
    }
  }
  const slot = r * 0.751
  const w = ((tau * slot) / n) * 0.63
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n,
      X = cos(a),
      Y = sin(a)
    axis(
      'stator tooth',
      box(r * 0.18, w * 0.48, length).rotateZ(a),
      dark,
      0.683 * r * X,
      0.683 * r * Y,
      0,
      535,
    )
    axis(
      'winding',
      box(r * 0.12, w, length + 22).rotateZ(a),
      copper,
      slot * X,
      slot * Y,
      0,
      535,
      6 * X,
      6 * Y,
    )
    for (const sign of [-1, 1]) {
      const turn = box(r * 0.2, w * 1.12, 14)
        .rotateX(sign * 0.32)
        .rotateZ(a)
      axis(
        'end turn',
        turn,
        i % 2 ? 0xd45b22 : 0xe58942,
        slot * X,
        slot * Y,
        sign * (length / 2 + 14),
        535,
        6 * X,
        6 * Y,
      )
    }
  }
  axis('terminal', box(66, 29, 58), dark, 0, r + 17, 0, 535, 0, 66)
  for (const p of [-1, 0, 1]) {
    axis('phase connector', box(13, 42, 24), orange, 18 * p, r + 21, 0, 535, 0, 83)
    axis('connector screw', disk(5, 8, 6).rotateX(PI / 2), brass, 18 * p, r + 46, 0, 535, 0, 91)
  }
}

function transaxle(put) {
  const x = -1583,
    y = 511
  // P710 tooth counts from Toyota's transaxle specification. Place the
  // countershaft at the intersection of the two pitch circles, then size
  // the final pair to meet the existing differential on the front axle.
  // The four axes are parallel. Casing dimensions and profiles are illustrative.
  const motorX = x + 244
  const midX = (x + motorX) / 2
  const pitch = 1.66
  const primary = (53 + 49) * pitch
  const secondary = (16 + 49) * pitch
  const dx = (primary ** 2 - secondary ** 2) / (2 * (motorX - x)) + (motorX - x) / 2
  const cx = x + dx
  const cy = y - Math.sqrt(primary ** 2 - dx ** 2)
  const finalPitch = Math.hypot(cx + 1345, cy - 364) / (20 + 78)
  // Engine input drives the carrier. MG1 drives the sun, and the ring
  // supplies the counter gear that also accepts MG2's reduced output.
  const split = (name, g, c, z, dz, X = 0, Y = 0, sx = 0, sy = 0) =>
    put(name, g, c, x + X, y + Y, z, 222 + sx, -617 + sy, dz, 'powerSplit')
  split('Torsional damper', annulus(120, 32, 19, 36), steel, 93, -22)
  split('Damper rim', annulus(124, 113, 21, 36), polished, 93, -22)
  split('Damper hub', annulus(41, 18, 27), aluminum, 93, -22)
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6
    split('Damper spring', box(20, 53, 17).rotateZ(a), brass, 104, -16, 80 * cos(a), 80 * sin(a))
    split('Drive plate bolt', disk(7, 9, 6), polished, 107, -12, 49 * cos(a), 49 * sin(a))
  }
  split('Planet carrier', annulus(62, 24, 8), cast, 123, 42)
  split('Input hub', disk(24, 32), steel, 114, 42)
  split('MG1 sun gear', gear(30, 29.25, 29, 16), polished, 150, 80)
  split('Internal ring gear', gear(78, 76.05, 33, 83.5, true), steel, 150, 157)
  split('Compound output gear', gear(53, 53 * pitch, 26, 83.5), cast, 150, 211)
  for (let i = 0; i < 4; i++) {
    const a = (tau * i) / 4
    const X = 52.65 * cos(a),
      Y = 52.65 * sin(a)
    split('Planet pinion', gear(23, 23.4, 28, 9).rotateZ(a * 0.5), brass, 150, 108, X, Y)
    split('Carrier pin', disk(8, 42, 16), polished, 150, 68, X, Y)
    split('Pinion retainer', annulus(14, 8, 3, 16), polished, 167, 113, X, Y)
  }
  split('Ring thrust washer', annulus(83, 71, 5, 32), brass, 170, 230)
  split('Parking lock gear', gear(15, 86, 11, 72), steel, 179, 262)
  put('MG2 reduction gear', gear(16, 16 * pitch, 30, 15), steel, motorX, y, 150, 292, -695, 157)
  put('Counter gear', gear(49, 49 * pitch, 33, 28), steel, cx, cy, 149, 250, -842, 169)
  put('Counter gear hub', annulus(28, 17, 68), aluminum, cx, cy, 152, 250, -842, 169)
  put('Countershaft', disk(16, 105), polished, cx, cy, 148, 250, -842, 169)
  put('Final drive pinion', gear(20, 20 * finalPitch, 29, 16), brass, cx, cy, 110, 250, -842, 115)
  put('Differential ring gear', gear(78, 78 * finalPitch, 31, 69), steel, -1345, 364, 110, 390, -850, 115)
  put('Front differential', annulus(70, 26, 104), cast, -1345, 364, 155, 390, -850, 175)
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10
    put(
      'Differential bolt',
      disk(7, 14, 6),
      polished,
      -1345 + 80 * cos(a),
      364 + 80 * sin(a),
      131,
      390,
      -850,
      215,
    )
  }
  for (const sign of [-1, 1]) {
    put(
      'Axle seal',
      annulus(38, 24, 11),
      seal,
      -1345,
      364,
      155 + sign * 57,
      390,
      -850,
      175 + sign * 90,
    )
    put(
      'Differential side bearing',
      annulus(52, 29, 23),
      brass,
      -1345,
      364,
      155 + sign * 66,
      390,
      -850,
      175 + sign * 55,
    )
  }
  electricMachine(put, 'MG1', x, y, 294, 222, -617, 90, 98)
  electricMachine(put, 'MG2', motorX, y, 294, 292, -695, 107, 124)
  // Three-phase leads link each stator to its own socket below the PCU.
  for (const sign of [-1, 1]) {
    const end = midX + sign * 122
    const socket = -1587 + sign * 50
    const y0 = sign > 0 ? 655 : 641
    const y1 = sign > 0 ? 722 : 709
    for (const lane of [-1, 0, 1]) {
      const run = [
        [end + lane * 17, y0, 294],
        [end + lane * 17, y0 + 24, 309],
        [socket + lane * 15, y1 - 22, 359],
        [socket + lane * 15, y1, 360],
      ]
      put(
        'Motor phase lead',
        tube(run, 6.8, 15),
        orange,
        0,
        0,
        0,
        257 + sign * 35,
        sign > 0 ? -539 : -494,
        535,
      )
    }
    put(
      'Power terminal shield',
      box(70, 32, 45),
      orange,
      socket,
      y1,
      360,
      257 + sign * 35,
      sign > 0 ? -531 : -488,
      535,
    )
    put(
      'Power terminal boot',
      box(72, 8, 48),
      seal,
      socket,
      y1 + 16,
      360,
      257 + sign * 35,
      sign > 0 ? -524 : -481,
      535,
    )
  }
  // Offset lobes of the shaft-driven oil pump sit inside the end casting.
  const pump = (name, g, color, z, dz, eccentricity = 0) =>
    put(name, g, color, x + eccentricity, y, z, 222, -617, dz)
  const lobes = (count, r) => {
    const outline = new T.Shape()
    for (let i = 0; i < 96; i++) {
      const a = (i * tau) / 96
      const radius = r + 3.1 * cos(count * a)
      if (!i) outline.moveTo(radius, 0)
      else outline.lineTo(radius * cos(a), radius * sin(a))
    }
    outline.closePath()
    return outline
  }
  const inner = lobes(7, 27)
  hole(inner, 0, 0, 17)
  const outerRotor = new T.Shape()
  outerRotor.absarc(0, 0, 39, 0, tau, false)
  outerRotor.holes.push(lobes(8, 31))
  pump('Oil pump inner rotor', plate(inner, 11), steel, 399, 882)
  pump('Oil pump outer rotor', plate(outerRotor, 11), polished, 399, 918, 3)
  pump('Oil pump housing', annulus(53, 40, 15), cast, 399, 955, 3)
  pump('Oil pump cover', disk(54, 7, 48), aluminum, 411, 993, 3)
  for (let i = 0; i < 5; i++) {
    const a = tau * i / 5
    pump('Oil pump cover bolt', disk(5, 12, 6).translate(47 * cos(a), 47 * sin(a), 0), steel, 417, 1024, 3)
  }
  // A cutaway end cover exposes both motor stacks and their bearings.
  const outer = machinedCase(506, 296, 107)
  for (const off of [-122, 122]) hole(outer, off, 0, off > 0 ? 75 : 57)
  put('Transaxle end cover', plate(outer, 14), cast, midX, 511, 402, 257, -654, 827)
  for (const off of [-122, 122]) {
    put(
      'Machined bearing seat',
      annulus(off > 0 ? 87 : 69, off > 0 ? 75 : 57, 24, 32),
      aluminum,
      midX + off,
      511,
      403,
      257,
      -654,
      827,
    )
    for (let i = -3; i <= 3; i++) {
      const half = off > 0 ? 75 : 57
      const h = Math.round(Math.sqrt(half * half - i * i * 19 * 19))
      put(
        'Casting rib',
        box(7, 130 - h, 15),
        aluminum,
        midX + off + i * 19,
        511 + (130 + h) / 2,
        415,
        257,
        -654,
        827,
      )
    }
  }
  for (const sign of [-1, 1]) {
    for (let i = -4; i <= 4; i++) {
      put(
        'Cover screw',
        disk(8, 23, 6),
        polished,
        midX + i * 46,
        511 + sign * 127,
        416,
        257,
        -654,
        861,
      )
    }
  }
  const sump = machinedCase(480, 236, 36)
  sump.holes.push(machinedCase(443, 199, 26))
  put(
    'Transaxle lower casting',
    plate(sump, 46).rotateX(PI / 2),
    cast,
    midX,
    251,
    241,
    167,
    -819,
    393,
  )
  put(
    'Transaxle baffle',
    plate(machinedCase(478, 234, 37), 10).rotateX(PI / 2),
    steel,
    midX,
    224,
    241,
    167,
    -841,
    393,
  )
  for (const s of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      put(
        'Lower case bolt',
        disk(7, 27, 6).rotateX(PI / 2),
        polished,
        midX + 63 * i,
        265,
        241 + s * 109,
        167,
        -794,
        s * 24 + 393,
      )
    }
  }
  for (let i = -2; i <= 2; i++) {
    put(
      'Lower case stiffener',
      box(16, 21, 199),
      aluminum,
      midX + 87 * i,
      233,
      241,
      167,
      -816,
      393,
    )
  }
  put('Magnetic plug', disk(11, 15, 6).rotateX(PI / 2), brass, midX + 220, 217, 247, 167, -869, 393)
  for (let i = -5; i <= 5; i++)
    put('Tray fin', box(400, 11, 8), steel, midX, 216, 241 + i * 18, 167, -841, 393)
}

// Replace the opaque lower PCU casting with a stack of removable trays.
// Keep the original bay's grille-relative position, lid and orange harness.
function inverter(part) {
  const layer = (dy) => (name, g, c, x, y, z) => part(name, g, c, x - 1601, y, z + 241, 80, dy, 380)
  const base = layer(-205),
    link = layer(-123),
    cooler = layer(-22),
    bridge = layer(75),
    driver = layer(179)
  const slab = (w, h, l, r = 12) => plate(machinedCase(w, l, r), h).rotateX(PI / 2)
  const pin = (r, h, n = 12) => new T.CylinderGeometry(r, r, h, n)
  const frame = (w, l, t, h) => {
    const shape = machinedCase(w, l, 19)
    shape.holes.push(machinedCase(w - 2 * t, l - 2 * t, 12))
    return plate(shape, h).rotateX(PI / 2)
  }
  const mounts = (put, y, w, d, x = 0, z = 0) => {
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        put('Insulated spacer', pin(8, 10), brass, x + s * w, y - 5, z + t * d)
        put('Retaining bolt', pin(5, 5, 6), polished, x + s * w, y + 3, z + t * d)
      }
  }
  base('PCU lower casting', slab(380, 10, 312, 22), cast, 0, 710, 0)
  base('Case flange', frame(380, 312, 12, 37), steel, 0, 733.5, 0)
  base('Perimeter seal', frame(375, 307, 6, 3), seal, 0, 754, 0)
  for (let x = -150; x <= 150; x += 25) {
    base('Casting rib', box(8, 8, 262), aluminum, x, 719, 0)
  }
  for (const s of [-1, 1])
    for (const x of [-168, 0, 168]) {
      base('Mounting lug', pin(13, 24), cast, x, 738, 154 * s)
      base('Flange bolt', pin(8, 8, 6), polished, x, 754, 154 * s)
    }

  link('DC link capacitor tray', slab(346, 10, 276), dark, 0, 730, 0)
  for (const s of [-1, 1]) {
    for (const x of [-122, -63, -4]) {
      link('Film capacitor', slab(54, 49, 99, 5), 0x285c74, x, 759.5, s * 56)
      link('Capacitor potting', box(47, 2, 91), 0xb7ccce, x, 785, s * 56)
      link('Capacitor terminal', pin(7, 5), brass, x, 788, s * 90)
    }
    link('DC busbar', box(179, 4, 15), copper, -56, 788, s * 90)
    link('Power terminal', box(12, 17, 15), brass, 28, 778, s * 90)
    link('Reactor core', box(75, 40, 87), steel, 102, 755, s * 56)
    for (let i = -4; i <= 4; i++) {
      link('Boost reactor winding', slab(7, 51, 101, 3), copper, 102 + i * 9, 760.5, s * 56)
    }
    link('Core clamp', box(105, 5, 11), aluminum, 102, 788, s * 56)
  }
  mounts(link, 740, 160, 124)

  cooler('Liquid cooling plate', slab(354, 10, 284, 16), aluminum, 0, 796, 0)
  cooler('Coolant channel', slab(326, 2, 250), steel, 0, 802, 0)
  for (let i = -15; i <= 15; i++) {
    cooler('Heat sink fin', box(4, 12, 227), polished, i * 10, 809, 0)
  }
  for (const s of [-1, 1]) {
    cooler(
      s < 0 ? 'Coolant inlet' : 'Coolant return',
      annulus(16, 11, 52),
      cast,
      -110,
      800,
      s * 160,
    )
    cooler('Hose collar', annulus(19, 16, 7), dark, -110, 800, s * 178)
  }
  mounts(cooler, 805, 161, 127)

  bridge('Power module base', slab(344, 7, 274), cast, 0, 818.5, 0)
  for (const s of [-1, 1]) {
    bridge('DC rail', box(285, 6, 12), copper, 0, 843, s * 11)
    for (const x of [-104, 0, 104]) {
      bridge(
        s < 0 ? 'MG1 inverter phase' : 'MG2 inverter phase',
        slab(93, 17, 90, 6),
        dark,
        x,
        830.5,
        s * 64,
      )
      bridge('Ceramic substrate', box(83, 2, 80), 0xe0e4e1, x, 840, s * 64)
      for (const t of [-1, 1]) {
        bridge('IGBT power switch', box(30, 6, 45), 0x34404c, x + 20 * t, 844, s * 64)
        bridge('Copper lead frame', box(18, 3, 27), copper, x + 20 * t, 843, s * 28)
        for (let i = -1; i <= 1; i++)
          bridge('Bond ribbon', box(4, 2, 20), polished, x + 20 * t + i * 7, 847, s * 81)
      }
      bridge('Phase terminal', box(34, 6, 42), brass, x, 842, s * 111)
      bridge('Terminal bolt', pin(7, 7, 6), polished, x, 848, s * 121)
    }
  }
  mounts(bridge, 826, 161, 123)

  driver('Gate driver board', slab(318, 4, 249, 9), 0x006657, 22, 865, 12)
  for (const s of [-1, 1]) {
    for (const x of [-79, 22, 123]) {
      driver('Isolated gate driver', box(37, 8, 24), seal, x, 871, 12 + s * 77)
      for (let i = -4; i <= 4; i++) {
        driver('Driver pin', box(2, 2, 35), polished, x + i * 3.5, 868.5, 12 + s * 77)
      }
      for (const d of [-34, 34]) {
        driver('Filter capacitor', pin(8, 17), dark, x + d, 875.5, 12 + s * 78)
        driver('Capacitor cap', pin(7, 1), polished, x + d, 884.5, 12 + s * 78)
      }
      for (let i = -3; i <= 3; i++) {
        driver('Printed trace', box(1.2, 0.5, 28), 0x6bb293, x + i * 4, 867.3, 12 + s * 44)
        driver('Surface mount resistor', box(6, 3, 3), brass, x + i * 10, 868.5, 12 + s * 101)
      }
    }
  }
  driver('Motor control processor', box(47, 6, 47), seal, 22, 870, 12)
  for (const s of [-1, 1])
    for (let i = -7; i <= 7; i++) {
      driver('Processor contact', box(5, 2, 1.2), polished, 22 + s * 25, 868, 12 + i * 2.7)
      driver('Processor contact', box(1.2, 2, 5), polished, 22 + i * 2.7, 868, 12 + s * 25)
    }
  for (const x of [-86, 130]) {
    driver('Signal connector', box(60, 17, 32), 0xe0daca, x, 875.5, 12)
    driver('Pin header', box(50, 3, 23), seal, x, 884, 12)
    for (let i = -4; i <= 4; i++)
      for (const z of [7, 17]) driver('Signal pin', pin(1.4, 5, 6), brass, x + i * 5, 888, z)
  }
  mounts(driver, 867, 147, 113, 22, 12)
}

export function addEngineInternals(add) {
  for (const [section, build] of [
    ['engine', engine],
    ['transaxle', transaxle],
    ['inverter', inverter],
  ]) {
    build((name, g, color, x, y, z, dx, dy, dz, subsystem = section) => {
      g.translate(x, y, z).scale(0.001, 0.001, 0.001)
      const metallic = color !== seal && color !== orange && color !== dark
      add(
        subsystem,
        name,
        g,
        color,
        [dx, dy, dz].map((mm) => mm * 0.001),
        metallic ? 0.54 : 0.15,
        metallic ? 0.3 : 0.49,
      )
    })
  }
}
