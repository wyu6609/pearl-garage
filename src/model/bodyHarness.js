import * as T from 'three'
import { hub, axis } from './steering.js'
import { rear } from './liftgate.js'
import { shape } from './surface.js'

// Inspection model in mm, +X aft and +Z driver side. Connector populations,
// insulation colours and fuse positions are illustrative, not a service pinout.
// The orange traction harness is separate (hybridLayout.js).
const black = 0x191d23,
  tape = 0x30363c,
  nylon = 0xd7dacf,
  blue = 0x5582ad,
  steel = 0xa4b1bd,
  brass = 0xc59a53,
  charcoal = 0x404953,
  red = 0xba353e
const wires = [0x478bbf, 0xc95463, 0xe6dcc3, 0x53a884]
const up = new T.Vector3(0, 1, 0),
  forward = new T.Vector3(1, 0, 0)
const v = (p) => new T.Vector3(...p)
const body = [0, 0.55, 0],
  battery = [0.53, 0.65, -0.44]
const signs = [-1, 1]
// Unplug at the kick panels. The dashboard follows its carrier while each
// sill loom peels outward, clear of the seat rails and rear belt anchors.
const dash = (z) => [-0.22, 1.07, 0.08 * z]
const sill = (s) => [0, 0.55, s * 0.245]

function tools(add, sheath, base = body) {
  function put(name, g, color, move = base) {
    const metal = color === steel || color === brass
    add(
      'wiring',
      name,
      g.scale(0.001, 0.001, 0.001),
      color,
      move,
      metal ? 0.51 : 0.08,
      metal ? 0.35 : 0.5,
    )
  }
  const box = (name, color, p, size, move) =>
    put(name, new T.BoxGeometry(...size).translate(...p), color, move)
  function disc(name, color, p, r, h, move, dir = up, sides = 10) {
    const g = new T.CylinderGeometry(r, r, h, sides)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, dir)).translate(...p)
    put(name, g, color, move)
  }

  // A local +X axis keeps locking tabs, insulation fan-out and the terminal
  // face on the last tangent of each loom, including vertical connections.
  function plug(name, end, dir, shell, move) {
    const rotation = new T.Quaternion().setFromUnitVectors(forward, dir)
    function part(g, color) {
      put(name, g.applyQuaternion(rotation).translate(...end), color, move)
    }
    const block = (color, x, y, z, w, h, d) =>
      part(new T.BoxGeometry(w, h, d).translate(x, y, z), color)
    block(shell, -13, 0, 0, 21, 17, 26)
    block(black, -2, 0, 0, 5, 13, 22)
    block(shell, -6, 0, 0, 4, 20, 29)
    block(charcoal, -14, 10, 0, 15, 3, 10)
    block(shell, -19, 12, 0, 5, 3, 10)
    for (const [i, color] of wires.entries()) {
      const z = (i - 1.5) * 5
      const path = new T.CatmullRomCurve3(
        [
          [-55, 0, z * 0.4],
          [-43, i % 2 ? 2 : -2, z * 0.65],
          [-32, i % 2 ? 3 : -3, z],
          [-22, 0, z],
        ].map(v),
      )
      part(new T.TubeGeometry(path, 5, 1.5, 5), color)
      block(brass, 0, 0, z, 2, 3, 2.4)
    }
  }

  // The last station is the mating face. End the tape before it so the
  // free conductors enter the back of the housing without doubling back.
  function run(name, r, stations, shell, clips = [], move = base, color = sheath) {
    const points = stations.map(v)
    if (shell) {
      const end = points.at(-1),
        dir = end.clone().sub(points.at(-2)).normalize()
      plug(name, end.toArray(), dir, shell, move)
      end.addScaledVector(dir, -53)
    }
    const path = new T.CatmullRomCurve3(points)
    put(name, new T.TubeGeometry(path, points.length * 5, r, 8), color, move)
    for (const t of clips) {
      const p = path.getPointAt(t),
        dir = path.getTangentAt(t)
      disc(name, tape, p.toArray(), r + 1.6, 30, move, dir)
      disc(name, charcoal, p.toArray(), r + 3, 8, move, dir)
      const normal = up.clone().addScaledVector(dir, -dir.y)
      if (normal.length() < 0.3) normal.crossVectors(dir, forward)
      normal.normalize()
      disc(name, steel, p.addScaledVector(normal, -r - 4).toArray(), 5, 8, move, normal, 6)
    }
  }
  // The short pigtails inside doors use smaller sealed plugs. The keyed
  // mating face and locking tab follow the last length of wire.
  function lead(name, stations, move, terminal = nylon, radius = 4.7) {
    const points = stations.map(v)
    const path = new T.CatmullRomCurve3(points)
    put(name, new T.TubeGeometry(path, points.length * 3, radius, 6), sheath, move)
    if (!terminal) return
    const end = points.at(-1)
    const q = new T.Quaternion().setFromUnitVectors(forward, end.clone().sub(points.at(-2)).normalize())
    function block(color, x, y, w, h, d) {
      put(
        name,
        new T.BoxGeometry(w, h, d)
          .translate(x, y, 0)
          .applyQuaternion(q)
          .translate(...end.toArray()),
        color,
        move,
      )
    }
    block(terminal, -10, 0, 18, 14, 20)
    block(tape, -1, 0, 3, 11, 16)
    block(steel, -11, 8, 10, 3, 7)
  }
  return { box, disc, run, put, lead }
}

