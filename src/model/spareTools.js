import * as T from 'three'

// The jack rests on its side in a moulded tray. The tool roll stows
// longitudinally beside the spare, on the passenger side of the vehicle.
// Dimensions in mm, relative to the wheel centre in plan.
const tau = 2 * Math.PI
const point = ([x, z]) => new T.Vector2(x, -z)
const vec = (xyz) => new T.Vector3(...xyz)
const signs = [-1, 1]
const arc = (r, a, b, n) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const angle = a + ((b - a) * i) / n
    return [r * Math.cos(angle), r * Math.sin(angle)]
  })

function extrude(points, height, bevel, openings = []) {
  const shape = new T.Shape(points.map(point))
  for (const hole of openings) shape.holes.push(new T.Path(hole.map(point)))
  return new T.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: !!bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
  }).rotateX(-Math.PI / 2)
}

function holder(put) {
  const foam = 0x41454b,
    pocket = 0x25292e
  // A thin full bottom captures the jack. The relief above it is a
  // through-cut around the screw, winding eye, saddle and broad foot.
  const circle = arc(184, 0, tau, 64).slice(0, -1)
  put(extrude(circle, 8, 1.5).translate(0, 650, 0), pocket)
  const clearance = [
    [130, 0],
    [130, 66],
    [118, 71],
    [89, 71],
    [26, 148],
    [21, 169],
    [15, 174],
    [-16, 174],
    [-23, 167],
    [-28, 149],
    [-94, 62],
    [-120, 52],
    [-125, 44],
    [-125, 0],
  ]
  const cavity = [
    ...clearance,
    ...clearance
      .slice(1, -1)
      .reverse()
      .map(([x, z]) => [x, -z]),
  ]
  put(extrude(circle, 39, 2.5, [cavity]).translate(0, 661, 0), foam)
  // Raised blocks locate the ends of the jack. The narrower islands
  // inside its diamond resist rocking without touching the lead screw.
  for (const s of signs) {
    // Two shoulders leave finger clearance for the base plate.
    for (const t of signs) {
      const shoulder = [
        [75, 96],
        [79, 128],
        [98, 128],
        [126, 111],
        [148, 82],
        [150, 72],
        [113, 72],
        [91, 77],
      ]
      put(
        extrude(
          shoulder.map(([x, z]) => [x * s, z * t]),
          18,
          2,
        ).translate(0, 702, 0),
        foam,
      )
    }
    const island = [
      [17, -69],
      [23, -67],
      [55, -12],
      [55, 12],
      [23, 67],
      [17, 69],
      [13, 62],
      [13, -62],
    ]
    put(
      extrude(
        island.map(([x, z]) => [x * s, z]),
        20,
        2,
      ).translate(0, 661, 0),
      foam,
    )
    for (let i = -2; i <= 2; i++)
      put(new T.BoxGeometry(29, 2, 2).translate(153 * s, 703, 9 * i), 0x545960)
  }
  // Subtle seam near the edge of the EPP insert.
  put(new T.TorusGeometry(179, 1.45, 5, 72).rotateX(Math.PI / 2).translate(0, 702.5, 0), 0x2e3339)
}

function jack(put) {
  const arm = 0x535e68,
    edge = 0x84909a,
    dark = 0x272f38,
    zinc = 0xc2c9ce
  const box = (x, y, z, w, h, d, color) => put(new T.BoxGeometry(w, h, d).translate(x, y, z), color)
  function shaft(x, y, z, r, h, color, alongZ = false, n = 12) {
    const g = new T.CylinderGeometry(r, r, h, n)
    if (alongZ) g.rotateX(Math.PI / 2)
    put(g.translate(x, y, z), color)
  }
  // The threaded spindle floats above the moulded channel. A shallow
  // helix catches the light on the face of the exposed thread.
  shaft(0, 691, 0, 5, 292, dark, true)
  const helix = Array.from({ length: 257 }, (_, i) => {
    const t = i / 256
    return new T.Vector3(
      5 * Math.sin(32 * t * tau),
      691 + 5 * Math.cos(32 * t * tau),
      211 * (t - 0.5),
    )
  })
  put(new T.TubeGeometry(new T.CatmullRomCurve3(helix), 256, 0.85, 4), edge)
  shaft(0, 691, 137, 8.5, 13, edge, true)
  shaft(0, 691, -140, 8.5, 12, zinc, true, 6)
  put(new T.TorusGeometry(10, 3.8, 8, 22).rotateX(Math.PI / 2).translate(0, 691, 155), arm)

  for (const s of signs) {
    shaft(0, 691, 121 * s, 12, 42, dark)
    for (const t of signs) {
      // Pairs of stamped U-sections nest around each end pivot.
      const x = 86 * s,
        z = 121 * t,
        length = Math.hypot(x, z)
      const plate = [
        ...arc(10, Math.PI / 2, Math.PI * 1.5, 8),
        ...arc(10, -Math.PI / 2, Math.PI / 2, 8).map(([a, b]) => [a + length, b]),
      ]
      const place = (g) => g.rotateY(Math.atan2(z, x)).translate(0, 691, z)
      for (const side of signs) {
        const h = side * (s > 0 ? 21 : 16)
        put(place(extrude(plate, 2.5, 0.5).translate(0, h - 1.25, 0)), arm)
        put(
          place(new T.BoxGeometry(length - 36, 1.6, 4).translate(length / 2, h + side * 1.6, 0)),
          edge,
        )
      }
      put(
        place(
          new T.BoxGeometry(length - 29, s > 0 ? 41 : 32, 3).translate(length / 2, 0, -8 * s * t),
        ),
        arm,
      )
      if (s === 1 && t === 1) {
        put(place(new T.BoxGeometry(64, 0.6, 13).translate(length / 2, 24.2, 0)), 0xe4e2d5)
        put(place(new T.BoxGeometry(13, 0.6, 13).translate(length / 2 - 25, 24.9, 0)), 0xecaa2f)
        for (let i = -1; i <= 1; i++)
          put(
            place(new T.BoxGeometry(i ? 34 : 43, 0.4, 1.15).translate(length / 2 + 6, 24.8, 3 * i)),
            dark,
          )
      }
    }
    for (const [x, z] of [
      [0, 121 * s],
      [86 * s, 0],
    ]) {
      shaft(x, 691, z, 6, 50, edge)
      for (const t of signs) {
        shaft(x, 691 + 24 * t, z, 8.2, 1.8, dark)
        shaft(x, 691 + 26 * t, z, 6, 3.5, zinc, false, 8)
      }
    }
    box(97 * s, 691, 0, 15, 34, 28, dark)
    for (const t of signs) box(95 * s, 691 + 13 * t, 0, 20, 4, 36, edge)
  }
  // Perforated rectangular foot. Extrude the three piercings through
  // the metal instead of drawing circles on the surface.
  const foot = [
    [-28, -51],
    [-28, 51],
    [-22, 58],
    [22, 58],
    [28, 51],
    [28, -51],
    [22, -58],
    [-22, -58],
  ]
  const holes = [-31, 0, 31].map((z) =>
    arc(8, 0, tau, 16)
      .slice(0, -1)
      .map(([u, v]) => [u, v + z]),
  )
  put(
    extrude(foot, 3, 0.8, holes)
      .rotateZ(-Math.PI / 2)
      .translate(105, 691, 0),
    arm,
  )
  for (const s of signs) {
    box(108, 691 + 25 * s, 0, 8, 3, 101, edge)
    box(102, 691, 54 * s, 12, 37, 3, arm)
    box(-113, 691 + 12 * s, 0, 11, 12, 45, edge)
    box(-119, 691 + 12 * s, 0, 3, 12, 43, dark)
  }
  box(-106, 691, 0, 7, 39, 47, arm)
}

