import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Under the second-row bench, the SE uses the 70-cell lithium-ion pack.
// All tooling is in mm in the vehicle frame. Shared offsets keep pieces
// attached to their own subassembly as the larger layers move apart.
const { PI, cos, sin } = Math
const tau = PI * 2
const alloy = 0xbfc8cf,
  steel = 0x86919a,
  graphite = 0x363f49,
  rubber = 0x151b22,
  porcelain = 0xe4e8e8,
  brass = 0xe2a755,
  copper = 0xd26b36,
  hv = 0xff6714,
  signal = 0xffc337

function hardware(add, section) {
  const emit = (name, geo, finish, [x, y, z], move) => {
    const polymer = finish === hv || finish === rubber || finish === porcelain || finish === signal
    add(
      section,
      name,
      geo.translate(x, y, z).scale(0.001, 0.001, 0.001),
      finish,
      move.map((v) => v * 0.001),
      polymer ? 0.08 : 0.51,
      polymer ? 0.47 : 0.35,
    )
  }
  function box(name, finish, center, [w, h, d], move, corner = 0, angle = 0, axis = 'Z') {
    const geo = corner ? new RoundedBoxGeometry(w, h, d, 1, corner) : new T.BoxGeometry(w, h, d)
    if (angle) geo['rotate' + axis](angle)
    emit(name, geo, finish, center, move)
  }
  function disc(name, finish, center, r, h, move, axis = 'Y', n = 16) {
    const geometry = new T.CylinderGeometry(r, r, h, n)
    if (axis === 'Z') geometry.rotateX(PI / 2)
    if (axis === 'X') geometry.rotateZ(PI / 2)
    emit(name, geometry, finish, center, move)
  }
  function tube(name, finish, r, points, move) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    emit(name, new T.TubeGeometry(curve, points.length * 3, r, 8), finish, [0, 0, 0], move)
  }
  // Open bores keep the rotor and the differential visible end-on.
  function ring(name, finish, center, outer, inner, depth, move, teeth = 0) {
    const shape = new T.Shape()
    if (teeth) {
      // Pitch circle and tip lands follow the two Q610 reductions.
      const step = tau / teeth
      for (let i = 0; i < teeth; i++) {
        for (const [f, r] of [
          [0, outer - 2.8],
          [0.18, outer - 2.8],
          [0.41, outer + 2.4],
          [0.74, outer + 2.4],
        ]) {
          const angle = (i + f) * step
          shape[i || f ? 'lineTo' : 'moveTo'](r * cos(angle), r * sin(angle))
        }
      }
      shape.closePath()
    } else shape.absarc(0, 0, outer, 0, tau, false)
    const hole = new T.Path()
    hole.absarc(0, 0, inner, 0, tau, true)
    shape.holes.push(hole)
    const geo = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 18 })
    emit(name, geo.translate(0, 0, -depth / 2), finish, center, move)
  }
  return { box, disc, tube, ring }
}