function junctionBlock({ box, disc }) {
  const junction = 'Instrument panel junction block · Body ECU'
  box(junction, nylon, [-761, 830, 622], [151, 154, 101])
  box(junction, charcoal, [-761, 830, 566], [139, 137, 15])
  for (const x of [-837, -685]) {
    box(junction, steel, [x, 848, 625], [26, 56, 8])
    for (const y of [830, 865]) disc(junction, steel, [x, y, 632], 7, 8, undefined, v([0, 0, 1]), 6)
  }
  for (const z of [595, 627, 659])
    for (const y of [797, 852]) {
      box(junction, tape, [-682, y, z], [10, 43, 27])
      box(junction, y === 797 ? blue : nylon, [-675, y, z], [12, 37, 22])
      for (const h of [-12, -4, 4, 12]) box(junction, black, [-668, y + h, z], [3, 4, 14])
    }

  // Outboard locking connectors, paired wire boots and moulded case ribs.
  for (const [x, y] of [
    [-761, 830],
    [-810, 882],
  ]) {
    box(junction, tape, [x, y, 675], [33, 28, 8])
    box(junction, blue, [x, y, 680], [28, 23, 10])
    disc(junction, black, [x, y, 688], 11, 13, undefined, v([0, 0, 1]))
  }
  for (let i = 0; i < 5; i++) box(junction, nylon, [-731 + i * 9, 846, 674], [4, 102, 7])
  box(junction, tape, [-785, 785, 674], [77, 26, 3])
  for (let i = 0; i < 12; i++) box(junction, nylon, [-816 + i * 5, 785, 676], [i % 3 ? 1.5 : 3, 15, 2])

  const fuse = 'Cabin fuse panel · Mini blade fuses'
  box(fuse, tape, [-761, 749, 622], [148, 14, 100])
  const caps = [0xb56542, red, 0xe2b632, blue, 0x429f75, red]
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 3; j++) {
      const x = -821 + i * 13,
        z = 595 + j * 27
      box(fuse, black, [x, 741, z], [11, 4, 20])
      if (i === 7 && j === 2) continue
      for (const s of signs) box(fuse, brass, [x, 737, z + s * 5], [2, 11, 3.5])
      box(fuse, caps[(i * 5 + j * 2) % caps.length], [x, 728, z], [8, 10, 16])
    }
  box('Cabin fuse cover', black, [-761, 717, 622], [155, 7, 105])
  for (const s of signs) box('Cabin fuse cover', tape, [-761, 730, 622 + s * 51], [155, 25, 4])
  for (let i = -3; i <= 3; i++) box('Cabin fuse cover', tape, [-761 + 19 * i, 713, 622], [4, 3, 72])
}

