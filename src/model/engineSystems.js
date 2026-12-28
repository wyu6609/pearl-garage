import * as T from 'three'

// A25A-FXS service assemblies from Pearl's EngineDetails, FuelDetails and
// EngineCoolant. All points and service travel use vehicle millimetres.
// Emit into Garage's existing indexed batches, never a mesh per fixing.
const vec = (p) => new T.Vector3(...p)
const X = [1, 0, 0],
  Z = [0, 0, 1]
const polymer = new Set([
  0x1b2227, 0x343d44, 0x191d21, 0x34393c, 0x588180, 0x883e32, 0x171c21, 0x30383e, 0x10161b, 0x495761,
  0x7195a2,
])

function tooling(emit, section) {
  function put(name, geometry, color, move) {
    const plastic = polymer.has(color)
    emit(
      section,
      name,
      geometry.scale(0.001, 0.001, 0.001),
      color,
      move.map((n) => n * 0.001),
      plastic ? 0.08 : 0.56,
      plastic ? 0.49 : 0.35,
    )
  }
  function box(name, mat, p, size, move, rotation) {
    const geometry = new T.BoxGeometry(...size)
    if (rotation) geometry.applyQuaternion(rotation)
    put(name, geometry.translate(...p), mat, move)
  }
  function rod(name, mat, a, b, r, move, end = r, sides = r > 12 ? 18 : 10) {
    const d = vec(b).sub(vec(a))
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())
    const geometry = new T.CylinderGeometry(end, r, d.length(), sides)
    put(name, geometry.applyQuaternion(q).translate(...vec(a).lerp(vec(b), 0.5).toArray()), mat, move)
  }
  function tube(name, mat, points, r, move, steps = points.length * 3, sides = r > 12 ? 10 : 8) {
    const path = new T.CatmullRomCurve3(points.map(vec))
    put(name, new T.TubeGeometry(path, steps, r, sides), mat, move)
  }
  return { put, box, rod, tube }
}

function manifolds({ put, rod, tube }, port) {
  const alloy = 0xb7c1c6,
    steel = 0x76838b,
    inox = 0xad967d,
    weld = 0x816449
  const rubber = 0x1b2227,
    resin = 0x343d44,
    copper = 0xcb8962
  // The eight head flanges are part of engineInternals.js. Bridge the
  // four front ports to the original curved intake moulding in engine.js.
  const fuel = [-350, 2, -520],
    intake = [-310, -265, -485]
  const outlet = [129, -827, -531],
    shield = [275, -786, -548]
  const ports = [-295, -195, -95, 5]
  for (const [i, z] of ports.entries()) {
    const step = z + 145
    const runner = [87, -624, -453 + step * 0.32]
    tube(
      'Intake runner coupler',
      resin,
      [
        [-1708, 800, z],
        [-1731, 800, z],
        [-1771, 779, z - step * 0.08],
        [-1800, 790, -269 + i * 85],
      ],
      23,
      intake,
    )
    rod('Intake clamp', steel, [-1723, 800, z], [-1715, 800, z], 25, intake)
    port.rod('Port injector', alloy, [-1747, 835, z], [-1734, 809, z], 8, fuel)
    port.rod('Injector seal', rubber, [-1743, 827, z], [-1740, 821, z], 11, fuel)
    port.box('Injector plug', resin, [-1753, 822, z], [19, 14, 19], fuel)
    // Stagger inner/outer tubes at the collector so the paths remain
    // separate until they enter its four quadrants.
    const dx = Math.abs(step) === 150 ? 19 : -19
    tube(
      'Exhaust runner',
      inox,
      [
        [-1458, 800, z],
        [-1425, 800, z],
        [-1387 + dx, 789, z - 0.13 * step],
        [-1362 + dx, 752, -145 + step * 0.46],
        [-1349 + dx, 710, -145 + Math.sign(step) * 20],
      ],
      19.5,
      runner,
    )
    rod('Exhaust socket', steel, [-1457, 800, z], [-1445, 800, z], 27, runner)
    rod('Runner weld', weld, [-1446, 800, z], [-1441, 800, z], 22, runner)
  }
  port.rod('Fuel rail', alloy, [-1747, 835, -320], [-1747, 835, 32], 10, fuel)
  for (const z of [-320, 32]) {
    port.rod('Rail union', copper, [-1747, 835, z - 6], [-1747, 835, z + 6], 12, fuel, 12, 6)
  }
  // Match the incoming tangent of the garage's 54 mm downpipe exactly.
  const flange = [-1297, 616, -138]
  const axis = vec([56, -131, 16]).normalize()
  const at = (t) => vec(flange).addScaledVector(axis, -t).toArray()
  rod('Exhaust collector', inox, [-1349, 714, -145], at(81), 52, outlet, 49)
  rod('Front catalyst', steel, at(82), at(30), 49, outlet)
  rod('Collector reducer', inox, at(30), flange, 49, outlet, 27)
  rod('Downpipe flange', alloy, at(6), at(-5), 39, outlet)
  for (const t of [32, 80]) rod('Rolled seam', alloy, at(t + 2), at(t - 2), 52, outlet)
  const wrap = new T.CylinderGeometry(55, 55, 46, 36, 1, true, -0.4, 4.8)
  wrap.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec([0, 1, 0]), axis))
  put('Manifold heat insulator', wrap.translate(...at(56)), alloy, shield)
  rod('Air fuel ratio sensor', steel, [-1355, 703, -189], [-1367, 713, -234], 10, outlet, 10, 6)
  rod('Sensor insulator', alloy, [-1367, 713, -234], [-1372, 718, -253], 7, outlet)
}

