import { at, mix } from './parts.js'

// Fascia profiles are [distance from centre, height, relief] in millimetres.
// All offsets follow the shell. The larger positive offsets form the two
// creases in the painted cheeks and the rolled leading edge of the bumper.
export function addNose(kit) {
  const { m, front, side, strip, grid, emblem } = kit
  const finish = (base, color, metalness, roughness) => {
    const material = base.clone()
    material.color.setHex(color)
    material.metalness = metalness
    material.roughness = roughness
    return material
  }
  const bright = finish(m.metal, 0xe0dfdb, 0.25, 0.32)
  const graphite = finish(m.gloss, 0x30333a, 0.44, 0.31)
  const chrome = finish(m.metal, 0xc5c9d1, 0.54, 0.19)
  const backing = finish(m.dark, 0x26282b, 0.18, 0.42)
  const amber = finish(m.amber, 0xff6a07, 0.18, 0.27)
  const drl = finish(m.chrome, 0xdde3e9, 0.36, 0.24)
  drl.name = 'pearl-drl'
  const lensSteel = finish(m.mirror, 0x677184, 0.42, 0.19)
  const face = (z, y, d) => [front(y / 1000, Math.abs(z) / 1000) - d / 1000, y / 1000, z / 1000]
  const lerp = (a, b, u) => a.map((v, i) => mix(v, b[i], u))
  const res = (a, b) => Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 32))
  const band = (sign, mat, a, b) => {
    for (let i = 1; i < a.length; i++) {
      const n = Math.max(res(a[i - 1], a[i]), res(b[i - 1], b[i]))
      const k = Math.max(res(a[i - 1], b[i - 1]), res(a[i], b[i]))
      grid(mat, n, k, (u, v) => {
        const [z, y, d] = lerp(lerp(a[i - 1], a[i], u), lerp(b[i - 1], b[i], u), v)
        return face(z * sign, y, d)
      })
    }
  }
  const lift = (path, d) => path.map(([z, y]) => [z, y, d])
  const cut = (path, sx, sy, cy, d) => path.map(([z, y]) => [z * sx, cy + (y - cy) * sy, d])
  const radiator = [
    [0, 909],
    [329, 909],
    [370, 900],
    [401, 879],
    [517, 759],
    [531, 730],
    [529, 699],
    [517, 674],
    [470, 686],
    [0, 690],
  ]
  const crest = [
    [0, 934, 55],
    [344, 934, 55],
    [387, 924, 56],
    [424, 904, 62],
    [551, 768, 76],
    [566, 732, 81],
    [561, 687, 77],
    [544, 638, 74],
    [465, 656, 72],
    [0, 659, 72],
  ]
  const cheek = [
    [0, 961, 24],
    [341, 961, 24],
    [415, 961, 23],
    [467, 927, 20],
    [576, 822, 22],
    [653, 733, 43],
    [633, 616, 29],
    [699, 432, 38],
    [454, 623, 80],
    [0, 627, 80],
  ]
  const opening = [
    [686, 513],
    [699, 529],
    [730, 531],
    [759, 517],
    [879, 401],
    [900, 370],
    [909, 329],
  ]
  for (const s of [-1, 1]) {
    const sculpt = (mat, ...rows) => {
      for (let i = 1; i < rows.length; i++) band(s, mat, rows[i - 1], rows[i])
    }
    const plane = (mat, shape, depth) => {
      const outside = shape.map(([y, z]) => [z, y, depth])
      sculpt(
        mat,
        shape.map(([y]) => [0, y, depth]),
        outside,
      )
    }

    // Shallow hood return above the narrow trim that joins both lamps.
    sculpt(
      m.paint,
      [
        [0, 1046, 0],
        [443, 1046, 0],
        [710, 1046, 0],
        [820, 1046, 0],
      ],
      [
        [0, 987, 18],
        [443, 987, 18],
        [710, 1009, 14],
        [820, 1027, 5],
      ],
      [
        [0, 974, 19],
        [443, 974, 19],
        [710, 995, 15],
        [820, 1018, 3],
      ],
    )
    sculpt(
      m.gloss,
      [
        [0, 976, 22],
        [444, 976, 22],
      ],
      [
        [0, 955, 25],
        [445, 955, 25],
      ],
    )
    sculpt(
      m.paint,
      [
        [0, 980, 26],
        [87, 980, 25],
        [133, 957, 26],
      ],
      [
        [0, 956, 45],
        [77, 956, 42],
        [133, 956, 26],
      ],
      [
        [0, 938, 55],
        [75, 938, 52],
        [133, 946, 39],
      ],
    )
    plane(m.black, opening, 12)
    sculpt(
      m.black,
      [
        [470, 686, 12],
        [513, 686, 12],
      ],
      [
        [470, 686, 12],
        [517, 674, 12],
      ],
    )
    sculpt(m.dark, cut(radiator, 0.957, 0.855, 798, 12), cut(radiator, 0.965, 0.875, 798, 39))
    sculpt(
      m.gloss,
      cut(radiator, 0.965, 0.875, 798, 39),
      cut(radiator, 0.981, 0.938, 798, 56),
      lift(radiator, 59),
    )
    sculpt(graphite, lift(radiator, 59), cut(radiator, 1.006, 1.024, 798, 60))
    const inside = cut(radiator, 1.006, 1.024, 798, 60)
    // The raised edge of the radiator opening is rolled rather than knife-sharp.
    const near = crest.map((p, i) => lerp(p, inside[i], 0.16))
    const far = crest.map((p, i) => lerp(p, cheek[i], 0.11))
    sculpt(m.paint, inside, near, far, cheek)
    sculpt(m.paint, cheek.slice(0, 5), lift(cheek.slice(0, 5), 1))
    sculpt(m.paint, cheek.slice(7), lift(cheek.slice(7), 1))

    // Extend the geometric flanks from the LED headlamps to the air curtains.
    const inner = cheek.slice(4, 8)
    const crease = [
      [748, 846, 15],
      [727, 734, 27],
      [712, 592, 19],
      [771, 460, 12],
    ]
    const edge = [
      [820, 884, 0],
      [820, 753, 0],
      [820, 520, 0],
      [820, 434, 0],
    ]
    const shoulder = [
      [799, 861, 6],
      [802, 763, 12],
      [801, 530, 7],
      [809, 438, 4],
    ]
    sculpt(m.paint, inner, crease, shoulder, edge)
    sculpt(
      m.paint,
      [inner[3], crease[3], shoulder[3], edge[3]],
      [
        [699, 432, 38],
        [763, 430, 21],
        [807, 429, 5],
        [820, 428, 0],
      ],
    )
    // Lower valance. The dark surround rolls forward at the chin.
    const join = [cheek[9], cheek[8], cheek[7], [763, 430, 21], [820, 428, 0]]
    const roll = [
      [0, 611, 84],
      [450, 607, 84],
      [691, 422, 43],
      [766, 421, 23],
      [820, 424, 3],
    ]
    const bottom = [
      [0, 332, 52],
      [478, 332, 53],
      [699, 348, 36],
      [752, 361, 25],
      [820, 370, 3],
    ]
    sculpt(m.dark, join, roll)
    sculpt(
      m.gloss,
      roll,
      [
        [0, 593, 73],
        [439, 590, 72],
        [659, 416, 44],
        [762, 409, 19],
        [820, 411, 3],
      ],
      bottom,
      [
        [0, 269, 49],
        [500, 269, 50],
        [702, 280, 25],
        [755, 294, 16],
        [820, 317, 2],
      ],
      [
        [0, 263, -20],
        [500, 263, -20],
        [704, 272, -5],
        [750, 285, -2],
        [820, 306, 0],
      ],
    )
    // The top seam of the black valance curls back into the wheel arch.
    for (const [lo, hi, mat, depth] of [
      [304, 418, m.gloss, 3],
      [418, 426, graphite, 5],
    ]) {
      grid(mat, 13, 5, (u, v) => {
        const y = (mix(lo, hi, v) - 23 * u) / 1000
        const x = mix(front(y, 0.82) - 0.003, -1.816, u)
        return [x, y, s * (side(x, y) + 0.001 + depth * 0.001 * Math.sin(Math.PI * u))]
      })
    }
    sculpt(
      backing,
      [
        [0, 588, 74],
        [433, 584, 73],
        [654, 416, 46],
      ],
      [
        [0, 519, 69],
        [429, 515, 70],
        [610, 403, 55],
      ],
      [
        [0, 354, 62],
        [456, 354, 62],
        [606, 355, 52],
      ],
    )
    const mouth = [
      [0, 480],
      [427, 479],
      [461, 469],
      [527, 402],
      [527, 371],
      [509, 354],
      [0, 354],
    ]
    plane(
      m.black,
      [
        [354, 509],
        [371, 527],
        [402, 527],
        [469, 461],
        [479, 427],
        [480, 0],
      ],
      71,
    )
    sculpt(m.dark, cut(mouth, 0.97, 0.82, 416, 71), lift(mouth, 81), cut(mouth, 1.025, 1.13, 416, 65))
    for (let i = 0; i < 3; i++) {
      const y = 381 + i * 35,
        w = 515 - Math.max(i * 35 - 21, 0)
      sculpt(
        m.dark,
        [
          [0, y + 7, 74],
          [w, y + 7, 74],
        ],
        [
          [0, y + 3, 81],
          [w, y + 3, 81],
        ],
      )
      sculpt(
        m.gloss,
        [
          [0, y + 3, 81],
          [w, y + 3, 81],
        ],
        [
          [0, y - 5, 80],
          [w, y - 5, 80],
        ],
      )
    }
    for (let j = 0; j < 6; j++) {
      const z = j * 88 + 22
      sculpt(
        m.dark,
        [
          [z, 355, 74],
          [z, 472, 74],
        ],
        [
          [z + 8, 355, 76],
          [z + 8, 472, 76],
        ],
      )
    }
    // Long brushed-silver chin with a chamfered, forward-facing leading edge.
    const rim = [
      [0, 338, 71],
      [430, 338, 70],
      [498, 332, 67],
      [573, 290, 61],
    ]
    const lip = [
      [0, 323, 77],
      [440, 323, 76],
      [505, 319, 73],
      [600, 285, 62],
    ]
    const foot = [
      [0, 265, 71],
      [454, 265, 70],
      [536, 265, 67],
      [600, 274, 59],
    ]
    sculpt(m.gloss, lift(rim, 39), rim)
    sculpt(
      m.gloss,
      [rim[2], rim[3]],
      [
        [548, 333, 49],
        [637, 283, 28],
      ],
    )
    sculpt(bright, rim, lip, foot)
    sculpt(m.metal, foot, [
      [0, 252, 47],
      [455, 252, 45],
      [535, 255, 44],
      [594, 263, 42],
    ])
    sculpt(
      m.dark,
      [
        [0, 252, 47],
        [455, 252, 45],
        [535, 255, 44],
        [594, 263, 42],
      ],
      lift(foot, -90),
    )
    addVent(sculpt)
    addLamp(s)
  }

  // Continuous horizontal ribs with alternating recessed honeycomb openings.
  for (let j = 0; j < 5; j++) {
    const y = 717 + j * 41
    const width = at(y, opening) - 18
    for (let i = -5; i <= 5; i++) {
      const z = (i + (j % 2) * 0.5) * 105
      if (Math.abs(z) + 36 > width) continue
      const loop = (rx, ry, d) =>
        [
          [-1, 0],
          [-0.84, -1],
          [0.84, -1],
          [1, 0],
          [0.84, 1],
          [-0.84, 1],
          [-1, 0],
        ].map(([x, h]) => face(z + x * rx, y + h * ry, d))
      strip(m.black, loop(37, 10, 13), loop(40, 11, 31))
      strip(m.gloss, loop(40, 11, 31), loop(51, 17, 40))
      strip(m.gloss, loop(51, 17, 40).slice(0, 4), loop(52, 20, 42).slice(0, 4))
      strip(graphite, loop(41, 10, 34).slice(0, 4), loop(46, 14, 41).slice(0, 4))
      strip(m.gloss, loop(51, 17, 40).slice(3), loop(52, 20, 42).slice(3))
    }
    const rail = (h, d) =>
      Array.from({ length: 35 }, (_, i) => face((i / 17 - 1) * (at(y + h, opening) - 18), y + h, d))
    strip(m.dark, rail(-14, 28), rail(-17, 44))
    strip(m.gloss, rail(-17, 44), rail(-23, 44))
    strip(m.dark, rail(-23, 44), rail(-27, 19))
  }
  const mount = front(0.91, 0) - 0.063
  const ring = (offset, size) =>
    Array.from({ length: 41 }, (_, i) => {
      const angle = (i * Math.PI) / 20
      return [mount + offset, 0.91 + size * 0.063 * Math.sin(angle), size * 0.093 * Math.cos(angle)]
    })
  strip(m.paint, ring(0.053, 1.2), ring(0.003, 1.1))
  strip(m.badge, ring(0.003, 1.1), ring(0.003, 1.05))
  strip(m.badgeInset, ring(0.003, 1.05), ring(-0.005, 0.98))
  emblem(mount, 0.91, 1.04, -1)

  function addVent(sculpt) {
    const contour = [
      [666, 728],
      [731, 725],
      [744, 706],
      [777, 545],
      [777, 506],
      [761, 482],
      [747, 478],
      [648, 610],
      [666, 728],
    ]
    const vent = (z, y, d) => [z, y, d - 0.27 * (z - 671)]
    const scale = (f, d) => contour.map(([z, y]) => vent(720 + (z - 720) * f, 602 + (y - 602) * f, d))
    sculpt(m.paint, scale(1.19, 18), scale(1.01, 46))
    sculpt(graphite, scale(1.01, 46), scale(0.96, 47))
    sculpt(m.gloss, scale(0.96, 47), scale(0.88, 43))
    sculpt(m.black, scale(0.88, 43), scale(0, 42))
    for (let j = 0; j < 13; j++) {
      const y = 512 + 15 * j
      const left = at(y, [
        [512, 735],
        [610, 667],
        [702, 679],
      ])
      const right = at(y, [
        [512, 764],
        [541, 767],
        [695, 735],
      ])
      sculpt(
        m.dark,
        [vent(left, y + 2, 44), vent(right, y + 2, 44)],
        [vent(left, y, 45), vent(right, y, 45)],
      )
      sculpt(
        m.gloss,
        [vent(left, y, 45), vent(right, y, 45)],
        [vent(left, y - 4, 44), vent(right, y - 4, 44)],
      )
    }
  }

  // Headlamp coordinates follow the nose around the side of the fender.
  function addLamp(s) {
    const lens = (u, y, d) => {
      if (u <= 820) return face(u * s, y, d)
      const t = (u - 820) / 330
      const start = front(y / 1000, 0.82) - d / 1000
      const x = mix(start, -1.68, t)
      const rise = d * (1 - 0.76 * t)
      return [x, y / 1000, s * mix(0.82, side(x, y / 1000) + rise / 1000, Math.min(1, 8 * t))]
    }
    const ribbon = (mat, d, rows) => {
      for (let i = 1; i < rows.length; i++) {
        const n = Math.ceil((rows[i][0] - rows[i - 1][0]) / 17)
        const pt = (u, v, height) => {
          const [z, l, h] = lerp(rows[i - 1], rows[i], u)
          return lens(z, mix(l, h, v), height)
        }
        grid(mat, n, 3, (u, v) => pt(u, v, d))
        if (mat === m.gloss) for (const v of [0, 1]) grid(mat, n, 1, (u, t) => pt(u, v, d * t))
      }
    }
    // Black upper brow and the stepped silver reflector inside the headlight.
    ribbon(m.gloss, 25, [
      [424, 956, 976],
      [463, 930, 981],
      [575, 825, 990],
      [740, 858, 1007],
      [820, 879, 1020],
      [997, 937, 1036],
      [1150, 1038, 1041],
    ])
    ribbon(m.smoke, 27, [
      [443, 962, 970],
      [580, 836, 983],
      [740, 866, 999],
      [820, 891, 1011],
      [990, 943, 1027],
      [1125, 1022, 1034],
    ])
    ribbon(m.gunmetal, 29, [
      [455, 959, 964],
      [573, 864, 971],
      [753, 881, 994],
      [820, 895, 1006],
      [956, 952, 1020],
      [1000, 1019, 1021],
    ])
    ribbon(m.glass, 31, [
      [481, 949, 952],
      [577, 856, 919],
      [734, 880, 941],
      [820, 896, 960],
      [919, 941, 980],
      [940, 982, 985],
    ])
    ribbon(chrome, 33, [
      [531, 906, 911],
      [580, 857, 866],
      [697, 874, 876],
      [778, 888, 889],
    ])
    // The main projector sits in a single angular surround.
    ribbon(lensSteel, 33, [
      [638, 891, 902],
      [656, 881, 921],
      [725, 892, 932],
      [764, 913, 925],
    ])
    ribbon(m.smoke, 35, [
      [643, 898, 901],
      [669, 884, 916],
      [731, 898, 929],
      [758, 916, 921],
    ])
    ribbon(m.black, 37, [
      [669, 899, 910],
      [692, 891, 923],
      [722, 896, 928],
      [738, 917, 921],
    ])
    ribbon(m.mirror, 39, [
      [686, 901, 904],
      [708, 904, 914],
      [727, 913, 919],
    ])
    ribbon(bright, 41, [
      [694, 905, 910],
      [707, 905, 916],
      [722, 915, 917],
    ])
    ribbon(m.window, 34, [
      [552, 906, 912],
      [591, 881, 907],
      [628, 885, 911],
      [647, 905, 913],
    ])
    // Raised reflector buckets behind the folded running-light guide.
    for (let i = 0; i < 5; i++) {
      const z = 562 + i * 51,
        y = 946 + i * 6
      ribbon(lensSteel, 33, [
        [z - 23, y - 11, y + 16],
        [z + 18, y - 6, y + 21],
        [z + 24, y + 21, y + 22],
      ])
      ribbon(m.metal, 35, [
        [z - 19, y - 7, y + 9],
        [z + 13, y - 2, y + 14],
        [z + 17, y + 15, y + 19],
      ])
      ribbon(bright, 37, [
        [z - 15, y - 5, y - 1],
        [z + 3, y - 2, y + 4],
        [z + 16, y, y + 2],
      ])
    }
    ribbon(bright, 38, [
      [463, 957, 964],
      [534, 900, 944],
      [733, 927, 966],
      [820, 938, 983],
      [912, 964, 1001],
      [960, 1008, 1012],
    ])
    ribbon(m.mirror, 40, [
      [466, 959, 961],
      [535, 908, 934],
      [735, 934, 955],
      [820, 946, 969],
      [913, 972, 991],
      [950, 1005, 1010],
    ])
    ribbon(drl, 42, [
      [476, 956, 963],
      [535, 913, 934],
      [734, 938, 959],
      [820, 951, 974],
      [915, 978, 996],
      [947, 1005, 1010],
    ])
    ribbon(amber, 32, [
      [959, 943, 949],
      [997, 960, 994],
      [1066, 1002, 1021],
      [1105, 1020, 1027],
    ])
    ribbon(m.gunmetal, 35, [
      [989, 963, 965],
      [1022, 989, 995],
      [1085, 1017, 1018],
    ])
  }
}