function dashboard({ box, run, put }) {
  run(
    'Firewall · Instrument panel harness',
    14,
    [
      [-1210, 835, 361],
      [-1114, 829, 375],
      [-990, 875, 468],
      [-899, 856, 579],
      [-831, 847, 620],
    ],
    null,
    [0.2, 0.67],
  )
  run(
    'Cross-dash harness',
    15,
    [
      [-768, 895, 611],
      [-813, 939, 522],
      [-823, 955, 394],
      [-825, 956, 196],
      [-819, 940, 0],
      [-831, 934, -206],
      [-845, 912, -506],
      [-829, 877, -665],
    ],
    null,
    [0.11, 0.25, 0.39, 0.52, 0.71, 0.91],
  )
  run(
    'Combination meter',
    9,
    [
      [-823, 955, 394],
      [-844, 1011, 393],
      [-840, 1065, 397],
      [-763, 1071, 397],
    ],
    nylon,
  )
  run(
    'Power switch',
    6,
    [
      [-825, 956, 196],
      [-760, 923, 197],
      [-694, 963, 195],
      [-606, 965, 195],
    ],
    blue,
  )
  run(
    'Multimedia display',
    9,
    [
      [-819, 940, 0],
      [-802, 1040, 18],
      [-767, 1160, 16],
      [-658, 1176, 0],
    ],
    nylon,
    [0.41],
  )
  run(
    'Climate control panel',
    7,
    [
      [-819, 940, 0],
      [-770, 874, -40],
      [-701, 874, -38],
      [-614, 885, -38],
    ],
    blue,
  )
  run(
    'Blower and HVAC',
    8,
    [
      [-845, 912, -506],
      [-882, 864, -495],
      [-861, 767, -484],
      [-760, 758, -484],
    ],
    nylon,
    [0.48],
  )
  run(
    'Console and shift interlock',
    7,
    [
      [-819, 940, 0],
      [-861, 754, 34],
      [-809, 571, 62],
      [-548, 514, 58],
      [-378, 524, 18],
      [-346, 673, 18],
    ],
    nylon,
    [0.21, 0.5, 0.72],
  )
  const dlc = 'DLC3 · Diagnostic socket'
  run(dlc, 7, [
    [-694, 797, 595],
    [-624, 767, 584],
    [-615, 719, 563],
    [-614, 692, 563],
  ])
  box(dlc, nylon, [-614, 686, 563], [24, 18, 46])
  box(dlc, black, [-614, 677, 563], [18, 3, 41])
  for (const s of signs)
    for (let k = 0; k < 8; k++) box(dlc, brass, [-614 + s * 4, 675, 545.5 + k * 5], [2, 2, 2])
  // Concentric open slip-ring carrier aligned to the steering hub and shaft.
  const spiral = 'Steering column · Spiral cable'
  const center = hub.clone().multiplyScalar(1000).addScaledVector(axis, -74)
  const q = new T.Quaternion().setFromUnitVectors(v([0, 0, 1]), axis)
  for (const [radius, r, color, x] of [
    [49, 10, tape, 0],
    [36, 6, black, 0],
    [45, 3, nylon, 10],
    [53, 2, charcoal, 10],
  ]) {
    put(
      spiral,
      new T.TorusGeometry(radius, r, 6, 32)
        .applyQuaternion(q)
        .translate(...center.clone().addScaledVector(axis, x).toArray()),
      color,
    )
  }
  run(
    spiral,
    8,
    [
      [-823, 955, 394],
      [-752, 928, 427],
      [-657, 949, 431],
      [-565, 984, 427],
    ],
    nylon,
    [0.32],
  )
  run(
    'Combination switch · Wipers and lights',
    6,
    [
      [-752, 928, 427],
      [-729, 971, 365],
      [-676, 997, 337],
      [-575, 1014, 341],
    ],
    blue,
  )
}

