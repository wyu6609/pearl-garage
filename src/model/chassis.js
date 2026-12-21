import * as T from 'three'
import { shape } from './surface.js'

// The normals of the black flares are baked together with the production
// skin. Extract their original contours instead of overlaying duplicate arcs.
const trimSection = (s) => (s > 0 ? 'leftTrim' : 'rightTrim')
const trimMotion = {
  chassisLiner: ['Wheelhouse liner', 0.49, 0.29],
  chassisArchFlange: ['Wheel opening flange', 0.89, 0.53],
  chassisArchSeal: ['Arch molding seal', 0.98, 0.76],
  chassisFlare: ['Wheel arch molding', 1.07, 1.04],
  chassisMudguard: ['Mudguard', 0.72, 1.22],
  chassisRockerEnd: ['Rocker molding end cap', 0.76, 1.02],
  chassisThreshold: ['Door sill and scuff plate', 0.69, 0.57],
}

export function chassisMotion(assembly, s, center) {
  const trim = trimMotion[assembly]
  if (!trim) return null
  const [name, up, out] = trim
  const arch = Math.abs(center.x) > 0.98
  const end = center.x > 0 ? 'Rear ' : 'Front '
  return {
    section: trimSection(s),
    name: (arch ? end : '') + name,
    offset: [arch ? 0.24 * Math.sign(center.x) : 0, up, out * s],
  }
}

// Main body rails are separate from the two removable suspension cradles.
// Dimensions below are local design stations in mm. X increases aft.
const zinc = 0xaab4bd,
  eCoat = 0x65717e,
  pearl = 0xd8dcde
const steel = 0x424e5b,
  black = 0x212935,
  polymer = 0x323842
const tau = 2 * Math.PI
const metres = (p) => p.map((v) => v * 0.001)
const beam = (w, h) => [
  [-w - 14, 0],
  [-w, 0],
  [8 - w, -h + 6],
  [15 - w, -h],
  [w - 15, -h],
  [w - 8, -h + 6],
  [w, 0],
  [w + 14, 0],
]

// Fold a sheet through the supplied stations. Duplicate the normals across
// bends so the rolled edges, returns and press lines catch the light.
function sheet(rows) {
  const xyz = []
  for (let n = 1; n < rows.length; n++)
    for (let j = 1; j < rows[n].length; j++) {
      const a = rows[n - 1][j - 1],
        b = rows[n - 1][j],
        c = rows[n][j],
        d = rows[n][j - 1]
      xyz.push(...a, ...b, ...c, ...c, ...d, ...a)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.computeVertexNormals()
  return g
}

function blank(outline, holes, thickness) {
  const sh = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)))
  for (const [x, y, r] of holes) sh.holes.push(new T.Path().absarc(x, y, r, 0, tau, true))
  return new T.ExtrudeGeometry(sh, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 5,
  }).translate(0, 0, -thickness / 2)
}

function tools(add, section) {
  const part = (name, finish, g, offset) => {
    const plastic = finish === polymer || finish === black
    add(
      section,
      name,
      g.scale(0.001, 0.001, 0.001),
      finish,
      metres(offset),
      plastic ? 0.1 : 0.44,
      plastic ? 0.52 : 0.37,
      finish === pearl,
    )
  }
  const stud = (name, color, [x, y, z], radius, length, offset, axis = 'y', facets = 10) => {
    const g = new T.CylinderGeometry(radius, radius, length, facets)
    if (axis === 'z') g.rotateX(Math.PI / 2)
    if (axis === 'x') g.rotateZ(Math.PI / 2)
    part(name, color, g.translate(x, y, z), offset)
  }
  return { part, stud }
}

