import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const vector = (xyz) => new T.Vector3(...xyz)
const up = new T.Vector3(0, 1, 0)
const tau = Math.PI * 2
const axle = -0.454
const rear = -0.51
const front = 0.5

// The top tube sits across the two rubber cradles at the origin. +Z is
// the front wheel. Rotate a clone half a turn to nest the drop bars.
export function makeTrek() {
  const bike = new T.Group()
  bike.name = 'Trek Madone road bike'
  const carbon = 0x24272c,
    lacquer = 0x383e45,
    rubber = 0x101115,
    tape = 0x1a1c20
  const metal = 0x81888d,
    titanium = 0x56606a,
    tan = 0xbe945d
  const batches = [[], []]
  const add = (color, geometry) => {
    geometry.deleteAttribute('uv')
    const count = geometry.attributes.position.count
    const colors = new T.BufferAttribute(new Float32Array(count * 3), 3)
    const { r, g, b } = new T.Color(color)
    for (let i = 0; i < count; i++) colors.setXYZ(i, r, g, b)
    geometry.setAttribute('color', colors)
    batches[[metal, titanium].includes(color) ? 1 : 0].push(geometry)
  }
  function tube(color, p, q, r, end = r, sides = 10) {
    const a = vector(p),
      b = vector(q)
    const delta = b.clone().sub(a)
    const geo = new T.CylinderGeometry(end, r, delta.length(), sides, 1, sides < 8)
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, delta.normalize()))
    add(color, geo.translate(...a.lerp(b, 0.5).toArray()))
  }
  function curve(color, r, points, segments = 12) {
    add(color, new T.TubeGeometry(new T.CatmullRomCurve3(points.map(vector)), segments, r, 7))
  }
  function oval(color, at, dimensions) {
    add(color, new T.SphereGeometry(1, 12, 7).scale(...dimensions).translate(...at))
  }
  function ring(color, center, radius, thickness, sides = 28) {
    add(
      color,
      new T.TorusGeometry(radius, thickness, 5, sides).rotateY(Math.PI / 2).translate(...center),
    )
  }

  for (const z of [rear, front]) {
    // 700c tires with a rounded tread and a deep, tapered carbon rim.
    const wheel = (color, profile) =>
      add(
        color,
        new T.LatheGeometry(
          profile.map(([r, x]) => new T.Vector2(r, x)),
          64,
        )
          .rotateZ(-Math.PI / 2)
          .translate(0, axle, z),
      )
    wheel(rubber, [
      [0.31, -0.011],
      [0.325, -0.015],
      [0.336, -0.011],
      [0.34, -0.004],
      [0.34, 0.004],
      [0.336, 0.011],
      [0.325, 0.015],
      [0.31, 0.011],
    ])
    wheel(carbon, [
      [0.312, 0.012],
      [0.302, 0.013],
      [0.26, 0.008],
      [0.255, 0],
      [0.26, -0.008],
      [0.302, -0.013],
      [0.312, -0.012],
    ])
    for (const side of [-1, 1]) {
      wheel(tan, [
        [0.312, 0.012 * side],
        [0.322, 0.015 * side],
      ])
      for (const phase of [0, Math.PI]) {
        const sweep = Array.from({ length: 9 }, (_, i) => {
          const angle = phase + i * 0.039 + (z === rear ? 0.3 : 1.55)
          return [side * 0.012, 0.296 * Math.sin(angle) + axle, z + 0.296 * Math.cos(angle)]
        })
        curve(lacquer, 0.0036, sweep, 8)
      }
    }
    const radial = (x, r, a) => [x, axle + r * Math.sin(a), z + r * Math.cos(a)]
    for (let i = 0; i < 24; i++) {
      const angle = (tau * i) / 24
      const side = i % 2 ? 1 : -1
      const twist = (i & 2 ? 1 : -1) * 0.98
      tube(
        titanium,
        radial(0.026 * side, 0.016, angle + twist),
        radial(0, 0.258, angle),
        0.00118,
        0.00118,
        4,
      )
    }
    tube(metal, [-0.051, axle, z], [0.051, axle, z], 0.012)
    for (const s of [-1, 1]) tube(carbon, [s * 0.021, axle, z], [s * 0.03, axle, z], 0.021)
    // Brake rotor, spider and caliper on the left side.
    ring(metal, [0.037, axle, z], 0.073, 0.0055, 36)
    for (let i = 0; i < 6; i++) {
      const a = (tau * i) / 6
      tube(titanium, radial(0.037, 0.013, a), radial(0.037, 0.073, a + 0.38), 0.005, 0.004, 5)
    }
    const direction = z === front ? -1 : 1
    oval(lacquer, [0.041, axle + 0.055, z + 0.046 * direction], [0.017, 0.034, 0.022])
  }

  // The sloping top tube sits level in the cradles, pitching the front
  // wheel down. Locate both joints on their respective seat/head tubes.
  const rake = 0.17
  const bracket = [0, -0.529, -0.104],
    seat = [0, -0.255 * Math.tan(rake), -0.255],
    head = [0, 0.275 * Math.tan(rake), 0.275]
  const crown = [0, -0.111, 0.32]
  tube(carbon, seat, head, 0.018)
  tube(carbon, seat, bracket, 0.019, 0.024)
  // Broad aero down tube with flattened flanks for the frame graphics.
  const run = vector([0, -0.086, 0.312]).sub(vector(bracket))
  const aero = new T.CylinderGeometry(0.042, 0.042, run.length(), 20)
  const vertex = aero.attributes.position
  for (let i = 0; i < vertex.count; i++)
    vertex.setX(i, T.MathUtils.clamp(vertex.getX(i), -0.028, 0.028))
  aero.computeVertexNormals()
  aero.rotateX(Math.atan2(run.z, run.y))
  add(carbon, aero.translate(...vector(bracket).addScaledVector(run, 0.5).toArray()))
  tube(carbon, crown, [0, 0.061, 0.266], 0.029, 0.023)
  tube(lacquer, [0, 0.047, 0.27], [0, 0.075, 0.262], 0.024)
  tube(carbon, [0, 0.073, 0.263], [0, 0.176, 0.232], 0.017)
  add(carbon, new T.BoxGeometry(0.046, 0.024, 0.122).rotateX(-0.095).translate(0, 0.162, 0.291))
  for (const side of [-1, 1]) {
    // Tapered fork blades, dropped seat stays and chain stays.
    curve(carbon, 0.015, [
      [0, -0.103, 0.32],
      [side * 0.038, -0.143, 0.339],
      [side * 0.05, -0.29, 0.401],
      [side * 0.05, axle, front],
    ])
    tube(lacquer, [side * 0.019, -0.105, -0.233], [side * 0.056, axle, rear], 0.011, 0.008)
    tube(carbon, [side * 0.022, -0.527, -0.104], [side * 0.056, axle, rear], 0.016, 0.009)
    for (const z of [rear, front])
      oval(carbon, [side * (z === rear ? 0.055 : 0.05), axle, z], [0.009, 0.017, 0.014])
  }

  // Raised italic wordmark in the local axes of each flat flank.
  const mark = [
    [
      [0, 1],
      [1.08, 1],
      [1.08, 0.77],
      [0.71, 0.77],
      [0.71, 0],
      [0.37, 0],
      [0.37, 0.77],
      [0, 0.77],
    ],
    [
      [1.14, 0],
      [1.14, 1],
      [2.08, 1],
      [2.23, 0.86],
      [2.23, 0.53],
      [2.06, 0.39],
      [2.27, 0],
      [1.9, 0],
      [1.66, 0.43],
      [1.87, 0.56],
      [1.87, 0.78],
      [1.48, 0.78],
      [1.48, 0],
    ],
    [
      [2.35, 0],
      [2.35, 1],
      [3.3, 1],
      [3.3, 0.78],
      [2.69, 0.78],
      [2.69, 0.61],
      [3.19, 0.61],
      [3.19, 0.4],
      [2.69, 0.4],
      [2.69, 0.22],
      [3.3, 0.22],
      [3.3, 0],
    ],
    [
      [3.42, 0],
      [3.42, 1],
      [3.76, 1],
      [3.76, 0.62],
      [4.18, 1],
      [4.6, 1],
      [4.05, 0.52],
      [4.62, 0],
      [4.16, 0],
      [3.76, 0.38],
      [3.76, 0],
    ],
  ]
  for (const side of [-1, 1])
    for (const outline of mark) {
      const vertices = outline.flatMap(([u, v]) => {
        const along = -side * (u - 2.31 + 0.27 * (v - 0.5)) * 0.084
        const across = (v - 0.5) * 0.053
        return [
          side * 0.0285,
          -0.3075 + along * 0.729 + across * 0.685,
          0.104 + along * 0.685 - across * 0.729,
        ]
      })
      const glyph = new T.BufferGeometry()
      glyph.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      glyph.setIndex(
        T.ShapeUtils.triangulateShape(
          outline.map(([x, y]) => new T.Vector2(x, y)),
          [],
        ).flat(),
      )
      glyph.computeVertexNormals()
      add(0xf1f2f1, glyph)
    }

  // Two matte bottles in carbon cages inside the frame triangle.
  for (const [y, z, dy, dz] of [
    [-0.36, -0.091, 0.957, -0.291],
    [-0.438, 0.092, 0.729, 0.685],
  ]) {
    const point = (t, x = 0) => [x, y + dy * t, z + dz * t]
    const offset = dz > 0 ? 0.08 : -0.062
    const mount = (t) => [0, y + t * dy - offset * dz, z + t * dz + offset * dy]
    tube(tape, point(0), point(0.146), 0.036, 0.036, 16)
    tube(rubber, point(0.146), point(0.17), 0.036, 0.03, 16)
    tube(tape, point(0.17), point(0.187), 0.03, 0.034, 16)
    tube(lacquer, point(0.187), point(0.2), 0.034, 0.033, 16)
    tube(rubber, point(0.2), point(0.213), 0.013, 0.01)
    for (const side of [-1, 1])
      curve(
        carbon,
        0.0045,
        [mount(0), point(0, side * 0.034), point(0.087, side * 0.038), mount(0.11)],
        7,
      )
  }

  tube(tape, seat, [0, 0.137, -0.307], 0.014)
  tube(lacquer, seat, [0, -0.014, -0.261], 0.019)
  oval(rubber, [0, 0.169, -0.349], [0.073, 0.023, 0.087])
  oval(tape, [0, 0.168, -0.264], [0.034, 0.018, 0.129])
  for (const s of [-1, 1]) {
    curve(
      titanium,
      0.004,
      [
        [s * 0.028, 0.156, -0.394],
        [s * 0.018, 0.134, -0.309],
        [s * 0.015, 0.153, -0.193],
      ],
      6,
    )
    // Drop bars with taped hooks, raised hoods, levers and cable housing.
    const x = 0.18 * s
    curve(
      tape,
      0.015,
      [
        [0, 0.167, 0.349],
        [x * 0.77, 0.167, 0.349],
        [x, 0.161, 0.377],
        [x, 0.143, 0.439],
        [x, 0.094, 0.453],
        [x, 0.043, 0.421],
        [x, 0.029, 0.319],
      ],
      22,
    )
    tube(rubber, [x, 0.142, 0.43], [x, 0.205, 0.457], 0.022, 0.014)
    oval(rubber, [x, 0.202, 0.456], [0.015, 0.015, 0.016])
    curve(
      lacquer,
      0.006,
      [
        [x, 0.173, 0.461],
        [x, 0.14, 0.48],
        [x, 0.066, 0.457],
      ],
      8,
    )
    curve(rubber, 0.003, [
      [x, 0.157, 0.428],
      [x * 0.62, 0.098, 0.449],
      [x * 0.21, 0.056, 0.409],
      [s * 0.02, -0.047, 0.307],
    ])
    tube(titanium, [x, 0.029, 0.319], [x, 0.029, 0.313], 0.014)
  }
  tube(carbon, [-0.023, 0.167, 0.349], [0.023, 0.167, 0.349], 0.02)

  // Chainset, cassette, derailleur, chain and opposite crank arms.
  tube(lacquer, [-0.055, -0.529, -0.104], [0.055, -0.529, -0.104], 0.031)
  ring(metal, [-0.052, -0.529, -0.104], 0.1, 0.006, 40)
  ring(lacquer, [-0.047, -0.529, -0.104], 0.074, 0.005, 32)
  for (let i = 0; i < 5; i++) {
    const a = (tau * i) / 5
    tube(
      carbon,
      [-0.05, -0.529, -0.104],
      [-0.05, -0.529 + 0.097 * Math.sin(a), -0.104 + 0.097 * Math.cos(a)],
      0.016,
      0.008,
      6,
    )
  }
  for (let i = 0; i < 5; i++)
    ring(titanium, [-0.03 - 0.005 * i, axle, rear], 0.065 - 0.008 * i, 0.004, 24)
  tube(metal, [-0.05, -0.414, rear], [-0.05, -0.429, -0.104], 0.0026, 0.0026, 5)
  tube(metal, [-0.05, -0.624, -0.47], [-0.05, -0.629, -0.104], 0.0026, 0.0026, 5)
  curve(
    carbon,
    0.013,
    [
      [-0.055, axle, rear],
      [-0.072, -0.523, -0.535],
      [-0.054, -0.61, -0.47],
    ],
    7,
  )
  ring(lacquer, [-0.054, -0.61, -0.47], 0.016, 0.006, 12)
  for (const s of [-1, 1]) {
    const y = -0.529 + s * 0.166,
      z = -0.104 - s * 0.042
    tube(tape, [s * 0.063, -0.529, -0.104], [s * 0.068, y, z], 0.02, 0.012)
    tube(metal, [s * 0.068, y, z], [s * 0.125, y, z], 0.006)
    oval(rubber, [s * 0.107, y, z], [0.031, 0.012, 0.042])
  }

  // Both bikes share the same two indexed meshes, even down to the spokes.
  for (const [i, parts] of batches.entries()) {
    const material = new T.MeshStandardMaterial({
      vertexColors: true,
      metalness: i ? 0.67 : 0.11,
      roughness: i ? 0.29 : 0.53,
      side: T.DoubleSide,
    })
    bike.add(new T.Mesh(mergeGeometries(parts).rotateX(rake), material))
    for (const part of parts) part.dispose()
  }
  return bike
}