function sides({ disc, run }, s, { box }, dashRun) {
  const side = s > 0 ? 'Left ' : 'Right '
  const yoke = s > 0 ? [-761, 830, 667] : [-829, 877, -665]
  const route = (name, r, points, shell, clips) =>
    run(
      side + name,
      r,
      points.map(([x, y, z]) => [x, y, z * s]),
      shell,
      clips,
    )
  const foot = [-818, 754, 721 * s]
  dashRun(side + 'kick panel junction', 11, [yoke, [-803, 820, 712 * s], foot])
  box(side + 'kick panel junction', nylon, foot, [62, 85, 40])
  for (let i = -1; i <= 1; i++)
    box(side + 'kick panel junction', i ? charcoal : blue, [-783, 754 + i * 25, 721 * s], [16, 20, 31])
  route(
    'front door connector',
    9,
    [
      [-818, 754, 721],
      [-812, 754, 750],
      [-795, 754, 823],
    ],
    nylon,
  )
  route(
    'sill and rear body harness',
    11,
    [
      [-818, 754, 721],
      [-839, 638, 726],
      [-756, 475, 713],
      [-635, 434, 707],
      [-314, 430, 705],
      [161, 430, 705],
      [473, 442, 728],
      [782, 501, 733],
      [970, 651, 739],
      [1188, 773, 745],
      [1268, 807, 673],
      [1343, 822, 587],
      [1540, 834, 582],
      [1771, 757, 635],
      [1920, 803, 709],
    ],
    null,
    [0.065, 0.16, 0.25, 0.36, 0.46, 0.56, 0.65, 0.77, 0.85, 0.95],
  )
  route(
    'rear door connector',
    8,
    [
      [161, 430, 705],
      [166, 520, 744],
      [175, 682, 755],
      [214, 754, 823],
    ],
    blue,
    [0.36, 0.63],
  )
  route(
    'front seat harness',
    7,
    [
      [-314, 430, 705],
      [-310, 404, 588],
      [-284, 401, 451],
      [-220, 433, 444],
    ],
    nylon,
    [0.26],
  )
  // Approach the 73 mm retaining ring from the front. The top of the
  // sender sits just underneath the bench and has no room for a top plug.
  route(
    'fuel level sender',
    6,
    [
      [473, 442, 728],
      [470, 402, 663],
      [468, 404, 565],
      [455, 404, 453],
      [449, 405, 348],
      [518, 410, 339],
    ],
    nylon,
    [0.2, 0.56],
  )
  route(
    'rear lamp connector',
    7,
    [
      [1920, 803, 709],
      [1932, 932, 743],
      [1991, 1118, 762],
      [2074, 1166, 766],
    ],
    blue,
    [0.19, 0.55],
  )
  route(
    'liftgate feed',
    8,
    [
      [1920, 803, 709],
      [1938, 1045, 694],
      [1893, 1315, 645],
      [1762, 1499, 566],
      [1717, 1533, 425],
      [1803, 1541, 340],
    ],
    nylon,
    [0.13, 0.36, 0.59, 0.76],
  )
  disc(side + 'liftgate entry seal', black, [1803, 1541, s * 340], 19, 9, undefined, forward)
}

// The removable harnesses lift clear of the sill loom at the four bellows.
// Match the stations in sideDoorParts and the switch shelf on each card.
function door({ lead, disc }, s, back) {
  const move = [back ? 0.14 : -0.14, 0.66, s * 0.28]
  const label = (s > 0 ? 'Left ' : 'Right ') + (back ? 'rear' : 'front') + ' door · '
  const branch = (name, points, terminal, r) =>
    lead(
      label + name,
      points.map(([x, y, z]) => [x, y, z * s]),
      move,
      terminal,
      r,
    )
  const x = back ? 214 : -795
  const speaker = back ? 375 : -645
  const rail = back ? 564 : -257
  const latch = back ? 877 : 154
  const start = [x, 754, 823],
    audio = [speaker, 742, 790],
    split = [rail, 734, 783]
  const motor = [rail - 171, 738, 789]
  const bend = [x + 84, 756, 798]
  const shelf = back ? 528 : s > 0 ? -427 : -424
  branch(
    'Latch actuator',
    [start, bend, audio, motor, split, [latch - 133, 739, 795], [latch - 47, back ? 745 : 835, 823]],
    nylon,
    7,
  )
  for (let i = 0; i < 6; i++)
    disc(
      label + 'Hinge boot',
      i % 2 ? black : tape,
      [x + i * 7, 754, 821 * s],
      i % 2 ? 13 : 16,
      7,
      move,
      forward,
      8,
    )
  branch('Speaker', [audio, [speaker + 21, 715, 785], [speaker, 679, 796]], blue)
  branch('Window lift motor', [motor, [rail - 192, 773, 787], [rail - 220, 834, 817]], blue)
  branch('Window switch', [split, [shelf + 60, 748, 768], [shelf + 4, 773, 719], [shelf, 820, 709]])
  if (!back)
    branch(
      'Mirror adjustment and turn signal',
      [
        bend,
        [-734, 879, 792],
        [-727, 1007, 797],
        [-704, 1104, 855],
        [-686, 1151, 965],
        [-627, 1205, 982],
      ],
      blue,
    )
}