function longitudinal(add, s, front) {
  const { part, stud } = tools(add, 'chassis')
  const title = front ? 'Front' : 'Rear'
  const dx = front ? -185 : 185
  const z = front ? 465 : 488
  const dz = 48
  const out = s * (z + dz)
  // A flanged channel with a separate pierced closing panel. The two rear
  // bores align with the weld nuts and the CURT side plates on both rails.
  const run = front
    ? [
        [-1874, 560, 60],
        [-1500, 560, 60],
        [-1130, 538, 62],
        [-991, 478, 59],
        [-803, 325, 42],
      ]
    : [
        [804, 326, 42],
        [975, 419, 54],
        [1121, 485, 58],
        [1738, 485, 58],
        [2095, 485, 56],
      ]
  const line = (v) => run.map(([x, y, h]) => [x, y + v * h])
  const holes = front
    ? [
        [-1780, 560, 15],
        [-1620, 560, 22],
        [-1410, 556, 14],
        [-1250, 543, 11],
        [-1028, 492, 16],
      ]
    : [
        [1002, 430, 12],
        [1160, 485, 18],
        [1403, 485, 12],
        [1617, 485, 18],
        [1753, 485, 7],
        [2048, 485, 7],
      ]
  const shellMove = [dx, 70, s * 120]
  const faceMove = [dx, 70, s * 236]
  part(
    title + ' side member',
    zinc,
    sheet(
      run.map(([x, y, h]) => [
        [x, y + h + 17, out],
        [x, y + h, out],
        [x, y + h, s * (z - 38)],
        [x, y + h - 10, s * (z - 48)],
        [x, y - h + 10, s * (z - 48)],
        [x, y - h, s * (z - 38)],
        [x, y - h, out],
        [x, y - h - 17, out],
      ]),
    ),
    shellMove,
  )
  part(
    title + ' rail closure',
    pearl,
    blank([...line(1), ...line(-1).reverse()], holes, 3).translate(0, 0, out - s * 1.5),
    faceMove,
  )
  for (const [x, y, r] of holes) {
    if (r !== 7) continue
    const points = Array.from({ length: 6 }, (_, i) => [
      x + 14 * Math.cos((i * tau) / 6),
      y + 14 * Math.sin((i * tau) / 6),
    ])
    part('Hitch weld nut', steel, blank(points, [[x, y, r]], 12).translate(0, 0, out - 9 * s), faceMove)
  }
  for (const [x, y] of front
    ? [
        [-1718, 559],
        [-1328, 550],
      ]
    : [
        [1279, 485],
        [1892, 485],
      ]) {
    part(
      'Rail stiffening bead',
      eCoat,
      sheet(
        [-55, -45, 45, 55].map((u, i) =>
          [-16, -9, 9, 16].map((h, j) => [x + u, y + h, out + s * (i % 3 && j % 3 ? 5 : 0.3)]),
        ),
      ),
      faceMove,
    )
  }
  const end = front ? run[0] : run.at(-1)
  // The front crush boxes use a taller flange than the rear stays.
  const h = front ? 83 : 72
  const flange = [
    [-67, -h],
    [54, -h],
    [67, 13 - h],
    [67, h - 12],
    [55, h],
    [-67, h],
  ]
  const [dzBolt, dyBolt] = front ? [50, 63] : [45, 49]
  const mounts = [[0, 0, 29]]
  for (const dz of [-dzBolt, dzBolt])
    for (const dy of [-dyBolt, dyBolt]) mounts.push([dz, dy, 7])
  part(
    title + ' impact beam mounting plate',
    eCoat,
    blank(flange, mounts, 4)
      .rotateY(Math.PI / 2)
      .translate(end[0] - Math.sign(dx) * 2, end[1], z * s),
    [dx * 1.6, 70, s * 120],
  )

  // Reinforced seats coincide with the suspension's four rubber bushings.
  const positions = front ? [-1612, -1078] : [1121, 1569]
  for (const x of positions) {
    const mount = [dx, -59, 120 * s]
    const height = front ? (x < -1400 ? 500 : 451) : 427
    part(
      'Subframe mounting saddle',
      eCoat,
      sheet(
        [x - 49, x + 49].map((p) => [
          [p, height + 22, s * (z - 48)],
          [p, 405, s * (z - 15)],
          [p, 405, s * 330],
          [p, 419, s * 322],
          [p, height, s * (z - 50)],
        ]),
      ),
      mount,
    )
    stud('Subframe locator', steel, [x, 406, 369 * s], 25, 16, mount)
    stud('Captive crossmember nut', zinc, [x, 420, 369 * s], 16, 12, [dx, -21, s * 120], 'y', 6)
  }
}

