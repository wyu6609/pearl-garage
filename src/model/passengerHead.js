import * as T from 'three'

// Sculpt in millimetres relative to the bridge of the nose. The meshes
// share a vertex colour palette so even tiny details batch by finish.
export function makePassengerHead() {
  const head = new T.Group()
  head.name = 'passenger-face'
  const { sin, cos, PI, abs, exp } = Math
  const mix = T.MathUtils.lerp
  const soft = T.MathUtils.smoothstep
  const vec = (p) => new T.Vector3(...p)
  const palette = new Map()
  function paint(hex) {
    if (!palette.has(hex)) palette.set(hex, new T.Color(hex))
    return palette.get(hex)
  }
  const scratch = new T.Color()
  const skin = 0xeab599
  const batches = new Map()
  function sheet(nx, ny, point, color, finish = 'matte') {
    if (!batches.has(finish)) batches.set(finish, { points: [], colors: [], ids: [] })
    const { points, colors, ids } = batches.get(finish)
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const k = points.length / 3
        const u = i / nx,
          v = j / ny
        const p = point(u, v)
        points.push(...p)
        const tint = typeof color === 'function' ? color(u, v, ...p) : color
        const c = tint.isColor ? tint : paint(tint)
        colors.push(c.r, c.g, c.b)
        if (i < nx && j < ny) ids.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1)
      }
    }
  }
  function oval(color, [x, y, z], [a, b, c], n = 10, finish) {
    sheet(
      n,
      n / 2,
      (u, v) => {
        const phi = (v - 0.5) * PI,
          theta = u * 2 * PI
        return [x - a * cos(theta) * cos(phi), y + b * sin(phi), z + c * sin(theta) * cos(phi)]
      },
      color,
      finish,
    )
  }
  function strand(color, pts, radius, steps, finish, sides = 6) {
    const curve = new T.CatmullRomCurve3(pts.map(vec))
    const frames = curve.computeFrenetFrames(steps, false)
    const centers = curve.getSpacedPoints(steps)
    sheet(
      sides,
      steps,
      (u, v) => {
        const t = u * 2 * PI
        const r = typeof radius === 'function' ? radius(v) : radius
        const idx = Math.round(v * steps)
        return centers[idx]
          .clone()
          .addScaledVector(frames.normals[idx], r * cos(t))
          .addScaledVector(frames.binormals[idx], r * sin(t))
          .toArray()
      },
      color,
      finish,
    )
  }

  // Rings from chin to crown: height, half-width, front and back planes.
  // Broad cheekbones taper into a small round chin.
  const profile = [
    [-108, 1, 21, 24],
    [-106, 15, 5, 45],
    [-101, 26, -1, 62],
    [-92, 39, -3, 84],
    [-80, 50, -2, 113],
    [-64, 60, -4, 138],
    [-49, 67, -5, 151],
    [-33, 72, -5, 162],
    [-17, 74, -5, 169],
    [1, 73, -3, 174],
    [17, 72, -5, 176],
    [36, 72, -4, 175],
    [54, 70, 1, 170],
    [74, 63, 9, 161],
    [89, 50, 25, 148],
    [99, 34, 42, 132],
    [105, 16, 65, 110],
    [107, 1, 86, 89],
  ]
  function section(y) {
    let i = 1
    while (i < profile.length - 1 && profile[i][0] < y) i++
    const a = profile[i - 1],
      b = profile[i],
      t = (y - a[0]) / (b[0] - a[0])
    return [1, 2, 3].map((j) => mix(a[j], b[j], t))
  }
  const bell = (x, scale) => exp(-((x / scale) ** 2))
  function contour(y, angle) {
    const [w, front, back] = section(y)
    const z = w * sin(angle),
      a = abs(z),
      edge = cos(angle)
    const h = 1 - soft(abs(y - 3), 48, 98)
    let x = mix(front, back, 0.5 * (1 - edge) ** (edge > 0 ? 1.18 + 0.17 * h : 1))
    if (edge > 0) {
      // Sculpt features directly into the face, keeping the profile
      // continuous even when viewed across the cabin.
      x += 2.1 * bell(y, 9) * bell(a - 31, 18) - 1.3 * bell(y - 16, 7) * bell(a - 30, 20)
      x -= 6.7 * bell(y + 22, 17) * bell(a - 39, 21)
      x -= bell(z, 9 + 3 * bell(y + 29, 13)) * (6 * bell(y + 16, 27) + 12 * bell(y + 31, 11))
      x -= 7.9 * bell(a - 12, 5.7) * bell(y + 35, 6)
      x -= 3.6 * bell(y + 63, 13) * bell(z, 22)
      x -= 2.4 * bell(y + 92, 11) * bell(z, 22)
      x += 1.5 * bell(a - 27, 4) * bell(y + 59, 5)
    }
    return [x, y, z]
  }
  const face = (y, z, d = 0) => [contour(y, Math.asin(z / section(y)[0]))[0] - d, y, z]
  sheet(
    88,
    56,
    (u, v) => {
      const t = 2 * u - 1
      return contour(mix(-108, 107, v), PI * t * (0.34 + 0.66 * abs(t) ** 1.7))
    },
    (u, v, x, y, z) => {
      const a = abs(z)
      const cheek = bell(a - 45, 20) * bell(y + 22, 15)
      const shadow = bell(a - 32, 20) * bell(y - 4, 10)
      const tip = bell(a, 13) * bell(y + 39, 5)
      return scratch
        .copy(paint(skin))
        .lerp(paint(0xe78390), 0.45 * cheek)
        .lerp(paint(0x753a39), 0.48 * shadow + 0.39 * tip)
        .multiplyScalar(1 - 0.16 * soft(a, 45, 70) - 0.3 * soft(-y, 92, 108))
    },
  )

  // Batch the lips and brows in one draw. Bake each expression against
  // the face contour so both features follow the skin throughout a turn.
  const expressions = [
    [1, 0, 0, 0],
    [1, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ].map((pose) => ({ pose, points: [] }))
  function expressive(point) {
    return (u, v) => {
      for (const { pose, points } of expressions) {
        for (const x of point(u, v, ...pose)) points.push(x * 0.001)
      }
      return point(u, v, 0, 0, 0, 0)
    }
  }

  const closed = [],
    gaze = []
  for (const s of [-1, 1]) {
    const pt = (y, z, d) => face(y, z * s, d)
    oval(0xd8937d, [75, -8, s * 72], [12, 25, 8], 14)
    oval(0xffe4b1, [68, -26, s * 77], [3.6, 3.8, 4], 10, 'gold')
    oval(0x783a32, pt(-37.8, 10.6, 0.45), [1.1, 1.1, 2.5])
    sheet(
      21,
      4,
      expressive((u, v, jaw, round, grin, annoyed) => {
        // Draw the inner ends together, with one skeptical raised arch.
        const inner = 1 - soft(u, 0, 0.68)
        const arch = sin(u * PI)
        const y =
          14.6 +
          4.6 * sin(u * PI * 0.83) -
          2.8 * u ** 4 +
          v * (0.4 + 4.55 * arch ** 0.52) * (1.3 - 0.5 * u)
        const furrow = -6.3 * inner + (s === 1 ? 3.6 : -1.3) * arch
        return pt(y + annoyed * furrow, 11 + 47 * u - 2.1 * inner * annoyed, 1.1)
      }),
      (u, v) =>
        scratch.copy(paint(0x423131)).lerp(paint(0x9b6650), 0.57 * bell(u, 0.12) + 0.15 * v),
      'expression',
    )
    const eye = (u, v) => {
      const width = sin(PI * u)
      return pt(
        (v - 0.4) * 9.6 * width ** 0.77 + 3.3 * u - 1.95,
        16 + 31 * u,
        0.47 + 3.65 * width * sin(v * PI),
      )
    }
    const moving = () => batches.get('eyes').points.length
    sheet(
      36,
      13,
      eye,
      (u, v, x, y, z) => {
        const r = Math.hypot(abs(z) - 31.1, y - 0.96)
        if (r < 3.2) return 0x130f11
        if (r < 6.05) return r > 5.35 ? 0x241918 : y > 0 ? 0x39221c : 0x6c402b
        return v > 0.8 ? 0xd4b7ac : 0xffeee7
      },
      'eyes',
    )
    oval(0xffffff, pt(2.2, 31.1 + s * 1.85, 4.03), [0.64, 1.17, 1.06], 8, 'eyes')
    oval(0xf3e4ce, pt(-1.4, 31.1 - s * 2.28, 3.92), [0.38, 0.46, 0.55], 6, 'eyes')
    const edge = moving()
    strand(
      0x231519,
      Array.from({ length: 15 }, (_, i) => eye(i / 14, 1)),
      (t) => 0.24 + sin(t * PI) ** 0.63 * (0.54 + 0.8 * t),
      16,
      'eyes',
    )
    strand(
      0x332022,
      [eye(0.83, 1), eye(0.97, 1), pt(3.2, 51, 0.4)],
      (t) => 0.95 * (1 - t),
      5,
      'eyes',
    )
    // A delicate lid crease and tapered lash line frame the animated blink.
    strand(
      0xb27a62,
      Array.from({ length: 12 }, (_, i) => {
        const u = 0.11 + i / 13.2
        return pt(eye(u, 1)[1] + 2.55, 16 + 31 * u, 0.55)
      }),
      (t) => 0.36 * sin(t * PI),
      13,
    )
    const points = batches.get('eyes').points
    for (let i = closed.length; i < moving(); i += 3) {
      const z = points[i + 2]
      const u = T.MathUtils.clamp((abs(z) - 16) / 31, 0, 1)
      const y = 3.3 * u - 1.95 - 2.3 * sin(PI * u)
      // Shift the painted iris and its two catchlights together over the
      // curved eye. Keep the inner corners, lashes and eyelids stationary.
      if (i < edge) {
        const dz = 2.42 * soft(sin(PI * u), 0, 0.77)
        const py = points[i + 1]
        gaze.push((face(py, z + dz, 0)[0] - face(py, z, 0)[0]) * 0.001, 0, dz * 0.001)
        closed.push(...face(y, z, -0.8))
      } else {
        gaze.push(0, 0, 0)
        const top = eye(u, 1)
        closed.push(face(y, z, 0.7)[0] + points[i] - top[0], y + points[i + 1] - top[1], z)
      }
    }
  }

  // Separate upper lip, teeth, mouth and lower lip at a common seam.
  function mouth(u, v, jaw, rounded, grin, annoyed) {
    const z = (u - 0.5) * (46.5 + 5.8 * jaw - 16 * rounded + 5.8 * grin - 2.5 * annoyed)
    const w = sin(u * PI)
    // Close the band of teeth into the seam in the pressed-lip target.
    if (annoyed && v > 0.5) v = Math.max(0.5, 1.5 * v - 0.5)
    const press = 1 - annoyed * (0.72 - 0.52 * soft(abs(v - 0.5), 0.07, 0.4))
    const seam = -63 + (4.2 - 7.4 * annoyed) * (1 - w)
    const y = seam + press * (v - 0.5) * (14 + 3 * bell(abs(z) - 6, 4)) * w ** 0.72
    const gap = jaw * w ** 0.55 * (soft(v, 0.31, 0.62) * 12 - 9)
    const pout = sin(PI * v) ** 0.6 + 0.85 * sin(2 * PI * v) ** 2
    const lift = grin * (4.1 * (1 - w) ** 1.25 + 1.3 * v * w)
    return face(y + gap + lift, z, 0.94 + w * (1.7 + pout + 3.2 * rounded))
  }
  sheet(
    30,
    12,
    expressive(mouth),
    (u, v) => {
      const w = sin(PI * u)
      if (v < 0.34 || v > 0.62 || w < 0.15)
        return v < 0.5 ? (v > 0.15 ? 0xd57670 : 0xb65255) : 0xae4d51
      return w > 0.49 && v >= 0.51 ? 0xffeee3 : 0x5c2229
    },
    'expression',
  )

  // Long hair drawn in two sweeps from the part, with a continuous
  // underlayer behind the shoulders. Heights and depths are in mm.
  // [height, front, back, radius, angle to the first exposed lock]
  const flow = [
    [120, 80, 80, 0, 0],
    [117, 55, 113, 23, 0],
    [109, 26, 143, 46, 0],
    [99, 11, 165, 61, 0],
    [84, 1, 177, 72, 0],
    [74, -4, 182, 78, 0.03],
    [63, -8, 188, 83, 0.27],
    [46, -11, 190, 87, 0.5],
    [26, -12, 192, 92, 0.76],
    [6, -11, 194, 95, 0.92],
    [-18, -9, 195, 98, 0.99],
    [-45, -7, 194, 100, 1.04],
    [-78, -6, 194, 102, 1.11],
    [-111, 3, 194, 105, 1.35],
    [-134, 45, 196, 109, 1.65],
    [-164, 95, 201, 115, 1.93],
    [-205, 134, 207, 126, 1.99],
    [-254, 137, 215, 134, 2.02],
    [-306, 138, 224, 139, 2.02],
    [-355, 138, 235, 140, 2.06],
    [-407, 131, 244, 132, 2.12],
    [-462, 124, 250, 125, 2.22],
  ]
  // Interpolate sections along the locks, keeping the part on centre.
  const lastRow = (flow.length - 1) * 2
  const rows = Array.from({ length: lastRow + 1 }, (_, j) => {
    const i = Math.floor(j / 2)
    if (j % 2 === 0) return flow[i]
    return flow[i].map((value, k) => {
      const before = (flow[i - 1] ?? flow[i])[k],
        after = (flow[i + 2] ?? flow[i + 1])[k]
      return (9 * (value + flow[i + 1][k]) - before - after) / 16
    })
  })
  function curtain(u, v, s, inside = false) {
    let [y, front, back, w, start] = rows[Math.round(v * lastRow)]
    const tail = soft(-y, 86, 420)
    const crown = soft(y, 53, 120)
    const a = mix(start, PI, u)
    const spread = (1 - abs(cos(a)) ** 4) * crown
    y +=
      spread * 4 * soft(w, 0, 23) +
      tail ** 3 *
        (19 * sin(36 * u + 1.3 * s) + 14 * sin(89 * u) + 13 * sin(161 * u) + 63 * (1 - u) ** 2)
    // Channel highlights from the part to the tips. Keep a solid lining
    // in the back of the drape so it also reads in the passenger mirror.
    const part = -4 * (1 - u) ** 2 * soft(w, 0, 23)
    const curl = 0.98 * sin(56 * u + 2 * v) + 0.57 * sin(107 * u + 3 * v)
    const r =
      curl * soft(w, 0, 73) - (inside ? mix(11, 17, tail) * (1 - 0.94 * soft(v, 0.86, 1)) : 0)
    const x = mix(front, back, (1 - cos(a)) / 2) - r * cos(a) - tail * (20 + 8 * sin(17 * u))
    const side = w * sin(a) + r * sin(a)
    const z = part + s * (side + tail * (1 - u) * (33 + sin(7 * v) * 16))
    return [x, y, z]
  }
  const silk = (u, v) => {
    const shade =
      0.46 + 0.13 * sin(231 * u + v) + 0.19 * sin(101 * u + 1.8 * v) + 0.15 * cos(38 * u - 2 * v)
    return scratch
      .copy(paint(0x0c0a10))
      .lerp(paint(0x2a2530), shade)
      .multiplyScalar(0.78 + 0.27 * bell(v - 0.27, 0.13) + 0.24 * bell(v - 0.67, 0.08))
  }
  for (const s of [-1, 1]) {
    sheet(76, lastRow, (u, v) => curtain(u, v, s), silk, 'hair')
    sheet(40, lastRow, (u, v) => curtain(u, v, s, true), 0x100d14, 'hair')
    sheet(1, lastRow, (u, v) => curtain(0, v, s, !!u), 0x17131c, 'hair')
    sheet(76, 1, (u, v) => curtain(u, 1, s, !!v), 0x141118, 'hair')
  }

  // Loose, flattened locks frame the face. Stagger their roots and
  // lengths so one side hangs over the shoulder and one tucks behind.
  function lock(path, width, thickness, shade, s) {
    const curve = new T.CatmullRomCurve3(
      path.map(([x, y, z]) => vec([x, y, z * s - 4 + 2.7 * bell(y - 30, 26)])),
    )
    const count = 2 * path.length
    const points = curve.getPoints(count)
    sheet(
      width > 4 ? 10 : 6,
      count,
      (u, v) => {
        const i = Math.round(count * v)
        const point = points[i]
        const tangent = points[Math.min(count, i + 1)].clone().sub(points[Math.max(0, i - 1)])
        const angle = Math.atan2(tangent.z * s, -tangent.y)
        const q = cos(u * PI * 2),
          h = sin(u * PI * 2)
        const taper = (0.32 + 0.68 * soft(v, 0, 0.18)) * (1 - soft(v, 0.33, 1) * 0.98)
        const depth = thickness * taper * q
        const across = width * taper * h
        return [point.x + depth, point.y + across * sin(angle), point.z + s * across * cos(angle)]
      },
      (u, v) =>
        scratch
          .copy(paint(shade))
          .multiplyScalar(0.85 + 0.24 * cos(8 * PI * u) + 0.24 * bell(v - 0.26, 0.08)),
      'hair',
    )
  }
  for (const s of [-1, 1]) {
    lock(
      [
        [24, 90, 3],
        [2, 77, 17],
        [-2, 54, 37],
        [0, 29, 61],
        [10, 4, 77],
        [20, -32, 86],
        [26, -79, 94],
        [50, -115, 103],
        [99, -136, 110],
        [167, -151, 112],
      ],
      11,
      5,
      0x19151e,
      s,
    )
    lock(
      [
        [28, 88, 2],
        [5, 74, 7],
        [-5, 56, 21],
        [-7, 29, 42],
        [0, 10, 61],
        [10, -12, 74],
        [19, -33, 79],
      ],
      2.9,
      1.6,
      0x211b22,
      s,
    )
    lock(
      [
        [16, 81, 9],
        [3, 70, 6],
        [-7, 53, 14],
        [-10, 34, 29],
        [-7, 18, 51],
        [8, 2, 69],
      ],
      1.35,
      0.59,
      0x473338,
      s,
    )
    lock(
      [
        [19, 84, 8],
        [1, 70, 12],
        [-6, 57, 25],
        [-11, 33, 38],
        [-5, 15, 54],
        [9, -1, 69],
      ],
      0.91,
      0.45,
      0x2f252c,
      s,
    )
    lock(
      [
        [20, 87, 2],
        [6, 73, 3],
        [-2, 58, 13],
        [-6, 39, 26],
        [-3, 21, 42],
        [3, 7, 57],
      ],
      0.71,
      0.56,
      0x332835,
      s,
    )
    lock(
      [
        [13, 85, 8],
        [3, 72, 16],
        [-4, 50, 29],
        [-5, 32, 45],
        [0, 13, 62],
        [7, -16, 77],
      ],
      1.15,
      0.83,
      0x2c232b,
      s,
    )
    lock(
      [
        [12, 81, 20],
        [8, 65, 44],
        [12, 42, 65],
        [17, 10, 81],
        [21, -42, 89],
        [33, -78, 94],
        [45, -112, 103],
        [84, -134, 106],
        [156, -145, 116],
        [201, -258, 130],
      ],
      13,
      9,
      0x16141c,
      s,
    )
    lock(
      [
        [32, 75, 55],
        [31, 33, 84],
        [38, -4, 93],
        [47, -48, 99],
        [62, -97, 99],
        [102, -121, 104],
        [151, -142, 113],
        [180, -194, 123],
        [197, -300, 143],
        [219, -403, 145],
      ],
      14,
      10,
      0x1c1821,
      s,
    )
    if (s === 1) {
      lock(
        [
          [38, 28, 76],
          [20, 8, 81],
          [15, -56, 91],
          [-1, -103, 95],
          [-17, -144, 112],
          [-32, -214, 118],
          [-45, -282, 130],
          [-37, -356, 143],
        ],
        4.5,
        2.5,
        0x342832,
        s,
      )
      lock(
        [
          [32, 44, 73],
          [19, 8, 79],
          [18, -56, 88],
          [9, -106, 98],
          [-9, -142, 119],
          [-25, -206, 132],
          [-41, -292, 142],
          [-32, -363, 146],
        ],
        11,
        5,
        0x18141d,
        s,
      )
      lock(
        [
          [42, -10, 87],
          [21, -70, 96],
          [14, -101, 101],
          [-14, -153, 128],
          [-27, -210, 144],
          [-30, -278, 151],
          [-17, -340, 143],
        ],
        3,
        2,
        0x282029,
        s,
      )
    } else {
      lock(
        [
          [20, 44, 60],
          [8, 13, 74],
          [12, -28, 81],
          [11, -76, 89],
          [17, -108, 92],
          [40, -126, 84],
          [92, -132, 92],
        ],
        7,
        4,
        0x18151d,
        s,
      )
    }
  }

  const properties = {
    matte: { roughness: 0.91 },
    eyes: { roughness: 0.69 },
    expression: { roughness: 0.73 },
    hair: { roughness: 0.57, metalness: 0.1 },
    gold: { roughness: 0.31, metalness: 0.5 },
  }
  for (const [finish, { points, colors, ids }] of batches) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.setIndex(ids)
    geo.scale(0.001, 0.001, 0.001)
    geo.computeVertexNormals()
    const mat = new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      ...properties[finish],
    })
    if (finish === 'eyes')
      head.userData.blink = blinkController(geo.attributes.position, closed, gaze)
    const mesh = finish === 'hair' ? new T.SkinnedMesh(geo, mat) : new T.Mesh(geo, mat)
    if (finish === 'expression') {
      geo.morphAttributes.position = expressions.map(
        ({ points }) => new T.Float32BufferAttribute(points, 3),
      )
      mesh.updateMorphTargets()
      head.userData.speak = (wide, round, grin = 0, annoyed = 0) => {
        mesh.morphTargetInfluences[0] = wide
        mesh.morphTargetInfluences[1] = round
        mesh.morphTargetInfluences[2] = grin
        mesh.morphTargetInfluences[3] = annoyed
      }
    }
    if (finish === 'hair') {
      // Weight the loose lengths instead of turning the whole hair cap.
      // Pull the drape closer to the back when leaning into the headrest.
      const still = geo.attributes.position
      const bones = new T.Uint16BufferAttribute(new Uint16Array(still.count * 4), 4)
      const weights = new T.Float32BufferAttribute(new Float32Array(still.count * 4), 4)
      const sway = still.clone(),
        rest = still.clone(),
        tuck = still.clone(),
        lock = still.clone()
      for (let i = 0; i < still.count; i++) {
        const end = soft(-still.getY(i), 0.055, 0.45)
        // Anchor the long sections to the shoulders so a glance cannot
        // swing the entire drape through the passenger's arm.
        const shoulder = soft(-still.getY(i), 0.054, 0.177)
        bones.setY(i, 1)
        weights.setXY(i, 1 - shoulder, shoulder)
        const behind = soft(still.getX(i), 0.04, 0.11)
        // Slide only the loose lock by her left temple, keeping the
        // centre part, hairline and the far side of the head anchored.
        const weight =
          soft(still.getZ(i), 0.037, 0.077) *
          (1 - soft(still.getX(i), 0.069, 0.151)) *
          soft(still.getY(i), -0.218, -0.059) *
          (1 - soft(still.getY(i), 0.024, 0.086))
        tuck.setXYZ(i, 0.037 * weight, 0.007 * weight, 0.006 * weight)
        // Only the lock over the left shoulder follows the fingers.
        const pull =
          soft(still.getZ(i), 0.077, 0.108) *
          (1 - soft(still.getX(i), 0, 0.044)) *
          soft(-still.getY(i), 0.073, 0.175)
        lock.setXYZ(i, -0.038 * pull, 0.027 * pull, 0.034 * pull)
        sway.setX(i, 0.028 * end)
        sway.setY(i, 0.009 * end)
        sway.setZ(i, 0.047 * end)
        rest.setX(i, (0.172 - still.getX(i)) * shoulder * behind)
        rest.setY(i, 0.047 * end * behind)
        rest.setZ(i, Math.sign(still.getZ(i)) * 0.012 * end * behind)
      }
      geo.setAttribute('skinIndex', bones)
      geo.setAttribute('skinWeight', weights)
      head.userData.bindHair = (neck, spine) => {
        mesh.bind(new T.Skeleton([neck, spine]), mesh.matrixWorld)
      }
      geo.morphTargetsRelative = true
      geo.morphAttributes.position = [sway, rest, tuck, lock]
      mesh.updateMorphTargets()
      head.userData.motion = (wave, seat, brush = 0, curl = 0) => {
        mesh.morphTargetInfluences[0] = wave
        mesh.morphTargetInfluences[1] = seat
        mesh.morphTargetInfluences[2] = brush
        mesh.morphTargetInfluences[3] = curl
      }
    }
    head.add(mesh)
  }
  return head
}

// Keep the dynamic eye buffer small and skip unchanged frames.
function blinkController(position, closed, gaze) {
  position.setUsage(T.DynamicDrawUsage)
  const open = position.array.slice()
  const delta = open.map((p, i) => closed[i] * 0.001 - p)
  let last = 0,
    lastLook = 0
  return (amount, look = 0) => {
    if (last === amount && lastLook === look) return
    last = amount
    lastLook = look
    const shift = (1 - amount) * look
    for (let i = 0; i < open.length; i++)
      position.array[i] = open[i] + amount * delta[i] + shift * gaze[i]
    position.needsUpdate = true
  }
}
