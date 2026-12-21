import * as T from 'three'

// Measurements in mm, facing the hatch (+X). Each coat has its own pattern,
// including the length of the blaze between the eyes and the front socks.
const coats = [
  { fur: 0x645f61, bib: 0xfffaf0, blaze: 29, eyes: 0xb4b474, stripes: 0, socks: 144, tilt: 0.01 },
  {
    fur: 0x988e85,
    bib: 0xfff7e8,
    blaze: 20,
    eyes: 0xc1cc78,
    stripes: 0.82,
    socks: 123,
    tilt: 0.115,
  },
  {
    fur: 0x756f6d,
    bib: 0xe0d4bf,
    blaze: 0,
    eyes: 0xb2bc82,
    stripes: 0.94,
    socks: 223,
    tilt: -0.025,
  },
  {
    fur: 0x8e8381,
    bib: 0xfffcf5,
    blaze: 19,
    eyes: 0xc2bc72,
    stripes: 0.76,
    socks: 168,
    tilt: -0.055,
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
  const n = 128
  let seed = 76557
  const noise = Float32Array.from({ length: n * n }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  })
  const data = new Uint8Array(4 * n * n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const j = n * y + x
      let brightness = 150 + 35 * noise[j]
      for (let k = 0; k < 6; k++) brightness += 16 * noise[(j + k * n) % (n * n)]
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
        uv.push(tile * (u + 0.012 * sin(16 * v + 8 * u)), tile * v * 0.5)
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
  const slate = rgb(coat.fur),
    white = rgb(coat.bib),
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
  const chin = batch(head.mesh, 'Jaw', coatMaterial, [30, -22, 0])
  const ears = []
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
    const width = (plain ? 19 : 47) + 0.15 * (129 - y) + 4 * sin(y * 0.16 + z * 0.08)
    const bib = (1 - smooth(abs(z), width - 9, width + 4)) * smooth(x, 76, 105)
    return color(
      0.64 + 0.37 * smooth(y, 10, 104),
      bib,
      0.44 * smooth(cos(y * 0.35 + abs(z) * 0.069), 0.25, 1),
    )
  }
  chest.oval([-49, 78, 0], [155, 76, 80], brindle, 32, 5)
  chest.oval([69, 86, 0], [78, 85, 73], collar, 34, 4)
  // Keep the ruff wispy on its profile. Each tapered tuft is batched with
  // its root instead of drawing layers of transparent hair cards.
  for (let i = 0; i < 400; i++) {
    const t = (rand() - 0.5) * 3.1
    const v = 0.25 + 0.8 * rand()
    const x = 69 + 78 * cos(t) * cos(v),
      y = 86 + 85 * sin(v),
      z = 73 * sin(t) * cos(v)
    const sweep = sin(t) * (4 + rand() * 7)
    const fall = 7 + 12 * rand()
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
    const reach = s * (index % 2 ? -8 : 5)
    body.oval([59, 65, 49 * s], [40, 57, 33], sock, 18, 2)
    body.oval([110 + reach, 24.5, 42 * s], [77, 22, 21], sock, 24, 3)
    body.oval([168 + reach, 19, 38 * s], [29, 17, 22], sock, 18, 1)
    for (let toe = -1; toe <= 1; toe++)
      body.oval([185 + reach - abs(toe) * 4, 13.1, s * 38 + toe * 12], [17, 13, 10], sock, 12)
  }
  const side = index % 2 ? 1 : -1
  body.strand(
    [
      [-157, 40, -32],
      [-196, 30, 0],
      [-189, 21, 75 * side],
      [-129, 20, 114 * side],
      [-49, 18, 116 * side],
      [4, 19, 96 * side],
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

  // The cheekbone is widest below the eyes. The brow and recessed orbital
  // surfaces are shared by fur, eyelids and the curved corneal patches.
  function skull(y, z) {
    const r = sqrt(Math.max(0, 1 - ((y + 3) / 50) ** 2))
    const width = r * (59 + 5 * gaussian((y + 16) / 14))
    const base = sqrt(Math.max(0, r * r - (z / (59 + 5 * gaussian((y + 16) / 14))) ** 2))
    const socket = gaussian((abs(z) - 22) / 12) * gaussian(y / 10)
    return [width, 52 * base - 4 * socket + 3 * gaussian((y - 10) / 8)]
  }
  const skullPoint = (u, v) => {
    const t = (u - 0.5) * tau
    const y = -3 + 50 * sin((v - 0.5) * PI)
    const z = skull(y, 0)[0] * sin(t)
    return [cos(t) >= 0 ? skull(y, z)[1] : 56 * cos(t) * sin(v * PI), y, z]
  }
  function mask(x, y, z) {
    const a = abs(z)
    const cheek = smooth(cos(y * 0.48 + a * 0.19 + sin(0.14 * a)), 0.06, 1) * smooth(a, 21, 45)
    const brow =
      (1 - smooth(abs(a - 7 - y * 0.26 + 3 * sin(y * 0.17)), 1.3, 6.4)) * smooth(y, 4, 22)
    const temple = (1 - smooth(abs(a - 19 - y * 0.35), 1, 6)) * smooth(y, 9, 19)
    const bridge = 1 - smooth(abs(z - (index === 1 ? 2.8 : 0)), 5, 12)
    const stripe = Math.max(brow, temple, cheek, 0.8 * bridge * smooth(y, 11, 29))
    const blaze =
      (1 - smooth(a, 0.39 * (coat.blaze - y) - 1, 0.39 * (coat.blaze - y) + 4)) *
      smooth(y, -25, -12)
    const patch = 1 - smooth(y, -10 - 0.24 * a, -2 - 0.24 * a)
    const white = Math.max(blaze, patch) * smooth(x, 8, 35)
    const eyeShadow = gaussian((a - 22) / 14) * gaussian(y / 12)
    return color(
      0.71 + 0.38 * smooth(y, -39, 3) - 0.62 * eyeShadow,
      plain ? 0.36 * patch * smooth(x, 12, 37) : white,
      stripe,
    )
  }
  head.sheet(76, 40, skullPoint, mask, 5)

  for (let i = 0; i < 370; i++) {
    const s = i % 2 ? 1 : -1
    const [x, y, z] = skullPoint(0.5 + s * (0.085 + 0.18 * rand()), 0.23 + 0.32 * rand())
    const w = 1.3 + rand() * 3.1,
      h = 1.8 + rand() * 4.5
    head.sheet(
      1,
      1,
      (u, q) => [x - 1 + q * 4, y - 0.5 - q * h + (1 - q) * (u - 0.5) * 1.7, z + s * (q * w - 1)],
      mask(x, y, z).multiplyScalar(0.79 + 0.3 * rand()),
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
          f = (1 - v) ** 0.59
        const rim = cos(t)
        const a = 36 + 16 * v + 25 * sin(t) * f
        return [
          2 - 9 * v + (15 * rim - 14 * Math.max(0, rim) ** 4) * f + 6 * sin(t) * f,
          10 + 74 * v + 8 * sin(t) * f,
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
      const a = 30 + rand() * 41,
        b = 21 + (a - 30) * 0.58
      const w = 5 + rand() * 11,
        h = 2 + rand() * 7
      ear.sheet(
        1,
        1,
        (u, q) => [
          8 - (a - 30) * 0.23 + 2 * q,
          a + q * h + (u - 0.5) * (1 - q) * 2.3,
          s * (b + q * w),
        ],
        color(0.6 + rand() * 0.38, 0.2 + rand() * 0.18),
      )
    }
    ears.push(ear.finish())
  }

  const eyeMaterial = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  const eyes = batch(head.mesh, 'Irides', eyeMaterial)
  const glint = rgb(0xfffdf4)
  for (const s of [-1, 1]) {
    eyes.sheet(
      36,
      16,
      (u, v) => {
        const f = 2 * u - 1
        const z = s * (22 + 11.6 * f)
        const y = 2.9 + 1.3 * f + (v - 0.53) * (index === 0 ? 16 : 19) * (1 - f * f) ** 0.64
        return [skull(y, z)[1] + 1.4 + 5.9 * (1 - f * f) * sin(v * PI), y, z]
      },
      (x, y, z, u, v) => {
        const a = z - s * 22
        y -= 2.25
        const radius = Math.hypot(a / 10, y / 10)
        const pupil = 1 - smooth(Math.hypot(a / (plain ? 5 : 4.1), y / 9.5), 0.85, 1.04)
        const ring = smooth(radius, 0.83, 1)
        const strands = 0.86 + 0.14 * cos(37 * Math.atan2(y, a))
        const iris = rgb(coat.eyes)
          .multiplyScalar((1.15 - 0.63 * smooth(y, -6, 5)) * strands)
          .lerp(rgb(0x3b361e), ring)
          .lerp(rgb(0x161512), pupil)
        const lid = Math.min(v, 1 - v, u, 1 - u)
        const spot =
          gaussian((a - 2.2) / 1.6) * gaussian((y - 3.3) / 1.8) +
          0.29 * gaussian((a + 2.1) / 1.2) * gaussian((y - 2.9) / 1.1)
        return iris.lerp(rgb(0x1b1615), 1 - smooth(lid, 0.044, 0.15)).lerp(glint, spot)
      },
    )
  }
  const iris = eyes.finish()
  const vertices = iris.geometry.attributes.position
  const closed = vertices.clone()
  for (let i = 0; i < vertices.count; i++) {
    const z = vertices.getZ(i)
    const y = 0.15 * (abs(z) - 22) - 0.6
    closed.setXYZ(i, skull(y, z)[1] + 1.3, y + 0.09 * vertices.getY(i), z)
  }
  iris.geometry.morphAttributes.position = [closed]
  iris.updateMorphTargets()

  // Split muzzle, mobile lower jaw and a pink nose with rolled nostrils.
  const muzzle = plain ? 0xd3c1a7 : coat.bib
  // Merge the raised bridge into both whisker pads.
  head.oval(
    [52, -10, 0],
    [12, 17, 12],
    (x, y, z) => color(0.98, plain ? 0.16 : 1 - smooth(y, -9, 2)),
    20,
  )
  head.oval([52, -29, 0], [12.5, 11, 14], 0x321a1d)
  head.oval([59.25, -34.5, 0], [4.3, 2.8, 7.9], 0xc36e79)
  chin.oval([48.5, -30.5, 0], [17, 13.8, 20], muzzle, 20)
  for (const s of [-1, 1]) {
    head.oval(
      [49, -19, s * 11],
      [19, 12.2, 19],
      (x, y) => rgb(muzzle).multiplyScalar(0.78 + 0.24 * smooth(y, -31, -20)),
      24,
    )
    head.strand(
      [
        [66, -23.2, 0],
        [65.8, -25, s * 4.5],
        [64.8, -26.3, s * 9],
        [62, -27.2, s * 14],
      ],
      (t) => 0.95 - 0.46 * t,
      0x543d36,
      7,
    )
    head.oval([66, -12, s * 3.9], [3.4, 3.6, 5], plain ? 0x985d4e : 0xef9f9f)
    head.oval([69, -12.6, s * 5], [1.1, 1.2, 2.1], 0x67383c, 10)
    for (let i = 0; i < 5; i++) {
      const z = 15 + i * 1.6
      const y = -17 - i * 2.25
      head.oval([67.6 - 0.55 * i, y, s * z], [0.75, 0.67, 0.65], 0x8f807a, 6)
      head.strand(
        [
          [63, y, s * z],
          [67, y + 0.55, s * 32],
          [59, y + 4 - i * 2.5, s * (62 + i * 1.8)],
          [42 - i * 4, y + 10 - i * 6, s * (102 - i * 3)],
        ],
        (t) => 0.47 * (1 - 0.84 * t),
        0xfff9eb,
        9,
        3,
      )
    }
    head.strand(
      [
        [39, 10, s * 34],
        [41, 24, s * 46],
        [35, 35, s * 56],
      ],
      (t) => 0.42 * (1 - 0.96 * t),
      0xe6dacc,
      6,
      3,
    )
  }
  head.strand(
    [
      [65.4, -23.2, 0],
      [65.1, -19, 0],
      [65, -14, 0],
    ],
    0.61,
    0x784748,
    5,
  )
  head.oval([66, -13.5, 0], [4, 5.1, 6.2], plain ? 0xab7161 : 0xf0a2a0)
  head.finish()
  chin.finish()

  function pose(time, mouthOpen = 0, panic = 0, reduced = false) {
    if (reduced) mouthOpen = 0
    const t = (reduced ? 0 : time) + index * 2.73
    const worry = reduced ? 0 : panic
    const breath = sin(t * (1.9 + index * 0.11) + 0.45 * sin(0.85 * t))
    const turn = 0.12 * sin(0.7 * t) + 0.054 * sin(1.56 * t + 0.6)
    const bob = sin(1.4 * t)
    chest.mesh.scale.y = 1 + breath * 0.014
    head.mesh.position.set(110, 154 + 1.3 * breath + 1.9 * bob, turn * 13)
    head.mesh.rotation.set(
      coat.tilt + 0.034 * sin(t * 0.96),
      turn,
      0.036 * bob + 0.082 * worry + 0.07 * mouthOpen,
      'YXZ',
    )
    chin.mesh.rotation.z = -0.61 * mouthOpen
    const cycle = (t + 1.38) % (4.91 + index * 0.39)
    const blink = 1 - smooth(abs(cycle - 0.22), 0.03, 0.195)
    const sleepy = 0.05 + 0.25 * smooth(sin(0.37 * t + index), 0.23, 0.98)
    iris.morphTargetInfluences[0] = reduced
      ? 0
      : Math.max(blink, sleepy + 0.045 * breath - 0.23 * worry - 0.1 * mouthOpen, 0)
    for (let j = 0; j < 2; j++) {
      const p = (t + 2.2 * j) % (5.9 + index * 0.11)
      const flick = gaussian((p - 0.45) / 0.12) - 0.35 * gaussian((p - 0.72) / 0.1)
      const s = j ? 1 : -1
      ears[j].rotation.x = s * ((index === 3 ? 0.34 : 0.075) + flick * 0.24 + worry * 0.38)
      ears[j].rotation.y = -s * (turn * 0.46 + 0.19 * flick)
    }
  }
  pose(0)
  return { root, pose }
}
