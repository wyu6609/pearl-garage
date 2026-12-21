import { ShapeUtils, Vector2 } from 'three'

// Badge outlines in local lettering coordinates, with the baseline at zero.
// Four-number points are quadratic corners (control point, end point).
const rav4 = [
  [
    [[0, 0], [13, 68], [135, 68], [145, 68, 147, 76], [148, 81], [150, 90, 139, 90],
      [17, 90], [23, 120], [167, 120], [201, 120, 196, 94], [190, 64], [186, 39, 154, 38],
      [135, 38], [166, 0], [111, 0], [80, 38], [56, 38], [49, 0]],
  ],
  [
    [[185, 0], [266, 104], [278, 120, 297, 120], [337, 120], [370, 0],
      [319, 0], [314, 21], [251, 21], [235, 0]],
    [[271, 48], [308, 48], [299, 87]],
  ],
  [
    [[354, 120], [406, 120], [430, 35], [493, 120], [543, 120],
      [460, 16], [447, 0, 431, 0], [392, 0]],
  ],
  [
    [[489, 14], [501, 49], [601, 114], [611, 120, 622, 120], [678, 120],
      [664, 48], [697, 48], [690, 14], [657, 14], [654, 0], [603, 0], [606, 14]],
    [[559, 48], [613, 48], [621, 89]],
  ],
]

const se = [
  [
    [[0, 0], [6, 25], [92, 25], [99, 25, 101, 32], [102, 36, 95, 36],
      [40, 41], [12, 43, 17, 62], [20, 75], [26, 100, 53, 100], [147, 100],
      [141, 75], [63, 75], [55, 75, 54, 67], [53, 63, 60, 63],
      [115, 58], [141, 56, 136, 36], [133, 24], [127, 0, 100, 0]],
  ],
  [
    [[145, 0], [168, 100], [292, 100], [286, 76], [201, 76], [198, 62],
      [276, 62], [270, 39], [193, 39], [189, 24], [275, 24], [269, 0]],
  ],
]

const hybrid = [
  [
    [[0, 0], [0, 100], [25, 100], [25, 62], [83, 62], [83, 100], [108, 100],
      [108, 0], [83, 0], [83, 41], [25, 41], [25, 0]],
  ],
  [
    [[124, 100], [157, 100], [188, 58], [219, 100], [251, 100],
      [200, 38], [200, 0], [175, 0], [175, 38]],
  ],
  [
    [[265, 0], [265, 100], [346, 100], [371, 100, 371, 82], [371, 68],
      [371, 53, 354, 52], [375, 51, 375, 36], [375, 19], [375, 0, 349, 0]],
    [[290, 60], [339, 60], [347, 60, 347, 69], [347, 81, 339, 81], [290, 81]],
    [[290, 19], [342, 19], [350, 19, 350, 30], [350, 42, 342, 42], [290, 42]],
  ],
  [
    [[399, 0], [399, 100], [480, 100], [507, 100, 507, 80], [507, 54],
      [507, 34, 482, 34], [474, 34], [514, 0], [478, 0], [442, 34], [424, 34], [424, 0]],
    [[424, 53], [474, 53], [482, 53, 482, 61], [482, 72], [482, 80, 474, 80], [424, 80]],
  ],
  [
    [[536, 0], [536, 100], [561, 100], [561, 0]],
  ],
  [
    [[590, 0], [590, 100], [659, 100], [706, 100, 706, 63], [706, 37], [706, 0, 659, 0]],
    [[615, 21], [655, 21], [681, 21, 681, 40], [681, 60], [681, 79, 655, 79], [615, 79]],
  ],
]

// Wide, swept door lettering. Keep daylight through the A and D and
// roll the edges of the strokes down to the sheet metal.
const awd = [
  [
    [[0, 0], [89, 78], [114, 100, 149, 100], [205, 100], [185, 0],
      [141, 0], [146, 22], [81, 22], [56, 0]],
    [[107, 45], [151, 45], [157, 76], [148, 76], [137, 76, 126, 63]],
  ],
  [
    [[214, 100], [261, 100], [255, 43], [286, 100], [336, 100], [331, 43],
      [365, 100], [403, 100], [337, 0], [290, 0], [292, 52], [260, 0], [217, 0]],
  ],
  [
    [[386, 0], [410, 100], [503, 100], [529, 100, 543, 87], [558, 73, 553, 50],
      [549, 27, 532, 14], [515, 0, 490, 0]],
    [[436, 24], [485, 24], [505, 24, 509, 50], [514, 76, 493, 76], [448, 76]],
  ],
]

function contour(path) {
  const points = []
  for (const [x, y, endX, endY] of path) {
    if (endX === undefined) points.push(new Vector2(x, y))
    else {
      const start = points.at(-1)
      for (let i = 1; i <= 4; i++) {
        const a = i / 4
        const b = 1 - a
        points.push(new Vector2(
          b * b * start.x + 2 * a * b * x + a * a * endX,
          b * b * start.y + 2 * a * b * y + a * a * endY,
        ))
      }
    }
  }
  return points
}

function castLetters(kit, glyphs, scale, point, depth) {
  const { badge } = kit.m
  for (const glyph of glyphs) {
    const rings = glyph.map(contour)
    const triangles = ShapeUtils.triangulateShape(rings[0], rings.slice(1))
    kit.mesh(badge, rings.flat().map((p) => point(p)), triangles.flat())
    // The polished bevel rolls into each cutout as well as the perimeter.
    rings.forEach((ring, index) => {
      const count = ring.length
      const direction = ShapeUtils.isClockWise(ring) === (index === 0) ? 1 : -1
      const normals = ring.map((p, i) => {
        const edge = ring[(i + 1) % count].clone().sub(p).normalize()
        return new Vector2(-edge.y, edge.x).multiplyScalar(direction)
      })
      const edge = ring.map((p, i) => {
        const prev = normals[(i + count - 1) % count]
        const next = normals[i]
        const offset = prev.clone().add(next).multiplyScalar(2.4 / Math.max(0.4, 1 + prev.dot(next)))
        return p.clone().add(offset)
      })
      const loop = (points, depth) => [...points, points[0]].map((p) => point(p, depth))
      const bevel = loop(edge, -2.4 * scale)
      kit.strip(badge, loop(ring, 0), bevel)
      kit.strip(badge, bevel, loop(edge, -depth))
    })
  }
}

// X increases toward the back of the car. Reverse the local baseline on
// the passenger side so both emblems read left to right from outside.
export function addAwdBadge(kit, panel, side, x, y) {
  const scale = 0.00019
  const point = (p, depth = 0) =>
    panel(x + side * (p.x - 277) * scale, y + (p.y - 50) * scale, 0.0038 + depth)
  castLetters(kit, awd, scale, point, 0.0045)
}

export function addLettering(kit, rear) {
  function word(glyphs, z, y, width, units, height) {
    const scale = width / units
    const point = (p, depth = 0) => {
      const u = y + scale * (p.y - height / 2)
      const v = z - scale * (p.x - units / 2)
      return [rear(u, v) + 0.038 + 0.05 * (u - 0.883) + depth, u, v]
    }
    castLetters(kit, glyphs, scale, point, 0.008)
  }
  word(rav4, 0.561, 0.872, 0.164, 697, 120)
  word(se, -0.599, 0.913, 0.073, 292, 100)
  word(hybrid, -0.566, 0.872, 0.138, 706, 100)
}
