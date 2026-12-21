import * as T from 'three'

// Measurements in mm, facing the hatch (+X). Each coat has its own pattern,
// including the length of the blaze between the eyes and the front socks.
const coats = [
  { fur: 0x5a5654, bib: 0xfffaf0, blaze: 34, eyes: 0xb8b88d, stripes: 0, socks: 144, tilt: -0.034 },
  {
    fur: 0x958980,
    bib: 0xfff7e8,
    blaze: 20,
    eyes: 0xb7c079,
    stripes: 0.82,
    socks: 123,
    tilt: -0.264,
  },
  {
    fur: 0x746e68,
    bib: 0xe0d4bf,
    blaze: 0,
    eyes: 0xb2b476,
    stripes: 0.94,
    socks: 223,
    tilt: -0.065,
  },
  {
    fur: 0x908883,
    bib: 0xfffcf5,
    blaze: 24,
    eyes: 0xbfb882,
    stripes: 0.84,
    socks: 168,
    tilt: 0.035,
  },
]
const { sin, cos, PI, abs, sqrt, exp } = Math
const { smoothstep: smooth } = T.MathUtils
const tau = 2 * PI
const gaussian = (v) => exp(-v * v)
const rgb = (hex) => new T.Color(hex)

// A small tile of fine guard hairs. The wider tabby stripes and patches are
// painted in model coordinates and thus line up across the separate surfaces.
function furMap() {
  const n = 160
  let seed = 76557
  const noise = Float32Array.from({ length: n * n }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  })
  const data = new Uint8Array(4 * n * n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const j = n * y + x
      let brightness = 56 + 65 * noise[j]
      for (let k = 0; k < 6; k++) brightness += 37 * noise[(j + k * n) % (n * n)]
      data.fill(Math.min(brightness, 255), j * 4, j * 4 + 3)
      data[j * 4 + 3] = 255
    }
  const tex = new T.DataTexture(data, n, n)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.generateMipmaps = tex.needsUpdate = true
  return tex
}

// Radial iris fibers, the dark limbus, a pair of window reflections, and
// a different pupil dilation for each of the four cats.
function irisTexture(eye, pupil) {
  const n = 96
  const data = new Uint8Array(n * n * 4)
  const tint = rgb(eye)
  const dark = rgb(0x222022),
    glint = rgb(0xffffff)
  const tone = new T.Color()
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = 30 * (i / n - 0.5),
        y = 30 * (j / n - 0.5)
      const angle = Math.atan2(y, x)
      const r = Math.hypot(x, y)
      const fibers =
        0.93 +
        0.052 * cos(64 * angle + sin(r * 1.55)) +
        0.047 * cos(109 * angle + r) +
        0.04 * cos(23 * angle + 0.5 * r)
      tone
        .copy(tint)
        .multiplyScalar(fibers * (1.11 - 0.63 * smooth(y, -6, 6)))
        .lerp(dark, smooth(r, 7.8, 11.3))
        .lerp(dark, 1 - smooth(Math.hypot(x / pupil, y / 8.5), 0.9, 1))
      const shine =
        gaussian((x - 3.3) / 0.85) * gaussian((y - 3.3) / 1.2) +
        0.34 * gaussian((x - 1.2) / 0.72) * gaussian((y - 2.8) / 0.95) +
        0.15 * gaussian((x - 1.2) / 4.7) * gaussian((y - 3.3) / 1.6)
      tone.lerp(glint, Math.min(1, shine * 1.2))
      const k = 4 * (j * n + i)
      data[k] = 255 * tone.r
      data[k + 1] = 255 * tone.g
      data[k + 2] = 255 * tone.b
      data[k + 3] = 255
    }
  const map = new T.DataTexture(data, n, n)
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

