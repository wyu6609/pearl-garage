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
const loom = [-210, 415, 0]
const yAxis = new T.Vector3(0, 1, 0)

export function addEngineHarness(add) {
  // Same millimetre datum as the head, ignition plugs, rail ends and cowl.
  function piece(name, color, g, move) {
    const metal = metals.has(color)
    add(
      'engineWiring',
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

  // Carry wrapped ribs and retaining bands with the loom as a single part.
  function cable(name, points, radius, color = boot, move = loom, clips = []) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    const g = new T.TubeGeometry(path, points.length * 4, radius, 8)
    piece(name, color, g, move)
    for (const t of clips) {
      const frame = new T.Quaternion().setFromUnitVectors(yAxis, path.getTangentAt(t))
      const p = path.getPointAt(t)
      for (let i = -3; i <= 3; i++) {
        const ring = new T.CylinderGeometry(radius + 1.6, radius + 1.6, 3, 10, 1, true)
        ring
          .translate(0, i * 5, 0)
          .applyQuaternion(frame)
          .translate(p.x, p.y, p.z)
        piece(name, i ? sleeve : ivory, ring, move)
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

  // Finned ECM beside the PCU. Both lever-lock plugs lift off the terminal beds.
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
    for (const y of [916, 974])
      pin(bracket, darkSteel, [-1545 + s * 91, y, 390], 6, 6, mount, 6, true)
    const plug = 'ECM lever connector ' + (s < 0 ? 'A' : 'B')
    const top = [235, 439, 640]
    box(ecu, boot, [x, 1017, 390], [74, 8, 30], pcm)
    box(plug, casing, [x, 1032, 390], [72, 22, 35], top, 3)
    box(plug, ivory, [x, 1045, 390], [52, 5, 41], top)
    for (const dz of [-19, 19]) {
      box(plug, ivory, [x, 1037, 390 + dz], [26, 15, 3], top)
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
      boot,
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
    pin('Firewall grommet', sleeve, [-1210, y, z], 26, 19, loom, 20, true)
    pin('Firewall grommet', boot, [-1221, y, z], 19, 9, loom, 20, true)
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
    boot,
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
    box(join, sleeve, [-1538, 916, z], [21, 15, 24], loom, 2)
    box(join, ivory, [-1537, 924, z], [13, 4, 7], loom)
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
    boot,
    loom,
    [0.12, 0.49, 0.83],
  )
  for (const s of [-1, 1]) {
    const z = s * 221
    const y = 769 - 15 * s
    const name = s < 0 ? 'High tone horn' : 'Low tone horn'
    const horn = [-790, 363, 105 * s]
    const bracket = [-678, 353, 105 * s]
    box(name + ' bracket', darkSteel, [-2063, (y + 917) / 2, z], [6, 917 - y, 24], bracket)
    pin(name + ' bolt', zinc, [-2069, 907, z], 10, 7, [-730, 375, 105 * s], 6, true)
    const radius = s < 0 ? 45 : 49
    pin(name, casing, [-2081, y, z], radius - 10, 34, horn, 24, true)
    pin(name, darkSteel, [-2097, y, z], radius, 9, horn, 24, true)
    pin(name, boot, [-2104, y, z], radius - 4, 8, horn, 24, true)
    pin(name, zinc, [-2112, y, z], 6, 8, horn, 6, true)
    for (const r of [0.32, 0.46, 0.63, 0.76]) {
      const ring = new T.TorusGeometry(radius * r, 1.9, 5, 28)
      piece(name, sleeve, ring.rotateY(Math.PI / 2).translate(-2108, y, z), horn)
    }
    box(name + ' plug', ivory, [-2078, y + 39, z], [21, 16, 18], loom, 3)
    cable(
      front,
      [
        [-2039, 865, z],
        [-2080, 840, z],
        [-2078, y + 45, z],
      ],
      4,
    )
    const lamp = (s > 0 ? 'Left' : 'Right') + ' headlamp connector'
    const branch = s > 0 ? [-1832, 818, 375] : [-2006, 863, -385]
    cable(front, [branch, [-1937, 830, 463 * s], [-1927, 845, 564 * s], [-1911, 902, 614 * s]], 7)
    box(lamp, casing, [-1910, 908, 615 * s], [31, 27, 43], loom, 3)
    box(lamp, blue, [-1910, 923, 615 * s], [26, 5, 39], loom)
    for (let k = -2; k <= 2; k++) box(lamp, brass, [-1910, 929, 615 * s + k * 6], [3, 9, 2], loom)
  }

  function sensor(name, x, y, z, move, points) {
    const plug = name + ' plug'
    pin(name, darkSteel, [x, y, z], 10, 25, move)
    pin(name, zinc, [x, y + 9, z], 14, 7, move, 6)
    box(name, casing, [x, y + 20, z], [24, 20, 24], move, 3)
    box(plug, sleeve, [x, y + 36, z], [23, 16, 24], loom, 3)
    box(plug, ivory, [x - 12, y + 36, z], [5, 12, 11], loom)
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
    'Mass airflow sensor',
    -1913,
    929,
    280,
    [-251, 555, 603],
    [
      [-1832, 818, 375],
      [-1861, 922, 353],
      [-1889, 983, 337],
    ],
  )
}
