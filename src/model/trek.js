import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const vector = (xyz) => new T.Vector3(...xyz)
const up = new T.Vector3(0, 1, 0)
const tau = Math.PI * 2
const axle = -0.454
const rear = -0.51
const front = 0.5
const rake = 0.17
const component = (name, ...offset) => ({ name, offset })

// Local displacements in metres. Keep each hub, disc and lockring on its
// axle as it separates. The two bikes on the carrier face opposite ways.
export const trekComponents = {
  frame: component('Madone carbon frame', 0, 0, 0),
  headset: component('RCS headset', 0, 0.095, -0.012),
  fork: component('Carbon fork', 0, -0.035, 0.135),
  seatpost: component('Aero seatpost', 0, 0.14, -0.015),
  saddle: component('Saddle and rails', 0, 0.25, -0.028),
  stem: component('Stem and top cap', 0, 0.18, -0.023),
  handlebar: component('Aero drop bar', 0, 0.215, 0.095),
  leftLever: component('Left hydraulic lever', 0.077, 0.235, 0.18),
  rightLever: component('Right hydraulic lever', -0.077, 0.235, 0.18),
  seatBottle: component('Seat tube bottle', 0.105, 0.045, 0),
  downBottle: component('Down tube bottle', -0.105, 0.045, 0),
  seatCage: component('Seat tube cage', 0.055, 0, 0),
  downCage: component('Down tube cage', -0.055, 0, 0),
  bottomBracket: component('T47 bottom bracket', 0, -0.09, 0),
  crankset: component('Drive crank and spider', -0.157, -0.09, 0),
  leftCrank: component('Left crank', 0.115, -0.09, 0),
  outerRing: component('50-tooth chainring', -0.104, -0.09, 0),
  innerRing: component('34-tooth chainring', -0.059, -0.09, 0),
  leftPedal: component('Left pedal', 0.198, -0.09, 0),
  rightPedal: component('Right pedal', -0.233, -0.09, 0),
  frontDerailleur: component('Front derailleur', -0.133, 0.035, 0),
  rearDerailleur: component('Rear derailleur and jockey wheels', -0.186, -0.086, -0.058),
  cassette: component('11-34T cassette', -0.122, -0.13, -0.2),
  chain: component('Drive chain', -0.252, -0.106, 0),
}
for (const [key, label, z] of [
  ['front', 'Front', 0.299],
  ['rear', 'Rear', -0.2],
]) {
  const y = key === 'front' ? -0.215 : -0.13
  Object.assign(trekComponents, {
    [key + 'Hub']: component(label + ' hub', 0, y, z),
    [key + 'Tire']: component(label + ' 700 × 28 tire', -0.185, y, z),
    [key + 'Rim']: component(label + ' Aeolus carbon rim', -0.068, y, z),
    [key + 'Spokes']: component(label + ' spokes', -0.016, y, z),
    [key + 'Rotor']: component(label + ' 160 mm brake rotor', 0.117, y, z),
    [key + 'Lock']: component(label + ' rotor lockring', 0.186, y, z),
    [key + 'Axle']: component(label + ' 12 mm thru axle', 0.264, y, z),
    [key + 'Caliper']: component(
      label + ' hydraulic caliper',
      0.108,
      0,
      key === 'front' ? 0.079 : 0,
    ),
    [key + 'Pads']: component(label + ' brake pads', 0.172, 0, key === 'front' ? 0.079 : 0),
  })
}

