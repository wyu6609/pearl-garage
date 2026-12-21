import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Auxiliary distribution only. The traction wiring and inverter are built
// separately. Fuse colors, wire breakouts and pin patterns are illustrative.
const casing = 0x30363f,
  boot = 0x181c21,
  sleeve = 0x494f54,
  ivory = 0xd7d5ca
const zinc = 0xb5bec8,
  darkSteel = 0x606c76,
  brass = 0xd2a063,
  copper = 0xc57b48
const red = 0xd83836,
  blue = 0x368bce,
  yellow = 0xebab28,
  green = 0x35a07c
const metals = new Set([zinc, darkSteel, brass, copper])
// Callout colors from the wire routing plate, not insulation color codes.
const engineRoom = 0x82c6f4 // 82111
const forward = 0xe8ad30 // 82114
const loom = [-210, 415, 0]
const yAxis = new T.Vector3(0, 1, 0)

function fittings(add, section) {
  // Same millimetre datum as the head, ignition plugs, rail ends and cowl.
  function piece(name, color, g, move) {
    const metal = metals.has(color)
    add(
      section,
      name,
      g.scale(0.001, 0.001, 0.001),
      color,
      move.map((mm) => mm / 1000),
      metal ? 0.51 : 0.08,
      metal ? 0.35 : 0.5,
    )
  }
  function box(name, color, center, dims, move, fillet = 0) {
    const g = fillet ? new RoundedBoxGeometry(...dims, 1, fillet) : new T.BoxGeometry(...dims)
    piece(name, color, g.translate(...center), move)
  }
  function pin(name, color, center, r, length, move, n = 12, axial = false) {
    const g = new T.CylinderGeometry(r, r, length, n)
    if (axial) g.rotateZ(Math.PI / 2)
    piece(name, color, g.translate(...center), move)
  }
  return { box, pin, piece }
}