function tractionBattery({ box, disc, tube }) {
  // Pressed lower tray, raised beads, perimeter flange and isolators.
  const base = [-455, -963, 0],
    cover = [82, -174, 0]
  box('Pack tray', steel, [785, 433, 0], [447, 10, 1274], base, 4)
  box('Pack lid', alloy, [785, 586, 0], [448, 10, 1278], cover, 4)
  for (const sign of [-1, 1]) {
    const x = 785 + sign * 217,
      z = sign * 630
    box('Tray sidewall', steel, [x, 475, 0], [11, 80, 1260], base, 3)
    box('Tray end wall', graphite, [785, 475, z], [427, 80, 11], base, 3)
    box('Lid skirt', alloy, [x, 548, 0], [12, 66, 1255], cover, 4)
    box('Lid end cap', steel, [785, 548, z], [426, 66, 11], cover, 4)
    box('Upper mounting flange', steel, [x + sign * 7, 519, 0], [24, 6, 1264], cover)
    box('Lower mounting flange', steel, [x + sign * 7, 513, 0], [24, 6, 1264], base)
    box('Tray gasket', rubber, [x, 516, 0], [16, 3, 1264], [-306, -847, 0])
    for (let i = -4; i <= 4; i++) {
      const s = i * 147
      disc('Case fastener', alloy, [x + sign * 10, 526, s], 6, 9, [82, -88, i * 15], 'Y', 6)
      disc('Case washer', graphite, [x + sign * 10, 523, s], 8, 2, [82, -119, i * 15], 'Y', 10)
    }
    for (const edge of [-1, 1]) {
      box(
        'Insulated bracket',
        graphite,
        [x - sign * 34, 441, edge * 624],
        [64, 8, 56],
        [-455, -994, edge * 46],
        3,
      )
      disc('Body mount bush', rubber, [x - sign * 34, 431, edge * 624], 14, 15, [
        -455,
        -1026,
        edge * 46,
      ])
    }
  }
  for (let i = -3; i <= 3; i++) {
    box('Floor stiffener', alloy, [785, 427, i * 153], [386, 11, 23], base, 4)
    box('Pressed cover rib', steel, [785, 593, i * 153], [384, 11, 19], cover, 5)
  }
  box('Electrical hazard decal', signal, [927, 592, 65], [65, 2, 83], cover)
  for (const sign of [-1, 1]) {
    box(
      'High voltage symbol',
      rubber,
      [927 + sign * 7, 594, 65 + sign * 6],
      [27, 1.5, 5],
      cover,
      0,
      -0.96,
      'Y',
    )
  }
  box('High voltage symbol', rubber, [927, 594, 65], [18, 1.5, 5], cover)
  box('Pack data plate', porcelain, [647, 592, -70], [102, 2, 79], cover)
  for (let i = 0; i < 7; i++)
    box('Data plate rule', graphite, [647, 594, -96 + 8 * i], [i < 2 ? 84 : 62, 1, 2], cover)

  // Two alternating strings of 35 prismatic cells, connected at the far
  // end. Terminal links stay paired as the cell pitch opens up.
  for (const row of [-1, 1]) {
    const x = 785 + row * 97,
      dx = -205 + row * 130
    for (const sign of [-1, 1]) {
      box(
        'Compression beam',
        steel,
        [x + sign * 87, 494, 0],
        [10, 74, 930],
        [dx + sign * 56, -700, 0],
        4,
      )
      box(
        'Insulating rail',
        rubber,
        [x + sign * 69, 450, 0],
        [24, 14, 934],
        [dx + sign * 45, -732, 0],
        3,
      )
      box('End plate', graphite, [x, 502, sign * 458], [165, 110, 12], [dx, -596, sign * 204], 4)
      box(
        'Terminal shield',
        hv,
        [x + sign * 56, 575, 0],
        [32, 9, 915],
        [dx + sign * 18, -300, 0],
        3,
      )
      for (const top of [-1, 1]) {
        disc(
          'Stack tension rod',
          alloy,
          [x + sign * 77, 499 + top * 44, 0],
          4,
          951,
          [dx + sign * 32, -586 + top * 106, 0],
          'Z',
          10,
        )
      }
    }
    for (let i = -17; i <= 17; i++) {
      const z = i * 26,
        dz = i * 10
      const cell = [dx, -598, dz]
      // Model-local traceability ID, numbered along the two series rows.
      // These are illustrative asset IDs, not Toyota factory serial numbers.
      const id = String(row === -1 ? i + 18 : 53 - i).padStart(3, '0')
      const name = 'Li-ion cell C' + id
      box(name, i % 2 ? 0x687d91 : 0x7b92a4, [x, 500, z], [156, 94, 23.5], cell, 2.6)
      // High-contrast engraved-style ID on the cap, clear of vent and terminals.
      // Segment geometry shares the cell's exact exploded translation.
      const glyphs = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']
      const segments = {
        a: [0, -3, 3.6, 0.7], b: [2, -1.5, 0.7, 2.7],
        c: [2, 1.5, 0.7, 2.7], d: [0, 3, 3.6, 0.7],
        e: [-2, 1.5, 0.7, 2.7], f: [-2, -1.5, 0.7, 2.7],
        g: [0, 0, 3.6, 0.7],
      }
      box(name, porcelain, [x + 30, 551.8, z], [23, 0.5, 10], cell)
      for (const [index, char] of [...('C' + id)].entries()) {
        for (const segment of char === 'C' ? 'adef' : glyphs[Number(char)]) {
          const [sx, sz, w, d] = segments[segment]
          box(name, graphite, [x + 30 + (index - 1.5) * 5.4 + sx, 552.2, z + sz], [w, 0.25, d], cell)
        }
      }
      box('Cell cap', alloy, [x, 549, z], [156, 5, 23], cell)
      box('Cell vent', graphite, [x, 552, z], [38, 2, 10], cell)
      box('Dielectric separator', porcelain, [x, 501, z + 12.4], [159, 96, 1.1], [dx, -622, dz + 4])
      for (const side of [-1, 1]) {
        const terminal = x + side * 56,
          polarity = (i % 2 === 0 ? 1 : -1) * side * row
        box(
          'Terminal insulator',
          polarity > 0 ? 0xad3731 : rubber,
          [terminal, 554, z],
          [20, 5, 17],
          cell,
        )
        disc('Cell post', alloy, [terminal, 561, z], 4.5, 15, [dx, -549, dz], 'Y', 8)
        disc('Terminal nut', brass, [terminal, 566, z], 6.8, 6, [dx, -362, dz], 'Y', 6)
        if ((i % 2 === 0 ? 1 : -1) === side && i < 17)
          box('Copper link', copper, [terminal, 560, z + 13], [15, 4, 40], [dx, -436, dz + 5], 1.5)
      }
    }
  }
  box('String bridge', copper, [841, 561, -442], [207, 5, 16], [-205, -436, -175], 2)

  // The air duct and centrifugal blower sit next to the RH intake.
  const fan = [-382, -533, -263]
  disc('Blower scroll', graphite, [693, 457, -546], 72, 23, fan, 'Y', 36)
  box('Blower outlet', rubber, [825, 470, -518], [207, 45, 81], [-149, -568, -267], 8)
  disc('Fan plate', rubber, [693, 477, -546], 66, 5, fan, 'Y', 36)
  disc('Blower motor', steel, [693, 499, -546], 24, 43, fan, 'Y', 24)
  for (let i = 0; i < 23; i++) {
    const a = (i * tau) / 23
    box(
      'Impeller blade',
      0x737a82,
      [693 + 50 * cos(a), 500, -546 + 50 * sin(a)],
      [28, 39, 3],
      fan,
      0,
      0.55 - a,
      'Y',
    )
  }
  disc('Blower cover', rubber, [693, 534, -546], 74, 12, [-382, -418, -263], 'Y', 36)
  for (let i = -6; i <= 6; i++) {
    box(
      'Cooling louvre',
      steel,
      [693 + 9 * i, 541, -546],
      [4, 3, 2 * Math.sqrt(3600 - 81 * i * i)],
      [-382, -418, -263],
    )
  }
  const junction = [-252, -579, 280]
  box('Junction carrier', graphite, [785, 457, 543], [382, 28, 135], junction, 6)
  for (let i = -1; i <= 1; i++) {
    const x = 855 + i * 77
    box('Main relay', rubber, [x, 508, 542], [62, 68, 97], [-197 + 25 * i, -558, 291], 9)
    for (const end of [-1, 1]) {
      disc('Relay stud', brass, [x, 551, 542 + end * 29], 9, 18, [-197 + 25 * i, -494, 291])
      disc(
        'Relay fastener',
        alloy,
        [x, 564, 542 + end * 29],
        11,
        7,
        [-197 + 25 * i, -452, 291],
        'Y',
        6,
      )
    }
  }
  box('Service disconnect', hv, [663, 505, 548], [105, 65, 88], [-407, -549, 307], 8)
  box('Disconnect lever', hv, [663, 558, 548], [93, 17, 47], [-407, -490, 307], 6)
  for (const s of [-1, 1]) {
    box('Lever pivot', hv, [663 + 38 * s, 541, 548], [17, 39, 46], [-407, -490, 307], 4)
    tube(
      'Junction lead',
      hv,
      7,
      [
        [729 + s * 97, 562, 442],
        [729 + s * 97, 568, 470],
        [764 + s * 104, 551, 484],
        [764 + s * 104, 551, 513],
      ],
      [-235 + 120 * s, -449, 230],
    )
  }
}

