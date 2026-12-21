import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// All stations are in mm, in the same vehicle frame as hybridLayout and
// engineInternals. The battery is air cooled. Only the front power electronics
// use the separate low-temperature heat exchanger shown here.
const alloy = 0xc3cbd0,
  steel = 0x89949c,
  bronze = 0xcf9047
const resin = 0x303943,
  seal = 0x171c23,
  nylon = 0xd5d9d7,
  orange = 0xf5711d
const green = 0x146959,
  blue = 0x447da1
const tau = Math.PI * 2
const sides = [-1, 1]
const at = (p) => p.map((n) => n * 0.001)

function tooling(add, section) {
  function put(name, shade, geometry, position, offset) {
    const metal = [alloy, steel, bronze].includes(shade)
    add(
      section,
      name,
      geometry.translate(...position).scale(0.001, 0.001, 0.001),
      shade,
      at(offset),
      metal ? 0.51 : 0.08,
      metal ? 0.35 : 0.47,
    )
  }
  function box(name, shade, p, d, move, bevel = 0, spin = 0) {
    const g = bevel ? new RoundedBoxGeometry(...d, 1, bevel) : new T.BoxGeometry(...d)
    if (spin) g.rotateX(spin)
    put(name, shade, g, p, move)
  }
  function spindle(name, shade, p, r, l, move, axis = 'Y', count = 16, hole = 0) {
    const g = hole
      ? new T.LatheGeometry(
          [
            [hole, -l / 2],
            [r, -l / 2],
            [r, l / 2],
            [hole, l / 2],
            [hole, -l / 2],
          ].map(([a, b]) => new T.Vector2(a, b)),
          count,
        )
      : new T.CylinderGeometry(r, r, l, count)
    if (axis === 'X') g.rotateZ(Math.PI / 2)
    if (axis === 'Z') g.rotateX(Math.PI / 2)
    put(name, shade, g, p, move)
  }
  function hose(name, shade, r, path, move) {
    const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
    put(name, shade, new T.TubeGeometry(curve, path.length * 4, r, 8), [0, 0, 0], move)
  }
  // Uncapped, tapered, mitred air ducts. Keep the two mouths open when
  // the trim, screen and filter pack are removed from the duct.
  function duct(name, shade, rows, move) {
    const vertices = [],
      index = []
    let last
    for (const [x, y, z, h, w] of rows) {
      const ring = [
        [-1, -0.79],
        [-0.72, -1],
        [0.72, -1],
        [1, -0.79],
        [1, 0.79],
        [0.72, 1],
        [-0.72, 1],
        [-1, 0.79],
      ].map(([dy, dz]) => [x, y + (dy * h) / 2, z + (dz * w) / 2])
      if (last)
        for (let j = 0; j < 8; j++) {
          const next = (j + 1) % 8
          const k = vertices.length / 3
          vertices.push(...last[j], ...ring[j], ...ring[next], ...last[next])
          index.push(k, k + 1, k + 2, k, k + 2, k + 3)
        }
      last = ring
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    g.setIndex(index)
    put(name, shade, g, [0, 0, 0], move)
  }
  return { box, spindle, hose, duct, put }
}

function batteryAir({ box, spindle, hose, duct, put }) {
  // Existing 23-blade blower center and cover lie at X693/Z-546. Its
  // removable snail housing lifts outwards before the filter cassette.
  const seat = [-382, -533, -263],
    shell = [-414, -414, -381],
    inlet = [-454, -288, -350]
  spindle('Blower inlet gasket', seal, [693, 543, -546], 68, 4, [-382, -385, -263], 'Y', 32, 59)
  // Leave the tangential discharge open on the +X side of the scroll.
  const lip = [
    [69, -28],
    [74, -28],
    [74, 28],
    [69, 28],
    [69, -28],
  ]
  put(
    'Cooling fan scroll casing',
    resin,
    new T.LatheGeometry(
      lip.map(([x, y]) => new T.Vector2(x, y)),
      36,
      Math.PI * 0.57,
      Math.PI * 1.62,
    ),
    [693, 498, -546],
    shell,
  )
  spindle('Scroll lower seal', seal, [693, 470, -546], 73, 4, shell, 'Y', 36, 66)
  duct(
    'Blower outlet cuff',
    resin,
    [
      [737, 494, -521, 57, 72],
      [758, 477, -519, 50, 79],
      [779, 470, -518, 49, 86],
    ],
    shell,
  )
  for (const [x, z] of [
    [618, -579],
    [746, -600],
    [637, -482],
  ]) {
    spindle('Fan mounting ear', resin, [x, 461, z], 13, 9, seat, 'Y', 12, 5)
    spindle('Fan isolator', seal, [x, 450, z], 10, 12, [-382, -562, -263])
    spindle('Fan fixing screw', alloy, [x, 470, z], 6, 9, [-382, -480, -263], 'Y', 6)
  }
  duct(
    'Battery air intake elbow',
    resin,
    [
      [463, 501, -553, 105, 162],
      [486, 501, -553, 105, 162],
      [526, 519, -547, 67, 135],
      [561, 550, -546, 48, 112],
      [590, 560, -546, 36, 107],
      [657, 561, -546, 34, 126],
      [700, 562, -546, 32, 133],
      [754, 556, -546, 23, 104],
    ],
    inlet,
  )
  duct(
    'Filter seal',
    seal,
    [
      [453, 501, -553, 109, 166],
      [463, 501, -553, 109, 166],
    ],
    [-500, -288, -350],
  )
  const filter = [-548, -288, -350],
    grille = [-620, -288, -350]
  for (const side of sides) {
    box('Filter cassette', resin, [447, 501 + side * 48, -553], [12, 9, 158], filter)
    box('Filter cassette', resin, [447, 501, -553 + side * 75], [12, 94, 9], filter)
    box('Air intake side clip', resin, [435, 501, -553 + side * 81], [22, 23, 8], grille)
  }
  for (let i = -11; i <= 11; i++)
    box(
      'Pleated intake filter',
      i % 2 ? 0x9aadb6 : nylon,
      [447, 501, -553 + i * 6],
      [6, 87, 5.7],
      filter,
    )
  duct(
    'Underseat vent bezel',
    seal,
    [
      [426, 501, -553, 117, 180],
      [437, 501, -553, 109, 165],
    ],
    grille,
  )
  for (let i = -5; i <= 5; i++)
    box(
      'Underseat intake grille',
      resin,
      [430, 501 + i * 10, -553],
      [10, 4, Math.abs(i) === 5 ? 136 : 162],
      grille,
    )
  for (const s of sides)
    box('Grille support', resin, [430, 501, -553 + 43 * s], [5, 107, 5], grille)
  hose(
    'Fan motor harness',
    seal,
    3,
    [
      [693, 524, -546],
      [724, 531, -600],
      [778, 521, -608],
      [803, 526, -592],
    ],
    [-278, -374, -310],
  )
  box('Fan motor connector', nylon, [805, 527, -591], [18, 14, 19], [-258, -361, -310], 2)
  const outlet = [182, -383, -73]
  duct(
    'Battery discharge duct',
    resin,
    [
      [994, 546, -276, 47, 121],
      [1030, 546, -276, 47, 121],
      [1065, 515, -270, 49, 133],
      [1144, 505, -270, 52, 178],
      [1186, 523, -270, 67, 182],
    ],
    outlet,
  )
  duct(
    'Discharge foam collar',
    seal,
    [
      [1185, 523, -270, 73, 186],
      [1199, 523, -270, 73, 186],
    ],
    [235, -383, -73],
  )
}

function batteryElectronics({ box, spindle, hose }) {
  // Fit beside the blower outlet and between the end plate and RH case
  // lip. The lid, sensor board and harness separate beyond the cell IDs.
  const base = [-72, -518, -362],
    pcb = [-59, -407, -365],
    cap = [-40, -304, -374]
  box('Battery ECU lower case', alloy, [876, 501, -546], [185, 7, 127], base, 3)
  for (const s of sides) {
    box('ECU enclosure lip', steel, [876, 515, -546 + 60 * s], [184, 23, 5], base)
    box('ECU enclosure lip', steel, [876 + 90 * s, 515, -546], [5, 23, 117], base)
    for (const d of sides) {
      const x = 876 + 80 * s,
        z = -546 + 51 * d
      spindle('ECU stand-off', bronze, [x, 509, z], 4, 10, base)
      spindle('Battery ECU lid screw', alloy, [x, 549, z], 5, 8, [-40, -255, -374], 'Y', 6)
    }
  }
  box('Battery voltage sensor board', green, [876, 515, -546], [170, 3, 112], pcb)
  for (let i = -1; i <= 1; i++) {
    const x = 866 + 38 * i
    box('Cell monitor IC', seal, [x, 522, -553], [21, 9, 31], pcb)
    for (let j = -3; j <= 3; j++)
      box('Monitor terminal', alloy, [x, 518, -553 + 4 * j], [28, 2, 1.5], pcb)
    box('Voltage sense socket', nylon, [x, 524, -504], [30, 15, 18], pcb)
    for (let j = -2; j <= 2; j++)
      box('Signal contact', bronze, [x + j * 5, 527, -494], [2, 3, 6], pcb)
    box('Harness connector', resin, [x, 524, -485], [29, 16, 15], [-165, -392, -274], 2)
    hose(
      'Signal loom',
      i === 0 ? blue : seal,
      3.5,
      [
        [x, 524, -482],
        [x, 562, -469],
        [786 + i * 8, 572, -460],
        [785 + i * 7, 572, -453],
      ],
      [-165, -392, -274],
    )
  }
  for (let i = 0; i < 4; i++) {
    spindle('ECU smoothing capacitor', blue, [947, 525, -578 + 22 * i], 7, 17, pcb)
    spindle('Capacitor cap', alloy, [947, 534, -578 + 22 * i], 6, 1, pcb)
  }
  box('Battery ECU shield', alloy, [876, 543, -546], [187, 7, 128], cap, 3)
  for (let j = -3; j <= 3; j++)
    box('Shield pressing', steel, [875 + 17 * j, 548, -546], [7, 4, 88], cap)
  const rail = [-210, -282, -53]
  box('Sense harness carrier', resin, [785, 569, 0], [18, 8, 908], rail)
  for (const s of sides)
    box(
      'Voltage sense harness',
      s === 1 ? blue : 0xb85d42,
      [785 + 4 * s, 574, 0],
      [5, 4, 897],
      rail,
    )
  for (let i = -3; i <= 3; i++) {
    box('Loom clip', nylon, [785, 573, i * 132], [23, 8, 9], rail)
    box('Battery temperature sensor', seal, [785, 543, i * 132], [8, 16, 8], [-205, -523, i * 49])
    box('Thermistor lead', resin, [785, 557, i * 132], [3, 18, 3], [-205, -523, i * 49])
  }

  // The original orange disconnect and pivot remain the two principal
  // parts. Add the locking tab, keyed receptacle and exposed contacts.
  const plug = [-407, -549, 307],
    lever = [-407, -490, 307]
  box('Service plug socket', seal, [663, 471, 548], [118, 7, 100], [-398, -654, 307], 3)
  box('Disconnect locking tab', resin, [663, 565, 527], [27, 12, 12], lever, 2)
  box('Disconnect fuse label', nylon, [663, 535, 557], [41, 2, 27], plug)
  for (let i = -2; i <= 2; i++)
    box('Handle grip rib', orange, [663 + i * 11, 568, 552], [4, 3, 27], lever)
  for (const s of sides) {
    spindle('Disconnect hinge pin', steel, [663 + 38 * s, 542, 548], 7, 51, lever, 'Z')
    box('Service plug contact', bronze, [663 + 26 * s, 473, 548], [11, 21, 23], [-407, -592, 307])
    box('Socket terminal', orange, [663 + 26 * s, 472, 548], [19, 8, 29], [-398, -654, 307])
    box('Service plug keyway', seal, [663 + 24 * s, 504, 503], [12, 49, 3], plug)
  }
  box('Interlock connector', nylon, [726, 499, 548], [20, 19, 27], [-361, -519, 297], 3)
  hose(
    'Interlock circuit',
    blue,
    3,
    [
      [730, 502, 548],
      [743, 501, 584],
      [745, 526, 600],
      [782, 529, 598],
    ],
    [-337, -481, 320],
  )
}

function powerCooling({ box, spindle, hose }) {
  const core = [-334, -34, 73]
  box('Inverter radiator core', steel, [-1923, 444, 0], [21, 151, 631], core)
  for (let i = -9; i <= 9; i++)
    box('Coolant flat tube', alloy, [-1923, 444 + 8 * i, 0], [23, 2, 636], core)
  for (let i = -47; i <= 47; i++)
    box('Radiator fin', 0x53616a, [-1923, 444, i * 6.6], [22, 148, 1.5], core)
  for (const s of sides) {
    const head = [-334, -34, 73 + 69 * s]
    box('Radiator header tank', resin, [-1923, 444, s * 332], [32, 167, 34], head, 7)
    box('Crimped header rail', alloy, [-1923, 444, s * 316], [36, 163, 5], head)
    box(
      'Lower cooler stay',
      steel,
      [-1923, 444 + s * 80, 0],
      [26, 7, 633],
      [-334, -34 + s * 46, 73],
    )
    for (let i = -5; i <= 5; i++)
      box('Header tab', steel, [-1923, 444 + i * 14, s * 320], [37, 7, 7], head)
    spindle('Cooler rubber mount', seal, [-1923, 353, s * 331], 11, 19, [-334, -95, 73 + 69 * s])
    spindle('Cooler hose spigot', resin, [-1893, 444 + 45 * s, 332 * s], 14, 35, head, 'X', 20, 10)
  }
  // Inline brushless pump. Open the volute along its shaft to expose
  // the impeller, rotor sleeve and O-ring at different slider positions.
  const motor = [23, -39, -20],
    rotor = [-81, -39, -20],
    volute = [-157, -39, -20]
  const axle = (name, c, x, r, h, move, hole = 0) =>
    spindle(name, c, [x, 616, -18], r, h, move, 'X', 30, hole)
  axle('Inverter coolant pump', resin, -1788, 41, 66, motor)
  axle('Pump flange', steel, -1824, 53, 9, motor, 20)
  axle('Pump rotor sleeve', alloy, -1809, 18, 46, rotor)
  axle('Coolant pump impeller', steel, -1835, 35, 5, rotor)
  axle('Pump spindle', bronze, -1836, 7, 21, rotor)
  for (let i = 0; i < 9; i++) {
    const a = (tau * i) / 9
    box(
      'Impeller vane',
      resin,
      [-1842, 616 + 20 * Math.cos(a), -18 + 20 * Math.sin(a)],
      [11, 29, 4],
      rotor,
      0,
      a + 0.35,
    )
  }
  axle('Pump O-ring', seal, -1829, 43, 4, [-121, -39, -20], 39)
  axle('Pump scroll', resin, -1840, 49, 22, volute, 38)
  axle('Pump cover', resin, -1854, 49, 7, volute, 13)
  axle('Pump inlet', seal, -1869, 15, 24, volute, 10)
  spindle('Pump outlet', resin, [-1840, 673, -18], 15, 37, volute, 'Y', 20, 10)
  for (let i = 0; i < 4; i++) {
    const a = (tau * (i + 0.5)) / 4
    spindle(
      'Pump housing bolt',
      alloy,
      [-1861, 616 + 43 * Math.cos(a), -18 + 43 * Math.sin(a)],
      5,
      10,
      [-221, -39, -20],
      'X',
      6,
    )
  }
  box('Pump bracket', steel, [-1775, 572, -18], [61, 9, 111], [23, -121, -20], 3)
  box('Pump electrical plug', nylon, [-1752, 616, -18], [25, 21, 36], [105, -39, -20], 3)

  // The ends land on the two open PCU collars at Z55 and Z427.
  const feed = [-133, 44, 189],
    ret = [-44, -7, 477],
    draw = [-266, -108, 16]
  hose(
    'Cooler to pump hose',
    seal,
    13,
    [
      [-1877, 399, -332],
      [-1826, 399, -330],
      [-1820, 453, -245],
      [-1871, 510, -132],
      [-1901, 575, -48],
      [-1900, 616, -18],
      [-1880, 616, -18],
    ],
    draw,
  )
  hose(
    'PCU supply hose',
    resin,
    14,
    [
      [-1840, 690, -18],
      [-1840, 743, -18],
      [-1805, 799, -18],
      [-1736, 800, -18],
      [-1711, 800, 15],
      [-1711, 800, 55],
    ],
    feed,
  )
  hose(
    'PCU return hose',
    seal,
    14,
    [
      [-1711, 800, 427],
      [-1711, 800, 463],
      [-1753, 773, 477],
      [-1821, 701, 438],
      [-1816, 553, 401],
      [-1829, 489, 332],
      [-1877, 489, 332],
    ],
    ret,
  )
  for (const [x, y, z, axis, move] of [
    [-1863, 399, -332, 'X', draw],
    [-1891, 616, -18, 'X', draw],
    [-1840, 707, -18, 'Y', feed],
    [-1711, 800, 38, 'Z', feed],
    [-1711, 800, 445, 'Z', ret],
    [-1862, 489, 332, 'X', ret],
  ]) {
    spindle('Constant-tension clamp', alloy, [x, y, z], 17, 8, move, axis, 20, 13)
    box(
      'Clamp ears',
      steel,
      [x + (axis === 'X' ? 0 : 16), y + (axis === 'X' ? 16 : 0), z],
      [8, 8, 9],
      move,
    )
  }
}

export function addHybridAncillaries(add) {
  const battery = tooling(add, 'battery')
  batteryAir(battery)
  batteryElectronics(battery)
  powerCooling(tooling(add, 'inverter'))
}