function heatExchangers({ put, box, rod, tube }) {
  const alloy = 0xb7c1c6,
    steel = 0x76838b,
    fins = 0x4e5b61
  const rubber = 0x1b2227,
    resin = 0x343d44
  // Thin stacked heat exchangers between the SE bumper beam and the
  // dedicated, lower inverter cooler. Keep the two coolant paths separate.
  const condenser = [-860, 29, 0],
    core = [-694, 29, 0]
  const shroud = [-550, 29, 0],
    fan = [-455, 29, 0]
  for (const [x, depth, height, label, move] of [
    [-2015, 11, 382, 'A/C condenser', condenser],
    [-1994, 17, 423, 'Engine radiator', core],
  ]) {
    box(label + ' core', fins, [x, 574, 0], [depth, height, 650], move)
    for (let i = -22; i <= 22; i++) {
      box(label + ' flat tube', steel, [x, 574 + (i * height) / 46, 0], [depth + 1, 2.5, 652], move)
    }
    for (let i = -48; i <= 48; i++) {
      box(label + ' fin', alloy, [x, 574, i * 6.65], [depth + 1.5, height, 0.65], move)
    }
    for (const s of [-1, 1]) {
      box(
        label + ' header',
        x === -2015 ? alloy : resin,
        [x, 574, 338 * s],
        [depth + 6, height + 4, 26],
        move,
      )
      box(label + ' stay', steel, [x, 574 + s * (height / 2 + 4), 0], [depth + 3, 8, 700], move)
    }
  }
  rod('Receiver drier', alloy, [-2014, 404, 364], [-2014, 729, 364], 12, condenser)
  // A moulded shroud with a real through-hole and a swept seven-blade rotor.
  const plate = new T.Shape()
  plate.moveTo(-325, -210).lineTo(325, -210).lineTo(325, 210).lineTo(-325, 210).closePath()
  const opening = new T.Path()
  opening.absarc(0, 0, 191, 0, 2 * Math.PI, true)
  plate.holes.push(opening)
  const mould = new T.ExtrudeGeometry(plate, { depth: 5, bevelEnabled: false, curveSegments: 18 })
  put('Fan shroud', mould.rotateY(Math.PI / 2).translate(-1984, 574, 0), resin, shroud)
  const ring = new T.CylinderGeometry(191, 191, 27, 80, 1, true)
  put('Fan throat', ring.rotateZ(Math.PI / 2).translate(-1968, 574, 0), rubber, shroud)
  for (let i = 0; i < 7; i++) {
    const path = new T.Shape()
    path.moveTo(40, -13).quadraticCurveTo(126, -35, 173, -59)
    path.quadraticCurveTo(187, -26, 183, 9).quadraticCurveTo(108, 33, 40, 10).closePath()
    const blade = new T.ExtrudeGeometry(path, { depth: 3, bevelEnabled: false, curveSegments: 6 })
    blade
      .rotateX(0.19)
      .rotateY(Math.PI / 2)
      .rotateX((i * 2 * Math.PI) / 7)
    put('Radiator fan blade', blade.translate(-1965, 574, 0), resin, fan)
  }
  rod('Fan hub', rubber, [-1979, 574, 0], [-1955, 574, 0], 49, fan, 43, 36)
  rod('Brushless fan motor', steel, [-1956, 574, 0], [-1931, 574, 0], 37, shroud)
  rod('Fan motor cap', resin, [-1932, 574, 0], [-1926, 574, 0], 30, shroud)
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5
    const p = (r) => [-1948, 574 + r * Math.cos(a), r * Math.sin(a)]
    rod('Shroud spoke', resin, p(34), p(194), 6, shroud)
    rod('Spoke mounting ear', resin, p(194), [-1980, ...p(194).slice(1)], 6, shroud)
  }
  for (const s of [-1, 1]) {
    const z = s * 338
    for (const y of [373, 774]) box('Shroud clip', resin, [-1980, y, s * 324], [12, 14, 14], shroud)
    rod('Radiator support cushion', rubber, [-1994, 792, z], [-1994, 819, z], 12, core)
  }
  const neck = [-1994, 792, -288]
  rod('Radiator filler neck', resin, neck, [-1994, 835, -288], 15, core)
  rod('Radiator cap', alloy, [-1994, 835, -288], [-1994, 846, -288], 23, core)
  for (const [label, route, move] of [
    [
      'Upper radiator hose',
      [
        [-1987, 740, -338],
        [-1940, 740, -338],
        [-1867, 721, -350],
        [-1754, 718, -347],
        [-1709, 752, -345],
        [-1684, 776, -345],
      ],
      [-380, -109, -350],
    ],
    [
      'Lower radiator hose',
      [
        [-1987, 390, 338],
        [-1959, 390, 338],
        [-1958, 314, 318],
        [-1866, 309, 206],
        [-1761, 358, -60],
        [-1724, 509, -122],
        [-1677, 597, -142],
      ],
      [-360, -409, 198],
    ],
  ]) {
    tube(label, rubber, route, 16, move)
    for (const [a, b] of [
      [0, 1],
      [route.length - 1, route.length - 2],
    ]) {
      const p = vec(route[a]),
        tangent = vec(route[b]).sub(p).normalize()
      const end = (d) => p.clone().addScaledVector(tangent, d).toArray()
      rod('Radiator hose union', resin, end(-2), end(12), 18, move)
      rod('Hose spring clip', alloy, end(12), end(20), 17, move)
    }
  }
}