function rearDrive({ box, disc, ring, tube }) {
  // Q610 rear drive. All three shafts are transverse. The two pinions
  // stay on their own axes as the housings slide off the gear train.
  const shift = (z) => [45, -583, z]
  // Clock the two reduction stages together about the axle. The housing
  // clears the spare pan without moving the half-shafts or changing pitch.
  const diff = [1345, 364]
  const axis = (r) => [diff[0] + r, diff[1]]
  const motor = axis(Math.hypot(165, 75))
  const counter = axis(Math.hypot(101, 46))
  const [x, y] = motor
  for (const [center, count, radius, bore, z, depth, out] of [
    [motor, 15, 18.8, 10, 107, 28, 466],
    [counter, 41, 51.25, 16, 107, 26, 466],
    [counter, 18, 22.5, 14, 65, 29, 295],
    [diff, 71, 88.75, 69, 65, 26, 295],
  ]) {
    ring(
      'Reduction gear · ' + count + 'T',
      steel,
      [...center, z],
      radius,
      bore,
      depth,
      shift(out),
      count,
    )
    ring('Gear shoulder', alloy, [...center, z + depth / 2], radius - 4, bore, 3, shift(out))
  }
  disc('Countershaft', alloy, [...counter, 83], 13, 107, shift(390), 'Z', 24)
  disc('Pinion spindle', steel, [...motor, 65], 10, 156, shift(278), 'Z', 20)
  for (const sign of [-1, 1]) {
    ring(
      'Countershaft bearing',
      graphite,
      [...counter, 80 + sign * 53],
      23,
      13,
      14,
      shift(390 + sign * 118),
    )
    ring('Output seal', rubber, [...diff, sign * 175], 37, 26, 11, shift(sign * 598))
    ring('Differential bearing', alloy, [...diff, sign * 98], 47, 24, 20, shift(sign * 144))
    ring('Thrust washer', brass, [...diff, sign * 78], 34, 22, 6, shift(sign * 92))
    disc('Output spline', steel, [...diff, sign * 169], 22, 178, shift(sign * 611), 'Z', 24)
    for (let j = 0; j < 12; j++) {
      const a = (tau * j) / 12
      box(
        'Spline land',
        alloy,
        [1345 + 22 * cos(a), 364 + 22 * sin(a), sign * 227],
        [4, 5, 49],
        shift(sign * 611),
        0,
        a,
      )
    }
  }
  // Open the differential case along its axis to reveal the cross
  // shaft and its two pinions between the opposing side gears.
  for (const s of [-1, 1]) {
    ring(
      'Differential cage flange',
      graphite,
      [...diff, -6 + s * 45],
      63,
      47,
      14,
      shift(-4 + s * 19),
    )
    ring('Differential side gear', steel, [...diff, s * 34], 36, 21, 16, shift(s * 86), 20)
    disc('Spider pinion', steel, [1345, 364 + s * 27, 0], 22, 21, [45, -583 + s * 76, 0])
    for (let k = 0; k < 12; k++) {
      const angle = (tau * k) / 12
      box(
        'Spider tooth',
        alloy,
        [1345 + 22 * cos(angle), 364 + s * 27, 22 * sin(angle)],
        [6, 19, 6],
        [45, -583 + s * 76, 0],
        0,
        -angle,
        'Y',
      )
    }
  }
  for (let i = 0; i < 4; i++) {
    const angle = PI / 4 + (i * PI) / 2
    box(
      'Differential cage',
      graphite,
      [1345 + 55 * cos(angle), 364 + 55 * sin(angle), -6],
      [12, 24, 91],
      shift(-4),
      2,
      angle,
    )
  }
  disc('Spider cross pin', alloy, [...diff, 0], 10, 126, shift(0))
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8
    box(
      'Crown wheel spoke',
      steel,
      [1345 + 54 * cos(a), 364 + 54 * sin(a), 65],
      [46, 16, 19],
      shift(295),
      0,
      a,
    )
    disc(
      'Ring bolt',
      alloy,
      [1345 + 73 * cos(a), 364 + 73 * sin(a), 83],
      6.8,
      12,
      shift(368),
      'Z',
      6,
    )
  }
  ring('Ring gear flange', steel, [...diff, 65], 38, 20, 24, shift(295))

  // An open stator exposes the copper end turns. The permanent magnet
  // rotor and splined shaft move clear on the passenger side.
  const stator = shift(-223)
  ring('Laminated stator', steel, [x, y, -76], 107, 80, 91, stator)
  for (let i = 0; i < 36; i++) {
    const a = (i * tau) / 36
    const cx = x + 75 * cos(a),
      cy = y + 75 * sin(a)
    box('Stator tooth', graphite, [cx, cy, -76], [25, 6, 93], stator, 0, a)
    box(
      'Stator winding',
      copper,
      [x + 75 * cos(a + 0.086), y + 75 * sin(a + 0.086), -76],
      [17, 7.5, 119],
      stator,
      0,
      a + 0.086,
    )
    for (const side of [-1, 1]) {
      box(
        'Copper end turn',
        i % 3 ? copper : brass,
        [x + 80 * cos(a), y + 80 * sin(a), -76 + 58 * side],
        [24, 10, 23],
        stator,
        3,
        a,
      )
    }
  }
  const rotor = shift(-431)
  disc('Permanent magnet rotor', graphite, [x, y, -76], 59, 96, rotor, 'Z', 48)
  disc('Rotor shaft', alloy, [x, y, -76], 14, 178, rotor, 'Z', 24)
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16
    box(
      'Rotor magnet',
      i % 2 ? steel : alloy,
      [x + 59 * cos(a), y + 59 * sin(a), -76],
      [3, 18, 88],
      rotor,
      0,
      a,
    )
  }
  for (const s of [-1, 1]) {
    ring('Rotor balance ring', steel, [x, y, -76 + 48 * s], 58, 16, 6, rotor)
    ring('Rotor bearing', brass, [x, y, -76 + 67 * s], 25, 14, 16, shift(-431 + 44 * s))
  }
  const casing = shift(-637)
  ring('Motor barrel', steel, [x, y, -90], 122, 111, 166, casing)
  const socket = shift(-711)
  disc('End bell', alloy, [x, y, -181], 124, 18, socket, 'Z', 48)
  ring('End bell flange', graphite, [x, y, -190], 120, 110, 5, socket)
  disc('Bearing boss', steel, [x, y, -198], 45, 24, socket, 'Z', 32)
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12
    box('Casting rib', alloy, [x + 122 * cos(a), y + 122 * sin(a), -89], [9, 6, 152], casing, 0, a)
    box('End bell web', steel, [x + 77 * cos(a), y + 77 * sin(a), -193], [82, 7, 9], socket, 0, a)
    disc(
      'Barrel stud',
      steel,
      [x + 120 * cos(a), y + 120 * sin(a), -182],
      7,
      30,
      shift(-742),
      'Z',
      6,
    )
  }
  const boxEnd = shift(638)
  ring('Gear case', steel, [...diff, 127], 108, 34, 24, boxEnd)
  ring('Gear case lip', alloy, [...diff, 115], 109, 103, 7, boxEnd)
  for (const [center, r] of [
    [counter, 77],
    [motor, 47],
  ])
    ring('Case flange', alloy, [...center, 115], r + 1, r - 5, 7, boxEnd)
  disc('Gear case crown', steel, [...counter, 127], 77, 23, boxEnd, 'Z', 32)
  disc('Pinion cap', steel, [...motor, 127], 47, 22, boxEnd, 'Z', 24)
  for (const [center, r] of [
    [diff, 45],
    [counter, 26],
    [motor, 26],
  ]) {
    ring('Bearing retainer', alloy, [...center, 150], r, r - 10, 27, boxEnd)
  }
  for (const [cx, cy, r, span, start] of [
    [1345, 364, 105, 7, 1.21],
    [...counter, 75, 4, -1.15],
    [...motor, 47, 4, -0.56],
  ])
    for (let i = 0; i < span; i++) {
      const a = start + i * 0.603
      box(
        'Cover rib',
        alloy,
        [cx + r * 0.7 * cos(a), cy + r * 0.7 * sin(a), 143],
        [r * 0.52, 6, 8],
        boxEnd,
        0,
        a,
      )
      disc('Case lug', steel, [cx + r * cos(a), cy + r * sin(a), 127], 12, 31, boxEnd, 'Z', 12)
      disc('Case bolt', alloy, [cx + r * cos(a), cy + r * sin(a), 150], 7, 14, shift(724), 'Z', 6)
    }
  box('Motor socket', graphite, [x - 6, y + 109, -72], [99, 35, 89], [45, -496, -230], 7)
  for (let i = -1; i <= 1; i++) {
    tube(
      'Phase lead',
      hv,
      7,
      [
        [x - 6 + i * 28, y + 135, -75],
        [x - 35 + i * 25, y + 153, -9],
        [1422 + i * 25, 499, 33],
      ],
      [45, -487, -230],
    )
    disc('Pin', brass, [x - 6 + 28 * i, y + 128, -75], 7, 16, [45, -487, -230])
  }
}