function liftgate({ lead, disc }) {
  // Follow the back door stamping and its two roof conduits. Using the
  // body surface transform here accounts for the taper and tail rake.
  const point = (z, y, d) =>
    shape(rear(y / 1000, z / 1000) + d / 1000, y / 1000, z / 1000).map((n) => n * 1000)
  const move = [0.36, 0.72, 0]
  const branch = (name, stations, shell, r) => lead('Liftgate · ' + name, stations, move, shell, r)
  for (const s of signs) {
    const side = s > 0 ? 'Left ' : 'Right '
    const upper = [1884, 1531, 340 * s],
      outer = point(610 * s, 1272, -53)
    const lower = point(267 * s, 1244, -49)
    branch(
      side + 'perimeter harness',
      [
        [1803, 1541, 340 * s],
        [1842, 1560, 340 * s],
        upper,
        point(610 * s, 1528, -39),
        point(660 * s, 1425, -41),
        point(683 * s, 1322, -53),
        outer,
        point(484 * s, 1250, -47),
        lower,
        point(0, 1248, -59),
      ],
      null,
      7,
    )
    disc(
      'Liftgate · ' + side + 'roof boot',
      black,
      [1816, 1550, 340 * s],
      14,
      29,
      move,
      v([1, 0.55, 0]).normalize(),
    )
    branch(side + 'reverse lamp', [outer, point(576 * s, 1232, -50), point(542 * s, 1209, -50)], blue)
    branch(side + 'plate lamp', [
      lower,
      point(238 * s, 1151, -55),
      point(207 * s, 1095, -25),
      point(207 * s, 1095, 27),
    ])
    if (s < 0) {
      branch('Rear wiper motor', [lower, point(-252, 1300, -61), point(-167, 1318, -35)], blue)
      branch('High-mounted stop lamp', [
        upper,
        [1861, 1557, -225],
        [1869, 1571, -56],
        [1912, 1584, 0],
        shape(1.97, 1.585, 0).map((n) => n * 1000),
      ])
    } else {
      branch('Lock actuator', [
        lower,
        point(310, 1119, -51),
        point(244, 1052, -53),
        point(227, 805, -53),
        point(29, 739, -47),
        point(0, 736, -31),
      ])
    }
  }
  branch(
    'Backup camera',
    [
      point(0, 1248, -59),
      point(56, 1175, -55),
      point(77, 1095, -17),
      point(77, 1095, 12),
      point(77, 1095, 63),
    ],
    black,
  )
}

function roof({ run }) {
  run(
    'A-pillar and headliner harness',
    8,
    [
      [-810, 882, 677],
      [-820, 902, 710],
      [-888, 957, 717],
      [-938, 1103, 738],
      [-815, 1217, 701],
      [-565, 1387, 660],
      [-338, 1523, 596],
      [-237, 1569, 386],
      [-228, 1570, 113],
      [-224, 1554, 0],
    ],
    nylon,
    [0.1, 0.23, 0.42, 0.64, 0.83],
  )
  run(
    'Roof rail · Rear dome lamp',
    6,
    [
      [-338, 1523, 596],
      [-105, 1565, 596],
      [128, 1587, 596],
      [432, 1602, 594],
      [716, 1607, 594],
      [803, 1611, 582],
      [897, 1632, 406],
      [902, 1630, 120],
      [903, 1620, 0],
    ],
    nylon,
    [0.12, 0.31, 0.54, 0.74, 0.89],
  )
  run(
    'Rearview mirror and front camera',
    5,
    [
      [-228, 1570, 113],
      [-292, 1552, 39],
      [-390, 1514, 0],
    ],
    black,
  )
}