function toolRoll(put) {
  // Rounded fabric, cinched with two retaining straps. The end coils
  // and the stitched longitudinal fold identify the rolled tool bag.
  const z0 = -383
  const contour = (x, a, scale = 1) => {
    const pinch = 1 - 0.089 * Math.exp(-(((Math.abs(x) - 88) / 14) ** 2))
    const bulk = Math.min(1, 1 - 0.2 * Math.max(0, (Math.abs(x) - 197) / 12))
    const r = pinch * bulk * scale * (1 + 0.021 * Math.sin(5 * a + x * 0.07))
    const radius = (n) => Math.sign(n) * Math.abs(n) ** 0.7
    return [x, 690 + 19.9 * r * radius(Math.cos(a)), z0 + 19 * r * radius(Math.sin(a))]
  }
  const across = [
    -209, -205, -198, -178, -133, -109, -99, -93, -88, -83, -77, -64, -32, 0, 32, 64, 77, 83, 88,
    93, 99, 109, 133, 178, 198, 205, 209,
  ]
  const wrap = (steps, scale, color) => {
    const positions = [],
      index = []
    for (const [i, x] of steps.entries())
      for (let j = 0; j < 24; j++) {
        positions.push(...contour(x, (tau * j) / 24, scale))
        if (!i) continue
        const a = (i - 1) * 24 + j,
          b = (i - 1) * 24 + ((j + 1) % 24)
        index.push(a, b, a + 24, b, b + 24, a + 24)
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    put(g, color)
  }
  wrap(across, 1, 0x303842)
  const stitch = (points, r, c) =>
    put(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(vec)), points.length * 2, r, 5), c)
  stitch(
    across.map((x) => contour(x, 0.42)),
    1.1,
    0x58606b,
  )
  for (const s of signs) {
    wrap(
      [-9, -5, 0, 5, 9].map((x) => 88 * s + x),
      1.057,
      0x15181e,
    )
    put(new T.BoxGeometry(14, 3, 19).translate(88 * s, 709, z0), 0x343b43)
    put(new T.BoxGeometry(7, 2, 13).translate(88 * s, 710.5, z0), 0x12161a)
    put(
      new T.CylinderGeometry(16.3, 16.3, 3, 22).rotateZ(Math.PI / 2).translate(207 * s, 690, z0),
      0x1b2128,
    )
    stitch(
      Array.from({ length: 40 }, (_, i) => contour(208 * s, (i * tau) / 16, 0.11 + i * 0.022)),
      1.45,
      0x606670,
    )
  }
}

export function addSpareTools(add) {
  function build(section, name, metalness, roughness, draw) {
    draw((geometry, color) =>
      add(
        section,
        name,
        geometry.translate(1638, 0, 0).scale(0.001, 0.001, 0.001),
        color,
        [0, 0, 0],
        metalness,
        roughness,
      ),
    )
  }
  build('spareHolder', 'Moulded jack holder', 0.02, 0.86, holder)
  build('spareJack', 'Scissor jack', 0.51, 0.41, jack)
  build('spareBag', 'Tool bag · Jack handle and wheel nut wrench', 0.02, 0.89, toolRoll)
}
