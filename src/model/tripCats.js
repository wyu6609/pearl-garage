import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Measurements in mm, facing the hatch (+X). Each coat has its own pattern,
// including the length of the blaze between the eyes and the front socks.
const coats = [
  { fur: 0x57545a, bib: 0xfffaf0, blaze: 34, eyes: 0xbebd8f, stripes: 0, socks: 144, tilt: -0.034 },
  {
    fur: 0x958980,
    bib: 0xfff7e8,
    blaze: 20,
    eyes: 0xb6c38a,
    stripes: 0.82,
    socks: 123,
    tilt: -0.207,
  },
  {
    fur: 0x746e68,
    bib: 0xe0d4bf,
    blaze: 0,
    eyes: 0xbbc495,
    stripes: 0.94,
    socks: 223,
    tilt: -0.065,
  },
  {
    fur: 0x908883,
    bib: 0xfffcf5,
    blaze: 24,
    eyes: 0xcbbc91,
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
  const n = 128
  const data = new Uint8Array(n * n * 4)
  const tint = rgb(eye)
  const dark = rgb(0x151413),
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
      const opening = Math.hypot(x / pupil, y / 8.85)
      tone
        .copy(tint)
        .multiplyScalar(
          fibers * (1.23 - 0.52 * smooth(y, -4, 8)) * (0.73 + 0.27 * smooth(opening, 0.82, 1.44)),
        )
        .lerp(dark, smooth(r, 7.82, 10.72))
        .lerp(dark, 1 - smooth(opening, 0.937, 1))
      // The same high window is reflected in both corneas. A soft upper
      // reflection sits behind the two much smaller, sharper catchlights.
      const shine =
        0.93 * gaussian((x - 3.05) / 0.88) * gaussian((y - 3.7) / 1.04) +
        0.48 * gaussian((x - 0.86) / 0.58) * gaussian((y - 3.41) / 0.88) +
        0.064 * gaussian((x - 2.2) / 6) * gaussian((y - 4.22) / 2.7) +
        0.12 * gaussian((x + 4.8) / 0.99) * gaussian((y + 3.3) / 0.84)
      tone.lerp(glint, Math.min(1, shine))
      const k = 4 * (j * n + i)
      tone.convertLinearToSRGB()
      data[k] = Math.min(255, 255 * tone.r)
      data[k + 1] = Math.min(255, 255 * tone.g)
      data[k + 2] = Math.min(255, 255 * tone.b)
      data[k + 3] = 255
    }
  const map = new T.DataTexture(data, n, n)
  map.colorSpace = T.SRGBColorSpace
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

// Bake all of the coat, pads and small details into one mesh per joint.
function batch(parent, name, material, pivot = [0, 0, 0], joints) {
  const pos = [],
    tint = [],
    uv = [],
    idx = []
  const geometry = new T.BufferGeometry()
  const mesh = joints ? new T.Bone() : new T.Mesh(geometry, material)
  if (joints) joints.push({ mesh, geometry })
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
        if (!joints) {
          if (typeof tile === 'function') uv.push(...tile(x, y, z))
          else uv.push(tile * (u + 0.012 * sin(16 * v + 8 * u)), tile * v * 0.5)
        }
        if (j < m && i < n) idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2)
      }
  }
  function oval([x, y, z], [a, b, c], paint, n = 16, tile = 1) {
    if (joints) n = n > 24 ? 12 : 8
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
    geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
    if (!joints) geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.setIndex(idx)
    geometry.computeVertexNormals()
    pos.length = tint.length = uv.length = idx.length = 0
    return mesh
  }
  return { sheet, oval, strand, finish, mesh, geometry }
}

// Behind tinted glass each cat fits into one draw. The vertices are already
// local to their joint, so identity inverse binds retain the original pivots.
function distantSkin(root, joints, material, head, iris) {
  const bones = joints.map(({ mesh }) => mesh)
  const parts = joints.map(({ mesh, geometry }, i) => {
    const position = geometry.attributes.position
    const indices = new Uint8Array(4 * position.count)
    const weights = new Uint8Array(4 * position.count)
    for (let j = 0; j < indices.length; j += 4) {
      indices[j] = i
      weights[j] = 255
    }
    geometry.setAttribute('skinIndex', new T.BufferAttribute(indices, 4))
    geometry.setAttribute('skinWeight', new T.BufferAttribute(weights, 4, true))
    // Jaw and blink are independent even when both happen during a meow.
    const target = geometry.morphAttributes.position?.[0]
    geometry.morphAttributes.position = [
      mesh === head ? target : position,
      mesh === iris ? target : position,
    ]
    return geometry
  })
  const skin = new T.SkinnedMesh(mergeGeometries(parts), material)
  skin.bind(new T.Skeleton(bones, bones.map(() => new T.Matrix4())), new T.Matrix4())
  // Conservative all-pose envelope in millimetres, including ears and paws.
  skin.boundingSphere = new T.Sphere(new T.Vector3(0, 125, 0), 300)
  root.add(skin)
  for (const part of parts) part.dispose()
  joints.length = 0
  return skin
}

