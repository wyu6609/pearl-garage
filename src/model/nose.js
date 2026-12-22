import { BufferAttribute, Color } from 'three'
import { shape } from './surface.js'
import { addHeadlamps } from './headlamps.js'
import { at, mix, samples } from './parts.js'

export const front = (y, z) =>
  at(y, [
    [0.27, -2.16],
    [0.31, -2.199],
    [0.405, -2.212],
    [0.52, -2.203],
    [0.64, -2.197],
    [0.74, -2.191],
    [0.86, -2.18],
    [0.98, -2.156],
    [1.047, -2.143],
  ]) +
  0.164 * (Math.abs(z) / 0.82) ** 3.6

// The two cells beside each side of the emblem take the four marker leads.
export const grilleSeats = [183, 305]

// Fascia profiles are [distance from centre, height, relief] in millimetres.
// All offsets follow the shell. The larger positive offsets form the two
// creases in the painted cheeks and the rolled leading edge of the bumper.
export function addNose(kit) {
  const { m, front, side, strip, grid, emblem } = kit
  // Mark completed runs, not materials. Paint and gloss occur on multiple
  // service parts and the garage still batches these by finish.
  let first = kit.body.children.length
  function mark(id) {
    while (first < kit.body.children.length)
      kit.body.children[first++].userData.assembly ??= 'frontBumper' + id
  }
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
    [0, 906],
    [385, 906],
    [417, 901],
    [444, 885],
    [567, 763],
    [583, 735],
    [582, 711],
    [565, 663],
    [529, 676],
    [486, 682],
    [0, 685],
  ]
  const crest = [
    [0, 923, 60],
    [384, 923, 60],
    [429, 917, 61],
    [458, 899, 62],
    [584, 776, 67],
    [603, 740, 68],
    [604, 702, 68],
    [583, 647, 69],
    [530, 657, 69],
    [478, 662, 69],
    [0, 665, 69],
  ]
  const cheek = [
    [0, 961, 33],
    [377, 961, 33],
    [463, 961, 32],
    [499, 933, 31],
    [577, 811, 56],
    [616, 745, 58],
    [611, 628, 43],
    [574, 571, 60],
    [511, 619, 76],
    [463, 628, 76],
    [0, 631, 77],
  ]
  // Clip both the recess and the SE honeycomb to the painted aperture.
  const opening = radiator.slice(1, 8).reverse().map(([z, y]) => [y, z])
  for (const s of [-1, 1]) {
    const sculpt = (mat, ...rows) => {
      for (let i = 1; i < rows.length; i++) band(s, mat, rows[i - 1], rows[i])
    }
    // The lower bumper has flat facets. Connect their stations after the
    // body curvature is applied, keeping the diagonal SE lip straight.
    const facet = (mat, ...rows) => {
      const project = (row) => row.map(([z, y, d]) => shape(...face(s * z, y, d)))
      const sections = rows.map(project)
      for (let i = 1; i < sections.length; i++) {
        strip(mat, sections[i - 1], sections[i]).geometry.userData.shaped = true
      }
    }
    const plane = (mat, shape, depth) => {
      const outside = shape.map(([y, z]) => [z, y, depth])
      sculpt(
        mat,
        shape.map(([y]) => [0, y, depth]),
        outside,
      )
    }

    // The hood return and grille surround are one moulding. Match the
    // centre stations so the painted web behind the removable garnish
    // joins both edges exactly, stopping at the two headlamp openings.
    const centre = cheek.slice(0, 3)
    const crown = (height, depth, lamp, tip) => [
      ...centre.map(([z]) => [z, height, depth]),
      lamp,
      tip,
    ]
    const upperLip = crown(974, 33, [710, 999, 20], [820, 1018, 3])
    sculpt(
      m.paint,
      crown(1046, 0, [710, 1046, 0], [820, 1046, 0]),
      crown(999, 31, [710, 1021, 18], [820, 1029, 5]),
      crown(983, 35, [710, 1005, 17], [820, 1024, 5]),
      upperLip,
    )
    sculpt(m.paint, upperLip.slice(0, centre.length), centre)
    mark('Cover')
    sculpt(
      m.gloss,
      [
        [0, 977, 33],
        [467, 977, 33],
      ],
      [
        [0, 954, 35],
        [467, 954, 35],
      ],
    )
    mark('Garnish')
    sculpt(
      m.paint,
      [
        [0, 980, 35],
        [87, 980, 35],
        [133, 957, 35],
      ],
      [
        [0, 956, 45],
        [77, 956, 42],
        [133, 956, 35],
      ],
      [
        [0, 938, 55],
        [75, 938, 52],
        [133, 946, 39],
      ],
    )
    mark('Cover')
    // The black radiator backing represents the dark cavity behind the
    // honeycomb. Leave actual openings for the plugs on the top row.
    const slot = y => [y, at(y, opening)]
    const below = slot(862), above = slot(886)
    plane(m.black, [...opening.filter(([y]) => y < below[0]), below], 12)
    plane(m.black, [above, ...opening.filter(([y]) => y > above[0])], 12)
    const [inner, outer] = grilleSeats
    for (const [l, r] of [[0, inner - 14], [inner + 14, outer - 14], [outer + 14]]) {
      sculpt(m.black, [[l, below[0], 12], [l, above[0], 12]],
        [[r ?? below[1], below[0], 12], [r ?? above[1], above[0], 12]])
    }
    sculpt(m.dark, cut(radiator, 0.98, 0.902, 798, 12), cut(radiator, 0.986, 0.947, 798, 36))
    sculpt(
      m.gloss,
      cut(radiator, 0.986, 0.947, 798, 36),
      cut(radiator, 0.993, 0.98, 798, 49),
      lift(radiator, 59),
    )
    const inside = cut(radiator, 1.006, 1.024, 798, 60)
    sculpt(graphite, lift(radiator, 59), inside)
    mark('Grille')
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
      [634, 809, 64],
      [695, 821, 65],
      [749, 835, 56],
      [788, 847, 40],
      [820, 860, 12],
    ]
    const lamp = [
      [603, 847, 25],
      [655, 857, 23],
      [703, 867, 20],
      [748, 876, 16],
      [791, 884, 9],
      [820, 894, 1],
    ]
    const fold = [
      cheek[5],
      [661, 750, 38],
      [729, 760, 20],
      [771, 765, 17],
      [800, 768, 11],
      [820, 771, 1],
    ]

    const chin = [743, 402, 23]
    const join = [cheek[10], cheek[9], cheek[8], cheek[7], chin, [790, 419, 13], [820, 438, 2]]
    // Carry both folds under the lamps and around the fenders. Each row
    // shares the same vertices on either side of its stamped crease.
    const wrap = (row, extra) => {
      const [, level, depth] = row.at(-1)
      const nose = row.map(([z, y, d]) => shape(...face(s * z, y, d)))
      const flank = samples(18, (t) => {
        const y = (level + 37 * t) / 1000
        const x = mix(front(y, 0.82), -1.69, t)
        const z = side(x, y) + extra * 4 * t * (1 - t) ** 3
        return shape(x - 0.001 * depth * (1 - t) ** 2, y, s * z)
      })
      return [...nose, ...flank.slice(1)]
    }
    const ridge = wrap(shoulder, 0.012)
    const top = wrap(lamp, 0.002)
    // Follow the same curved stations as the grille surround. A single
    // chord across this edge leaves a wedge of daylight below each lamp.
    const joinCheek = (i, upper, lower) => {
      const steps = Math.max(res(far[i], far[i + 1]), res(cheek[i], cheek[i + 1]))
      const edge = samples(steps, (t) => {
        const [z, y, d] = lerp(cheek[i], cheek[i + 1], t)
        return shape(...face(s * z, y, d))
      }).slice(0, -1)
      // Fan from the lamp tip to the shared edge, then resume the strip.
      // Both strips align at the outer fender, even where the top is shorter.
      const offset = lower.length + steps
      const faces = []
      for (let j = upper.length; j < offset; j++) faces.push(0, j, j + 1)
      for (let j = 0; j < upper.length - 1; j++) {
        const k = offset + j
        faces.push(j, k, j + 1, j + 1, k, k + 1)
      }
      kit.mesh(m.paint, [...upper, ...edge, ...lower], faces).geometry.userData.shaped = true
    }
    joinCheek(3, top, ridge)
    joinCheek(4, ridge.slice(1), wrap(fold, 0.002))

    // The sloping paint line is shared by the vent surround and the
    // gloss-black valance. The relief falls away as it turns outboard.
    const diagonal = [
      cheek[7],
      [620, 525, 39],
      [638, 507, 32],
      [705, 440, 16],
      [724, 421, 17],
      chin,
    ]
    addVent(sculpt, facet, fold, join, diagonal)
    // Seam from the amber marker to the arch.
    kit.line(
      m.seam,
      samples(11, (t) => {
        const x = mix(-1.817, -1.598, t),
          y = 0.981 - 0.137 * t - 0.014 * t * t
        return [x, y, s * (side(x, y) + 0.0038 * (1 - t))]
      }),
      0.00125,
    ).userData.assembly = 'inspectionBacking'
    mark('Cover')
    // The white bumper wraps around the black valance without a spike
    // at the outer tip. The sloping border follows the same crease as the vent.
    const roll = [
      [0, 620, 81],
      [464, 617, 81],
      [508, 606, 79],
      [568, 557, 68],
      [741, 389, 33],
      [790, 406, 15],
      [820, 425, 3],
    ]
    const seam = [
      [0, 576, 72],
      [441, 574, 73],
      [485, 563, 71],
      [546, 517, 65],
      [720, 356, 38],
      [784, 386, 16],
      [820, 396, 4],
    ]
    const lower = [
      [0, 320, 47],
      [439, 320, 47],
      [516, 320, 46],
      [591, 320, 44],
      [714, 335, 34],
      [774, 354, 17],
      [820, 367, 4],
    ]
    const rimJoin = [...join.slice(0, 3), ...diagonal, ...join.slice(5)]
    const rimRoll = diagonal.map(([z]) => lerp(roll[3], roll[4], (z - cheek[7][0]) / (chin[0] - cheek[7][0])))
    sculpt(m.gloss, rimJoin, [...roll.slice(0, 3), ...rimRoll, ...roll.slice(5)])
    sculpt(
      m.gloss,
      roll,
      [
        [0, 598, 82],
        [454, 598, 82],
        [500, 587, 81],
        [561, 541, 70],
        [733, 376, 35],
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
    mark('Valance')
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
    mark('LowerGrille')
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
    mark('Chin')
  }
  addHeadlamps(kit)
  first = kit.body.children.length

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
            const height = Math.min(radiator[0][1] - 1, y + sign * h)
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
  mark('Grille')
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

  mark('Heritage')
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
  mark('Emblem')

  // Plain ribbed inserts on Pearl's SE. Follow the changing depth of
  // the corner, with a broad black return where it rolls into the fender.
  function addVent(sculpt, facet, fold, join, diagonal) {
    const inside = [
      fold[2],
      [723, 741, 16],
      [699, 649, 15],
      [698, 634, 17],
      [701, 624, 17],
      [758, 535, 13],
      [771, 520, 13],
      [782, 517, 13],
    ]
    const outside = [
      fold[3],
      [789, 765, 15],
      [799, 760, 14],
      [807, 748, 13],
      [811, 714, 13],
      [814, 628, 11],
      [813, 568, 11],
      [810, 542, 11],
      [803, 528, 12],
      [794, 520, 13],
      inside.at(-1),
    ]
    // Sweep three contiguous painted surfaces into the recess. The upper
    // and lower creases run out at the inboard point of the opening.
    const upper = [lerp(cheek[5], cheek[6], 0.16), [661, 733, 31], inside[1]]
    facet(m.paint, fold.slice(0, 3), upper)
    facet(
      m.paint,
      upper,
      [lerp(cheek[5], cheek[6], 0.91), [659, 641, 26], inside[2]],
      [cheek[6], [657, 631, 26], inside[3]],
    )
    facet(m.paint, [cheek[6], ...inside.slice(3)], diagonal)
    facet(m.paint, outside, [
      fold[4],
      fold[5],
      [820, 760, 1],
      [820, 741, 2],
      [820, 701, 2],
      [820, 626, 2],
      [820, 563, 2],
      [820, 525, 2],
      join[6],
      join[5],
      join[4],
    ])
    const edge = [...inside.slice().reverse(), ...outside]
    const ring = (inset, dy, relief) =>
      edge.map(([z, y, d]) => [mix(z, 752, inset), mix(y, 646, dy), relief(d)])
    const rolled = ring(0.018, 0.012, (d) => d - 0.5)
    const reveal = ring(0.04, 0.023, (d) => d - 2.2)
    const bezel = ring(0.114, 0.054, (d) => d - 3.1)
    const recess = ring(0.28, 0.15, () => 4)
    facet(m.paint, edge, rolled, reveal)
    mark('Cover')
    facet(m.gloss, reveal, bezel, recess)
    sculpt(
      m.black,
      recess,
      recess.map(() => [752, 646, 4]),
    )

    // Clip each horizontal fin to both curved walls of the black pocket.
    const profile = (path) => path.map(([z, y]) => [y, z])
    const inner = profile(recess.slice(0, inside.length))
    const outer = profile(recess.slice(inside.length).reverse())
    for (let y = 545; y <= 738; y += 12) {
      const rib = (h, d) => [
        [at(y + h, inner) + 1, y + h, d],
        [at(y + h, outer) - 1, y + h, d],
      ]
      sculpt(m.dark, rib(4, 5), rib(1.4, 9))
      sculpt(m.gloss, rib(1.4, 9), rib(-1.4, 9), rib(-3, 5))
    }
    mark('SideInsert')
  }
}
