import { BufferAttribute, Color } from 'three'
import { addHeadlamps } from './headlamps'
import { at, mix, samples } from './parts.js'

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
  const bright = finish(m.metal, 0x858788, 0.37, 0.36)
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
    [351, 909],
    [378, 905],
    [405, 891],
    [534, 762],
    [547, 735],
    [545, 704],
    [530, 664],
    [496, 677],
    [457, 684],
    [0, 687],
  ]
  const crest = [
    [0, 928, 58],
    [351, 928, 58],
    [391, 923, 60],
    [423, 907, 61],
    [550, 777, 66],
    [568, 740, 66],
    [568, 695, 67],
    [550, 647, 68],
    [496, 657, 68],
    [447, 662, 68],
    [0, 665, 68],
  ]
  const cheek = [
    [0, 962, 25],
    [343, 962, 25],
    [422, 962, 24],
    [461, 931, 25],
    [550, 805, 49],
    [593, 741, 53],
    [587, 625, 53],
    [554, 565, 62],
    [481, 613, 75],
    [444, 622, 75],
    [0, 626, 76],
  ]
  const opening = [
    [678, 534],
    [704, 545],
    [735, 547],
    [762, 534],
    [891, 405],
    [905, 378],
    [909, 351],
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
        [457, 688, 12],
        [534, 679, 12],
      ],
      [
        [457, 684, 12],
        [530, 664, 12],
      ],
    )
    sculpt(m.dark, cut(radiator, 0.98, 0.902, 798, 12), cut(radiator, 0.986, 0.947, 798, 36))
    sculpt(
      m.gloss,
      cut(radiator, 0.986, 0.947, 798, 36),
      cut(radiator, 0.993, 0.98, 798, 49),
      lift(radiator, 59),
    )
    const inside = cut(radiator, 1.006, 1.024, 798, 60)
    sculpt(graphite, lift(radiator, 59), inside)
    // The raised edge of the radiator opening is rolled rather than knife-sharp.
    const near = crest.map((p, i) => lerp(p, inside[i], 0.26))
    const far = crest.map((p, i) => lerp(p, cheek[i], 0.17))
    const rollIn = near.map((p, i) => lerp(p, crest[i], 0.72))
    const rollOut = far.map((p, i) => lerp(p, crest[i], 0.72))
    const tangent = rollIn.map((p, i) => lerp(p, rollOut[i], 0.5))
    sculpt(m.paint, inside, near, tangent, far, cheek)
    sculpt(m.paint, cheek.slice(0, 4), lift(cheek.slice(0, 4), 1))

    // The shoulder starts just inside the lamp tip. Both folds end at
    // the intake, so the painted panel and insert share an actual edge.
    const shoulder = [
      cheek[4],
      [628, 813, 44],
      [691, 823, 39],
      [749, 834, 30],
      [791, 842, 17],
      [820, 848, 5],
    ]
    const lamp = [
      [573, 829, 25],
      [638, 843, 23],
      [703, 859, 20],
      [748, 871, 16],
      [791, 884, 9],
      [820, 894, 1],
    ]
    sculpt(m.paint, [cheek[3], ...lamp], [cheek[3], ...shoulder])
    const fold = [
      cheek[5],
      [645, 747, 47.5],
      [727, 743, 38],
      [764, 743, 31],
      [797, 740, 16],
      [820, 736, 1],
    ]
    sculpt(m.paint, shoulder, fold)

    const chin = [739, 411, 27]
    const join = [cheek[10], cheek[9], cheek[8], cheek[7], chin, [790, 424, 12], [820, 438, 2]]
    addVent(sculpt, fold, join)
    // Carry the crease over the fender. Match its tangent to the nose and
    // fade the return before the black arch trim. The trailing panel seam
    // meets the corner of the wraparound headlamp.
    grid(m.paint, 20, 10, (u, v) => {
      const y = mix(0.736, 0.848, v) + 0.047 * u
      const x = mix(front(y, 0.82) - mix(0.001, 0.005, v), -1.69, u)
      const offset =
        (0.001 + 0.009 * Math.pow(v, 1.5)) * Math.sin(u * Math.PI) ** 0.55 * Math.pow(1 - u, 1.65)
      return [x, y, s * (side(x, y) + offset)]
    })
    grid(m.paint, 20, 5, (u, v) => {
      const y = 0.848 + 0.047 * u + 0.055 * v
      const x = mix(front(y, 0.82) - 0.005 * (1 - v), -1.69, u)
      const peak =
        (0.01 * (1 - v) + 0.0008 * v) * Math.sin(u * Math.PI) ** 0.55 * Math.pow(1 - u, 1.65)
      return [x, y, s * (side(x, y) + peak)]
    })
    kit.line(
      m.seam,
      samples(11, (t) => {
        const x = mix(-1.817, -1.598, t),
          y = 0.981 - 0.137 * t - 0.014 * t * t
        return [x, y, s * (side(x, y) + 0.0038 * (1 - t))]
      }),
      0.00125,
    )
    // The white bumper wraps around the black valance without a spike
    // at the outer tip. The sloping border follows the same crease as the vent.
    const roll = [
      [0, 615, 80],
      [444, 611, 79],
      [479, 601, 79],
      [551, 553, 67],
      [737, 398, 30],
      [790, 411, 14],
      [820, 425, 3],
    ]
    const seam = [
      [0, 576, 72],
      [425, 573, 73],
      [460, 562, 71],
      [523, 517, 65],
      [706, 363, 38],
      [784, 386, 16],
      [820, 396, 4],
    ]
    const lower = [
      [0, 320, 47],
      [439, 320, 47],
      [516, 320, 46],
      [591, 320, 44],
      [704, 343, 34],
      [774, 354, 17],
      [820, 367, 4],
    ]
    sculpt(
      m.gloss,
      join,
      roll,
      [
        [0, 598, 82],
        [433, 594, 82],
        [472, 585, 81],
        [540, 539, 70],
        [727, 385, 33],
        [790, 400, 15],
        [820, 413, 4],
      ],
      seam,
    )
    sculpt(m.gloss, seam.slice(4), lower.slice(4))
    sculpt(
      m.gloss,
      lower,
      [
        [0, 269, 49],
        [465, 269, 50],
        [539, 269, 48],
        [615, 272, 38],
        [705, 283, 27],
        [760, 296, 16],
        [820, 317, 2],
      ],
      [
        [0, 263, -20],
        [465, 263, -20],
        [539, 263, -18],
        [615, 265, -10],
        [704, 272, -5],
        [750, 285, -2],
        [820, 306, 0],
      ],
    )
    // Close the return around the corner of the painted bumper. The side
    // cap and fascia differ by a few mm where the rolled lip changes depth.
    grid(m.gloss, 2, 6, (u, v) => {
      const y = mix(0.399, 0.437, v)
      return [front(y, 0.82) - mix(0.006, 0.002, u), y, s * mix(0.815, 0.823, u)]
    })
    // The top seam of the black valance curls back into the wheel arch.
    for (const [lo, hi, mat, depth] of [
      [304, 434, m.gloss, 3],
      [434, 438, graphite, 5],
    ]) {
      grid(mat, 15, 9, (u, v) => {
        const y = (mix(lo, hi, v) - 23 * u) / 1000
        const x = mix(front(y, 0.82) - 0.004, -1.816, u)
        return [x, y, s * (side(x, y) + 0.0015 + depth * 0.001 * Math.sin(Math.PI * u))]
      })
    }

    // Form the lower grille surround directly from the lip and chin.
    // This keeps the diagonal returns flush at oblique viewing angles.
    const shoulderLip = [...seam.slice(0, 5), ...lower.slice(0, 5).reverse()]
    const mouth = [
      [0, 455],
      [410, 455],
      [448, 448],
      [509, 411],
      [531, 389],
      [533, 365],
      [520, 352],
      [461, 352],
      [390, 352],
      [0, 352],
    ]
    const ledge = lift(mouth, 68)
    const inset = cut(mouth, 0.972, 0.78, 406, 48)
    sculpt(backing, shoulderLip, ledge)
    sculpt(m.dark, ledge, cut(mouth, 0.99, 0.934, 406, 69), inset)
    const duct = mouth
      .slice(0, 7)
      .reverse()
      .map(([z, y]) => [y, z])
    plane(m.black, duct, 48)
    for (let i = 0; i < 3; i++) {
      const y = 374 + i * 30
      const w = at(y, duct) - 6
      const slat = (h, d) => [
        [0, y + h, d],
        [w, y + h, d],
      ]
      sculpt(backing, slat(5, 50), slat(2, 63))
      sculpt(m.gloss, slat(2, 63), slat(-4, 64), slat(-6, 50))
    }
    for (let j = 0; j < 6; j++) {
      const z = j * 84 + 24
      const high = j === 5 ? 440 : 449
      sculpt(
        m.dark,
        [
          [z, 358, 50],
          [z, high, 50],
        ],
        [
          [z + 7, 358, 61],
          [z + 7, high, 61],
        ],
      )
    }
    // A satin bevel runs straight across the front. The raked end caps
    // tuck behind the black bumper at either end of the insert.
    const rim = [
      [0, 330, 71],
      [420, 330, 70],
      [521, 328, 68],
      [548, 326, 65],
    ]
    const lip = [
      [0, 318, 76],
      [430, 318, 75],
      [530, 316, 71],
      [566, 313, 68],
    ]
    const foot = [
      [0, 265, 71],
      [444, 265, 70],
      [536, 265, 67],
      [597, 268, 56],
    ]
    const base = [
      [0, 252, 47],
      [445, 252, 45],
      [535, 255, 44],
      [597, 258, 38],
    ]
    const end = [rim[3], lip[3], foot[3], base[3]]
    sculpt(m.gloss, lift(rim, 39), rim)
    sculpt(bright, rim, lip, foot)
    sculpt(bright, foot, base)
    sculpt(m.dark, base, lift(foot, -90))
    sculpt(m.dark, end, lift(end, 28))
  }
  addHeadlamps(kit)

  // Each SE row is a connected web. The narrow links between adjacent
  // cells widen into folded tabs above and below, half a cell out of phase
  // with the next row. Clip against the opening at each sample height.
  const web = finish(m.gloss, 0x18191d, 0.34, 0.29)
  const pitch = 122
  for (let row = 0; row < 4; row++) {
    const y = 716 + row * 53
    for (let column = -5; column <= 5; column++) {
      const z = (column + (row % 2) * 0.5) * pitch
      if (Math.abs(z) - pitch / 2 > at(y - 27, opening)) continue
      for (const sign of [-1, 1]) {
        const profile = (plateau, half, rise, bridge, offset) => {
          const path = [
            [-pitch / 2, bridge],
            [-half, bridge],
            [-plateau, rise],
            [0, rise],
            [plateau, rise],
            [half, bridge],
            [pitch / 2, bridge],
          ]
          return path.map(([dx, h]) => {
            const height = Math.min(907, y + sign * h)
            const limit = at(height, opening) - 4
            return face(Math.max(-limit, Math.min(limit, z + dx)), height, offset)
          })
        }
        const inner = profile(31, 42, 8, 0, 20)
        const bevel = profile(34, 45, 10, 0, 40)
        const rim = profile(35, 47, 11.5, 1.4, 43)
        const seat = profile(36, 48, 13, 3, 43)
        const back = profile(36, 48, 13, 3, 31)
        strip(m.black, inner, bevel)
        strip(web, bevel, rim)
        strip(m.gloss, rim, seat)
        strip(m.black, seat, back)
        const span = profile(32, 46, 16, 9, 31)
        const ledge = profile(30, 41, 19, 19, 38)
        const base = profile(30, 41, 26.5, 26.5, 38)
        strip(web, back, span)
        strip(backing, span, ledge)
        strip(m.gloss, ledge, base)
      }
    }
  }
  // The heritage badge straddles one opening in the second row on the
  // driver's side. Positive Z runs left to right when facing the grille.
  const enamel = finish(m.gloss, 0xffffff, 0.16, 0.21)
  enamel.name = 'heritage-grille-enamel'
  enamel.vertexColors = true
  const medallion = (material, offset, width, height, depth, thickness, radius, color) => {
    const dims = [thickness, height, width].map((mm) => mm / 1000)
    const { geometry } = kit.box(material, [0, 0, 0], dims, radius / 1000)
    const vertices = geometry.getAttribute('position')
    const tint = color && new Color(color)
    const colors = tint && new Float32Array(vertices.count * 3)
    for (let i = 0; i < vertices.count; i++) {
      // Shear the rounded corners with the bars, then follow the grille rake.
      const dy = vertices.getY(i) * 1000
      const z = 1.5 * pitch + offset + vertices.getZ(i) * 1000 + dy * 0.5
      vertices.setXYZ(i, ...face(z, 769 + dy, depth - vertices.getX(i) * 1000))
      if (tint) tint.toArray(colors, i * 3)
    }
    if (colors) geometry.setAttribute('color', new BufferAttribute(colors, 3))
  }
  // Black lip over the 43 mm grille ribs, with three raised enamel inserts.
  medallion(m.badge, 0, 98, 36, 45, 12, 3)
  ;[0xffbb18, 0xf45a0c, 0xcb1020].forEach((color, i) => {
    medallion(enamel, (i - 1) * 31, 29.6, 30, 51.7, 2.6, 1.2, color)
  })

  const mount = front(0.91, 0) - 0.064
  const ring = (offset, size) =>
    Array.from({ length: 41 }, (_, i) => {
      const angle = (i * Math.PI) / 20
      return [mount + offset, 0.91 + size * 0.063 * Math.sin(angle), size * 0.093 * Math.cos(angle)]
    })
  const surround = ring(0.058, 1.14)
  const outer = ring(0.003, 1.1)
  strip(m.paint, surround.slice(0, 21), outer.slice(0, 21))
  strip(m.black, surround.slice(20), outer.slice(20))
  strip(m.badge, ring(0.003, 1.1), ring(0.003, 1.05))
  strip(m.badgeInset, ring(0.003, 1.05), ring(-0.005, 0.98))
  emblem(mount, 0.91, 1.04, -1)

  // Plain ribbed inserts on Pearl's SE. Follow the changing depth of
  // the corner, with a broad black return where it rolls into the fender.
  function addVent(sculpt, fold, join) {
    const inside = [
      fold[2],
      [722, 719, 38],
      [700, 625, 39],
      [698, 612, 39],
      [701, 601, 40],
      [758, 522, 36],
      [772, 507, 32],
      [782, 505, 29],
    ]
    const outside = [
      fold[3],
      [780, 740, 27],
      [791, 733, 23],
      [800, 718, 20],
      [806, 687, 17],
      [810, 610, 14],
      [810, 550, 14],
      [807, 524, 17],
      [800, 512, 20],
      [791, 507, 25],
      inside.at(-1),
    ]
    // Sweep three contiguous painted surfaces into the recess. The upper
    // and lower creases run out at the inboard point of the opening.
    const upper = [lerp(cheek[5], cheek[6], 0.17), [651, 727, 46], inside[1]]
    sculpt(m.paint, fold.slice(0, 3), upper)
    sculpt(
      m.paint,
      upper,
      [lerp(cheek[5], cheek[6], 0.91), [646, 628, 47], inside[2]],
      [cheek[6], [645, 618, 46], inside[3]],
    )
    sculpt(
      m.paint,
      [cheek[6], ...inside.slice(3)],
      [
        cheek[7],
        lerp(cheek[7], join[4], 0.24),
        lerp(cheek[7], join[4], 0.38),
        lerp(cheek[7], join[4], 0.79),
        lerp(cheek[7], join[4], 0.93),
        join[4],
      ],
    )
    sculpt(m.paint, outside, [
      fold[4],
      fold[5],
      [820, 723, 1],
      [820, 707, 2],
      [820, 675, 2],
      [820, 608, 2],
      [820, 550, 2],
      [820, 507, 2],
      join[6],
      join[5],
      join[4],
    ])
    const edge = [...inside.slice().reverse(), ...outside]
    const ring = (inset, dy, relief) =>
      edge.map(([z, y, d]) => [mix(z, 749, inset), mix(y, 622, dy), relief(d)])
    const rolled = ring(0.018, 0.012, (d) => d - 0.5)
    const reveal = ring(0.04, 0.023, (d) => d - 2.2)
    const bezel = ring(0.114, 0.054, (d) => d - 3.1)
    const recess = ring(0.3, 0.16, () => 8)
    sculpt(m.paint, edge, rolled, reveal)
    sculpt(m.gloss, reveal, bezel, recess)
    sculpt(
      m.black,
      recess,
      recess.map(() => [749, 622, 8]),
    )

    // Clip each horizontal fin to both curved walls of the black pocket.
    const profile = (path) => path.map(([z, y]) => [y, z])
    const inner = profile(recess.slice(0, inside.length))
    const outer = profile(recess.slice(inside.length).reverse())
    for (let y = 533; y <= 715; y += 12) {
      const rib = (h, d) => [
        [at(y + h, inner) + 1, y + h, d],
        [at(y + h, outer) - 1, y + h, d],
      ]
      sculpt(m.dark, rib(4, 8), rib(1.4, 13))
      sculpt(m.gloss, rib(1.4, 13), rib(-1.4, 13), rib(-3, 8))
    }
  }
}