function auxiliary({ box, disc, run }) {
  const label = 'Auxiliary battery · 12 V'
  const p = [1885, 676, -623]
  box(label, black, p, [208, 166, 168], battery)
  box(label, tape, [1885, 756, -623], [214, 17, 173], battery)
  box(label, black, [1885, 768, -623], [197, 9, 157], battery)
  box(label, charcoal, [1885, 592, -623], [222, 10, 181], battery)
  box(label, nylon, [1885, 773, -635], [104, 2, 70], battery)
  for (let i = -2; i <= 2; i++)
    box(label, tape, [1885, 775, -635 + i * 10], [i === 2 ? 55 : 83, 2, 4], battery)
  for (const s of signs) {
    const x = 1885 + s * 76
    disc(label, steel, [x, 776, -571], 10, 20, battery)
    disc(label, steel, [x, 781, -571], 15, 9, battery)
    box(label, tape, [1885, 678, -623 + s * 86], [19, 177, 5], battery)
    disc(label, steel, [1885, 786, -623 + s * 82], 6, 8, battery, up, 6)
  }
  box(label, charcoal, [1885, 779, -623], [20, 6, 181], battery)
  box('Positive terminal · Fusible link', red, [1809, 790, -571], [53, 30, 52], battery)
  run(
    'Battery negative · Body ground',
    7,
    [
      [1961, 781, -571],
      [1994, 792, -573],
      [2029, 785, -609],
      [2042, 742, -671],
    ],
    null,
    [],
    battery,
  )
  disc('Battery negative · Body ground', steel, [2042, 742, -671], 14, 5, battery)
  disc('Battery negative · Body ground', steel, [2042, 748, -671], 7, 10, battery, up, 6)
}

function batteryFeed({ run }) {
  run(
    'Auxiliary battery · 12 V feed',
    9,
    [
      [-1210, 732, -375],
      [-1066, 710, -405],
      [-1005, 617, -605],
      [-948, 560, -676],
      [-811, 458, -683],
      [-679, 429, -683],
      [-217, 426, -681],
      [469, 434, -701],
      [797, 498, -702],
      [1010, 659, -712],
      [1188, 730, -715],
      [1268, 778, -636],
      [1343, 813, -556],
      [1537, 824, -551],
      [1690, 776, -552],
      [1762, 788, -571],
    ],
    null,
    [0.03, 0.11, 0.21, 0.32, 0.46, 0.57, 0.66, 0.75, 0.84, 0.96],
  )
  run('Positive terminal · Fusible link', 9, [
    [1755, 787, -570],
    [1784, 791, -571],
    [1809, 790, -571],
  ])
}

export function addBodyHarness(add, hardware = add, overhead = add) {
  // The battery and fixed junction blocks also appear with the looms hidden.
  const fixed = tools(hardware, black)
  junctionBlock(tools(hardware, black, dash(0.622)))
  auxiliary(fixed)
  // Distinguish routes in the schematic while keeping clips and boots dark.
  dashboard(tools(add, 0x287baa, dash(hub.z)))
  const floor = tools(add, 0x1a897b)
  for (const s of signs) {
    const lower = tools(add, 0x1a897b, sill(s))
    const kick = dash(s * 0.721)
    sides(lower, s, tools(hardware, black, kick), tools(add, 0x1a897b, kick).run)
    door(floor, s, false)
    door(floor, s, true)
  }
  liftgate(floor)
  roof(tools(overhead, 0x586d83))
  batteryFeed(tools(add, red, sill(-1)))
}