// Bake all of the coat, pads and small details into one mesh per joint.
function batch(parent, name, material, pivot = [0, 0, 0]) {
  const pos = [],
    tint = [],
    uv = [],
    idx = []
  const mesh = new T.Mesh(new T.BufferGeometry(), material)
  mesh.name = name
  mesh.position.set(...pivot)
  parent.add(mesh)

  function sheet(n, m, point, paint, tile = 0) {
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          v = j / m
        const [x, y, z] = point(u, v)
        const k = pos.length / 3
        const color = typeof paint === 'function' ? paint(x, y, z, u, v) : paint
        const { r, g, b } = color.isColor ? color : rgb(color)
        tint.push(r, g, b)
        pos.push(x - pivot[0], y - pivot[1], z - pivot[2])
        if (typeof tile === 'function') uv.push(...tile(x, y, z))
        else uv.push(tile * (u + 0.012 * sin(16 * v + 8 * u)), tile * v * 0.5)
        if (j < m && i < n) idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2)
      }
  }
  function oval([x, y, z], [a, b, c], paint, n = 16, tile = 1) {
    sheet(
      n,
      n / 2,
      (u, v) => {
        const h = (v - 0.5) * PI,
          t = tau * u
        return [x + a * cos(t) * cos(h), y + b * sin(h), z + c * sin(t) * cos(h)]
      },
      paint,
      tile,
    )
  }
  function strand(points, radius, paint, steps = 12, sides = 6) {
    const line = new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)))
    const frames = line.computeFrenetFrames(steps, false)
    const centers = line.getSpacedPoints(steps)
    sheet(
      sides,
      steps,
      (u, v) => {
        const i = Math.round(v * steps)
        const r = typeof radius === 'function' ? radius(v) : radius
        return centers[i]
          .clone()
          .addScaledVector(frames.normals[i], r * cos(tau * u))
          .addScaledVector(frames.binormals[i], r * sin(tau * u))
          .toArray()
      },
      paint,
      sides > 8 ? 2 : 0,
    )
  }
  function finish() {
    const geo = mesh.geometry
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    return mesh
  }
  return { sheet, oval, strand, finish, mesh }
}

