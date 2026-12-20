import { addHeadlamps } from './headlamps'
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
  const bright = finish(m.metal, 0xaaaeb0, 0.33, 0.34)
  const graphite = finish(m.gloss, 0x30333a, 0.44, 0.31)
  const backing = finish(m.dark, 0x181a1e, 0.23, 0.41)
  const face = (z, y, d) => [front(y / 1000, Math.abs(z) / 1000) - d / 1000, y / 1000, z / 1000]
  const lerp = (a, b, u) => a.map((v, i) => mix(v, b[i], u))
  const res = (a, b) => Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 32))
  // Join the samples along a contour so reflections follow the bends through
  // the grille corners. Separate cross-sections retain the stamped panel folds.
  const band = (sign, mat, a, b) => {
    const sections = [[a[0], b[0]]]
    let depth = res(a[0], b[0])
    for (let i = 1; i < a.length; i++) {
      const n = Math.max(res(a[i - 1], a[i]), res(b[i - 1], b[i]))
      depth = Math.max(depth, res(a[i], b[i]))
      for (let j = 1; j <= n; j++) {
        sections.push([lerp(a[i - 1], a[i], j / n), lerp(b[i - 1], b[i], j / n)])
      }
    }
    const n = sections.length - 1
    grid(mat, n, depth, (u, v) => {
      const [start, end] = sections[Math.round(u * n)]
      const [z, y, d] = lerp(start, end, v)
      return face(z * sign, y, d)
    })
  }
  const lift = (path, d) => path.map(([z, y]) => [z, y, d])
  const cut = (path, sx, sy, cy, d) => path.map(([z, y]) => [z * sx, cy + (y - cy) * sy, d])
  const radiator = [
    [0, 909],
    [329, 909],
    [370, 900],
    [401, 884],
    [522, 761],
    [535, 732],
    [534, 705],
    [523, 676],
    [460, 688],
    [0, 690],
  ]
  const crest = [
    [0, 934, 55],
    [344, 934, 55],
    [387, 924, 56],
    [424, 904, 62],
    [548, 768, 70],
    [564, 732, 74],
    [564, 690, 71],
    [551, 647, 70],
    [461, 661, 70],
    [0, 665, 70],
  ]
  const cheek = [
    [0, 961, 24],
    [341, 961, 24],
    [415, 961, 23],
    [467, 927, 20],
    [576, 822, 22],
    [648, 726, 33],
    [611, 609, 27],
    [684, 456, 32],
    [436, 620, 75],
    [0, 624, 75],
  ]
  const opening = [
    [686, 527],
    [705, 534],
    [732, 535],
    [761, 522],
    [884, 401],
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
        [0, 1001, 24],
        [443, 1001, 24],
        [710, 1019, 16],
        [820, 1029, 5],
      ],
      [
        [0, 985, 27],
        [443, 985, 27],
        [710, 1005, 17],
        [820, 1024, 5],
      ],
      [
        [0, 973, 25],
        [443, 973, 25],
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
        [460, 688, 12],
        [527, 686, 12],
      ],
      [
        [460, 688, 12],
        [523, 676, 12],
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
    const near = crest.map((p, i) => lerp(p, inside[i], 0.26))
    const far = crest.map((p, i) => lerp(p, cheek[i], 0.17))
    const rollIn = near.map((p, i) => lerp(p, crest[i], 0.72))
    const rollOut = far.map((p, i) => lerp(p, crest[i], 0.72))
    const tangent = rollIn.map((p, i) => lerp(p, rollOut[i], 0.5))
    sculpt(m.paint, inside, near, tangent, far, cheek)
    sculpt(m.paint, cheek.slice(0, 5), lift(cheek.slice(0, 5), 1))
    sculpt(m.paint, cheek.slice(7), lift(cheek.slice(7), 1))

    // Extend the geometric flanks from the LED headlamps to the air curtains.
    const inner = cheek.slice(4, 8)
    const crease = [
      [748, 849, 14],
      [745, 729, 25],
      [737, 587, 16],
      [771, 457, 12],
    ]
    const edge = [
      [820, 884, 0],
      [820, 753, 0],
      [820, 520, 0],
      [820, 434, 0],
    ]
    const shoulder = [
      [799, 865, 7],
      [800, 751, 11],
      [800, 532, 7],
      [809, 448, 4],
    ]
    // The crease below the projectors rolls rearward into the front fender.
    // A narrow return catches light above the recessed air curtain.
    const flank = [inner, crease, shoulder, edge]
    const highlight = flank.map(([top, fold], i) => {
      const [z, y, d] = lerp(fold, top, 0.15)
      return [z, y, d + [0, 3, 3, 0][i]]
    })
    const fold = flank.map((path, i) => {
      const [z, y, d] = path[1]
      return [z, y, d + [0, 4, 4, 0][i]]
    })
    sculpt(
      m.paint,
      flank.map((path) => path[0]),
      highlight,
      fold,
      flank.map((path) => path[2]),
      flank.map((path) => path[3]),
    )
    grid(m.paint, 19, 6, (u, v) => {
      const y = 0.753 + 0.051 * u + (v - 0.5) * 0.082
      const x = mix(front(y, 0.82), -1.751, u)
      const peak = Math.max(0, 1 - Math.abs(v - 0.54) / 0.46) ** 1.6
      return [x, y, s * (side(x, y) + 0.004 * peak * Math.sin(Math.PI * u))]
    })
    // The two skins meet on the same sampled edge, including the corner
    // midpoint, so the black valance stays flush against the fender.
    const join = [cheek[9], cheek[8], cheek[7], [763, 451, 21], [820, 428, 1]]
    sculpt(
      m.paint,
      [inner[3], crease[3], shoulder[3], edge[3]],
      [join[2], join[3], lerp(join[3], join[4], 0.5), join[4]],
    )
    // Lower valance. The dark surround rolls forward at the chin.
    const roll = [
      [0, 607, 82],
      [432, 603, 82],
      [680, 439, 38],
      [765, 436, 21],
      [820, 421, 3],
    ]
    const bottom = [
      [0, 332, 37],
      [470, 332, 36],
      [682, 348, 40],
      [761, 354, 21],
      [820, 367, 4],
    ]
    sculpt(m.gloss, join, roll)
    sculpt(
      m.gloss,
      roll,
      [
        [0, 595, 82],
        [429, 591, 82],
        [671, 429, 40],
        [766, 421, 21],
        [820, 407, 4],
      ],
      [
        [0, 579, 73],
        [425, 575, 73],
        [654, 415, 39],
        [764, 404, 23],
        [820, 396, 4],
      ],
      bottom,
      [
        [0, 269, 49],
        [500, 269, 50],
        [690, 283, 27],
        [760, 296, 16],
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
      [304, 420, m.gloss, 3],
      [420, 428, graphite, 5],
    ]) {
      grid(mat, 15, 9, (u, v) => {
        const y = (mix(lo, hi, v) - 23 * u) / 1000
        const x = mix(front(y, 0.82) - 0.004, -1.816, u)
        return [x, y, s * (side(x, y) + 0.0015 + depth * 0.001 * Math.sin(Math.PI * u))]
      })
    }
    // The charcoal bumper insert steps back into a deep trapezoidal duct.
    // Its upper corners continue the slopes of the pearl-white crossbar.
    const shoulderLip = [
      [0, 581, 76],
      [427, 578, 76],
      [451, 564, 72],
      [632, 433, 47],
      [638, 407, 46],
      [623, 360, 42],
      [568, 327, 44],
      [0, 325, 44],
    ]
    const mouth = [
      [0, 475],
      [408, 474],
      [445, 465],
      [516, 409],
      [530, 388],
      [530, 358],
      [512, 342],
      [0, 342],
    ]
    const ledge = lift(mouth, 65)
    const inset = cut(mouth, 0.965, 0.78, 407, 49)
    sculpt(backing, shoulderLip, ledge)
    sculpt(m.dark, ledge, cut(mouth, 0.99, 0.934, 407, 66), inset)
    plane(
      m.black,
      [
        [342, 512],
        [358, 530],
        [388, 530],
        [409, 516],
        [465, 445],
        [474, 408],
        [475, 0],
      ],
      48,
    )
    for (let i = 0; i < 4; i++) {
      const y = 360 + i * 28
      const w = 512 - Math.max(i * 33 - 32, 0)
      const slat = (h, d) => [
        [0, y + h, d],
        [w, y + h, d],
      ]
      sculpt(backing, slat(5, 51), slat(2, 64))
      sculpt(m.gloss, slat(2, 64), slat(-4, 63), slat(-6, 51))
    }
    for (let j = 0; j < 6; j++) {
      const z = j * 84 + 27
      const high = j === 5 ? 449 : 464
      sculpt(
        m.dark,
        [
          [z, 348, 50],
          [z, high, 50],
        ],
        [
          [z + 7, 348, 55],
          [z + 7, high, 55],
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
  }
  addHeadlamps(kit)

  // Continuous horizontal ribs with alternating recessed honeycomb openings.
  for (let j = 0; j < 4; j++) {
    const y = 720 + j * 52
    const width = at(y, opening) - 18
    for (let i = -5; i <= 5; i++) {
      const z = (i + (j % 2) * 0.5) * 113
      if (Math.abs(z) + 36 > width) continue
      const loop = (rx, ry, d) =>
        [
          [-1, 0],
          [-0.85, -0.83],
          [-0.74, -1],
          [0.74, -1],
          [0.85, -0.83],
          [1, 0],
          [0.85, 0.83],
          [0.74, 1],
          [-0.74, 1],
          [-0.85, 0.83],
          [-1, 0],
        ].map(([x, h]) => face(z + x * rx, y + h * ry, d))
      strip(m.black, loop(35, 10, 13), loop(38, 12, 30))
      strip(m.dark, loop(38, 12, 30), loop(42, 14, 39))
      strip(m.dark, loop(42, 14, 39), loop(47, 17, 41))
      strip(backing, loop(47, 17, 41), loop(56, 22, 41))
    }
    const rail = (h, d) =>
      Array.from({ length: 35 }, (_, i) => face((i / 17 - 1) * (at(y + h, opening) - 18), y + h, d))
    strip(m.dark, rail(-13, 28), rail(-19, 45))
    strip(graphite, rail(-19, 45), rail(-21, 47))
    strip(m.gloss, rail(-21, 47), rail(-31, 46))
    strip(m.dark, rail(-31, 46), rail(-37, 19))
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
      [649, 723],
      [724, 720],
      [741, 702],
      [788, 548],
      [788, 517],
      [777, 496],
      [748, 486],
      [638, 586],
      [630, 606],
      [637, 709],
      [649, 723],
    ]
    const vent = (z, y, d) => [z, y, d - 0.16 * (z - 652) + 0.06 * Math.max(0, y - 580)]
    const scale = (f, d) =>
      contour.map(([z, y]) => vent(712 + (z - 712) * f, 602 + (y - 602) * f, d))
    sculpt(m.paint, scale(1.17, 18), scale(1.055, 44), scale(1, 49))
    sculpt(m.dark, scale(1, 49), scale(0.98, 49))
    sculpt(m.gloss, scale(0.98, 49), scale(0.9, 45), scale(0.86, 40))
    sculpt(m.black, scale(0.86, 40), scale(0, 39))
    for (let j = 0; j < 10; j++) {
      const y = 519 + 19 * j
      const left = at(y, [
        [519, 739],
        [607, 647],
        [690, 654],
      ])
      const right = at(y, [
        [519, 773],
        [541, 778],
        [690, 729],
      ])
      const rib = (h, d) => [vent(left, y + h, d), vent(right, y + h, d)]
      sculpt(m.dark, rib(4, 39), rib(2, 45))
      sculpt(m.gloss, rib(2, 45), rib(-7, 45), rib(-9, 39))
    }
  }
}
