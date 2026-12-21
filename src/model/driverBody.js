import * as T from 'three'
import { makeFleece } from './driverFleece.js'

// Seated pose, in the same metre coordinates as the SE seat and pedal box.
// A section is [height, fore/aft centre, half depth, half width, lateral centre].
const centre = 0.394
const round = (v, power) => Math.sign(v) * Math.abs(v) ** power
const { cos, sin, PI } = Math

export function makeDriverBody() {
  const body = new T.Group()
  body.name = 'driver-body'
  const binding = 0x24272d,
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
  }
  // The lap remains visible in first person.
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

  const seatedCount = indices.length
  const jacket = makeFleece(true)
  body.add(jacket)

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
    geometry.setDrawRange(0, active ? seatedCount : Infinity)
    jacket.userData.firstPerson(active)
    body.position.x = active ? 0.043 : 0
  }
  return body
}
