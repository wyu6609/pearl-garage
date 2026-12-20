import * as T from 'three'

// Seated pose, in the same metre coordinates as the SE seat and pedal box.
// A section is [height, fore/aft centre, half depth, half width, lateral centre].
const centre = 0.394
const round = (v, power) => Math.sign(v) * Math.abs(v) ** power
const { cos, sin, PI } = Math

export function makeDriverBody() {
  const body = new T.Group()
  body.name = 'driver-body'
  const jacket = 0x17191e,
    binding = 0x24272d,
    shirt = 0x0d1014,
    tape = 0x393d43
  const pos = [],
    indices = [],
    colors = []
  const tint = new T.Color()

  // Batched vertex colours keep the stitching, piping and seams in one draw.
  function surface(color, n, m, point, loop = false) {
    const offset = pos.length / 3
    const cols = n + (loop ? 0 : 1)
    tint.setHex(color)
    for (let j = 0; j <= m; j++) {
      for (let i = 0; i < cols; i++) {
        const [x, y, z, shade = 1] = point(i / n, j / m)
        pos.push(x, y, z)
        colors.push(tint.r * shade, tint.g * shade, tint.b * shade)
        if (j === m || i === n) continue
        const a = offset + j * cols + i
        const b = offset + j * cols + ((i + 1) % cols)
        indices.push(a, b, a + cols, b, b + cols, a + cols)
      }
    }
  }

  function loft(color, rows, power = 0.83, detail = 24) {
    function section(i, angle) {
      const [y, x, d, w, z = centre, shadow = 1] = rows[i]
      return [x - d * round(cos(angle), power), y, z + w * round(sin(angle), power), shadow]
    }
    surface(
      color,
      detail,
      rows.length - 1,
      (u, v) => section(Math.round(v * (rows.length - 1)), u * PI * 2),
      true,
    )
    // Return a sampler for appliqués and details, aligned to the garment.
    return (y, lateral, lift = 0) => {
      let i = 1
      while (i < rows.length - 1 && rows[i][0] < y) i++
      const a = rows[i - 1],
        b = rows[i]
      const t = (y - a[0]) / (b[0] - a[0])
      const at = (k) => a[k] + t * (b[k] - a[k])
      const ratio = Math.min(1, Math.abs(lateral) / at(3))
      const x = at(1) - at(2) * (1 - ratio ** (2 / power)) ** (power / 2)
      return [x - lift, y, centre + lateral]
    }
  }
  const front = loft(
    jacket,
    [
      [0.652, -0.19, 0.02, 0.05],
      [0.676, -0.193, 0.088, 0.146],
      [0.735, -0.197, 0.113, 0.168],
      [0.779, -0.193, 0.12, 0.173],
      [0.813, -0.188, 0.117, 0.168],
      [0.828, -0.182, 0.125, 0.173],
      [0.849, -0.179, 0.109, 0.161],
      [0.87, -0.177, 0.119, 0.16],
      [0.91, -0.163, 0.115, 0.159],
      [1.014, -0.139, 0.115, 0.172],
      [1.095, -0.12, 0.117, 0.186],
      [1.151, -0.103, 0.112, 0.201],
      [1.19, -0.099, 0.096, 0.19],
      [1.214, -0.098, 0.08, 0.147],
      [1.232, -0.102, 0.067, 0.102],
      [1.24, -0.104, 0.041, 0.041],
    ],
    0.85,
    40,
  )

  // Open collar, crew neck and the narrow red/white facing inside the jacket.
  surface(
    shirt,
    36,
    4,
    (u, v) => {
      const a = u * PI * 2
      return [
        -0.104 - (0.076 + 0.013 * (1 - v)) * cos(a),
        1.185 + v * (0.056 - 0.032 * Math.max(cos(a), 0) ** 2),
        centre + (0.075 + 0.013 * (1 - v)) * sin(a),
      ]
    },
    true,
  )
  const opening = (v) => 0.004 + 0.09 * v ** 0.85
  const lapel = (v, z) => front(1.013 + v * 0.195, z, 0.005 + v ** 4 * 0.005)
  surface(shirt, 24, 18, (u, v) => {
    const z = (2 * u - 1) * opening(v)
    const y = 1.013 + v * 0.195 + (0.013 * (z / opening(v)) ** 2 - 0.015) * v ** 6
    return front(y, z, 0.005 + v ** 4 * 0.005)
  })
  for (const side of [-1, 1]) {
    const collar = (u, v) => {
      const a = u * 1.74
      return [
        -0.195 + 0.18 * u - 0.016 * sin(PI * u),
        1.173 + 0.039 * sin(a) + v * (0.045 + 0.015 * sin(a)),
        centre + side * (0.092 + 0.012 * sin(PI * u) - 0.021 * u ** 3 + v * 0.003),
      ]
    }
    surface(jacket, 10, 3, collar)
    surface(binding, 10, 1, (u, v) => collar(u, 0.95 + 0.05 * v))
    surface(binding, 2, 18, (u, v) => {
      const p = lapel(v, side * (opening(v) + u * 0.012))
      p[0] -= 0.005 * sin(u * PI) + 0.002
      return p
    })
    for (const [stripe, color] of [0xc52234, 0xeeeae5].entries()) {
      surface(color, 1, 5, (u, v) => {
        const t = 0.69 + v * 0.285
        const p = lapel(t, side * (opening(t) - 0.004 * (stripe + u)))
        p[0] -= 0.002
        return p
      })
    }
  }
  surface(0x131519, 24, 2, (u, v) => {
    const a = u * 2 - 1
    return front(1.192 + 0.013 * a ** 2 + 0.011 * v, 0.094 * a, 0.013)
  })
  surface(binding, 3, 26, (u, v) => front(0.774 + 0.246 * v, 0.016 * (u - 0.5), 0.002))
  surface(0x4c5057, 1, 26, (u, v) => front(0.774 + 0.246 * v, 0.003 * (u - 0.5), 0.003))
  surface(0x6c7075, 2, 3, (u, v) => front(0.994 + 0.023 * v, (u - 0.5) * 0.008, 0.005))
  // Embroidered chest patch.
  for (const [z, y, w, h, color] of [
    [0.087, 1.058, 0.041, 0.022, 0x0d162a],
    [0.089, 1.063, 0.018, 0.012, 0xe9e9df],
    [0.107, 1.063, 0.018, 0.012, 0xbd233c],
  ])
    surface(color, 4, 2, (u, v) => front(y + v * h, z + w * u, color === 0x0d162a ? 0.002 : 0.003))

  for (const side of [-1, 1]) {
    // Bent thighs clear the steering column on either side.
    const thigh = [
      [-0.122, 0.717, 0.05, 0.051, 0.072],
      [-0.211, 0.732, 0.092, 0.086, 0.081],
      [-0.282, 0.746, 0.093, 0.085, 0.09],
      [-0.378, 0.766, 0.086, 0.078, 0.105],
      [-0.421, 0.77, 0.077, 0.075, 0.111],
      [-0.438, 0.771, 0.081, 0.077, 0.113],
      [-0.486, 0.771, 0.074, 0.073, 0.114],
      [-0.528, 0.768, 0.063, 0.063, 0.114],
      [-0.551, 0.754, 0.044, 0.046, 0.114],
      [-0.563, 0.75, 0, 0, 0.114],
    ]
    surface(
      0x2a303c,
      20,
      thigh.length - 1,
      (u, v) => {
        const [x, y, h, w, d] = thigh[Math.round(v * (thigh.length - 1))]
        return [x, y + h * cos(u * 2 * PI), centre + side * d + w * sin(u * 2 * PI)]
      },
      true,
    )
  }

  // Shoulder and lap webbing meet at the inboard buckle.
  function belt(points, along) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    const section = (u, v) => {
      const p = path.getPoint(v)
      const axis = along.clone()
      const tangent = path.getTangent(v)
      axis.addScaledVector(tangent, -axis.dot(tangent)).normalize()
      return p.addScaledVector(axis, (u - 0.5) * 0.046).toArray()
    }
    surface(tape, 1, 40, section)
    for (const end of [0, 0.965])
      surface(binding, 1, 40, (u, v) =>
        section(end + u * 0.035, v).map((p, i) => (i ? p : p - 0.0007)),
      )
  }
  belt(
    [
      [0.22, 1.299, 0.674],
      [0.013, 1.259, 0.596],
      [-0.091, 1.249, 0.555],
      [-0.163, 1.217, 0.538],
      [-0.21, 1.168, 0.51],
      [-0.246, 1.104, 0.465],
      [-0.266, 1.032, 0.408],
      [-0.287, 0.941, 0.34],
      [-0.306, 0.85, 0.259],
      [-0.272, 0.815, 0.212],
      [-0.207, 0.775, 0.183],
      [-0.101, 0.678, 0.146],
    ],
    new T.Vector3(0, -0.35, 1),
  )
  belt(
    [
      [0.121, 0.504, 0.695],
      [-0.186, 0.718, 0.6],
      [-0.262, 0.811, 0.57],
      [-0.303, 0.849, 0.5],
      [-0.312, 0.829, 0.394],
      [-0.303, 0.849, 0.281],
      [-0.27, 0.815, 0.21],
      [-0.101, 0.678, 0.146],
    ],
    new T.Vector3(0.75, 1, 0),
  )

  // At the driver's eye the collar closes around the near plane. Leave
  // the jacket, lap belt and thighs in view when looking down.
  const collarEnd = indices.length
  loft(
    0xd99e7e,
    [
      [1.19, -0.11, 0.081, 0.084, centre, 0.6],
      [1.228, -0.113, 0.069, 0.068, centre, 0.68],
      [1.262, -0.113, 0.063, 0.062, centre, 0.53],
      [1.311, -0.117, 0.061, 0.055, centre, 0.43],
      [1.353, -0.116, 0.049, 0.041, centre, 0.4],
    ],
    1,
  )

  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const material = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.89,
  })
  body.add(new T.Mesh(geometry, material))
  body.userData.firstPerson = (active) => {
    geometry.setDrawRange(0, active ? collarEnd : Infinity)
    body.position.x = active ? 0.043 : 0
  }
  return body
}