function floorStampings(add) {
  const { part, stud } = tools(add, 'chassis')
  const front = [0, 525, 0],
    cargo = [100, 559, 0]
  const deck = [
    [-750, 4],
    [-680, 4],
    [-658, 0],
    [-147, 0],
    [-120, 13],
    [-94, 79],
    [-72, 86],
    [72, 86],
    [94, 79],
    [120, 13],
    [147, 0],
    [658, 0],
    [680, 4],
    [750, 4],
  ]
  const stations = [
    [-981, 546, 1],
    [-901, 415, 1],
    [-800, 353, 1],
    [-150, 353, 1],
    [325, 362, 1],
    [425, 414, 0],
    [905, 414, 0],
  ]
  part(
    'Stamped cabin floor and center tunnel',
    pearl,
    sheet(stations.map(([x, y, f]) => deck.map(([z, h]) => [x, y + h * f, z * (x < -900 ? 0.79 : 1)]))),
    front,
  )
  for (const s of [-1, 1]) {
    for (const z of [210, 342, 474, 606]) {
      for (const [from, to] of [
        [-757, -495],
        [-380, -106],
        [43, 286],
      ]) {
        const run = [from, from + 18, to - 18, to]
        part(
          'Floor stiffening rib',
          zinc,
          sheet(
            run.map((x, i) =>
              [-21, -12, 12, 21].map((v, j) => [
                x,
                353.25 + (Math.max(0, x + 150) * 9) / 475 + (i % 3 && j % 3 ? 10 : 0),
                s * (z + v),
              ]),
            ),
          ),
          front,
        )
      }
    }
    for (const x of [-628, 188]) {
      stud('Floor drain plug', black, [x, x < 0 ? 353 : 360, 535 * s], 20, 6, [0, 631, 0])
    }
    const sill = [0, 294, 306 * s]
    part(
      'Inner rocker panel',
      zinc,
      sheet(
        [-861, -735, 674, 829].map((x, i) => {
          const k = i % 3 ? 1 : 0.8
          return [
            [x, 367, 746 * s],
            [x, 350, 746 * s],
            [x, 350, (746 + 58 * k) * s],
            [x, 330, (746 + 72 * k) * s],
            [x, 286, (746 + 72 * k) * s],
            [x, 267, 758 * s],
            [x, 249, 758 * s],
          ]
        }),
      ),
      sill,
    )
    const flange = [
      [-852, 270],
      [-729, 252],
      [663, 252],
      [819, 270],
      [819, 350],
      [-852, 350],
    ]
    const access = [-715, -549, -322, -74, 161, 396, 593, 732].map((x) => [x, 309, 13])
    part('Sill inner reinforcement plate', eCoat, blank(flange, access, 3).translate(0, 0, 750 * s), [
      0,
      294,
      202 * s,
    ])
    for (const x of [-703, 573]) {
      part(
        'Jacking reinforcement',
        steel,
        sheet(
          [x - 59, x + 59].map((a) => [
            [a, 245, 761 * s],
            [a, 265, 761 * s],
            [a, 281, 801 * s],
            [a, 308, 816 * s],
          ]),
        ),
        [0, 194, 310 * s],
      )
    }
    const offset = [0, 113, s * 83]
    part(
      'Floor side rail',
      eCoat,
      sheet(
        [
          [-803, 325, 465],
          [-624, 350, 435],
          [300, 361, 435],
          [804, 326, 488],
        ].map(([x, y, z]) => beam(48, 73).map(([v, h]) => [x, y + h, s * (z + v)])),
      ),
      offset,
    )
  }
  for (const [x, y, w, h, name] of [
    [-800, 349, 744, 69, 'Toe panel crossmember'],
    [-434, 350, 744, 60, 'Seat front crossmember'],
    [-35, 352, 744, 65, 'Seat rear crossmember'],
    [483, 410, 740, 74, 'Rear bench crossmember'],
    [908, 415, 608, 76, 'Battery support crossmember'],
    [1199, 540, 560, 68, 'Rear floor crossmember'],
    [2021, 543, 580, 56, 'Rear end crossmember'],
  ]) {
    const move = [x * 0.04, 307, 0]
    const arc =
      x < 0
        ? [
            [-w, 0],
            [-168, 0],
            [-101, 82],
            [101, 82],
            [168, 0],
            [w, 0],
          ]
        : [
            [-w, 0],
            [w, 0],
          ]
    part(
      name,
      x < 0 ? zinc : steel,
      sheet(arc.map(([z, rise]) => beam(46, h).map(([v, d]) => [x + v, y + rise + d, z]))),
      move,
    )
    for (const side of [-1, 1]) {
      stud('Crossmember anchor', steel, [x, y - h - 4, (w - 68) * side], 15, 8, move)
      stud(
        'Crossmember flange bolt',
        zinc,
        [x, y - h - 16, (w - 68) * side],
        10,
        20,
        [move[0], 211, 0],
        'y',
        6,
      )
    }
  }
  // The luggage deck rises over the axle and has a recessed spare tire well.
  part(
    'Rear floor riser',
    pearl,
    sheet(
      [
        [905, 414],
        [971, 422],
        [1085, 562],
        [1176, 564],
      ].map(([x, y]) => [
        [x, y, -568],
        [x, y, 568],
      ]),
    ),
    cargo,
  )
  const pan = [
    [-462, -567],
    [341, -567],
    [474, -706],
    [474, 706],
    [341, 567],
    [-462, 567],
  ]
  // Keep the spare pan and its threaded boss with the rear stamping.
  const bay = tools(add, 'sparePan')
  bay.part(
    'Rear luggage floor',
    pearl,
    blank(pan, [[0, 0, 376]], 3)
      .rotateX(-Math.PI / 2)
      .translate(1638, 563, 0),
    [0, 0, 0],
  )
  const bowl = [
    [0, 552],
    [59, 552],
    [79, 541.5],
    [324, 541.5],
    [346, 547],
    [376, 565],
    [393, 565],
  ]
  bay.part(
    'Spare wheel well',
    zinc,
    new T.LatheGeometry(
      bowl.map(([r, y]) => new T.Vector2(r, y)),
      64,
    ).translate(1638, 0, 0),
    [0, 0, 0],
  )
  bay.stud('Spare wheel retaining boss', steel, [1638, 565, 0], 23, 26, [0, 0, 0])
}

