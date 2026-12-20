import * as T from 'three'

// A half-scale harbor silhouette, measured from the waterline. Build the
// monument facing local +Z, then turn the whole island toward the approach.
export function makeLiberty() {
  const island = new T.Group()
  island.name = 'Liberty Island'
  island.rotation.y = Math.PI / 2 + 0.46
  const positions = []
  const colors = []
  const tone = new T.Color()
  const { PI, sin, cos } = Math
  const copper = 0x63ac93
  const edge = 0x92ceb0
  const shade = 0x3c806f
  const deep = 0x295c55
  const stone = 0xb8a189
  const cap = 0xd5c2a8
  const recess = 0x766c61
  function tri(a, b, c, color) {
    positions.push(...a, ...b, ...c)
    tone.setHex(color)
    for (let j = 0; j < 3; j++) colors.push(tone.r, tone.g, tone.b)
  }
  function quad(a, b, c, d, color) {
    tri(a, b, c, color)
    tri(a, c, d, color)
  }
  // A row is [height, half width, half depth, center X, center Z].
  // Vary the radius with height to turn the folds around the leading knee.
  function loft(rows, color, count = 12, scale = () => 1) {
    let previous
    for (const [y, w, d = w, x = 0, z = 0] of rows) {
      const ring = []
      for (let i = 0; i < count; i++) {
        const a = (2 * PI * i) / count
        const k = scale(a, y, i)
        ring.push([x + w * k * sin(a), y, z + d * k * cos(a)])
      }
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count
        if (previous) quad(previous[i], previous[j], ring[j], ring[i], color)
        if (rows.at(-1)[0] === y) tri([x, y, z], ring[i], ring[j], color)
      }
      previous = ring
    }
  }
  const box = new T.BoxGeometry()
  const ball = new T.IcosahedronGeometry(1, 0)
  const matrix = new T.Matrix4()
  const v = new T.Vector3()
  function stamp(geometry, color) {
    const p = geometry.attributes.position
    const index = geometry.index
    const get = (i) =>
      v
        .fromBufferAttribute(p, index ? index.getX(i) : i)
        .applyMatrix4(matrix)
        .toArray()
    for (let i = 0; i < (index?.count ?? p.count); i += 3)
      tri(get(i), get(i + 1), get(i + 2), color)
  }
  function part(geometry, color, x, y, z, w, h, d, tilt = 0, yaw = 0) {
    matrix.makeRotationFromEuler(new T.Euler(0, yaw, tilt, 'YZX'))
    matrix.scale(new T.Vector3(w, h, d))
    matrix.setPosition(x, y, z)
    stamp(geometry, color)
  }
  function rod(a, b, r, top, color, count = 7) {
    const axis = new T.Vector3(...b).sub(new T.Vector3(...a))
    const cylinder = new T.CylinderGeometry(top, r, axis.length(), count, 1, true)
    matrix.makeRotationFromQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()),
    )
    matrix.setPosition(...a.map((n, i) => (n + b[i]) / 2))
    stamp(cylinder, color)
    cylinder.dispose()
  }

  // Granite seawall, promenade, trees and the eleven-pointed Fort Wood.
  loft(
    [
      [-1, 30, 26],
      [1, 29.8, 25.8],
    ],
    0x817f73,
    32,
  )
  loft(
    [
      [1, 30, 26],
      [1.35, 30, 26],
    ],
    cap,
    32,
  )
  loft(
    [
      [1.35, 28, 24],
      [1.42, 28, 24],
    ],
    0x77934c,
    32,
  )
  const star = (a, y, i) => (i % 2 ? 0.76 : 1)
  loft(
    [
      [1.42, 19],
      [4.25, 17.7],
    ],
    0x947d6b,
    22,
    star,
  )
  loft(
    [
      [4.25, 18],
      [4.62, 18],
    ],
    cap,
    22,
    star,
  )
  loft(
    [
      [4.62, 16.9],
      [4.68, 16.9],
    ],
    0x819855,
    22,
    star,
  )
  for (let i = 0; i < 40; i++) {
    const a = (2 * PI * i) / 40
    if (Math.abs(sin(a)) < 0.24 || i % 9 === 0) continue
    const x = 23.3 * sin(a),
      z = 20.9 * cos(a)
    const h = 1.25 + 0.58 * sin(7 * i)
    part(box, 0x62594c, x, 2.3, z, 0.24, 1.8, 0.24)
    part(ball, [0x486c37, 0x678739, 0x426438][i % 3], x, 2.7 + h / 2, z, 1.6, h, 1.6)
  }

  // The plinth steps inward to a battered stone shaft. Set the recessed
  // openings behind the columns so a distinct dark gallery reads at speed.
  function masonry(base, height, width, top, color) {
    const side = (w, y) => [
      [w, y, w],
      [-w, y, w],
      [-w, y, -w],
      [w, y, -w],
    ]
    const a = side(width, base),
      b = side(top, base + height)
    for (let i = 0; i < 4; i++) quad(a[i], b[i], b[(i + 1) % 4], a[(i + 1) % 4], color)
    quad(b[0], b[3], b[2], b[1], color)
  }
  masonry(4.68, 1.3, 9.1, 9.1, stone)
  masonry(5.98, 0.65, 8.2, 7.65, cap)
  masonry(6.63, 0.85, 7.35, 7.35, stone)
  masonry(7.48, 0.45, 7.48, 6.8, cap)
  masonry(7.93, 2.8, 6.36, 6.16, recess)
  masonry(10.73, 0.51, 6.68, 6.55, cap)
  masonry(11.24, 7.16, 5.88, 5.06, stone)
  masonry(18.4, 0.54, 5.7, 5.7, cap)
  masonry(18.94, 1.94, 4.86, 4.86, recess)
  masonry(20.88, 0.8, 5.72, 5.72, cap)
  masonry(21.68, 0.88, 4.65, 4.55, stone)
  masonry(22.56, 0.44, 4.76, 4.76, cap)
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2
    const pier = (offset, y, r, w, h) =>
      part(
        box,
        cap,
        r * sin(a) + offset * cos(a),
        y,
        r * cos(a) - offset * sin(a),
        w,
        h,
        0.72,
        0,
        a,
      )
    for (let n = -3; n <= 3; n++) {
      pier(n * 2, 9.33, 6.16, 0.86, 2.8)
      pier(n * 1.62, 19.91, 4.92, 0.53, 1.94)
    }
  }

  // Folded chiton, a canted waist and a wide mantle over the left elbow.
  const folds = (a, y) => 1 + 0.059 * cos(12 * a - y * 0.55) + 0.04 * sin(7 * a + y)
  loft(
    [
      [23, 3.55, 2.34, -0.12],
      [23.55, 3.37, 2.21],
      [25.1, 2.88, 1.97, -0.12, 0.13],
      [27.65, 2.34, 1.73, 0, 0.25],
      [29.7, 2.01, 1.48, 0.12, 0.08],
      [31, 1.85, 1.4],
      [32.8, 2.27, 1.57],
      [34.2, 2.37, 1.33],
      [34.8, 1.6, 1.06],
      [35.06, 0.82, 0.84],
    ],
    copper,
    42,
    folds,
  )
  loft(
    [
      [23.1, 0.75, 1.1, 2.72],
      [26.15, 0.78, 1.39, 2.43],
      [29.1, 1.24, 1.56, 2.23],
      [31.52, 1.19, 1.4, 2.35],
      [33.88, 0.83, 1.17, 1.99],
      [34.8, 0.74, 0.8, 1.48],
    ],
    shade,
    30,
    folds,
  )
  for (let i = 0; i < 5; i++) {
    let prev
    for (let j = 0; j <= 12; j++) {
      const t = j / 12
      const x = -2.2 + 4.52 * t
      const y = 33.95 + 0.22 * t - 1.41 * i - (1.8 + 0.19 * i) * sin(PI * t)
      const z = 0.73 + (1.1 + i * 0.08) * sin(PI * t)
      const strip = [
        [x, y + 0.74, z - 0.73],
        [x, y, z],
        [x, y - 0.21, z - 0.47],
      ]
      if (prev) {
        quad(prev[0], prev[1], strip[1], strip[0], i % 2 ? copper : 0x75b99c)
        quad(prev[1], prev[2], strip[2], strip[1], shade)
      }
      prev = strip
    }
  }
  // Tablet tucked against the folded forearm.
  part(box, shade, 3.14, 32.42, 1.28, 2.19, 3.8, 0.52, -0.31, 0.07)
  part(box, 0x78bba4, 3.16, 32.42, 1.56, 1.88, 3.51, 0.05, -0.31, 0.07)
  rod([2.86, 30.25, -0.13], [3.65, 31.48, 1.63], 0.79, 0.48, copper)
  part(ball, edge, 3.6, 31.63, 1.69, 0.64, 0.83, 0.47)

  // Head, rolled hair and seven separate rays around the dark crown gallery.
  rod([0, 34.62, 0], [0, 36.3, 0.2], 0.78, 0.61, shade)
  part(ball, shade, 0, 36.47, -0.32, 1.4, 1.53, 1.09)
  loft(
    [
      [35.33, 0.51, 0.58, 0, 0.68],
      [36.32, 1, 0.97, 0, 0.37],
      [37.5, 1, 1.1],
    ],
    copper,
    14,
  )
  for (const s of [-1, 1]) {
    part(ball, shade, s * 0.36, 36.58, 1.26, 0.29, 0.09, 0.15)
    part(ball, edge, s * 0.96, 36.43, 0.16, 0.34, 0.93, 0.66)
  }
  part(ball, edge, 0, 36.33, 1.35, 0.17, 0.4, 0.25)
  loft(
    [
      [36.92, 1.34],
      [37.47, 1.25],
    ],
    deep,
    20,
  )
  for (let i = 0; i < 18; i++) {
    const a = (i * PI) / 9
    part(box, edge, 1.31 * sin(a), 37.22, 1.31 * cos(a), 0.13, 0.51, 0.15, 0, a)
  }
  loft(
    [
      [37.47, 1.44],
      [37.63, 1.44],
      [38.05, 0.81],
      [38.2, 0.24],
    ],
    copper,
    22,
  )
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.52
    const ray = (r) => [r * sin(a), 37.32 + 0.91 * r * cos(a), -0.09 * r]
    rod(ray(1.02), ray(3.53), 0.32, 0.025, copper)
  }

  // Raised right arm and the flared copper bowl under a gilded flame.
  loft(
    [
      [31.1, 0.44, 0.74, -2.1],
      [33.64, 1.27, 1.41, -2.32],
      [35.32, 1.04, 1.11, -2.93],
      [36.31, 0.84, 0.92, -3.3],
    ],
    copper,
    22,
    folds,
  )
  rod([-3.29, 35.9, 0], [-4.28, 38.3, 0.31], 0.78, 0.61, copper, 11)
  rod([-4.28, 38.2, 0.31], [-4.96, 41.7, 0.55], 0.62, 0.4, copper, 11)
  const torch = (rows, color) =>
    loft(
      rows.map(([y, r, dx = 0]) => [y, r, r, -5 + dx, 0.57]),
      color,
      15,
    )
  torch(
    [
      [40.55, 0.31],
      [42.58, 0.4],
      [43.11, 1.09],
      [43.4, 1.04],
    ],
    shade,
  )
  part(ball, edge, -5, 41.66, 0.66, 0.6, 0.81, 0.57)
  torch(
    [
      [43.22, 1.25],
      [43.48, 1.25],
      [43.65, 0.77],
    ],
    edge,
  )
  torch(
    [
      [43.65, 0.53],
      [44.27, 0.8, 0.12],
      [44.93, 0.49, 0.04],
      [45.53, 0.22, -0.3],
      [46, 0.02, -0.24],
    ],
    0xffb333,
  )

  box.dispose()
  ball.dispose()
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  island.add(
    new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })),
  )
  return island
}
