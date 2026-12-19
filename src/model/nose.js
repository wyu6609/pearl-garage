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
  amber.emissive.setHex(0x652100)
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
    [0, 907],
    [321, 907],
    [355, 902],
    [392, 878],
    [504, 751],
    [521, 720],
    [522, 687],
    [511, 665],
    [477, 653],
    [0, 656],
  ]
  const crest = [
    [0, 934, 55],
    [336, 934, 55],
    [378, 929, 59],
    [416, 902, 64],
    [548, 754, 83],
    [556, 724, 87],
    [550, 652, 73],
    [542, 598, 65],
    [470, 620, 71],
    [0, 624, 73],
  ]
  const cheek = [
    [0, 961, 24],
    [341, 961, 24],
    [419, 960, 22],
    [453, 927, 23],
    [557, 809, 24],
    [683, 728, 35],
    [656, 616, 21],
    [708, 422, 25],
    [467, 588, 64],
    [0, 592, 65],
  ]
  // The radiator has a flat dark rear face and a deeply recessed surround.
  const opening = [
    [653, 475],
    [664, 511],
    [687, 522],
    [720, 521],
    [751, 504],
    [878, 392],
    [902, 355],
    [907, 321],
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
    sculpt(m.dark, cut(radiator, 0.957, 0.855, 780, 12), cut(radiator, 0.965, 0.875, 780, 39))
    sculpt(
      m.gloss,
      cut(radiator, 0.965, 0.875, 780, 39),
      cut(radiator, 0.981, 0.938, 780, 56),
      lift(radiator, 59),
    )
    sculpt(graphite, lift(radiator, 59), cut(radiator, 1.006, 1.024, 780, 60))
    sculpt(m.paint, cut(radiator, 1.006, 1.024, 780, 60), crest, cheek)
    sculpt(m.paint, cheek.slice(0, 5), lift(cheek.slice(0, 5), 1))
    sculpt(m.paint, cheek.slice(7), lift(cheek.slice(7), 1))

    // Extend the geometric flanks from the LED headlamps to the air curtains.
    const inner = cheek.slice(4, 8)
    const crease = [
      [694, 830, 11],
      [719, 728, 23],
      [699, 616, 18],
      [747, 464, 17],
    ]
    const edge = [
      [820, 871, 0],
      [820, 751, 0],
      [820, 509, 0],
      [820, 414, 0],
    ]
    sculpt(m.paint, inner, crease, edge)
    sculpt(
      m.paint,
      [inner[3], crease[3], edge[3]],
      [
        [728, 407, 16],
        [758, 406, 9],
        [820, 405, 0],
      ],
    )

    // Lower valance. The dark surround rolls forward at the chin.
    const join = [
      [0, 592, 65],
      [467, 588, 64],
      [708, 422, 25],
      [727, 407, 16],
      [820, 405, 2],
    ]
    const roll = [
      [0, 580, 69],
      [457, 576, 68],
      [700, 414, 30],
      [725, 401, 22],
      [820, 399, 1],
    ]
    const bottom = [
      [0, 335, 53],
      [482, 335, 52],
      [698, 340, 36],
      [727, 350, 26],
      [820, 360, 1],
    ]
    sculpt(graphite, join, roll)
    sculpt(
      m.gloss,
      roll,
      [
        [0, 566, 58],
        [443, 562, 58],
        [662, 407, 31],
        [715, 396, 20],
        [820, 387, 1],
      ],
      bottom,
      [
        [0, 273, 44],
        [501, 273, 46],
        [705, 286, 20],
        [750, 303, 10],
        [820, 325, 1],
      ],
      [
        [0, 270, -20],
        [501, 270, -20],
        [704, 277, -3],
        [750, 293, -3],
        [820, 319, 0],
      ],
    )
    sculpt(
      backing,
      [
        [0, 568, 59],
        [442, 565, 59],
        [654, 410, 37],
      ],
      [
        [0, 517, 47],
        [432, 514, 47],
        [595, 392, 44],
      ],
      [
        [0, 363, 55],
        [455, 363, 55],
        [600, 360, 46],
      ],
    )
    const mouth = [
      [0, 463],
      [441, 462],
      [482, 448],
      [536, 393],
      [535, 369],
      [519, 355],
      [0, 355],
    ]
    plane(
      m.black,
      [
        [355, 520],
        [369, 535],
        [393, 536],
        [448, 482],
        [462, 441],
        [463, 0],
      ],
      60,
    )
    sculpt(m.dark, cut(mouth, 0.97, 0.82, 405, 60), lift(mouth, 66), cut(mouth, 1.015, 1.12, 405, 48))
    for (let i = 0; i < 3; i++) {
      const y = 373 + i * 29,
        w = 518 - i * 21
      sculpt(
        m.dark,
        [
          [0, y + 6, 65],
          [w, y + 6, 65],
        ],
        [
          [0, y + 2, 69],
          [w, y + 2, 69],
        ],
      )
      sculpt(
        m.gloss,
        [
          [0, y + 2, 69],
          [w, y + 2, 69],
        ],
        [
          [0, y - 4, 67],
          [w, y - 4, 67],
        ],
      )
    }
    for (let j = 0; j < 6; j++) {
      const z = j * 91 + 17
      sculpt(
        m.dark,
        [
          [z, 360, 63],
          [z, 452, 63],
        ],
        [
          [z + 7, 360, 64],
          [z + 7, 452, 64],
        ],
      )
    }
    // Long brushed-silver chin with a chamfered, forward-facing leading edge.
    const rim = [
      [0, 338, 71],
      [430, 338, 70],
      [498, 332, 67],
      [561, 286, 53],
    ]
    const lip = [
      [0, 323, 77],
      [440, 323, 76],
      [505, 319, 73],
      [579, 278, 58],
    ]
    const foot = [
      [0, 265, 71],
      [454, 265, 70],
      [536, 265, 67],
      [579, 273, 58],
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
      [574, 263, 42],
    ])
    sculpt(
      m.dark,
      [
        [0, 252, 47],
        [455, 252, 45],
        [535, 255, 44],
        [574, 263, 42],
      ],
      lift(foot, -90),
    )
    addVent(sculpt)
    addLamp(s)
  }

  // Staggered shallow hexagons edged with curved, glossy horizontal bars.
  for (let j = 0; j < 6; j++) {
    const y = 679 + j * 37
    const width = at(y, opening) - 20
    for (let i = -5; i <= 5; i++) {
      const z = (i + (j % 2) * 0.5) * 105
      if (Math.abs(z) + 39 > width) continue
      const loop = (rx, ry, d) =>
        [
          [-1, 0],
          [-0.78, -1],
          [0.78, -1],
          [1, 0],
          [0.78, 1],
          [-0.78, 1],
          [-1, 0],
        ].map(([x, h]) => face(z + x * rx, y + h * ry, d))
      strip(m.gloss, loop(38, 10, 13), loop(43, 12, 29))
      strip(graphite, loop(43, 12, 29), loop(51, 19, 34))
      strip(m.gloss, loop(51, 19, 34), loop(52, 20, 22))
    }
  }
  const mount = front(0.91, 0) - 0.051
  const ring = (offset, size) =>
    Array.from({ length: 41 }, (_, i) => {
      const angle = (i * Math.PI) / 20
      return [mount + offset, 0.91 + size * 0.063 * Math.sin(angle), size * 0.093 * Math.cos(angle)]
    })
  strip(m.paint, ring(0.053, 1.2).slice(0, 21), ring(0.003, 1.05).slice(0, 21))
  strip(m.black, ring(0.053, 1.05).slice(20), ring(0.003, 1.05).slice(20))
  strip(graphite, ring(0.003, 1.05), ring(-0.005, 0.98))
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
    ribbon(m.gloss, 25, [
      [427, 956, 977],
      [470, 914, 980],
      [560, 804, 990],
      [700, 824, 1003],
      [820, 866, 1020],
      [1020, 937, 1035],
      [1150, 1037, 1040],
    ])
    ribbon(m.window, 28, [
      [455, 952, 967],
      [565, 825, 978],
      [700, 840, 990],
      [820, 884, 1007],
      [1018, 951, 1023],
      [1118, 1023, 1028],
    ])
    ribbon(m.gunmetal, 30, [
      [459, 951, 958],
      [563, 846, 944],
      [718, 874, 965],
      [820, 905, 969],
      [942, 937, 983],
      [1010, 1000, 1016],
    ])
    ribbon(m.glass, 32, [
      [490, 944, 946],
      [568, 842, 926],
      [733, 865, 946],
      [820, 890, 958],
      [940, 943, 986],
      [980, 985, 990],
    ])
    for (const u of [584, 661, 738]) {
      const y = 907 + (u - 584) * 0.12
      const oval = (mat, w, h, d, dy = 0) => {
        const points = Array.from({ length: 13 }, (_, i) => {
          const a = (Math.PI * i) / 12
          return [u - w * Math.cos(a), y + dy - h * Math.sin(a), y + dy + h * Math.sin(a)]
        })
        ribbon(mat, d, points)
      }
      oval(m.gunmetal, 34, 27, 34)
      oval(m.smoke, 30, 23, 36)
      oval(m.window, 22, 18, 38)
      oval(chrome, 18, 6, 40, 6)
      oval(m.led, 7, 3, 42, 7)
    }
    ribbon(chrome, 42, [
      [459, 951, 959],
      [512, 918, 936],
      [736, 942, 958],
      [820, 949, 961],
      [930, 972, 985],
    ])
    ribbon(m.led, 44, [
      [462, 952, 965],
      [511, 931, 954],
      [746, 954, 974],
      [820, 962, 980],
      [933, 980, 996],
      [986, 1004, 1012],
    ])
    ribbon(chrome, 39, [
      [574, 835, 839],
      [780, 881, 891],
      [900, 935, 936],
    ])
    ribbon(amber, 34, [
      [984, 951, 958],
      [1041, 977, 1010],
      [1102, 1015, 1024],
    ])
  }
}