function sideStampings(add, s) {
  const { part, stud } = tools(add, 'chassis')
  const pillar = [0, 551, 322 * s]
  // Tapered center pillar with a foot spanning the sill, a return behind
  // the upper door frames and service apertures for the belt mechanism.
  const profile = [
    [339, 123],
    [468, 108],
    [642, 69],
    [1047, 51],
    [1420, 46],
    [1548, 84],
    [1582, 108],
  ]
  const lean = (y) => 725 - Math.max(0, y - 1000) * 0.148
  const rim = (v) => profile.map(([y, w]) => [194 + v * w, y])
  const post = blank(
    [...rim(1), ...rim(-1).reverse()],
    [
      [193, 461, 45],
      [193, 589, 24],
      [193, 803, 15],
      [193, 1001, 19],
      [193, 1271, 13],
      [193, 1482, 12],
    ],
    4,
  )
  const p = post.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + s * lean(p.getY(i)))
  post.computeVertexNormals()
  part('Center pillar reinforcement', zinc, post, pillar)
  for (const v of [-1, 1])
    part(
      'Center pillar flange',
      eCoat,
      sheet(
        profile.map(([y, w]) => [
          [194 + v * w, y, s * lean(y)],
          [194 + v * (w + 6), y, s * (lean(y) + 29)],
          [194 + v * (w + 18), y, s * (lean(y) + 30)],
        ]),
      ),
      pillar,
    )
  part(
    'Side roof inner rail',
    pearl,
    sheet(
      [
        [-892, 1130, 778],
        [-558, 1347, 715],
        [-286, 1503, 661],
        [20, 1576, 638],
        [227, 1585, 628],
        [1010, 1596, 636],
        [1310, 1584, 648],
        [1780, 1531, 660],
      ].map(([x, y, z]) => [
        [x, y - 22, s * z],
        [x, y, s * z],
        [x, y + 13, s * (z + 41)],
        [x, y + 17, s * (z + 53)],
      ]),
    ),
    [0, 772, s * 322],
  )
  for (const [name, dx, path] of [
    [
      'Hinge pillar',
      -134,
      [
        [-783, 331, 744, 91],
        [-839, 590, 752, 72],
        [-875, 861, 752, 64],
        [-892, 1130, 778, 51],
      ],
    ],
    [
      'Rear inner quarter pillar',
      160,
      [
        [809, 341, 719, 75],
        [909, 750, 748, 65],
        [1170, 954, 755, 62],
        [1332, 1221, 752, 94],
        [1301, 1584, 650, 71],
      ],
    ],
  ]) {
    part(
      name,
      pearl,
      sheet(
        path.map(([x, y, z, w]) => [
          [x - w, y, s * (z + 34)],
          [x - w + 15, y, s * (z + 34)],
          [x - w + 22, y, s * z],
          [x + w - 24, y, s * z],
          [x + w - 15, y, s * (z + 34)],
          [x + w, y, s * (z + 34)],
        ]),
      ),
      [dx, 551, s * 322],
    )
  }
  for (const x of [-726, 114, 265, 768])
    stud('Sill locating pin', steel, [x, 353, s * 758], 8, 31, [0, 431, s * 322])
}