function makeCoat(distant) {
  if (distant) {
    const material = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
    material.color.setScalar(0.78) // Average of the close-up fur tile.
    return material
  }
  return new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.96,
    map: furMap(),
  })
}

// Share the coat texture within one car. Each iris keeps its own animated UVs.
export function makeTripCats(distant = false) {
  const material = makeCoat(distant)
  return coats.map((_, i) => buildTripCat(i, distant, material))
}

export function makeTripCat(index) {
  return buildTripCat(index, false, makeCoat(false))
}

function buildTripCat(index, distant, coatMaterial) {
  const coat = coats[index]
  const slate = rgb(coat.fur).multiplyScalar(1.1),
    white = rgb(coat.bib).multiplyScalar(1.11),
    umber = rgb(0x403837)
  const plain = index === 2
  const root = new T.Group()
  root.name = 'Travel cat ' + (index + 1)
  const scale = [1, 0.964, 0.942, 0.992][index] * 0.001
  root.scale.setScalar(scale)
  const joints = distant ? [] : null
  const part = (parent, name, pivot, material = coatMaterial) =>
    batch(parent, name, material, pivot, joints)
  let state = index + 31
  const rand = () => (state = Math.imul(state, 16807) >>> 0) / 4294967296
  const body = part(root, 'Tucked hind legs and socks')
  const chest = part(root, 'Breathing chest')
  const head = part(root, 'Head and whiskers')
  const ears = []
  const restingTurn = [-0.068, -0.035, 0.064, -0.034][index]
  const earAngle = [0.072, 0.045, 0.155, 0.356][index]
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
      0.54 + 0.36 * smooth(y, 10, 100) - 0.38 * smooth(y, 83, 116) * gaussian(z / 53),
      bib,
      0.44 * smooth(cos(y * 0.35 + abs(z) * 0.069), 0.25, 1),
    )
  }
  chest.oval([-49, 78, 0], [155, 75, [80, 72, 70, 75][index]], brindle, 32, 5)
  chest.oval([69, 86, 0], [76, 84, 67], collar, 54, 4)
  // Keep the ruff wispy on its profile. Each tapered tuft is batched with
  // its root instead of drawing layers of transparent hair cards.
  for (let i = 0; !distant && i < 400; i++) {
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
    for (let toe = -1; !distant && toe <= 1; toe++)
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
    distant ? 12 : 44,
    distant ? 5 : 12,
  )
  body.finish()
  chest.finish()

  // Fit the forehead, cheek, nasal bridge and both whisker pads to one
  // continuous surface. Eyes, lids, nose leather and whiskers all use
  // that same surface for their attachment points.
  const broad = [58, 54, 51, 56][index]
  const eyeGap = [21.2, 20.6, 20.1, 21.1][index]
  const height = [14.2, 16.9, 18.2, 19.1][index]
  const width = [10.5, 10.9, 10.3, 11.2][index]
  const cheek = [2.9, 1, 0, 2.1][index]
  const dome = (y) => sqrt(Math.max(0, 1 - ((y + 4) / 45) ** 2))
  // Broad temples taper down to the jaw. Slide the centre of successive
  // sections forward below the mouth so the chin sits under the nose.
  const skullWidth = (y) =>
    dome(y) ** 0.88 * (broad + cheek * gaussian((y + 12) / 12) - 19 * smooth(-y, 16, 46))
  const centerX = (y) => 30 * smooth(-y, 25, 49) - 8 * smooth(y, 21, 41)
  function profile(y, z) {
    const a = abs(z)
    const cross = Math.max(0, 1 - (z / Math.max(0.001, skullWidth(y))) ** 2)
    const depth = dome(y) * cross ** 0.43
    const brow = 3.1 * gaussian((y - 14 - 0.17 * (a - eyeGap)) / 8) * gaussian((a - eyeGap) / 19)
    const orbit = 3.3 * gaussian((a - eyeGap) / 10.9) * gaussian((y - 2) / 8)
    // A short stop between the eyes runs into a sloping nasal bridge.
    const bridge =
      (6.4 * gaussian((y + 5) / 15) + 22 * gaussian((y + 20) / 10.2)) * gaussian(z / 11.7)
    const pads = 23.7 * gaussian((a - 10.6) / 15.7) * gaussian((y + 26.3) / 10.5)
    const muzzle =
      Math.hypot(0.89 * bridge, 0.88 * pads) + 2.8 * gaussian(a / 21) * gaussian((y + 24) / 11)
    const chin = 12 * gaussian(z / 17.8) * gaussian((y + 39) / 6.9)
    return centerX(y) + 51 * depth + (brow - orbit + muzzle + chin) * smooth(depth, 0, 0.4)
  }
  function skullPoint(u, v) {
    const t = (u - 0.5) * tau
    const angle = t * (0.5 + 0.5 * (t / PI) ** 2)
    const y = -4 + 45 * sin((v - 0.5) * PI)
    const z = skullWidth(y) * sin(angle)
    return [cos(angle) >= 0 ? profile(y, z) : centerX(y) + 57 * cos(angle) * sin(v * PI), y, z]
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
    const eyelid = gaussian((a - eyeGap) / 14) * gaussian((y - 1) / 10.9)
    const cheekLight = gaussian((y + 10 - 0.14 * (a - 30)) / 4) * gaussian((a - 31) / 13)
    const browLight = gaussian((y - 11 - 0.2 * (a - 20)) / 4.9) * gaussian((a - 21) / 13)
    const bridge = abs(z + [1, -1.1, 0, 0.25][index] + noise)
    const blazeHalf =
      [10.4, 9, 0, 7.2][index] * Math.pow(Math.max(0, (coat.blaze - y) / (coat.blaze + 1)), 0.77)
    const patchEdge =
      [-8, -10, -21, -10][index] - [0.17, 0.23, 0.33, 0.25][index] * a + noise + 2.5 * sin(0.17 * a)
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
      0.55 * eyelid +
      0.38 * browLight -
      0.26 * gaussian((y + 32) / 2.7) * gaussian(a / 25) +
      0.044 * noise
    const shade = 1 - 0.23 * smooth(y, 17, 37) * smooth(a, 14, 30) - 0.18 * smooth(-y, 30, 48)
    const tint = color(luminance * shade, whitePatch * front, stripe)
    const crease = gaussian((y + 31.5 - 0.0027 * a * a) / 1.85) * gaussian(a / 21)
    tint.multiplyScalar(1 - 0.56 * crease - 0.16 * gaussian(a / 2.7) * gaussian((y + 25) / 5.6))
    const tear =
      gaussian((a - eyeGap + width + 1 + (y + 1) * 0.32) / 2.8) * gaussian((y + 3.2) / 5.1)
    tint.lerp(umber, 0.72 * tear)
    if (index > 0)
      tint.lerp(rgb(plain ? 0xbaaa96 : 0xf1d6b5), front * (0.52 * cheekLight + 0.22 * browLight))
    return tint
  }
  const skullU = distant ? 24 : 112,
    skullV = distant ? 14 : 68
  head.sheet(skullU, skullV, skullPoint, mask, (x, y, z) => [
    (z * (1 + 0.29 * sin(0.047 * y)) + 0.16 * x) / 42,
    (y + 0.012 * z * z - 0.12 * x) / 42,
  ])
  for (let i = 0; !distant && i < 870; i++) {
    const s = i % 2 ? 1 : -1
    const [x, y, z] = skullPoint(0.5 + s * (0.105 + 0.235 * rand()), 0.195 + 0.48 * rand())
    if (abs(z) < eyeGap + width + 3) continue
    const w = 1.1 + rand() * 3.8,
      h = 1.5 + rand() * 4.5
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

  // Soften the border of the jaw where the fur overlaps the chest.
  for (let i = 0; !distant && i < 640; i++) {
    const s = i % 2 ? 1 : -1
    const [x, y, z] = skullPoint(0.5 + s * (0.07 + 0.26 * rand()), 0.045 + 0.26 * rand())
    if (abs(z) < 18 || x < 1) continue
    const fall = (0.7 + rand() * 3.9) * smooth(abs(z), 16, 36),
      sweep = rand() * 2.6
    head.sheet(
      1,
      1,
      (u, v) => [x - 0.42 + v * 0.64, y - v * fall, z + s * v * sweep + (u - 0.5) * (1 - v) * 0.82],
      mask(x, y, z).multiplyScalar(0.38 + 0.32 * rand()),
    )
  }

  // Sweep a cupped pinna. The two folds stand proud of the shaded concha
  // and roll into the back of the ear. The broad roots nest in the temples.
  for (const s of [-1, 1]) {
    const ear = part(head.mesh, 'Pinna', [1, 25, s * 36])
    const h = [61, 68, 61, 59][index] + s * [1.5, -1, 2, 1][index]
    function pinna(u, v) {
      const t = tau * (u - 0.5)
      const w = sin(t)
      const rim = cos(t)
      const r = (1 - v) ** 0.68 * (0.76 + 0.28 * smooth(v, 0, 0.28))
      const a = 31 + 18 * v + 27 * w * r
      const cup = 18 * rim - 26 * Math.max(0, rim) ** 4
      return [9 - 15 * v + (cup - 8 * w) * r, 12 + h * v + 3.4 * w * r, s * a]
    }
    function pinnaColor(x, y, z, u, v) {
      const rim = abs(u - 0.5)
      const inside =
        (1 - smooth(rim, 0.119, 0.185)) * smooth(v, 0.065, 0.34) * (1 - smooth(v, 0.8, 0.985))
      const pink = rgb(index === 0 ? 0xb38079 : 0xd6998e).multiplyScalar(
        0.15 + 0.56 * v + 0.15 * sin(24 * u + 3 * v),
      )
      return color(0.73 + 0.21 * v, 0.07 * gaussian((rim - 0.17) / 0.026)).lerp(pink, inside)
    }
    ear.sheet(distant ? 10 : 36, distant ? 6 : 22, pinna, pinnaColor, 1.7)
    for (let i = 0; !distant && i < 135; i++) {
      const side = i % 3 ? -1 : 1
      const v = 0.25 + rand() * 0.63
      const [x, y, z] = pinna(0.5 + side * (0.112 + 0.081 * rand()), v)
      const reach = (0.85 - v * 0.72) * (3 + rand() * 14)
      const fall = rand() * 9 - 5
      ear.sheet(
        1,
        1,
        (u, q) => [
          x + 0.4 + q * 1.7,
          y + fall * q + (u - 0.5) * (1 - q) * 1.1,
          z - s * side * reach * q,
        ],
        color(0.71 + rand() * 0.34, rand() ** 2 * 0.58),
      )
    }
    ears.push(ear.finish())
  }

  // The iris texture is computed once. Use the same image for both eyes,
  // projected in head space so that their catchlights point the same way.
  const irisMap = distant ? null : irisTexture(coat.eyes, [4.12, 4.83, 5.84, 4.27][index])
  const eyeMaterial = distant ? coatMaterial : new T.MeshBasicMaterial({
    map: irisMap,
    vertexColors: true,
    side: T.DoubleSide,
  })
  const eyes = part(head.mesh, 'Irides', undefined, eyeMaterial)
  const cant = [1.12, 1.46, 1.21, 1.23][index]
  for (const s of [-1, 1]) {
    eyes.sheet(
      distant ? 8 : 36,
      distant ? 4 : 18,
      (u, v) => {
        const f = 2 * u - 1
        const z = s * (eyeGap + width * f)
        const round = (1 - f * f) ** (0.615 - 0.12 * f)
        const y = 1.65 + cant * f + height * round * (v - 0.5 + 0.022 * f)
        return [profile(y, z) + 0.7 + 3.25 * round * 4 * v * (1 - v), y, z]
      },
      (x, y, z, u, v) => {
        const edge = Math.min(v, 0.78 * (1 - v), 1.4 * u, 1.1 * (1 - u))
        const shade = 1 - 0.37 * smooth(v, 0.59, 0.96)
        if (distant) {
          const pupil = smooth(abs(u - 0.5), 0.12, 0.28) * smooth(edge, 0, 0.09)
          return rgb(0x151413).lerp(rgb(coat.eyes), pupil).multiplyScalar(shade)
        }
        return rgb(0x352c28)
          .lerp(rgb(0xffffff), smooth(edge, 0.02, 0.096))
          .multiplyScalar(shade)
      },
      (x, y, z) => [0.5 + (z - s * (eyeGap - 0.36)) / 30, 0.5 + (y - 1.6) / 30],
    )
  }
  const iris = eyes.finish()
  const vertices = eyes.geometry.attributes.position
  const closed = vertices.clone()
  for (let i = 0; i < vertices.count; i++) {
    const z = vertices.getZ(i)
    const f = (abs(z) - eyeGap) / width
    const y = 1.5 + cant * f - 3.6 * (1 - f * f) + 0.058 * vertices.getY(i)
    closed.setXYZ(i, profile(y, z) + 0.7, y, z)
  }
  eyes.geometry.morphAttributes.position = [closed]
  if (!distant) iris.updateMorphTargets()

  // The dark interior tapers to the two lip corners. Pull the lower jaw
  // down to reveal the tongue while the paired whisker pads stay in place.
  const lipY = (z) => -30.7 - 1.55 * sin(abs(z) * 0.18) - 0.045 * abs(z)
  const lips = part(head.mesh, 'Mouth', [60, -31, 0])
  lips.sheet(
    distant ? 6 : 28,
    distant ? 3 : 14,
    (u, v) => {
      const a = 2 * u - 1,
        z = 12 * a
      const y = lipY(z) - 13.6 * v * sqrt(1 - a * a)
      return [profile(lipY(z), z) + 0.66 - 8.5 * v, y, z]
    },
    (x, y, z, u, v) => {
      const tongue = gaussian(z / 7.4) * gaussian((v - 0.78) / 0.148)
      return rgb(0x26151b).lerp(rgb(0xe08487), tongue)
    },
  )
  const mouth = lips.finish()
  const leather = rgb(plain ? 0x986459 : 0xed999a)
  head.sheet(
    distant ? 6 : 28,
    distant ? 3 : 14,
    (u, v) => {
      const f = 2 * u - 1
      const z = f * (1.2 + 7.6 * v + 2.5 * sin(v * PI))
      const y =
        -24 + 10 * v + 3.8 * f * f * (1 - v) - 1.72 * f * f * v - 0.66 * gaussian(f / 0.32) * v
      const tip = 0.58 + 3.6 * sin(PI * v) ** 0.59 * (1 - 0.54 * f * f) + 1.2 * sin(PI * u)
      return [profile(y, z) + tip, y, z]
    },
    (x, y, z, u, v) => {
      const nostril =
        gaussian((abs(z) - 5.94) / 1.65) * gaussian((y + 18 + 0.4 * (abs(z) - 5.7)) / 1.03)
      return leather
        .clone()
        .multiplyScalar(0.42 + 0.55 * v - 0.16 * gaussian(z / 1.1))
        .lerp(rgb(0x422725), Math.min(1, 1.7 * nostril))
    },
  )
  const onFace = (y, z, lift = 0.38) => [profile(y, z) + lift, y, z]
  const line = plain ? 0x372b27 : 0x673e3a
  for (const s of distant ? [] : [-1, 1]) {
    head.strand(
      [0, 4, 9, 13, 17.5].map((a) => onFace(lipY(a), s * a)),
      (t) => 0.64 - 0.5 * t,
      line,
      12,
      5,
    )
    // Three staggered rows of follicles, long hairs at the back of
    // the pad and finer, shorter hairs toward the nose.
    for (let i = 0; i < 12; i++) {
      const row = i % 3
      const col = Math.floor(i / 3)
      const z = 9.4 + col * 3.9 + 1.35 * row
      const y = -23.4 - row * 2.64 + 1.6 * col + rand()
      const start = onFace(y, s * z)
      head.oval(start, [0.56, 0.37, 0.73], plain ? 0x736153 : 0xb9a391, 6)
      const dy = 7.6 - 7 * row + rand() * 6
      const end = 69 + 10.5 * col + rand() * 10
      head.strand(
        [
          start,
          [start[0] + 2.5, y + dy * 0.43, s * (z + 15)],
          [51 - 2 * row, y + dy * 1.24, s * (end * 0.77)],
          [30 - 3 * col, y + dy * 1.33 - 7 * rand(), s * end],
        ],
        (t) => 0.28 * (1 - 0.9 * t),
        i % 5 ? 0xfff9eb : 0x8f8274,
        9,
        3,
      )
    }
    for (let i = 0; i < 3; i++) {
      const y = 13 + i * 2,
        z = s * (24 + i * 3)
      head.strand(
        [onFace(y, z), [45, 23 + i * 2, s * (33 + 5 * i)], [31, 40 - i * 2, s * (45 + i * 7)]],
        (t) => 0.21 * (1 - 0.95 * t),
        0xd2c8bb,
        6,
        3,
      )
    }
  }
  if (!distant)
    head.strand([onFace(lipY(0), 0), onFace(-27, 0), onFace(-23.6, 0)], 0.42, 0x955e59, 6, 4)
  const skull = head.finish()
  // Blend the lower face into a meowing pose. Move the cheeks with the
  // jaw and pull the lips apart to reveal the mouth behind them.
  const skin = head.geometry.attributes.position
  const meow = skin.clone()
  for (let i = 0; i < (skullU + 1) * (skullV + 1); i++) {
    const x = skin.getX(i),
      y = skin.getY(i),
      z = skin.getZ(i)
    const jaw = smooth(x, 10, 35) * smooth(-y, 31, 38) * gaussian(z / 24)
    const inset =
      smooth(x, 20, 36) * smooth(-y, 31, 34) * gaussian((y + 34.7) / 4.5) * gaussian(z / 17)
    meow.setXYZ(i, x - 2.6 * jaw - 9 * inset, y - 9 * jaw, z)
  }
  head.geometry.morphAttributes.position = [meow]
  const compact = distant ? distantSkin(root, joints, coatMaterial, skull, iris) : null
  if (!distant) skull.updateMorphTargets()
  const jaw = compact ?? skull
  const lids = compact ?? iris
  const lungs = chest.mesh

  function pose(time, mouthOpen = 0, panic = 0, reduced = false) {
    if (reduced) mouthOpen = 0
    const t = (reduced ? 0 : time) + index * 2.73
    const worry = reduced ? 0 : panic
    const breath = sin(t * (1.9 + index * 0.11) + 0.45 * sin(0.85 * t))
    const turn = restingTurn + 0.11 * sin(0.7 * t) + 0.054 * sin(1.56 * t + 0.6)
    const bob = sin(1.4 * t)
    lungs.scale.y = 1 + breath * 0.014
    skull.position.set(111, 148 + 1.3 * breath + 1.9 * bob, turn * 13)
    skull.rotation.set(
      coat.tilt + 0.034 * sin(t * 0.96),
      turn,
      0.036 * bob + 0.082 * worry + 0.07 * mouthOpen,
      'YXZ',
    )
    jaw.morphTargetInfluences[0] = mouthOpen
    mouth.visible = mouthOpen > 0.015
    if (compact && !mouth.visible) mouth.scale.setScalar(0)
    else mouth.scale.set(1, mouthOpen, 1)
    const cycle = (t + 1.38) % (4.91 + index * 0.39)
    const blink = 1 - smooth(abs(cycle - 0.22), 0.03, 0.195)
    const sleepy = 0.012 + 0.101 * smooth(sin(0.37 * t + index), 0.23, 0.98)
    const shut = reduced
      ? 0
      : Math.max(blink, sleepy + 0.045 * breath - 0.23 * worry - 0.1 * mouthOpen, 0)
    lids.morphTargetInfluences[compact ? 1 : 0] = shut
    if (irisMap) {
      // Let the lids occlude the iris instead of squashing the pupil.
      irisMap.offset.set(
        0.022 * sin(t * 0.83) + 0.013 * sin(t * 1.7),
        0.013 * cos(t * 0.64) - 0.018 * worry + 0.38 * shut,
      )
      irisMap.repeat.y = 1 - 0.95 * shut
      eyeMaterial.color.setScalar(1 - 0.97 * shut ** 4)
    }
    for (let j = 0; j < 2; j++) {
      const p = (t + 2.2 * j) % (5.9 + index * 0.11)
      const flick = gaussian((p - 0.45) / 0.12) - 0.35 * gaussian((p - 0.72) / 0.1)
      const s = j ? 1 : -1
      ears[j].rotation.x = s * (earAngle + 0.04 * s + flick * 0.2 + worry * 0.31)
      ears[j].rotation.y = -s * (turn * 0.46 + 0.19 * flick)
    }
  }
  pose(0)
  return { root, pose }
}