function injection({ box, rod, tube }) {
  const steel = 0xb8c2ca,
    casting = 0x969fa7
  const bright = 0xe2e4dc,
    zinc = 0xb6a37e
  const seal = 0x191d21,
    resin = 0x34393c
  const clip = 0x588180
  const pump = [-80, 345, 245],
    follower = [-55, 200, 160],
    hard = [-305, 175, 290]
  const rail = [-470, -120, -410],
    hose = [-270, 275, 430]
  // Compact representation of the pump drive at the gearbox end of cam No. 2.
  const axis = (y) => [-1529, y, 94]
  rod('Fuel pump cam extension', steel, [-1529, 882, 72], [-1529, 882, 107], 9, follower)
  rod('Fuel pump drive lobe', casting, [-1529, 884, 84], [-1529, 884, 104], 11, follower)
  rod('Fuel pump roller', bright, [-1529, 901, 87], [-1529, 901, 101], 6, follower)
  rod('Fuel pump lifter', steel, axis(905), axis(918), 11, follower)
  for (const x of [-1553, -1505]) {
    box('Fuel pump mounting ear', casting, [x, 905, 87], [17, 9, 42], follower)
    box('Fuel pump carrier foot', casting, [x, 875, 70], [15, 52, 10], follower)
    rod('Fuel pump flange bolt', zinc, [x, 910, 94], [x, 917, 94], 7, pump, 7, 6)
  }
  box('Fuel pump flange', casting, axis(906), [43, 8, 32], follower)
  rod('Fuel pump base seal', seal, axis(910), axis(912), 15, pump)
  rod('High pressure fuel pump', casting, axis(912), axis(938), 16, pump, 18)
  rod('Fuel pump damper shoulder', steel, axis(938), axis(943), 18, pump, 20)
  rod('Fuel pump damper cap', bright, axis(943), axis(956), 19, pump, 18)
  rod('Fuel pump rolled seam', steel, axis(944), axis(946), 20, pump)
  rod('Fuel pump control solenoid', steel, [-1529, 919, 84], [-1529, 916, 39], 10, pump)
  box('Fuel pump connector', resin, [-1512, 918, 39], [30, 14, 15], pump)
  box('Fuel pump plug lock', clip, [-1507, 925, 39], [8, 3, 10], pump)

  // Continuation of the supply pipe. The pressure pump and the existing port
  // delivery pipe receive the same low pressure supply, upstream of the pump.
  const tee = [-1481, 928, 100]
  tube(
    'Low pressure fuel feed',
    seal,
    [
      [-1168, 571, 350],
      [-1193, 601, 333],
      [-1218, 640, 324],
      [-1260, 645, 322],
      [-1288, 659, 318],
      [-1296, 707, 281],
      [-1306, 744, 159],
      [-1325, 842, 111],
      [-1363, 892, 100],
      [-1420, 915, 100],
      tee,
      [-1505, 928, 100],
    ],
    5.5,
    hose,
  )
  rod('Fuel feed coupling', resin, [-1168, 571, 350], [-1181, 587, 341], 9, hose)
  rod('Fuel feed clip', clip, [-1175, 580, 345], [-1178, 583, 343], 10, hose)
  rod('Fuel feed tee', resin, [-1467, 928, 100], [-1494, 928, 100], 7.5, hose)
  rod('Fuel pump inlet', steel, [-1504, 928, 100], [-1520, 928, 100], 7, pump)
  rod('Fuel pump inlet clip', zinc, [-1504, 928, 100], [-1499, 928, 100], 8, hose)
  tube(
    'Port rail supply branch',
    seal,
    [
      tee,
      [-1481, 909, 101],
      [-1492, 880, 110],
      [-1541, 866, 110],
      [-1661, 866, 110],
      [-1710, 864, 106],
      [-1744, 841, 86],
      [-1747, 835, 62],
      [-1747, 835, 38],
    ],
    5.5,
    hose,
  )
  rod('Port rail quick connector', resin, [-1747, 835, 38], [-1747, 835, 60], 9, hose)
  rod('Port rail retaining clip', clip, [-1747, 835, 46], [-1747, 835, 50], 10, hose)

  // Rigid No. 1 delivery pipe with a pair of unions and head attachment.
  rod('Fuel pump outlet', steel, [-1537, 924, 96], [-1547, 924, 111], 7, pump)
  rod('Pump outlet union nut', zinc, [-1547, 924, 111], [-1559, 924, 113], 8, hard, 8, 6)
  tube(
    'High pressure fuel pipe',
    bright,
    [
      [-1558, 924, 113],
      [-1570, 917, 116],
      [-1599, 897, 100],
      [-1684, 897, 88],
      [-1711, 890, 88],
      [-1727, 850, 88],
      [-1767, 813, 75],
      [-1767, 754, 63],
      [-1767, 741, 52],
      [-1767, 741, 35],
    ],
    3.8,
    hard,
  )
  rod('Fuel pipe bracket boss', casting, [-1678, 844, 64], [-1678, 897, 64], 7, hard)
  box('Fuel pipe support', steel, [-1678, 897, 76], [12, 3, 27], hard)
  rod('Fuel pipe support bolt', zinc, [-1678, 898, 64], [-1678, 905, 64], 6, hard, 6, 6)
  rod('Fuel pipe ferrule', steel, [-1672, 897, 88], [-1684, 897, 88], 6, hard)
  rod('Direct rail union nut', zinc, [-1767, 741, 34], [-1767, 741, 46], 9, hard, 9, 6)
  rod('Direct injection rail', steel, [-1767, 741, -319], [-1767, 741, 34], 10, rail)
  rod('Direct rail end plug', casting, [-1767, 741, -323], [-1767, 741, -317], 11, rail)
  rod('Direct rail sensor seat', casting, [-1767, 741, -145], [-1782, 741, -145], 12, rail)
  rod('Direct rail pressure sensor', zinc, [-1782, 741, -145], [-1793, 741, -145], 11, rail, 11, 6)
  box('Direct rail sensor connector', resin, [-1802, 741, -145], [20, 14, 17], rail)
  box('Direct rail sensor latch', clip, [-1806, 749, -145], [8, 3, 9], rail)
  for (const z of [-295, -195, -95, 5]) {
    const move = [-291, -84, -370 + (z + 145) * 0.28]
    const along = (t) => [-1767 + t, 741 + t * 0.223, z]
    const mount = z + (z === -95 ? 17 : -17)
    rod('Direct rail mounting boss', casting, [-1775, 741, mount], [-1754, 741, mount], 8, rail)
    rod('Direct rail bolt', zinc, [-1782, 741, mount], [-1775, 741, mount], 7, rail, 7, 6)
    rod('Direct rail mounting stay', casting, [-1754, 741, mount], [-1683, 772, mount], 5, rail)
    rod('Direct rail socket', casting, along(0), along(21), 10, rail)
    rod('Direct injector O ring', seal, along(20), along(23), 9, move)
    rod('Direct injector', steel, along(22), along(72), 8.5, move)
    rod('Direct injector holder', zinc, along(28), along(35), 10, move)
    box('Direct injector connector', resin, [-1707, 744, z], [17, 17, 15], move)
    box('Direct injector latch', clip, [-1707, 735, z], [9, 3, 10], move)
    rod('Direct injector insulator', seal, along(69), along(79), 10, move, 7)
    rod('Direct injector nozzle', bright, along(79), along(139), 5, move, 3.4)
    rod('Direct injector tip seal', resin, along(133), along(136), 4, move)
    rod('Direct injector tip', steel, along(139), along(144), 3.4, move, 2)
  }
}