function outerMoldings(add, s) {
  const { part, stud } = tools(add, trimSection(s))
  // The rocker retainer is clipped to the sill, independently of the
  // moving lower door garnishes. Expose the keyholes behind the clips.
  const xLocations = [-766, -588, -392, -178, 47, 257, 461, 646, 760]
  const edge = [
    [-857, 283],
    [-817, 272],
    [761, 272],
    [848, 286],
    [819, 309],
    [-823, 309],
  ]
  part(
    'Rocker garnish retainer',
    eCoat,
    blank(
      edge,
      xLocations.map((x) => [x, 294, 6]),
      4,
    ).translate(0, 0, s * 854),
    [0, 505, s * 807],
  )
  part(
    'Rocker lower molding',
    polymer,
    sheet(
      [
        [-857, 827],
        [-762, 846],
        [745, 846],
        [848, 827],
      ].map(([x, z]) => [
        [x, 275, s * (z - 54)],
        [x, 260, s * (z - 43)],
        [x, 259, s * (z + 10)],
        [x, 268, s * (z + 18)],
        [x, 283, s * (z + 18)],
      ]),
    ),
    [0, 322, s * 1050],
  )
  for (const x of xLocations) {
    stud('Rocker retainer clip', zinc, [x, 294, s * 854], 5.6, 22, [0, 505, s * 1130], 'z')
    stud('Rocker clip head', black, [x, 294, s * 867], 10, 5, [0, 505, s * 1130], 'z')
    stud('Underbody push fastener', steel, [x, 259, s * 824], 11, 13, [0, 173, s * 1050])
  }
  for (const d of [-1, 1]) {
    const pos = d * 240
    const clips = [
      [-478, 385, 879],
      [-451, 564, 893],
      [-338, 790, 907],
      [-163, 874, 922],
      [0, 884, 922],
      [163, 874, 922],
      [338, 790, 907],
      [451, 564, 893],
      [478, 385, 879],
    ]
    for (const [u, y, w] of clips) {
      const [x0, y0, z0] = shape((1345 * d + u) / 1000, y / 1000, (s * w) / 1000).map((v) => v * 1000)
      const place = (r) => [x0, y0, z0 + s * r]
      const retainer = [pos, 941, s * 670]
      const clip = [pos, 1070, s * 1255]
      part(
        'Arch molding clip socket',
        polymer,
        new T.BoxGeometry(22, 21, 13).translate(...place(-10)),
        retainer,
      )
      stud('Plastic arch retainer', zinc, place(2), 6, 19, clip, 'z', 8)
      stud('Arch retainer cap', black, place(13), 10, 5, clip, 'z')
    }
    for (const x of [-447, 447]) {
      for (const y of [301, 433]) {
        const p = [1345 * d + x, y, s * 794]
        const move = [pos + Math.sign(x) * 127, 498, s * 405]
        stud('Liner screw', steel, p, 4, 31, move, 'x')
        stud('Liner washer', zinc, [p[0] - Math.sign(x) * 16, y, p[2]], 12, 3, move, 'x')
        stud('Liner hex head', black, [p[0] - Math.sign(x) * 20, y, p[2]], 7, 6, move, 'x', 6)
      }
    }
  }
}

export function addChassisParts(add) {
  floorStampings(add)
  for (const s of [-1, 1]) {
    longitudinal(add, s, true)
    longitudinal(add, s, false)
    sideStampings(add, s)
    outerMoldings(add, s)
  }
}