export function addEngineHarness(add) {
  // Keep solid components in Engine. Detachable plugs, clips and leads
  // belong to the harness, even when they meet a component at rest.
  const hardware = fittings(add, 'engineHardware')
  const { box, pin } = hardware
  const wiring = fittings(add, 'engineWiring')

  // Carry wrapped ribs and retaining bands with the loom as a single part.
  function cable(name, points, radius, color = boot, move = loom, clips = []) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    const g = new T.TubeGeometry(path, points.length * 4, radius, 8)
    wiring.piece(name, color, g, move)
    for (const t of clips) {
      const frame = new T.Quaternion().setFromUnitVectors(yAxis, path.getTangentAt(t))
      const p = path.getPointAt(t)
      for (let i = -3; i <= 3; i++) {
        const ring = new T.CylinderGeometry(radius + 1.6, radius + 1.6, 3, 10, 1, true)
        ring
          .translate(0, i * 5, 0)
          .applyQuaternion(frame)
          .translate(p.x, p.y, p.z)
        wiring.piece(name, i ? sleeve : ivory, ring, move)
      }
    }
  }

  // Replaces the closed driver-side block at the front of the strut tower.
  const tray = [10, 240, 889]
  const board = [10, 298, 889]
  const lid = [28, 557, 971]
  const housing = 'Engine room junction block'
  const cover = 'Fuse and relay box lid'
  const carrier = 'Fuse socket carrier'
  box(housing, boot, [-1635, 811, 486], [224, 14, 113], tray, 5)
  for (const s of [-1, 1]) {
    box(housing, casing, [-1635, 895, 486 + 54 * s], [224, 166, 5], tray)
    box(housing, casing, [-1635 + 109 * s, 895, 486], [6, 166, 106], tray)
    box(housing, sleeve, [-1635, 978, 486 + 56 * s], [226, 6, 8], tray)
    box(housing, sleeve, [-1635 + 110 * s, 978, 486], [8, 6, 104], tray)
    box(cover, boot, [-1635 + 116 * s, 984, 486], [10, 32, 36], lid, 2)
    for (let i = -3; i <= 3; i++) {
      box(housing, casing, [-1635 + i * 29, 911, 486 + 58 * s], [4, 126, 6], tray)
    }
  }
  box(cover, casing, [-1635, 999, 486], [230, 26, 119], lid, 7)
  for (const z of [440, 532]) box(cover, sleeve, [-1635, 1012, z], [202, 2, 3], lid)
  box(cover, ivory, [-1592, 1012, 486], [69, 1, 48], lid)
  for (let i = 0; i < 11; i++)
    box(cover, boot, [-1619 + i * 5.5, 1013, 486], [(i % 3) + 1, 1, 28], lid)
  box(carrier, boot, [-1635, 938, 486], [211, 23, 100], board, 4)
  for (const z of [444, 528]) box(carrier, copper, [-1635, 927, z], [196, 4, 8], board)
  const fuseTint = [red, blue, yellow, green, blue, red, ivory]
  for (let row = 0; row < 3; row++) {
    const z = 453 + row * 19
    for (let i = 0; i < 10; i++) {
      const x = -1726 + i * 10
      const name = 'Blade fuse ' + (row * 10 + i + 1)
      const move = [10, 344 + 8 * row, 889]
      box(carrier, sleeve, [x, 951, z], [8, 4, 14], board)
      box(name, fuseTint[(i + row * 3) % fuseTint.length], [x, 959, z], [7, 12, 13], move)
      for (const sign of [-1, 1]) {
        box(name, zinc, [x, 950, z + sign * 4], [1.6, 8, 2.8], move)
        box(name, zinc, [x, 965, z + sign * 4], [2, 0.8, 2], move)
      }
    }
  }
  for (let i = 0; i < 6; i++) {
    const x = -1616 + (i % 3) * 30
    const z = i < 3 ? 460 : 505
    const move = [10, 379 + (i < 3 ? 0 : 17), 889]
    const name = 'Plug-in relay ' + (i + 1)
    box(carrier, casing, [x, 952, z], [29, 6, 36], board)
    box(name, [sleeve, blue, casing][i % 3], [x, 969, z], [26, 29, 32], move, 2)
    box(name, ivory, [x, 984, z], [11, 1, 18], move)
    for (const dx of [-7, 7])
      for (const dz of [-9, 9]) box(name, brass, [x + dx, 950, z + dz], [5, 11, 1.2], move)
  }
  const terminal = 'Auxiliary positive terminal'
  box(terminal, copper, [-1685, 954, 518], [86, 6, 18], board)
  pin(terminal, zinc, [-1702, 960, 518], 6, 18, board)
  pin(terminal, brass, [-1702, 962, 518], 10, 8, board, 6)
  const cap = 'Jump terminal cap'
  const capMove = [10, 421, 938]
  box(cap, red, [-1696, 974, 518], [59, 10, 26], capMove, 4)
  for (const dims of [
    [16, 2, 4],
    [4, 2, 16],
  ])
    box(cap, ivory, [-1696, 979, 518], dims, capMove)

  // Finned ECM (89661) beside the PCU. Both lever-lock plugs lift off the terminal beds.
  const ecu = 'Engine control module'
  const pcm = [235, 361, 640]
  box(ecu, darkSteel, [-1545, 955, 390], [169, 120, 37], pcm, 6)
  box(ecu, zinc, [-1545, 955, 371], [161, 112, 6], pcm, 3)
  for (let n = 0; n < 14; n++) box(ecu, zinc, [-1614 + n * 10.5, 955, 411], [4, 94, 12], pcm)
  for (const s of [-1, 1]) {
    const x = -1545 + s * 43
    const bracket = 'ECM bracket ' + (s < 0 ? '1' : '2')
    const mount = [235 + s * 53, 345, 646]
    box(bracket, zinc, [-1545 + s * 86, 936, 390], [5, 105, 32], mount)
    box(bracket, zinc, [-1545 + s * 99, 885, 390], [31, 6, 32], mount)
    for (const z of [375, 405])
      box(bracket, darkSteel, [-1545 + s * 92, 929, z], [13, 83, 3], mount)
    const bolts = bracket + ' screws'
    const pulled = [235 + s * 113, 345, 646]
    for (const y of [916, 974]) {
      pin(bolts, zinc, [-1545 + s * 83, y, 390], 3.5, 16, pulled, 10, true)
      pin(bolts, darkSteel, [-1545 + s * 90, y, 390], 8, 3, pulled, 12, true)
      pin(bolts, zinc, [-1545 + s * 94, y, 390], 6, 6, pulled, 6, true)
    }
    const foot = bracket + ' foot bolt'
    const up = [mount[0], mount[1] + 145, mount[2]]
    pin(foot, darkSteel, [-1545 + s * 105, 880, 390], 4, 20, up)
    pin(foot, zinc, [-1545 + s * 105, 889, 390], 8, 3, up)
    pin(foot, zinc, [-1545 + s * 105, 894, 390], 6, 7, up, 6)
    const plug = 'ECM lever connector ' + (s < 0 ? 'A' : 'B')
    const top = [235, 439, 640]
    box(ecu, boot, [x, 1017, 390], [74, 8, 30], pcm)
    wiring.box(plug, casing, [x, 1032, 390], [72, 22, 35], top, 3)
    wiring.box(plug, ivory, [x, 1045, 390], [52, 5, 41], top)
    for (const dz of [-19, 19]) {
      wiring.box(plug, ivory, [x, 1037, 390 + dz], [26, 15, 3], top)
      for (let i = -5; i <= 5; i++)
        box(ecu, brass, [x + i * 5, 1024, 390 + dz / 3], [1.5, 8, 1.5], pcm)
    }
    cable(
      plug,
      [
        [x, 1044, 390],
        [x, 1057, 390],
        [x + 26, 1054, 383],
        [-1418, 1015, 369],
      ],
      8,
      engineRoom,
      top,
    )
  }

  // Bulkhead penetrations match the two cabin looms in assembled coordinates.
  const feed = 'Auxiliary battery feed'
  const main = 'Engine room main harness'
  const ignition = 'Ignition coil harness'
  for (const [y, z] of [
    [835, 361],
    [732, -375],
  ]) {
    wiring.pin('Firewall grommet', sleeve, [-1210, y, z], 26, 19, loom, 20, true)
    wiring.pin('Firewall grommet', boot, [-1221, y, z], 19, 9, loom, 20, true)
    for (let i = 0; i < 5; i++)
      wiring.pin(
        'Firewall grommet',
        i % 2 ? boot : sleeve,
        [-1228 - i * 5, y, z],
        22 - i * 1.5,
        5,
        loom,
        16,
        true,
      )
  }
  cable(
    feed,
    [
      [-1210, 732, -375],
      [-1313, 736, -370],
      [-1344, 737, -229],
      [-1334, 737, 145],
      [-1357, 744, 347],
      [-1423, 768, 429],
      [-1592, 786, 484],
      [-1668, 807, 499],
    ],
    8,
    red,
    loom,
    [0.19, 0.48, 0.87],
  )
  cable(
    feed,
    [
      [-1668, 807, 499],
      [-1691, 819, 515],
      [-1702, 829, 518],
    ],
    6,
    red,
  )
  cable(
    main,
    [
      [-1210, 835, 361],
      [-1310, 835, 361],
      [-1407, 912, 397],
      [-1468, 879, 440],
      [-1523, 871, 467],
    ],
    15,
    engineRoom,
    loom,
    [0.28, 0.72],
  )
  cable(
    main,
    [
      [-1407, 912, 397],
      [-1410, 979, 379],
      [-1418, 1015, 369],
    ],
    11,
    engineRoom,
  )
  // The 82111 cross-cowl run joins the left and right apron branches.
  const left = [-1310, 835, 361]
  const right = [-1300, 842, -375]
  cable(
    main,
    [left, [-1280, 916, 292], [-1283, 933, 156], [-1282, 930, -117], [-1295, 903, -262], right],
    12,
    engineRoom,
    loom,
    [0.28, 0.72],
  )
  cable(main, [right, [-1280, 790, -375], [-1246, 732, -375]], 10, engineRoom)
  // Branch and terminal centers are also used by the split front harness.
  const apronEnd = (s) => [-1837, 865, s * 605]
  for (const s of [-1, 1]) {
    const side = s > 0 ? 'Left' : 'Right'
    const shoulder = [-1343, 917, 625 * s]
    const spur = [-1593, 921, 632 * s]
    const fork = [-1734, 889, 619 * s]
    cable(
      main,
      [
        s > 0 ? left : right,
        [-1290, 876, 497 * s],
        shoulder,
        [-1478, 923, 646 * s],
        spur,
        fork,
        apronEnd(s),
      ],
      11,
      engineRoom,
      loom,
      [0.2, 0.46, 0.75],
    )
    const joint = side + ' front harness coupling'
    wiring.box(joint, casing, apronEnd(s), [49, 29, 35], loom, 4)
    wiring.box(joint, ivory, [-1845, 865, 605 * s], [12, 33, 40], loom)
    wiring.box(joint, forward, [-1857, 865, 605 * s], [6, 28, 30], loom)
    // Short breakouts at the cowl and lamp support.
    for (const [i, [start, x, y, z]] of [
      [shoulder, -1251, 945, 565],
      [spur, -1542, 984, 562],
      [fork, -1795, 932, 488],
      [fork, -1801, 851, 737],
    ].entries()) {
      const plug = side + ' apron connector ' + (i + 1)
      cable(main, [start, [(start[0] + x) / 2, y + 6, start[2]], [x, y, z * s]], 5, engineRoom)
      wiring.box(plug, sleeve, [x, y, s * z], [24, 20, 27], loom, 2)
      wiring.box(plug, ivory, [x, y + 10, z * s], [12, 4, 16], loom)
      wiring.box(plug, engineRoom, [x - 12, y, z * s], [4, 16, 23], loom)
    }
    // Crimped ground lug and a separate flanged bolt on each inner wing.
    const lug = side + ' apron ground'
    const terminal = [-1550, 934, 733 * s]
    cable(lug, [spur, [-1552, 934, 674 * s], [-1550, 934, 720 * s]], 5, engineRoom)
    wiring.box(lug, brass, [-1550, 934, 718 * s], [11, 5, 16], loom)
    wiring.box(lug, boot, [-1550, 934, 707 * s], [13, 12, 14], loom, 3)
    const eye = new T.TorusGeometry(8, 3, 6, 16).rotateX(Math.PI / 2)
    wiring.piece(lug, brass, eye.translate(...terminal), loom)
    const bolt = lug + ' bolt'
    const lift = [loom[0], loom[1] + 67, 0]
    wiring.pin(bolt, darkSteel, [-1550, 927, 733 * s], 4, 23, lift)
    wiring.pin(bolt, zinc, [-1550, 938, 733 * s], 11, 3, lift)
    wiring.pin(bolt, zinc, [-1550, 943, 733 * s], 7, 7, lift, 6)
    const bracket = side + ' loom support'
    const mount = [loom[0], loom[1] - 64, 0]
    wiring.box(bracket, darkSteel, [-1478, 909, 667 * s], [24, 5, 74], mount)
    wiring.box(bracket, zinc, [-1478, 896, 702 * s], [24, 28, 5], mount)
    const clamp = new T.TorusGeometry(13, 3, 6, 16).rotateY(Math.PI / 2)
    wiring.piece(bracket, sleeve, clamp.translate(-1478, 923, 646 * s), mount)
    wiring.pin(bracket + ' bolt', zinc, [-1478, 915, 691 * s], 7, 7, lift, 6)
    wiring.pin(bracket + ' bolt', darkSteel, [-1478, 902, 691 * s], 4, 20, lift)
  }
  // The upper support run is separate from 82114 below it.
  cable(
    main,
    [
      [-1734, 889, 619],
      [-1815, 902, 465],
      [-1873, 911, 330],
      [-1906, 919, 184],
      [-1913, 910, -120],
      [-1873, 911, -330],
      [-1815, 902, -465],
      [-1734, 889, -619],
    ],
    8,
    engineRoom,
    loom,
    [0.33, 0.68],
  )
  cable(
    ignition,
    [
      [-1407, 912, 397],
      [-1356, 925, 301],
      [-1352, 934, 114],
      [-1394, 918, -21],
      [-1436, 915, -139],
      [-1460, 908, -313],
      [-1540, 870, -411],
    ],
    11,
    blue,
    loom,
    [0.11, 0.38, 0.76],
  )
  for (let i = 0; i < 4; i++) {
    const z = -295 + 100 * i
    const name = 'Ignition coil ' + (i + 1)
    const move = [-97, -72, -405 + (z + 145) * 0.28]
    // Concentric with each plug from engineInternals, using the same 100 mm pitch.
    pin(name, boot, [-1583, 892, z], 12, 32, move)
    pin(name, sleeve, [-1583, 909, z], 16, 8, move)
    box(name, casing, [-1583, 921, z], [37, 20, 45], move, 5)
    box(name, boot, [-1556, 916, z], [19, 15, 26], move)
    const join = 'Coil connector ' + (i + 1)
    wiring.box(join, sleeve, [-1538, 916, z], [21, 15, 24], loom, 2)
    wiring.box(join, ivory, [-1537, 924, z], [13, 4, 7], loom)
    const junction = [
      [-1459, 908, -295],
      [-1446, 912, -195],
      [-1422, 916, -95],
      [-1383, 921, 5],
    ][i]
    cable(ignition, [junction, [-1487, 914, z + 14], [-1505, 915, z]], 5)
    for (const [j, color] of [blue, red, yellow, boot].entries()) {
      cable(
        ignition,
        [
          [-1505, 915, z],
          [-1516, 916, z + j * 3 - 5],
          [-1529, 916, z + j * 4 - 6],
        ],
        1.55,
        color,
      )
    }
  }

  const front = 'Front lighting and horn harness'
  cable(
    front,
    [
      [-1747, 853, 485],
      [-1768, 859, 415],
      [-1832, 818, 375],
      [-1963, 839, 330],
      [-2039, 863, 199],
      [-2044, 874, 6],
      [-2035, 868, -211],
      [-2006, 863, -385],
    ],
    9,
    forward,
    loom,
    [0.12, 0.49, 0.83],
  )
  for (const s of [-1, 1]) {
    const z = s * 221
    const y = 769 - 15 * s
    const name = s < 0 ? 'High tone horn' : 'Low tone horn'
    const horn = [-790, 363, 105 * s]
    const bracket = [-678, 353, 105 * s]
    wiring.box(name + ' bracket', darkSteel, [-2063, (y + 917) / 2, z], [6, 917 - y, 24], bracket)
    wiring.pin(name + ' bolt', zinc, [-2069, 907, z], 10, 7, [-730, 375, 105 * s], 6, true)
    const radius = s < 0 ? 45 : 49
    wiring.pin(name, casing, [-2081, y, z], radius - 10, 34, horn, 24, true)
    wiring.pin(name, darkSteel, [-2097, y, z], radius, 9, horn, 24, true)
    wiring.pin(name, boot, [-2104, y, z], radius - 4, 8, horn, 24, true)
    wiring.pin(name, zinc, [-2112, y, z], 6, 8, horn, 6, true)
    for (const r of [0.32, 0.46, 0.63, 0.76]) {
      const ring = new T.TorusGeometry(radius * r, 1.9, 5, 28)
      wiring.piece(name, sleeve, ring.rotateY(Math.PI / 2).translate(-2108, y, z), horn)
    }
    wiring.box(name + ' plug', ivory, [-2078, y + 39, z], [21, 16, 18], loom, 3)
    cable(
      front,
      [
        [-2039, 865, z],
        [-2080, 840, z],
        [-2078, y + 45, z],
      ],
      4,
      forward,
    )
    const lamp = (s > 0 ? 'Left' : 'Right') + ' headlamp connector'
    const branch = s > 0 ? [-1832, 818, 375] : [-2006, 863, -385]
    const split = [-1927, 845, 564 * s]
    cable(front, [branch, [-1937, 830, 463 * s], split, [-1911, 902, 614 * s]], 7, forward, loom, [
      0.52,
    ])
    cable(front, [split, [-1894, 850, 590 * s], apronEnd(s)], 7, forward)
    const end = [-1871, 813, 746 * s]
    cable(front, [split, [-1980, 813, 613 * s], [-1951, 801, 712 * s], end], 6, forward)
    wiring.box(lamp + ' outer branch', boot, end, [27, 24, 24], loom, 3)
    wiring.box(lamp + ' outer branch', forward, [-1861, 813, 746 * s], [6, 26, 28], loom)
    wiring.box(lamp, casing, [-1910, 908, 615 * s], [31, 27, 43], loom, 3)
    wiring.box(lamp, blue, [-1910, 923, 615 * s], [26, 5, 39], loom)
    for (let k = -2; k <= 2; k++) wiring.box(lamp, brass, [-1910, 929, 615 * s + k * 6], [3, 9, 2], loom)
  }

  function sensor(mount, name, x, y, z, move, points) {
    const plug = name + ' plug'
    mount.pin(name, darkSteel, [x, y, z], 10, 25, move)
    mount.pin(name, zinc, [x, y + 9, z], 14, 7, move, 6)
    mount.box(name, casing, [x, y + 20, z], [24, 20, 24], move, 3)
    wiring.box(plug, sleeve, [x, y + 36, z], [23, 16, 24], loom, 3)
    wiring.box(plug, ivory, [x - 12, y + 36, z], [5, 12, 11], loom)
    cable(name + ' lead', [...points, [x, y + 68, z]], 5)
    for (const [i, color] of [green, yellow, boot].entries()) {
      const d = (i - 1) * 5
      cable(
        plug,
        [
          [x, y + 68, z],
          [x, y + 52, z + d],
          [x, y + 43, z + d],
        ],
        1.8,
        color,
      )
    }
  }
  sensor(
    wiring,
    'Outside temperature sensor',
    -2086,
    690,
    48,
    [-820, 259, 0],
    [
      [-2044, 874, 6],
      [-2053, 845, 42],
      [-2065, 786, 56],
    ],
  )
  sensor(
    hardware,
    'Intake cam position sensor',
    -1637,
    894,
    -345,
    [-247, 53, -548],
    [
      [-1540, 870, -411],
      [-1602, 905, -395],
      [-1631, 954, -380],
    ],
  )
  sensor(
    hardware,
    'Crankshaft position sensor',
    -1683,
    511,
    -336,
    [-258, -892, -532],
    [
      [-1540, 870, -411],
      [-1637, 807, -437],
      [-1671, 652, -416],
    ],
  )
  sensor(
    hardware,
    'Coolant temperature sensor',
    -1484,
    756,
    -255,
    [49, -357, -497],
    [
      [-1460, 908, -313],
      [-1467, 862, -274],
    ],
  )
  sensor(
    hardware,
    'Mass airflow sensor',
    -1913,
    929,
    280,
    [-251, 555, 603],
    [
      [-1873, 911, 330],
      [-1861, 922, 353],
      [-1889, 983, 337],
    ],
  )
}