function waterCircuit({ put, box, rod, tube }) {
  const tau = 2 * Math.PI
  const shift = (p, n, d) => vec(p).addScaledVector(vec(n), d).toArray()
  const cast = 0xa1acb3,
    machined = 0xd0d3cf
  const zinc = 0x978865,
    steel = 0x63717b
  const seal = 0x883e32,
    rubber = 0x171c21
  const resin = 0x30383e,
    dark = 0x10161b
  const brass = 0xcc9551,
    winding = 0xb9663d
  const vane = 0x495761,
    latch = 0x7195a2
  const add = (name, mat, geo, move, p, axis = Z) => {
    if (axis !== Z)
      geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(Z), vec(axis).normalize()))
    put(name, geo.translate(...p), mat, move)
  }
  const bore = (s, r, a = 0, b = 0) => {
    const hole = new T.Path()
    hole.absarc(a, b, r, 0, tau, true)
    s.holes.push(hole)
  }
  const plate = (name, mat, s, p, normal, depth, move, segments = 8) => {
    const geo = new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: segments })
    add(name, mat, geo, move, p, normal)
  }
  const ring = (name, mat, p, axis, r, inner, depth, move) => {
    const s = new T.Shape()
    s.absarc(0, 0, r, 0, tau, false)
    bore(s, inner)
    plate(name, mat, s, p, axis, depth, move)
  }
  // Build a gasket face around an open port and its individual bosses.
  // For an X-facing casting the sketch's local u is -Z and local v is +Y.
  function flange(label, p, port, bosses, depth, move, fasteners) {
    const outline = new T.Shape()
    const disks = [[0, 0, port + 7], ...bosses.map(([y, z]) => [-z, y, 8.4])]
    for (let i = 0; i < 48; i++) {
      const a = (i * tau) / 48,
        u = Math.cos(a),
        w = Math.sin(a)
      const projection = ([x, y, r]) => x * u + y * w + r
      const [x, y, r] = disks.reduce((m, n) => (projection(m) > projection(n) ? m : n))
      outline[i ? 'lineTo' : 'moveTo'](x + r * u, y + r * w)
    }
    outline.closePath()
    bore(outline, port)
    for (const [y, z] of bosses) bore(outline, 3.55, -z, y)
    plate(label + ' flange', cast, outline, p, X, depth, move, 7)
    const sign = p[0] < -1583 ? -1 : 1
    const face = sign < 0 ? p[0] : p[0] + depth
    const gasketX = sign < 0 ? p[0] + depth : p[0] - 2
    ring(label + ' gasket', seal, [gasketX, p[1], p[2]], X, port + 4, port, 2, [
      move[0] * 0.54,
      move[1],
      move[2],
    ])
    for (const [y, z] of bosses) {
      const at = (d) => [face + sign * d, p[1] + y, p[2] + z]
      rod(label + ' screw shank', steel, at(-depth - 6), at(2), 3.2, fasteners, 3.2, 12)
      rod(label + ' washer', machined, at(0), at(1.5), 7, fasteners)
      rod(label + ' mounting bolt', zinc, at(1.5), at(7), 5.6, fasteners, 5.6, 6)
    }
  }
  // Spring clips have two raised ears. The clamp plane follows the local tangent.
  function clip(p, towards, radius, move) {
    const dir = vec(towards).sub(vec(p)).normalize()
    const mid = vec(p).addScaledVector(dir, 7)
    const q = new T.Quaternion().setFromUnitVectors(vec(Z), dir)
    ring(
      'Bypass hose spring clip',
      machined,
      mid.clone().addScaledVector(dir, -3).toArray(),
      dir.toArray(),
      radius + 1.1,
      radius - 0.2,
      6,
      move,
    )
    for (const side of [-1, 1]) {
      const rel = new T.Vector3(2 * side, radius + 2.5, side).applyQuaternion(q)
      box('Bypass clip ear', steel, mid.clone().add(rel).toArray(), [1.6, 7, 5], move, q)
    }
  }
  function hose(name, pts, r, move) {
    tube(name, rubber, pts, r, move)
    clip(pts[0], pts[1], r, move)
    clip(pts.at(-1), pts.at(-2), r, move)
  }

  // Water inlet housing 16032, four block fasteners. A radial outlet
  // carries the pump's discharge back to the block under the intake.
  const pump = [-1757, 633, -248],
    mount = [-191, -267, -482],
    cover = [-272, -267, -743]
  const drive = [-258, -267, -633],
    wheel = [-258, -267, -523],
    throat = [-258, -267, -425]
  const port = [-1702, 691, -249]
  flange(
    'Water pump block',
    port,
    17,
    [
      [35, 0],
      [-7, 35],
      [-7, -35],
      [-65, 41],
    ],
    21,
    mount,
    [-412, -267, -496],
  )
  tube(
    'Water pump discharge',
    cast,
    [port, [-1724, 691, -249], [-1750, 681, -249], [-1775, 661, -249]],
    20,
    mount,
  )
  for (const z of [-270, -229]) {
    rod('Water pump casting rib', cast, [-1702, 704, z], [-1768, 658, z], 4, mount, 5, 9)
  }
  rod('Water pump lower stay', cast, [-1700, 626, -208], [-1738, 620, -216], 7, mount, 9)
  const at = (d) => shift(pump, Z, d)
  const shell = 'Water pump cover ',
    rotor = 'Water pump rotor '
  const sleeve = (name, mat, d, e, r, inner, move) => ring(name, mat, at(d), Z, r, inner, e - d, move)
  const disk = (name, mat, d, e, r, move, top = r) => rod(name, mat, at(d), at(e), r, move, top, 24)
  disk(shell + 'motor cap', resin, -74, -67, 33, cover, 38)
  sleeve(shell + 'motor can', cast, -67, -20, 38, 34, cover)
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10
    const radial = (r, d) => [pump[0] + r * Math.cos(a), pump[1] + r * Math.sin(a), pump[2] + d]
    rod(shell + 'motor rib', cast, radial(38, -63), radial(38, -21), 2, cover, 2, 8)
    rod('Water pump stator winding', winding, radial(27, -61), radial(27, -23), 6, drive, 6, 12)
  }
  sleeve('Water pump stator core', steel, -64, -21, 34, 32.9, drive)
  sleeve('Water pump bearing', brass, -67, -58, 10, 4.25, drive)
  disk(rotor + 'shaft', machined, -66, 13, 4.1, wheel)
  disk(rotor + 'magnet', steel, -57, -23, 17.5, wheel)
  sleeve(shell + 'rear plate', cast, -20, -15, 46, 5, cover)
  sleeve(shell + 'volute', cast, -15, 16, 46, 41, mount)
  sleeve(shell + 'lip seal', seal, 16, 18, 44, 40, throat)
  sleeve(shell + 'inlet face', cast, 18, 23, 46, 18, throat)
  disk(rotor + 'backplate', vane, -12, -9, 36, wheel)
  disk(rotor + 'hub', machined, -9, 12, 11, wheel, 6)
  for (let i = 0; i < 7; i++) {
    const s = new T.Shape()
    s.moveTo(8, -2)
      .quadraticCurveTo(25, -1, 32, 16)
      .lineTo(30, 17)
      .quadraticCurveTo(22, 2, 8, 1)
      .closePath()
    const blade = new T.ExtrudeGeometry(s, { depth: 19, bevelEnabled: false, curveSegments: 9 })
    add(rotor + 'swept vane', vane, blade.rotateZ((tau * i) / 7), wheel, at(-9))
  }
  // C23, two rows of three contacts on the electric pump.
  box('Water pump C23 socket', resin, [-1791, 613, -291], [23, 25, 30], cover)
  box('Water pump C23 insulator', dark, [-1803, 613, -291], [4, 19, 24], cover)
  for (const y of [609, 617])
    for (const z of [-299, -291, -283])
      rod('Water pump C23 terminal', brass, [-1804, y, z], [-1810, y, z], 1.25, cover, 1.25, 8)
  const plug = [-383, -275, -716]
  box('Water pump C23 connector', resin, [-1816, 613, -291], [22, 21, 26], plug)
  box('Water pump connector catch', latch, [-1813, 625, -291], [17, 4, 11], plug)

  // Separate two-bolt thermostat inlet. Leave the center open so that the
  // spring, valve disc and capsule can be read from either end when separated.
  const inlet = [-258, -267, -260],
    stat = [-258, -267, -344],
    bolts = [-258, -267, -178]
  sleeve(shell + 'thermostat socket', cast, 23, 41, 24, 19, throat)
  sleeve('Thermostat seal', seal, 41, 44, 26, 18, stat)
  sleeve(shell + 'inlet flange', resin, 44, 50, 27, 19, inlet)
  sleeve(shell + 'thermostat housing', resin, 50, 82, 23, 19, inlet)
  disk('Thermostat valve disc', machined, 42, 44, 18.5, stat)
  disk('Thermostat wax capsule', brass, 30, 57, 7, stat)
  disk('Thermostat valve stem', machined, 55, 78, 2.8, stat)
  const helix = Array.from({ length: 81 }, (_, i) => {
    const a = (i * tau * 5) / 80
    return [pump[0] + 14 * Math.cos(a), pump[1] + 14 * Math.sin(a), pump[2] + 45 + (i * 28) / 80]
  })
  tube('Thermostat return spring', machined, helix, 1.35, stat, 80, 6)
  rod('Thermostat bridge', steel, [-1775, 633, -174], [-1739, 633, -174], 3, stat)
  for (const sign of [-1, 1]) {
    const seat = (d) => [-1757 + sign * 28, 633 + sign * 13, pump[2] + d]
    rod(shell + 'thermostat boss', cast, seat(21), seat(42), 8, throat)
    rod(shell + 'thermostat ear', resin, seat(42), seat(51), 8, inlet)
    rod('Thermostat screw shank', steel, seat(31), seat(52), 3, bolts)
    rod('Thermostat mounting bolt', zinc, seat(51), seat(57), 5.6, bolts, 5.6, 6)
  }
  const lower = [-1677, 597, -142],
    upper = [-1684, 776, -345]
  tube(
    shell + 'lower hose elbow',
    resin,
    [at(81), [-1757, 633, -155], [-1740, 627, -142], [-1712, 615, -142], [-1692, 602, -142], lower],
    17,
    inlet,
  )
  // No. 7 leaves the thermostat near the manifold. Preserve space around
  // the separate inverter pump at (-1790,616,-18).
  const frontBypass = [-360, -147, -199]
  rod(shell + 'bypass union', resin, [-1757, 654, -181], [-1757, 662, -181], 9, inlet)
  hose(
    'Water bypass hose No. 7',
    [
      [-1757, 659, -181],
      [-1757, 679, -181],
      [-1752, 697, -160],
      [-1748, 702, -114],
      [-1748, 702, -93],
    ],
    8.5,
    frontBypass,
  )
  tube(
    'Water bypass pipe No. 2',
    steel,
    [
      [-1748, 702, -96],
      [-1748, 702, -68],
      [-1741, 694, -28],
      [-1730, 693, 20],
      [-1720, 715, 40],
      [-1720, 759, 40],
    ],
    7,
    frontBypass,
  )
  ring('Intake bypass pipe collar', zinc, [-1720, 752, 40], [0, 1, 0], 9, 6, 7, frontBypass)

  // The head has separate radiator and heater takeoffs on opposite faces.
  const hot = [-200, -91, -670]
  flange(
    'Engine water outlet',
    [-1701, 786, -345],
    13,
    [
      [26, -11],
      [-22, -12],
      [-19, 14],
    ],
    12,
    hot,
    [-305, -91, -670],
  )
  rod('Engine water outlet neck', resin, upper, [-1693, 786, -345], 15, hot, 16)
  tube(
    'Engine water outlet branch',
    resin,
    [
      [-1699, 786, -345],
      [-1715, 774, -345],
      [-1718, 749, -337],
      [-1718, 733, -337],
    ],
    8,
    hot,
  )
  hose(
    'Water outlet bypass hose',
    [
      [-1718, 733, -337],
      [-1718, 718, -337],
      [-1725, 707, -321],
      [-1725, 707, -300],
    ],
    8,
    hot,
  )
  tube(
    'Water bypass pipe No. 3',
    steel,
    [
      [-1725, 707, -302],
      [-1725, 707, -230],
      [-1725, 725, -159],
      [-1725, 729, -77],
      [-1728, 729, -40],
      [-1740, 750, -39],
    ],
    6,
    frontBypass,
  )
  rod('Intake bypass pipe socket', resin, [-1740, 750, -39], [-1751, 772, -39], 7, frontBypass)
  // Stop at the manifold-side attachment points. The small external
  // branches to the EGR and throttle hardware are outside this assembly.
  for (const [z, x, y, anchor] of [
    [40, -1720, 746, 15],
    [-39, -1742, 749, -19],
  ]) {
    const seat = [x, 771, anchor]
    rod('Water bypass pipe mounting tab', steel, [x, y, z], seat, 6, frontBypass)
    rod('Water bypass pipe support', resin, seat, [x, 779, anchor], 8, frontBypass)
    rod(
      'Water bypass retainer bolt',
      zinc,
      [x - 5, 771, anchor],
      [x - 11, 771, anchor],
      6,
      frontBypass,
      6,
      6,
    )
  }

  // The flow-shutting valve is inline with the heater inlet. A second
  // quick coupling on a separate pipe returns to the bypass outlet.
  const rear = [95, -223, 431],
    flow = [216, -230, 583],
    back = [138, -303, 691]
  flange(
    'Water bypass outlet',
    [-1477, 797, 55],
    12,
    [
      [25, 7],
      [-23, 10],
      [-19, -9],
    ],
    13,
    rear,
    [212, -205, 413],
  )
  rod('Water bypass outlet casting', cast, [-1467, 797, 55], [-1449, 797, 55], 20, rear, 19)
  const heater = [312, -269, 496]
  const bracket = [132, -215, 508]
  box('Water hose clamp bracket', steel, [-1408, 794, 72], [116, 4, 13], bracket)
  box('Water hose bracket web', steel, [-1408, 788, 67], [116, 11, 3], bracket)
  box('Water hose bracket upright', steel, [-1465, 800, 74], [7, 46, 7], bracket)
  for (const y of [785, 815]) {
    rod('Water hose bracket foot', cast, [-1479, y, 72], [-1468, y, 72], 6, rear)
    rod('Water hose bracket bolt', zinc, [-1462, y, 72], [-1457, y, 72], 5.5, bracket, 5.5, 6)
  }
  for (const supply of [true, false]) {
    const y = supply ? 814 : 793,
      z = supply ? 51 : 101
    const atX = (x) => [x, y, z]
    const move = supply ? flow : back
    const label = supply ? 'Heater inlet' : 'Heater return'
    const foot = (x) => [x, supply ? 806 : 778, supply ? 51 : 83]
    tube(
      label + ' outlet stub',
      resin,
      [[-1456, 797, 55], [-1448, supply ? 806 : 778, supply ? 51 : 67], foot(-1431), foot(-1420)],
      10,
      rear,
    )
    hose(
      supply ? 'Water bypass valve hose' : 'Heater return bypass hose',
      [foot(-1422), foot(-1406), atX(-1384), atX(-1368)],
      12,
      move,
    )
    rod(
      supply ? 'Flow shutting valve' : 'Heater return pipe No. 2',
      resin,
      atX(-1371),
      atX(-1325),
      supply ? 16 : 10,
      move,
    )
    ring(label + ' joint rib', steel, atX(-1368), X, supply ? 18 : 12, 9, 3, move)
    if (supply) {
      rod('Bypass valve actuator', resin, atX(-1348), [-1348, 838, 51], 13, move)
      rod('Bypass valve actuator rim', dark, [-1348, 836, 51], [-1348, 842, 51], 14, move)
      box('Bypass valve socket', resin, [-1348, 830, 68], [17, 13, 20], move)
      box('Bypass valve electrical connector', latch, [-1348, 830, 84], [15, 12, 15], [227, -220, 623])
    }
    const x = supply ? -1356 : -1370
    rod(label + ' support strap', steel, atX(x), [x, 794, 72], 5, move)
    rod(label + ' bracket bolt', zinc, [x, 795, 72], [x, 802, 72], 5, move, 5, 6)
    rod(label + ' spigot', resin, atX(-1327), atX(-1308), 10, move)
    rod(label + ' quick connector', resin, atX(-1319), atX(-1298), 14, heater)
    ring(label + ' retaining clip', machined, atX(-1316), X, 15.5, 13.5, 3, heater)
    tube(
      label + ' hose to bulkhead',
      rubber,
      [atX(-1300), atX(-1289), [-1275, y + 6, z + 4], [-1254, y + 8, z + 4]],
      12,
      heater,
    )
  }

  // Cabin side of JPP 87H466A. The 87107A heater radiator and its two
  // crimped pipes stay together. Both tubes clear the transverse brake
  // lines above them before sweeping around the driver's edge of the core.
  const core = [399, 137, -218],
    retainer = [318, 113, 70]
  const cx = -1020,
    left = -123,
    right = 85,
    rows = 26
  const center = (left + right) / 2
  for (const y of [642, 766]) {
    const top = y > 700
    rod('Cabin heater header', cast, [cx, y, left - 3], [cx, y, right + 8], 11, core)
    box(
      'Cabin heater header seam',
      machined,
      [cx, top ? 757 : 651, center],
      [24, 2.2, right - left + 8],
      core,
    )
    rod('Cabin heater end cap', steel, [cx, y, left - 5], [cx, y, left - 3], 11.3, core)
    ring('Cabin heater pipe crimp', machined, [cx, y, right + 4], Z, 11.5, 8.1, 8, core)
  }
  // Each fold is a single double-sided sheet with a sharp crease instead
  // of a closed extrusion. Retain the gaps between all 27 flat tubes.
  const pleats = [],
    indices = []
  for (let i = 0; i <= rows; ++i) {
    const z = left + i * 8
    box('Cabin heater flat tube', cast, [cx, 704, z], [21, 106, 2], core)
    if (i === rows) break
    for (let j = 0; j < 32; j++) {
      const n = pleats.length / 3
      for (const k of [j, j + 1]) {
        const y = 651.5 + (k * 104.6) / 32
        const edge = z + (k % 2 ? 7.08 : 0.92)
        pleats.push(cx - 9.5, y, edge, cx + 9.5, y, edge)
      }
      indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3)
    }
  }
  const fins = new T.BufferGeometry()
  fins.setAttribute('position', new T.Float32BufferAttribute(pleats, 3))
  fins.setIndex(indices)
  fins.computeVertexNormals()
  put('Cabin heater core', fins, steel, core)
  for (const z of [left - 2, right + 2])
    box('Cabin heater side rail', machined, [cx, 704, z], [24, 111, 2], core)

  // The two original hose ends are staggered across the Pearl dash panel.
  // Orient the common grommets on those centers, keeping two real bores.
  const span = Math.hypot(25, 10.5),
    phi = Math.atan2(10.5, 25)
  function grommet(label, x, r, depth, mat, move) {
    const outline = new T.Shape()
    outline.absarc(25, 10.5, r, phi - Math.PI / 2, phi + Math.PI / 2, false)
    outline.absarc(-25, -10.5, r, phi + Math.PI / 2, phi + (3 * Math.PI) / 2, false)
    outline.closePath()
    for (const sign of [1, -1]) bore(outline, 8.6, sign * 25, sign * 10.5)
    plate(label, mat, outline, [x, 811.5, 80], X, depth, move)
  }
  grommet('Cabin heater dash grommet', -1249, 16, 7, rubber, [254, -85, 235])
  grommet('Cabin heater pipe grommet', -1229, 21, 8, dark, [270, 18, 152])
  grommet('Cabin heater pipe clamp', -1217, 12, 6, resin, retainer)
  for (const sign of [-1, 0, 1]) {
    const d = sign * (span + 10)
    box(
      'Cabin heater clamp tab',
      resin,
      [-1214, 811.5 + d * Math.sin(phi), 80 - d * Math.cos(phi)],
      [10, 5, 5],
      retainer,
    )
  }
  for (const inlet of [true, false]) {
    const y = inlet ? 822 : 801,
      z = inlet ? 55 : 105
    const neck = (x) => [x, y, z]
    const pipe = inlet
      ? [
          [-1184, 808, 55],
          [-1155, 765, 60],
          [-1110, 745, 74],
          [-1071, 731, 111],
          [-1040, 711, 119],
          [cx, 683, 120],
          [cx, 655, 118],
          [cx, 642, 110],
          [cx, 642, 92],
        ]
      : [
          [-1183, 796, 105],
          [-1153, 779, 105],
          [-1108, 778, 106],
          [-1061, 781, 114],
          [-1035, 775, 123],
          [cx, 766, 117],
          [cx, 766, 92],
        ]
    const name = inlet ? 'Cabin heater inlet pipe' : 'Cabin heater return pipe'
    tube(
      name,
      machined,
      [neck(-1262), neck(-1254), neck(-1235), neck(-1207), ...pipe],
      8.5,
      core,
      48,
      10,
    )
    ring('Cabin heater pipe bead', machined, neck(-1254), X, 10, 8.3, 3, core)
    ring('Cabin heater hose clip', steel, neck(-1266), X, 13.4, 11.7, 7, heater)
    for (const side of [-1, 1])
      box(
        'Cabin heater hose clip ear',
        steel,
        [-1262.5 + side * 1.5, y + 15, z + side * 2],
        [4, 7, 1.8],
        heater,
      )
  }
}

export function addEngineSystems(add) {
  const fuel = tooling(add, 'fuel')
  const cooling = tooling(add, 'cooling')
  manifolds(tooling(add, 'manifold'), fuel)
  injection(fuel)
  heatExchangers(cooling)
  waterCircuit(cooling)
}