export function makeTripCat(index) {
  const coat = coats[index]
  const slate = rgb(coat.fur).multiplyScalar(1.1),
    white = rgb(coat.bib).multiplyScalar(1.11),
    umber = rgb(0x403837)
  const plain = index === 2
  const root = new T.Group()
  root.name = 'Travel cat ' + (index + 1)
  const scale = [1, 0.964, 0.942, 0.992][index] * 0.001
  root.scale.setScalar(scale)
  const coatMaterial = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.96,
    map: furMap(),
  })
  let state = index + 31
  const rand = () => (state = Math.imul(state, 16807) >>> 0) / 4294967296
  const body = batch(root, 'Tucked hind legs and socks', coatMaterial)
  const chest = batch(root, 'Breathing chest', coatMaterial)
  const head = batch(root, 'Head and whiskers', coatMaterial)
  const ears = []
  const restingTurn = [0.047, -0.045, 0.015, -0.072][index]
  const earAngle = [0.015, 0.14, 0.28, 0.48][index]
  function color(level = 1, bib = 0, dark = 0) {
    return slate
      .clone()
      .lerp(umber, dark * coat.stripes)
      .lerp(white, bib)
      .multiplyScalar(level)
  }
  function brindle(x, y, z) {
    const line = cos(x * 0.155 + 2 * sin(y * 0.027) + z * 0.026)
    const stripe = smooth(line, -0.06, 0.98) * smooth(abs(z), 26, 66)
    return color(0.58 + 0.55 * smooth(y, 0, 140), 0, stripe * 0.93)
  }
  function collar(x, y, z) {
    const width = [53, 44, 28, 52][index] - 0.39 * (129 - y) + 4 * sin(y * 0.13 + z * 0.1)
    const bib = (1 - smooth(abs(z), width - 11, width + 8)) * smooth(x, 78, 104)
    return color(
      0.54 + 0.36 * smooth(y, 10, 100) - 0.2 * smooth(y, 98, 132),
      bib,
      0.44 * smooth(cos(y * 0.35 + abs(z) * 0.069), 0.25, 1),
    )
  }
  chest.oval([-49, 78, 0], [155, 75, [80, 72, 70, 75][index]], brindle, 32, 5)
  chest.oval([69, 86, 0], [76, 84, 67], collar, 54, 4)
  // Keep the ruff wispy on its profile. Each tapered tuft is batched with
  // its root instead of drawing layers of transparent hair cards.
  for (let i = 0; i < 400; i++) {
    const t = (rand() - 0.5) * 3.1
    const v = 0.25 + 0.8 * rand()
    const x = 69 + 76 * cos(t) * cos(v),
      y = 86 + 84 * sin(v),
      z = 67 * sin(t) * cos(v)
    const sweep = sin(t) * (4 + rand() * 7)
    const fall = 4 + 9 * rand()
    chest.sheet(
      1,
      1,
      (u, q) => [x + q * 8 * cos(t), y - q * fall, z + q * sweep + (u - 0.5) * (1 - q) * 3],
      collar(x, y, z).multiplyScalar(0.81 + 0.35 * rand()),
    )
  }
  for (const s of [-1, 1]) {
    body.oval([-119, 63, 53 * s], [82, 61, 48], brindle, 20, 3)
    body.oval([-68, 24, 67 * s], [60, 22, 34], brindle, 16, 2)
    const sock = (x, y, z) =>
      color(
        0.7 + 0.33 * smooth(y, 0, 27),
        smooth(x, coat.socks - 7, coat.socks + 2),
        0.73 * smooth(cos((x - y) * 0.23), 0.3, 1),
      )
    const reach = s * [5, -12, 1, -6][index]
    body.oval([62, 65, 49 * s], [43, 58, 30], sock, 18, 2)
    body.oval([110 + reach, 23.5, 42 * s], [77, 22, 20], sock, 24, 3)
    body.oval([168 + reach, 19, 38 * s], [28, 17, 20], sock, 18, 1)
    for (let toe = -1; toe <= 1; toe++)
      body.oval([185 + reach - abs(toe) * 4, 13.1, s * 38 + toe * 12], [17, 13, 10], sock, 12)
  }
  const side = index % 2 ? 1 : -1
  body.strand(
    [
      [-157, 40, -32],
      [-196, 30, 0],
      [-189, 21, 75 * side],
      [-129, 20, 104 * side],
      [-49, 18, 105 * side],
      [4, 19, 87 * side],
      [23, 22, 80 * side],
    ],
    (v) => (17 - 3 * v) * (1 - smooth(v, 0.95, 1)),
    (x, y, z, u, v) =>
      color(
        0.74 + 0.31 * smooth(y, 0, 35),
        0,
        Math.max(0.95 * smooth(v, 0.91, 0.99), 0.88 * smooth(cos(v * 55), -0.2, 0.6)),
      ),
    44,
    12,
  )
  body.finish()
  chest.finish()

  // Fit the forehead, cheek, nasal bridge and both whisker pads to one
  // continuous surface. Eyes, lids, nose leather and whiskers all use
  // that same surface for their attachment points.
  const broad = [59, 53, 52, 56][index]
  const eyeGap = [24, 21, 22, 22.5][index]
  const height = [13, 16.1, 18.8, 19.2][index]
  const width = [10.2, 11.5, 11.1, 11.9][index]
  const skullWidth = (y) =>
    sqrt(Math.max(0, 1 - ((y + 2) / 50) ** 2)) *
    (broad + 2.1 * gaussian((y + 11) / 14) - 12 * gaussian((y + 40) / 14))
  function profile(y, z) {
    const a = abs(z)
    const base = sqrt(Math.max(0, 1 - ((y + 2) / 50) ** 2))
    const depth = base * sqrt(Math.max(0, 1 - (z / Math.max(0.001, skullWidth(y))) ** 2))
    const brow = 3.8 * gaussian((y - 12 - 0.16 * (a - 24)) / 6.8) * gaussian((a - 24) / 19)
    const orbit = 3.2 * gaussian((a - eyeGap) / 11) * gaussian(y / 8.5)
    const bridge = 15 * gaussian(z / 11) * gaussian((y + 12) / 16)
    const pad = 23 * gaussian((a - 10) / 16) * gaussian((y + 23.5) / 10)
    const chin = 11 * gaussian(z / 19) * gaussian((y + 35) / 8.8)
    return (
      52 * depth +
      (brow - orbit + Math.max(pad, bridge) + 0.26 * Math.min(pad, bridge) + chin) *
        smooth(depth, 0, 0.45)
    )
  }
  function skullPoint(u, v) {
    // Concentrate edge loops around the front of the head.
    const t = (u - 0.5) * tau
    const angle = t * (0.53 + 0.47 * (t / PI) ** 2)
    const y = -2 + 50 * sin((v - 0.5) * PI)
    const z = skullWidth(y) * sin(angle)
    return [cos(angle) >= 0 ? profile(y, z) : 56 * cos(angle) * sin(v * PI), y, z]
  }
  function mask(x, y, z) {
    const a = abs(z)
    const front = smooth(x, 3, 28)
    const noise =
      0.91 * sin(1.5 * z - y) + 1.1 * sin(0.37 * y + 0.31 * x) + 0.56 * cos(0.8 * z + 0.49 * y)
    const fan = a + 2.9 * sin(0.19 * y) + 0.73 * noise
    // Broken M on the forehead, curved lines from the outer eye, shorter
    // transverse bars on the cheeks. The tuxedo has no tabby markings.
    const brow =
      gaussian((fan - 4 - y * 0.31 - 8 * gaussian((y - 14) / 6)) / 3.6) * smooth(y, 3, 14)
    const temple = gaussian((a - 21 - y * 0.43 - noise) / 3.8) * smooth(y, 9, 22)
    const crown = gaussian((z + 0.09 * y + noise) / 3.9) * smooth(y, 13, 28)
    const cheekSlope = y - 0.35 * (a - 36) + 6 * sin(0.112 * a) + 0.42 * noise
    const cheek =
      smooth(a, 26, 40) *
      Math.max(
        gaussian((cheekSlope - 4) / 3.5),
        0.94 * gaussian((cheekSlope + 7) / 3.2),
        0.66 * gaussian((cheekSlope + 19) / 4),
      )
    const stripe = Math.max(cheek, brow, temple, crown) * (0.96 + 0.04 * sin(0.28 * y + 0.41 * z))
    const eyelid = gaussian((a - eyeGap) / 14) * gaussian(y / 10.5)
    const cheekLight = gaussian((y + 10 - 0.14 * (a - 30)) / 4) * gaussian((a - 31) / 13)
    const browLight = gaussian((y - 11 - 0.2 * (a - 20)) / 4.9) * gaussian((a - 21) / 13)
    const bridge = abs(z + [1, -1.1, 0, 0.25][index] + noise)
    const blazeHalf =
      [11, 10, 0, 6.7][index] * Math.pow(Math.max(0, (coat.blaze - y) / (coat.blaze + 1)), 0.77)
    const patchEdge =
      [-8, -9, -22, -9][index] - [0.12, 0.21, 0.32, 0.29][index] * a + noise + 3.7 * sin(0.158 * a)
    const blaze =
      (1 - smooth(bridge, blazeHalf - 2, blazeHalf + 2.5)) *
      (1 - smooth(y, coat.blaze - 3, coat.blaze + 1))
    const patch = 1 - smooth(y, patchEdge - 5, patchEdge + 7)
    const whitePatch = plain
      ? 0.44 * gaussian((y + 23) / 8) * gaussian(a / 22) +
        0.3 * patch +
        0.32 * gaussian((y + 34) / 7) * gaussian(a / 23)
      : Math.max(blaze, patch)
    const luminance =
      0.74 +
      0.29 * smooth(y, -46, 2) -
      0.64 * eyelid +
      0.38 * browLight -
      0.17 * gaussian((y + 30) / 2.9) +
      0.055 * noise
    const tint = color(luminance, whitePatch * front, stripe)
    if (index > 0)
      tint.lerp(rgb(plain ? 0xbaaa96 : 0xf1d6b5), front * (0.52 * cheekLight + 0.22 * browLight))
    return tint
  }
  const skullU = 100,
    skullV = 52
  head.sheet(skullU, skullV, skullPoint, mask, 5)
  for (let i = 0; i < 680; i++) {
    const s = i % 2 ? 1 : -1
    const [x, y, z] = skullPoint(0.5 + s * (0.105 + 0.235 * rand()), 0.24 + 0.36 * rand())
    if (abs(z) < eyeGap + width + 3 && y > -10) continue
    const w = 0.8 + rand() * 3,
      h = 1.2 + rand() * 3
    head.sheet(
      1,
      1,
      (u, q) => [
        x - 1 + q * 3,
        y - 0.5 - q * h + (1 - q) * (u - 0.5) * 0.95,
        z + s * (q * w - 0.5),
      ],
      mask(x, y, z).multiplyScalar(0.8 + 0.28 * rand()),
    )
  }

  // Folded concave ear shells with a raised rim and fine hairs along the edges.
  for (const s of [-1, 1]) {
    const ear = batch(head.mesh, 'Pinna', coatMaterial, [0, 29, s * 37])
    ear.sheet(
      20,
      14,
      (u, v) => {
        const t = tau * (u - 0.5),
          f = (1 - v) ** 0.51
        const rim = cos(t)
        const a = 29 + 19 * v + (19 + 8 * smooth(v, 0, 0.3)) * sin(t) * f
        return [
          2 - 9 * v + (15 * rim - 14 * Math.max(0, rim) ** 4) * f + 6 * sin(t) * f,
          10 + 71 * v + 7 * sin(t) * f,
          s * a,
        ]
      },
      (x, y, z, u, v) => {
        const lining =
          (1 - smooth(abs(u - 0.5), 0.08, 0.19)) *
          smooth(v, 0.11, 0.25) *
          (1 - smooth(v, 0.7, 0.94))
        return color(0.51 + 0.32 * v).lerp(rgb(0xc4897c).multiplyScalar(0.15 + 0.56 * v), lining)
      },
      2,
    )
    for (let i = 0; i < 49; i++) {
      const a = 30 + rand() * 39,
        b = 15 + (a - 30) * 0.64
      const w = 5 + rand() * 11,
        h = 2 + rand() * 7
      ear.sheet(
        1,
        1,
        (u, q) => [
          8 - (a - 30) * 0.23 + 2 * q,
          a + q * h + (u - 0.5) * (1 - q) * 1.15,
          s * (b + q * w),
        ],
        color(0.6 + rand() * 0.38, 0.2 + rand() * 0.18),
      )
    }
    ears.push(ear.finish())
  }

  // The iris texture is computed once. Use the same image for both eyes,
  // projected in head space so that their catchlights point the same way.
  const irisMap = irisTexture(coat.eyes, [3.6, 4.4, 5.6, 3.4][index])
  const eyeMaterial = new T.MeshBasicMaterial({
    map: irisMap,
    vertexColors: true,
    side: T.DoubleSide,
  })
  const eyes = batch(head.mesh, 'Irides', eyeMaterial)
  for (const s of [-1, 1]) {
    eyes.sheet(
      32,
      14,
      (u, v) => {
        const f = 2 * u - 1
        const z = s * (eyeGap + width * f)
        const y =
          1.5 +
          [1.65, 2.45, 1.9, 1.35][index] * f +
          (v - 0.51) * height * (1 - f * f) ** (0.59 + 0.085 * f)
        return [profile(y, z) + 0.86 + 4.9 * (1 - f * f) * sin(v * PI), y, z]
      },
      (x, y, z, u, v) => {
        const lid = Math.min(v, 1 - v, u, 1 - u)
        return rgb(0x544b48).lerp(rgb(0xe5e2d6), smooth(lid, 0.034, 0.124))
      },
      (x, y, z) => [0.5 + (z - s * eyeGap) / 30, 0.5 + (y - 1.6) / 30],
    )
  }
  const iris = eyes.finish()
  const vertices = iris.geometry.attributes.position
  const closed = vertices.clone()
  for (let i = 0; i < vertices.count; i++) {
    const z = vertices.getZ(i)
    const y = 0.15 * (abs(z) - eyeGap) - 1.3
    closed.setXYZ(i, profile(y, z) + 0.7, y + 0.057 * vertices.getY(i), z)
  }
  iris.geometry.morphAttributes.position = [closed]
  iris.updateMorphTargets()

  // Compress the lining into the lip seam, then hide it completely at rest.
  const lips = batch(head.mesh, 'Mouth', coatMaterial, [58, -27, 0])
  lips.sheet(
    24,
    12,
    (u, v) => {
      const a = 2 * u - 1
      const z = 13 * a
      const y = -27 - 14.5 * v * sqrt(1 - a * a)
      return [profile(-27.5, z) + 1.25 - 8 * v, y, z]
    },
    (x, y, z, u, v) => {
      const tongue = gaussian(z / 7.4) * gaussian((y + 38) / 1.9)
      return rgb(0x30171e).lerp(rgb(0xe78090), tongue)
    },
  )
  const mouth = lips.finish()
  const leather = rgb(plain ? 0x95665a : 0xf0a19f)
  head.sheet(
    22,
    12,
    (u, v) => {
      const f = 2 * u - 1,
        z = f * (2.1 + 6.2 * v + 1.6 * sin(v * PI))
      const y =
        -21.2 + 10.4 * v + 3.1 * f * f * (1 - v) - 2.1 * f * f * v - 0.76 * gaussian(f / 0.4) * v
      return [profile(y, z) + 0.35 + 1.6 * sin(PI * v) + 0.85 * sin(PI * u), y, z]
    },
    (x, y, z, u, v) => {
      const nostril =
        gaussian((abs(z) - 4.9) / 1.63) * gaussian((y + 15 + 0.32 * (abs(z) - 5)) / 1.16)
      return leather
        .clone()
        .multiplyScalar(0.61 + 0.48 * v)
        .lerp(rgb(0x532d30), Math.min(1, 1.45 * nostril))
    },
  )
  const onFace = (y, z, lift = 0.2) => [profile(y, z) + lift, y, z]
  for (const s of [-1, 1]) {
    head.strand(
      [onFace(-26.5, 0), onFace(-27.3, s * 5), onFace(-27.8, s * 10), onFace(-27.4, s * 17)],
      (t) => 0.49 - 0.34 * t,
      0x543d36,
      8,
      4,
    )
    for (let i = 0; i < 7; i++) {
      const z = 12 + rand() * 6 + 1.3 * (i % 3)
      const y = -16 - i * 1.49
      const start = onFace(y, s * z, 0.1)
      head.oval(start, [0.58, 0.5, 0.64], 0x998679, 6)
      head.strand(
        [
          start,
          [start[0] + 2, y + 4.1 - i * 1.3, s * 30],
          [53, y + 11 - i * 3, s * (62 + i)],
          [29 - 3 * i, y + 16 - i * 6, s * (102 - 2 * i)],
        ],
        (t) => 0.38 * (1 - 0.87 * t),
        0xfff9eb,
        10,
        3,
      )
    }
    for (let i = 0; i < 2; i++)
      head.strand(
        [
          onFace(12 + i * 3, s * (28 + i * 5)),
          [40, 31 - i * 3, s * 46],
          [33, 46 - i * 10, s * (52 + i * 9)],
        ],
        (t) => 0.34 * (1 - 0.97 * t),
        0xe6dacc,
        6,
        3,
      )
  }
  head.strand([onFace(-26.5, 0), onFace(-23, 0), onFace(-19, 0)], 0.48, 0x925d56, 5, 4)
  head.finish()
  // Blend the lower face into a meowing pose. Move the cheeks with the
  // jaw and pull the lips apart to reveal the mouth behind them.
  const skin = head.mesh.geometry.attributes.position
  const meow = skin.clone()
  for (let i = 0; i < (skullU + 1) * (skullV + 1); i++) {
    const x = skin.getX(i),
      y = skin.getY(i),
      z = skin.getZ(i)
    const jaw = smooth(x, 10, 35) * smooth(-y, 27, 36) * gaussian(z / 24)
    const inset =
      smooth(x, 20, 36) * smooth(-y, 27, 30) * gaussian((y + 30.4) / 4.5) * gaussian(z / 17)
    meow.setXYZ(i, x - 2.6 * jaw - 9 * inset, y - 9 * jaw, z)
  }
  head.mesh.geometry.morphAttributes.position = [meow]
  head.mesh.updateMorphTargets()

  function pose(time, mouthOpen = 0, panic = 0, reduced = false) {
    if (reduced) mouthOpen = 0
    const t = (reduced ? 0 : time) + index * 2.73
    const worry = reduced ? 0 : panic
    const breath = sin(t * (1.9 + index * 0.11) + 0.45 * sin(0.85 * t))
    const turn = restingTurn + 0.11 * sin(0.7 * t) + 0.054 * sin(1.56 * t + 0.6)
    const bob = sin(1.4 * t)
    chest.mesh.scale.y = 1 + breath * 0.014
    head.mesh.position.set(111, 148 + 1.3 * breath + 1.9 * bob, turn * 13)
    head.mesh.rotation.set(
      coat.tilt + 0.034 * sin(t * 0.96),
      turn,
      0.036 * bob + 0.082 * worry + 0.07 * mouthOpen,
      'YXZ',
    )
    head.mesh.morphTargetInfluences[0] = mouthOpen
    mouth.visible = mouthOpen > 0.015
    mouth.scale.y = mouthOpen
    irisMap.offset.set(
      0.022 * sin(t * 0.83) + 0.013 * sin(t * 1.7),
      0.013 * cos(t * 0.64) - 0.018 * worry,
    )
    const cycle = (t + 1.38) % (4.91 + index * 0.39)
    const blink = 1 - smooth(abs(cycle - 0.22), 0.03, 0.195)
    const sleepy = 0.037 + 0.16 * smooth(sin(0.37 * t + index), 0.23, 0.98)
    iris.morphTargetInfluences[0] = reduced
      ? 0
      : Math.max(blink, sleepy + 0.045 * breath - 0.23 * worry - 0.1 * mouthOpen, 0)
    for (let j = 0; j < 2; j++) {
      const p = (t + 2.2 * j) % (5.9 + index * 0.11)
      const flick = gaussian((p - 0.45) / 0.12) - 0.35 * gaussian((p - 0.72) / 0.1)
      const s = j ? 1 : -1
      ears[j].rotation.x = s * (earAngle + 0.078 * s + flick * 0.2 + worry * 0.31)
      ears[j].rotation.y = -s * (turn * 0.46 + 0.19 * flick)
    }
  }
  pose(0)
  return { root, pose }
}