function cableRoutes({ box, disc, tube }) {
  // The DC link terminates at the junction box. The three-phase harness
  // continues from the front inverter to the motor, with its own shield.
  const drop = [0, -565, 85]
  const leads = [
    [-34, 13],
    [0, 13],
    [40, 18],
  ]
  for (const [d, r] of leads) {
    const trunk = [
      [-1320, 787, 248 + d],
      [-1180, 602, 244 + d],
      [-1072, 346, 272 + d],
      [-924, 296, 306 + d],
      [-465, 296, 306 + d],
      [30, 296, 306 + d],
      [301, 298, 306 + d],
    ]
    const tail =
      d === 40
        ? [
            [454, 321, 373],
            [805, 338, 407],
            [1043, 330, 352],
            [1110, 361, 293],
            [1212, 453, 208],
            [1362, 491, 104],
            [1422, 499, 33],
          ]
        : [
            [405, 315, 336 + d],
            [467, 389, 428 + d],
            [511, 487, 512 + d],
            [569, 490, 539 + d],
          ]
    tube(d === 40 ? 'Rear motor harness' : 'Battery DC lead', hv, r, [...trunk, ...tail], drop)
    for (const x of [-923, -485, 24, 294]) {
      disc('Protective ferrule', graphite, [x, 296, 306 + d], r + 3, 24, drop, 'X')
    }
  }
  for (const x of [-923, -485, 24, 294]) {
    box('Cable saddle', steel, [x, 317, 309], [27, 5, 159], [0, -482, 85], 2)
    for (const s of [-1, 1])
      disc('Saddle stud', graphite, [x, 320, 309 + s * 72], 6, 14, [0, -433, 85], 'Y', 6)
  }
  box('Inverter plug', hv, [-1319, 774, 249], [66, 47, 122], drop, 7)
  box('Battery coupling', hv, [561, 491, 523], [47, 44, 76], drop, 6)
  box('Rear sealed coupler', hv, [1411, 497, 47], [91, 53, 65], drop, 8)
  box('Connector shield', graphite, [1410, 467, 47], [99, 13, 72], drop, 4)
}

export function addHybrid(add) {
  tractionBattery(hardware(add, 'battery'))
  rearDrive(hardware(add, 'rear'))
  cableRoutes(hardware(add, 'cables'))
}