// The top tube sits across the two rubber cradles at the origin. +Z is
// forward. Approximate the Madone SL 7 Gen 8 equipment on Pearl's rack.
export function makeTrek() {
  const bike = new T.Group()
  bike.name = 'Trek Madone road bike'
  const carbon = 0x24272c,
    lacquer = 0x383e45,
    rubber = 0x101115,
    tape = 0x1a1c20
  const metal = 0xb4bcc4,
    titanium = 0x727c88,
    tan = 0xbe945d
  const batches = [new Map(), new Map()]
  let assembly
  const add = (color, geometry) => {
    geometry.deleteAttribute('uv')
    const count = geometry.attributes.position.count
    const colors = new T.BufferAttribute(new Float32Array(count * 3), 3)
    const { r, g, b } = new T.Color(color)
    for (let i = 0; i < count; i++) colors.setXYZ(i, r, g, b)
    geometry.setAttribute('color', colors)
    const batch = batches[Number(color === metal || color === titanium)]
    if (!batch.has(assembly)) batch.set(assembly, [])
    batch.get(assembly).push(geometry)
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

  function box(color, at, size, rotation = 0) {
    add(color, new T.BoxGeometry(...size).rotateX(rotation).translate(...at))
  }
  // Extrude a stamped outline in the wheel plane. Keep the track flat and
  // preserve the openings through the steel, even from the reverse side.
  function plate(color, center, depth, outline, holes = []) {
    const face = new T.Shape(outline.map(([z, y]) => new T.Vector2(-z, y)))
    face.holes = holes.map((hole) => new T.Path(hole.map(([z, y]) => new T.Vector2(-z, y))))
    const front = new T.ShapeGeometry(face)
    const vertices = front.attributes.position
    const points = [],
      indices = []
    for (const s of [-1, 1])
      for (let i = 0; i < vertices.count; i++)
        points.push(0.5 * s * depth, vertices.getY(i), -vertices.getX(i))
    for (let i = 0; i < front.index.count; i += 3) {
      const [a, b, c] = front.index.array.subarray(i, i + 3)
      indices.push(c, b, a, a + vertices.count, b + vertices.count, c + vertices.count)
    }
    for (const loop of [outline, ...holes]) {
      const first = points.length / 3
      for (let i = 0; i < loop.length; i++) {
        const [z, y] = loop[i]
        points.push(-0.5 * depth, y, z, 0.5 * depth, y, z)
        const p = first + 2 * i,
          q = first + 2 * ((i + 1) % loop.length)
        indices.push(p, p + 1, q, q, p + 1, q + 1)
      }
    }
    front.dispose()
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    add(color, g.translate(...center))
  }
  const pointOnCircle = (r, a) => [r * Math.cos(a), r * Math.sin(a)]
  const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn((tau * i) / n, i))
  const circle = (r, n = 32) => repeat(n, (a) => pointOnCircle(r, a))
  // Variable section blades taper to the dropout, with a thin leading edge.
  function blade(color, stations) {
    const points = [],
      indices = []
    const n = 12
    for (const [x, y, z, w, d] of stations) {
      const start = points.length / 3
      for (let i = 0; i < n; i++) {
        const a = (tau * i) / n
        points.push(x + w * Math.cos(a) * (1 + 0.16 * Math.sin(a)), y, z + d * Math.sin(a))
        if (start) {
          const p = start + i,
            q = start + ((i + 1) % n)
          indices.push(p - n, q - n, p, q - n, q, p)
        }
      }
    }
    const last = points.length / 3 - n
    for (let i = 1; i < n - 1; i++) indices.push(0, i, i + 1, last, last + i + 1, last + i)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    add(color, g)
  }
  for (const z of [rear, front]) {
    const key = z === rear ? 'rear' : 'front'
    assembly = key + 'Tire'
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
    assembly = key + 'Rim'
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
      assembly = key + 'Tire'
      wheel(tan, [
        [0.312, 0.012 * side],
        [0.322, 0.015 * side],
      ])
      assembly = key + 'Rim'
      for (const phase of [0, Math.PI]) {
        const sweep = Array.from({ length: 9 }, (_, i) => {
          const angle = phase + i * 0.039 + (z === rear ? 0.3 : 1.55)
          return [side * 0.012, 0.296 * Math.sin(angle) + axle, z + 0.296 * Math.cos(angle)]
        })
        curve(lacquer, 0.0036, sweep, 8)
      }
    }
    const radial = (x, r, a) => [x, axle + r * Math.sin(a), z + r * Math.cos(a)]
    const hub = z === rear ? 0.071 : 0.05
    const disc = hub - 0.015
    const flange = (s) => (s > 0 ? disc - 0.011 : z === rear ? -0.019 : -0.032)
    assembly = key + 'Spokes'
    for (let i = 0; i < 24; i++) {
      const angle = (tau * i) / 24
      const side = i % 2 ? 1 : -1
      const twist = (i & 2 ? 1 : -1) * 0.98
      tube(
        titanium,
        radial(flange(side), 0.019, angle + twist),
        radial(0, 0.259, angle),
        0.00105,
        0.00085,
        4,
      )
      tube(lacquer, radial(0, 0.249, angle), radial(0, 0.256, angle), 0.0015, 0.002, 5)
    }
    assembly = key + 'Hub'
    tube(titanium, [-hub, axle, z], [hub, axle, z], 0.01)
    for (const s of [-1, 1]) {
      const offset = flange(s)
      tube(carbon, [offset * 0.54, axle, z], [offset, axle, z], 0.011, 0.022, 16)
      tube(lacquer, [offset, axle, z], [offset + s * 0.004, axle, z], 0.022, 0.019, 20)
    }
    assembly = key + 'Axle'
    tube(metal, [-hub - 0.011, axle, z], [hub + 0.012, axle, z], 0.006)
    tube(tape, [hub + 0.011, axle, z], [hub + 0.017, axle, z], 0.009)
    tube(titanium, [hub + 0.017, axle, z], [hub + 0.0174, axle, z], 0.004, 0.004, 6)

    // CL800-style 160 mm centre-lock rotor with five swept carrier arms,
    // a perforated steel braking band and a separate threaded lockring.
    assembly = key + 'Rotor'
    const slots = repeat(30, (a) => [
      pointOnCircle(0.067, a),
      pointOnCircle(0.067, a + 0.066),
      pointOnCircle(0.07, a + 0.077),
      pointOnCircle(0.077, a + 0.048),
      pointOnCircle(0.077, a + 0.005),
      pointOnCircle(0.074, a - 0.018),
    ])
    plate(metal, [disc, axle, z], 0.0018, circle(0.08, 80), [circle(0.063, 64), ...slots])
    plate(titanium, [disc, axle, z], 0.0015, circle(0.0632, 64), [
      repeat(40, (a, i) => pointOnCircle(0.05 + 0.002 * (i % 2), a)),
    ])
    for (let i = 0; i < 5; i++) {
      const a = (tau * i) / 5
      const outline = [
        [0.013, -0.38],
        [0.028, -0.1],
        [0.052, 0.19],
        [0.06, 0.34],
        [0.058, 0.43],
        [0.045, 0.42],
        [0.028, 0.28],
        [0.014, 0.52],
      ]
      plate(
        lacquer,
        [disc, axle, z],
        0.0035,
        outline.map(([r, d]) => pointOnCircle(r, a + d)),
      )
      tube(
        metal,
        radial(disc - 0.002, 0.055, a + 0.34),
        radial(disc + 0.002, 0.055, a + 0.34),
        0.0033,
        0.0033,
        8,
      )
    }
    tube(lacquer, [disc - 0.004, axle, z], [disc + 0.002, axle, z], 0.019, 0.019, 20)
    assembly = key + 'Lock'
    tube(titanium, [disc + 0.002, axle, z], [disc + 0.007, axle, z], 0.017, 0.016, 20)
    ring(carbon, [disc + 0.007, axle, z], 0.012, 0.002, 20)

    // The opposed jaws straddle the braking track. The fork mount trails
    // its blade, the rear mount is above the left chainstay.
    const angle = z === front ? 2.43 : 0.32
    const local = (x, h, t) => [
      disc + x,
      axle + h * Math.sin(angle) + t * Math.cos(angle),
      z + h * Math.cos(angle) - t * Math.sin(angle),
    ]
    assembly = key + 'Caliper'
    for (const s of [-1, 1]) {
      box(tape, local(0.01 * s, 0.072, 0), [0.011, 0.025, 0.038], Math.PI / 2 - angle)
      tube(lacquer, local(0.008 * s, 0.071, 0), local(0.018 * s, 0.071, 0), 0.013, 0.011, 14)
      for (const d of [-1, 1]) oval(tape, local(0.01 * s, 0.073, d * 0.018), [0.006, 0.011, 0.011])
      tube(
        metal,
        local(-0.015, 0.085, 0.017 * s),
        local(0.016, 0.085, 0.017 * s),
        0.0025,
        0.0025,
        8,
      )
    }
    box(lacquer, local(0, 0.088, 0), [0.027, 0.012, 0.05], Math.PI / 2 - angle)
    const mount = z === front ? [0.057, axle + 0.071, 0.458] : [0.066, axle - 0.014, -0.415]
    tube(carbon, local(0.018, 0.072, -0.009), mount, 0.009, 0.012)
    for (const d of [-1, 1]) {
      const base = [
        mount[0],
        mount[1] + (z === front ? 0.015 * d : 0),
        mount[2] + (z === rear ? 0.015 * d : -0.008 * d),
      ]
      tube(lacquer, local(0.013, 0.071, 0.018 * d), base, 0.006)
      tube(metal, base, [base[0] + 0.008, base[1], base[2]], 0.004, 0.004, 6)
    }
    assembly = key + 'Pads'
    for (const s of [-1, 1]) {
      box(titanium, local(0.003 * s, 0.072, 0), [0.003, 0.013, 0.031], Math.PI / 2 - angle)
      for (let j = -2; j <= 2; j++)
        box(carbon, local(s * 0.007, 0.097, 0.004 * j), [0.009, 0.008, 0.002], Math.PI / 2 - angle)
    }
  }

  // Head and seat junctions straddle both cradles. Below the saddle,
  // paired stays leave the open IsoFlow channel behind the top tube.
  assembly = 'frame'
  const bracket = [0, -0.529, -0.104],
    seat = [0, -0.255 * Math.tan(rake), -0.255],
    head = [0, 0.275 * Math.tan(rake), 0.275]
  tube(carbon, seat, head, 0.018)
  blade(carbon, [
    [0, -0.055, -0.208, 0.017, 0.023],
    [0, -0.123, -0.225, 0.018, 0.027],
    [0, -0.188, -0.215, 0.016, 0.027],
    [0, -0.325, -0.169, 0.019, 0.021],
    [0, -0.493, -0.117, 0.024, 0.025],
    [0, -0.529, -0.104, 0.029, 0.033],
  ])
  blade(carbon, [
    [0, -0.023, -0.258, 0.018, 0.025],
    [0, -0.054, -0.25, 0.018, 0.032],
    [0, -0.068, -0.234, 0.016, 0.038],
    [0, -0.082, -0.218, 0.012, 0.019],
  ])
  // Broad aero down tube with flattened flanks for the frame graphics.
  const run = vector([0, -0.086, 0.312]).sub(vector(bracket))
  const aero = new T.CylinderGeometry(0.042, 0.042, run.length(), 20)
  const vertex = aero.attributes.position
  for (let i = 0; i < vertex.count; i++)
    vertex.setX(i, T.MathUtils.clamp(vertex.getX(i), -0.028, 0.028))
  aero.computeVertexNormals()
  aero.rotateX(Math.atan2(run.z, run.y))
  add(carbon, aero.translate(...vector(bracket).addScaledVector(run, 0.5).toArray()))
  blade(carbon, [
    [0, 0.061, 0.266, 0.023, 0.026],
    [0, 0.02, 0.276, 0.026, 0.035],
    [0, -0.082, 0.306, 0.028, 0.037],
    [0, -0.111, 0.32, 0.03, 0.031],
  ])
  assembly = 'headset'
  tube(lacquer, [0, 0.047, 0.27], [0, 0.075, 0.262], 0.024)
  tube(carbon, [0, 0.073, 0.263], [0, 0.145, 0.242], 0.017)
  assembly = 'stem'
  tube(carbon, [0, 0.137, 0.243], [0, 0.176, 0.232], 0.019)
  tube(titanium, [0, 0.176, 0.232], [0, 0.18, 0.231], 0.008, 0.008, 6)
  box(carbon, [0, 0.162, 0.291], [0.046, 0.024, 0.122], -0.095)
  for (const side of [-1, 1]) {
    assembly = 'fork'
    blade(carbon, [
      [0, -0.101, 0.32, 0.027, 0.03],
      [side * 0.026, -0.123, 0.327, 0.023, 0.027],
      [side * 0.043, -0.164, 0.344, 0.013, 0.024],
      [side * 0.056, -0.302, 0.402, 0.009, 0.02],
      [side * 0.057, -0.412, 0.477, 0.009, 0.014],
      [side * 0.057, axle, front, 0.008, 0.013],
    ])
    oval(carbon, [side * 0.057, axle, front], [0.008, 0.016, 0.014])
    assembly = 'frame'
    curve(lacquer, 0.011, [
      [side * 0.012, -0.135, -0.225],
      [side * 0.035, -0.151, -0.26],
      [side * 0.052, -0.24, -0.333],
      [side * 0.078, axle, rear],
    ])
    tube(carbon, [side * 0.022, -0.527, -0.104], [side * 0.078, axle, rear], 0.016, 0.009)
    oval(carbon, [side * 0.078, axle, rear], [0.008, 0.017, 0.014])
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
    [-0.303, -0.008, 0.729, 0.685],
  ]) {
    assembly = dz > 0 ? 'downBottle' : 'seatBottle'
    const point = (t, x = 0) => [x, y + dy * t, z + dz * t]
    const offset = dz > 0 ? 0.084 : -0.062
    const mount = (t) => [0, y + t * dy - offset * dz, z + t * dz + offset * dy]
    tube(tape, point(0), point(0.146), 0.036, 0.036, 16)
    tube(rubber, point(0.146), point(0.17), 0.036, 0.03, 16)
    tube(tape, point(0.17), point(0.187), 0.03, 0.034, 16)
    tube(lacquer, point(0.187), point(0.2), 0.034, 0.033, 16)
    tube(rubber, point(0.2), point(0.213), 0.013, 0.01)
    assembly = dz > 0 ? 'downCage' : 'seatCage'
    for (const side of [-1, 1])
      curve(
        carbon,
        0.0045,
        [mount(0), point(0, side * 0.034), point(0.087, side * 0.038), mount(0.11)],
        7,
      )
  }

  assembly = 'seatpost'
  blade(tape, [
    [0, 0.139, -0.307, 0.012, 0.017],
    [0, -0.043, -0.255, 0.014, 0.02],
  ])
  tube(lacquer, seat, [0, -0.014, -0.261], 0.019)
  tube(lacquer, [-0.027, 0.135, -0.307], [0.027, 0.135, -0.307], 0.01)
  assembly = 'saddle'
  // The relief channel runs between two tapered pads.
  for (const s of [-1, 1]) {
    oval(rubber, [s * 0.041, 0.169, -0.349], [0.0315, 0.017, 0.077])
    oval(tape, [s * 0.022, 0.168, -0.284], [0.016, 0.015, 0.11])
  }
  oval(tape, [0, 0.167, -0.201], [0.026, 0.015, 0.042])
  oval(rubber, [0, 0.168, -0.398], [0.052, 0.016, 0.029])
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
    assembly = 'handlebar'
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
    tube(titanium, [x, 0.029, 0.319], [x, 0.029, 0.313], 0.014)
    for (let k = 0; k < 8; k++)
      tube(
        lacquer,
        [x, 0.029 + 0.001 * k, 0.321 + 0.007 * k],
        [x, 0.029 + 0.001 * k, 0.323 + 0.007 * k],
        0.01525,
        0.01525,
        6,
      )
    assembly = s > 0 ? 'leftLever' : 'rightLever'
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
    oval(titanium, [x + 0.014 * s, 0.17, 0.455], [0.002, 0.005, 0.005])
    curve(
      tape,
      0.004,
      [
        [x, 0.143, 0.465],
        [x, 0.104, 0.459],
        [x, 0.09, 0.448],
      ],
      5,
    )
    assembly = 'saddle'
  }
  assembly = 'handlebar'
  tube(carbon, [-0.023, 0.167, 0.349], [0.023, 0.167, 0.349], 0.02)

  assembly = 'bottomBracket'
  tube(lacquer, [-0.043, -0.529, -0.104], [0.043, -0.529, -0.104], 0.027)
  tube(titanium, [-0.063, -0.529, -0.104], [0.063, -0.529, -0.104], 0.012)
  // Use the chain's half-inch pitch to derive the sprocket diameters.
  const radius = (teeth) => 0.00635 / Math.sin(Math.PI / teeth)
  const sprocket = (color, x, y, z, teeth, width) => {
    const r = radius(teeth)
    const outline = repeat(teeth, (a) => [
      pointOnCircle(r - 0.002, a),
      pointOnCircle(r + 0.002, a + 1.8 / teeth),
      pointOnCircle(r + 0.002, a + 3.9 / teeth),
    ]).flat()
    plate(color, [x, y, z], 0.0018, outline, [circle(r - width, teeth)])
  }
  assembly = 'outerRing'
  sprocket(titanium, -0.048, -0.529, -0.104, 50, 0.007)
  plate(lacquer, [-0.047, -0.529, -0.104], 0.005, circle(0.095), [circle(0.085)])
  assembly = 'innerRing'
  sprocket(titanium, -0.04, -0.529, -0.104, 34, 0.01)
  assembly = 'crankset'
  for (let i = 0; i < 4; i++) {
    const a = (tau * i) / 4 + 0.68
    tube(
      carbon,
      [-0.053, -0.529, -0.104],
      [-0.046, -0.529 + 0.091 * Math.sin(a), -0.104 + 0.091 * Math.cos(a)],
      0.018,
      0.007,
      7,
    )
    const y = -0.529 + 0.063 * Math.sin(a),
      z = -0.104 + 0.063 * Math.cos(a)
    tube(metal, [-0.058, y, z], [-0.038, y, z], 0.004, 0.004, 6)
  }
  for (const s of [-1, 1]) {
    assembly = s < 0 ? 'crankset' : 'leftCrank'
    const y = -0.529 + s * 0.166,
      z = -0.104 - s * 0.042
    tube(tape, [s * 0.063, -0.529, -0.104], [s * 0.068, y, z], 0.02, 0.012)
    tube(lacquer, [s * 0.052, -0.529, -0.104], [s * 0.075, -0.529, -0.104], 0.02, 0.019)
    assembly = s < 0 ? 'rightPedal' : 'leftPedal'
    tube(metal, [s * 0.068, y, z], [s * 0.125, y, z], 0.006)
    oval(rubber, [s * 0.107, y, z], [0.031, 0.012, 0.042])
  }
  assembly = 'cassette'
  tube(titanium, [-0.068, axle, rear], [-0.025, axle, rear], 0.016)
  const teeth = [34, 30, 27, 24, 21, 19, 17, 16, 15, 14, 13, 11]
  for (const [i, count] of teeth.entries()) {
    const x = -0.026 - i * 0.00335
    sprocket(i % 2 ? metal : titanium, x, axle, rear, count, 0.008)
    if (count < 12) continue
    for (let j = 0; j < 5; j++) {
      const a = (tau * j) / 5
      const r = radius(count) - 0.005
      tube(
        lacquer,
        [x, axle, rear],
        [x, axle + r * Math.sin(a), rear + r * Math.cos(a)],
        0.004,
        0.0025,
        4,
      )
    }
  }
  assembly = 'frontDerailleur'
  box(tape, [-0.036, -0.399, -0.145], [0.036, 0.046, 0.035], 0.28)
  for (const x of [-0.054, -0.039]) box(titanium, [x, -0.427, -0.155], [0.002, 0.012, 0.069], 0.09)
  assembly = 'rearDerailleur'
  tube(carbon, [-0.079, axle, rear], [-0.077, -0.505, -0.56], 0.012)
  box(lacquer, [-0.072, -0.51, -0.545], [0.024, 0.038, 0.068], 0.34)
  for (const x of [-0.054, -0.044])
    tube(tape, [x, -0.52, -0.535], [x, -0.62, -0.47], 0.007, 0.006, 6)
  for (const [y, z] of [
    [-0.52, -0.535],
    [-0.62, -0.47],
  ]) {
    sprocket(carbon, -0.049, y, z, 11, 0.009)
    tube(titanium, [-0.06, y, z], [-0.04, y, z], 0.013, 0.013, 12)
  }
  assembly = 'chain'
  const link = (y, z) => [-0.048, y, z]
  const arc = (y, z, r, a, b) =>
    repeat(14, (_, i) => {
      const theta = a + ((b - a) * i) / 13
      return link(y + r * Math.sin(theta), z + r * Math.cos(theta))
    })
  // Straight runs tangent to the engaged cog and chainring. The return
  // wraps both jockey wheels before climbing back up to the cassette.
  curve(
    titanium,
    0.0028,
    [
      ...arc(axle, rear, 0.036, Math.PI * 0.6, Math.PI * 1.4),
      ...arc(-0.52, -0.535, 0.022, Math.PI * 0.37, -0.32),
      ...arc(-0.62, -0.47, 0.022, 2.82, 4.71),
      ...arc(-0.529, -0.104, 0.101, -1.59, 1.53),
      link(-0.418, rear - 0.011),
    ],
    94,
  )
  // Two indexed draws per bike. Keep vertex and index ranges in parallel
  // so inspection can separate the components without rebuilding the mesh.
  for (const [i, batch] of batches.entries()) {
    const material = new T.MeshStandardMaterial({
      vertexColors: true,
      metalness: i ? 0.67 : 0.11,
      roughness: i ? 0.29 : 0.47,
      side: T.DoubleSide,
    })
    const pieces = [],
      parts = []
    let end = 0,
      until = 0
    for (const [id, group] of batch) {
      for (const part of group) {
        parts.push(part)
        end += part.attributes.position.count
        until += part.index.count
      }
      pieces.push({ assembly: id, end, until })
    }
    const geometry = mergeGeometries(parts).rotateX(rake)
    geometry.userData.pieces = pieces
    bike.add(new T.Mesh(geometry, material))
    for (const part of parts) part.dispose()
  }
  return bike
}
