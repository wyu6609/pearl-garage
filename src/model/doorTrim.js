import * as T from 'three'
import { mix, samples } from './parts.js'

// A repeated perforated tile stays sharp during close inspections and is
// mipmapped down to a fabric-like grey when viewed across the cabin.
function speakerMaterial(base) {
  const size = 64
  const pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = i % size,
      y = Math.floor(i / size)
    const a = ((x + 8 * Math.floor(y / 8)) % 16) - 8
    const b = (y % 8) - 4
    const hole = Math.abs(a) + 1.4 * Math.abs(b)
    const value = hole < 4.9 ? 12 : hole < 6.1 && b > 0 ? 78 : 47
    pixels.set([value, value + 2, value + 5, 255], 4 * i)
  }
  const map = new T.DataTexture(pixels, size, size)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const mat = base.clone()
  mat.color.setHex(0xffffff)
  mat.map = map
  mat.roughness = 0.91
  return mat
}

function finishes(m) {
  const finish = (color, roughness, metalness = 0.04) => {
    const mat = m.dark.clone()
    mat.color.setHex(color)
    mat.roughness = roughness
    mat.metalness = metalness
    return mat
  }
  return {
    cushion: finish(0x393b41, 0.89),
    satin: finish(0x999a9d, 0.32, 0.42),
    thread: finish(0x3b71ac, 0.86),
    speaker: speakerMaterial(m.dark),
  }
}

// Front and rear cards share the XA50's angular pull. The rear armrest and
// bin taper in before the cutout around the rear wheel. All heights in metres.
export function addDoorTrim(k, sign, rear) {
  const { m, belt, strip, line, box, oval, patch } = k
  const { cushion, satin, thread, speaker } = (k.doorFinishes ??= finishes(m))
  const x = (f) => (rear ? mix(0.267, 1.067, f) : mix(-0.765, 0.122, f))
  const p = (f, h, z) => [x(f), h, sign * z]
  const edge = (pts) => pts.map((q) => p(...q))
  const block = (mat, f, h, z, w, t, d, r = 0) => box(mat, p(f, h, z), [w, t, d], r)
  const inset = rear ? 0.038 : 0
  // Successive outlines form the crown, bevel and return of a padded panel.
  function loft(stations, materials, close = false) {
    const loops = stations.map(edge)
    for (let j = 1; j < loops.length; j++) {
      strip(materials[j - 1], loops[j - 1], loops[j])
    }
    if (close) {
      for (const n of [0, -1])
        patch(
          m.dark,
          loops.map((row) => row.at(n)),
        )
    }
  }
  const cap = (f) => belt(x(f))
  const ends = rear ? 0.987 : 0.978
  const roll = (dy, z) => samples(20, (u) => [u * ends, cap(u * ends) + dy, z])
  loft(
    [
      roll(-0.002, 0.755),
      roll(-0.009, 0.737),
      roll(-0.02, 0.731),
      roll(-0.078, 0.735),
      roll(-0.087, 0.754),
    ],
    [m.seam, m.seam, m.dark, m.black],
    true,
  )

  // Raised insert slopes down behind the pull, then rolls into the armrest.
  const pad = [
    [0.014, 1.058 + inset, 0.937 + inset],
    [0.133, 1.058 + inset, 0.94 + inset],
    [0.268, 1.053 + inset, 0.93 + inset],
    [0.433, 1.046 + inset, 0.906 + inset],
    [0.464, 1.046 + inset, 0.894 + inset],
    [0.607, 1.052 + inset, 0.829],
    [0.649, 1.055 + inset, 0.824],
    [rear ? 0.743 : 0.886, 1.067 + inset, 0.824],
    [rear ? 0.789 : 0.941, 1.067 + inset, 0.855],
    [rear ? 0.929 : 0.971, 1.067 + inset, 0.957],
  ]
  const row = (t, z) => pad.map(([f, a, b]) => [f, mix(a, b, t), z])
  loft(
    [row(0, 0.755), row(0.047, 0.739), row(0.111, 0.735), row(0.93, 0.736), row(1, 0.754)],
    [m.black, cushion, cushion, m.dark],
    true,
  )
  line(m.black, edge(row(0.081, 0.736)), 0.0015)

  // Recessed lock, red safety marker and curved chrome release lever.
  const height = 0.974 + inset
  const release = (outline, h, z) => outline.map(([f, y]) => [0.744 - f, height + y * h, z])
  const surround = [
    [0.24, -0.026],
    [0.254, 0.024],
    [0.266, 0.036],
    [0.456, 0.036],
    [0.477, 0.017],
    [0.49, -0.036],
    [0.48, -0.044],
    [0.252, -0.044],
    [0.24, -0.026],
  ]
  const recess = release(surround, 1, 0.731)
  loft([release(surround, 1.21, 0.745), release(surround, 1.14, 0.719), recess], [m.dark, m.seam])
  patch(m.black, edge(recess.slice(0, -1)))
  block(m.dark, 0.462, height + 0.004, 0.717, 0.039, 0.033, 0.028, 0.006)
  block(m.red, 0.446, height + 0.005, 0.702, 0.007, 0.02, 0.002)
  const lever = [
    [0.312, 0.719],
    [0.334, 0.701],
    [0.348, 0.698],
    [0.444, 0.698],
    [0.455, 0.701],
    [0.461, 0.71],
  ]
  const grip = (dy, d) => lever.map(([f, z]) => [0.744 - f, height + dy, z + d])
  loft(
    [grip(0.018, 0.012), grip(0.018, 0.004), grip(0.014, 0), grip(-0.001, 0), grip(-0.005, 0.012)],
    [m.metal, m.chrome, m.metal, m.gunmetal],
    true,
  )

  // The silver pull projects into the cabin, bridging a finger gap on the
  // leading side of the release. The lower return hugs the switch shelf.
  const arch = [
    [0.665, 0.93, 0.651, 0.923, 0.745],
    [0.645, 0.951, 0.617, 0.929, 0.73],
    [0.555, 1.025, 0.54, 0.986, 0.706],
    [0.531, 1.036, 0.519, 0.998, 0.699],
    [0.504, 1.039, 0.498, 1.002, 0.694],
    [0.247, 1.039, 0.274, 1.002, 0.674],
    [0.213, 1.035, 0.251, 0.996, 0.669],
    [0.194, 1.022, 0.237, 0.987, 0.664],
    [0.189, 1.004, 0.233, 0.967, 0.66],
    [0.222, 0.847, 0.259, 0.86, 0.655],
    [0.232, 0.831, 0.268, 0.847, 0.652],
    [0.253, 0.819, 0.286, 0.839, 0.651],
    [0.281, 0.815, 0.306, 0.836, 0.65],
    [0.494, 0.813, 0.495, 0.829, 0.646],
    [0.534, 0.815, 0.535, 0.828, 0.647],
    [0.552, 0.816, 0.55, 0.828, 0.656],
  ]
  const curve = (u, d) =>
    arch.map(([a, b, c, e, z], i) => [
      mix(a, c, u) - (rear && i < 13 ? 0.062 : 0),
      mix(b, e, u) + (i < 9 ? inset : 0),
      z + d,
    ])
  loft(
    [
      curve(0, 0.034),
      curve(0, 0.007),
      curve(0.16, 0),
      curve(0.79, -0.002),
      curve(1, 0.003),
      curve(1, 0.033),
      curve(0, 0.034),
    ],
    [m.dark, satin, satin, m.metal, m.black, m.dark],
    true,
  )
  // An angled top, scooped underside and seam around the elbow pad.
  const end = rear ? 0.701 : 0.941
  const shelf = [
    [rear ? 0.038 : 0.142, 0.741],
    [rear ? 0.054 : 0.168, 0.701],
    [rear ? 0.093 : 0.202, 0.672],
    [0.26, 0.664],
    [0.48, 0.652],
    [0.545, 0.666],
    [end - 0.048, 0.668],
    [end, 0.683],
    [end + 0.027, 0.745],
  ]
  const rest = (y, d) => shelf.map(([f, z]) => [f, y, mix(z, 0.754, d)])
  loft(
    [
      rest(0.822, 1),
      rest(0.822, 0.085),
      rest(0.816, 0),
      rest(0.764, 0),
      rest(0.752, 0.12),
      rest(0.71, 1),
    ],
    [m.dark, m.dark, m.dark, m.black, m.dark],
    true,
  )
  const elbow = (y, d) => [
    [0.537, y, 0.741],
    [0.543, y, 0.673 + d],
    [0.562, y, 0.659 + d],
    [end - 0.048, y, 0.663 + d],
    [end, y, 0.674 + d],
    [end + 0.016, y, 0.696 + d],
    [end + 0.016, y, 0.749],
  ]
  const top = elbow(0.838, 0.01)
  loft(
    [elbow(0.772, 0.004), elbow(0.781, -0.003), elbow(0.826, -0.003), elbow(0.834, 0), top],
    [m.dark, cushion, cushion, cushion],
  )
  patch(cushion, edge(top))
  for (let f = 0.568; f < end - 0.055; f += 0.009) {
    const z = mix(0.655, 0.659, (f - 0.562) / (end - 0.048 - 0.562))
    block(thread, f, 0.818, z, 0.0054, 0.002, 0.0015)
  }

  // Master window cluster and mirror wheel on the driver door only.
  const driver = !rear && sign > 0
  const switches = driver ? 0.381 : rear ? 0.326 : 0.385
  block(m.gloss, switches, 0.823, 0.709, driver ? 0.202 : 0.117, 0.009, 0.073, 0.004)
  const button = (f, z, w, d) => {
    block(m.black, f, 0.828, z, w + 0.006, 0.004, d + 0.004)
    block(m.seam, f, 0.832, z, w, 0.012, d, 0.002).rotation.z = -0.118
    block(m.chrome, f - 0.006, 0.839, z, 0.004, 0.001, 0.011)
  }
  if (driver) {
    oval(m.dark, p(0.299, 0.831, 0.709), [0.021, 0.01, 0.021])
    oval(satin, p(0.299, 0.839, 0.709), [0.014, 0.004, 0.014])
    block(m.black, 0.299, 0.843, 0.709, 0.016, 0.005, 0.006)
    for (const z of [0.692, 0.725]) {
      button(0.347, z, 0.018, 0.024)
      for (const f of [0.4, 0.454]) button(f, z, 0.035, 0.023)
    }
  } else {
    button(switches + 0.017, 0.707, 0.04, 0.031)
    if (!rear) button(switches - 0.036, 0.707, 0.024, 0.023)
  }

  // Moulded lower panel with a perforated speaker and a deep bottle well.
  const grille = [
    [0.018, 0.536],
    [0.02, 0.695],
    [0.034, 0.721],
    [0.056, 0.727],
    [0.234, 0.695],
    [0.259, 0.674],
    [0.26, 0.547],
    [0.235, 0.505],
    [0.207, 0.498],
    [0.076, 0.498],
    [0.039, 0.508],
  ]
  const grilleRing = (z, t) => grille.map(([f, y]) => p(mix(0.135, f, t), mix(0.604, y, t), z))
  const face = grilleRing(0.745, 0.95)
  const close = (pts) => [...pts, pts[0]]
  strip(m.dark, close(grilleRing(0.755, 1.09)), close(grilleRing(0.743, 1)))
  strip(m.black, close(grilleRing(0.743, 1)), close(face))
  const mesh = patch(speaker, face)
  mesh.geometry.setAttribute(
    'uv',
    new T.Float32BufferAttribute(
      face.flatMap(([x, y]) => [x * 44, y * 44]),
      2,
    ),
  )

  const stop = rear ? 0.624 : 0.948
  const bin = [
    [0.26, 0.629, 0.542, 0.75],
    [0.28, 0.658, 0.509, 0.706],
    [0.317, 0.667, 0.493, 0.672],
    [0.43, 0.668, 0.493, 0.667],
    [0.474, 0.657, 0.493, 0.678],
    [0.54, 0.627, 0.5, 0.699],
    [stop - 0.031, 0.599, 0.515, 0.711],
    [stop, 0.575, 0.537, 0.748],
  ]
  const binRow = (t, d, bias = 0) =>
    bin.map(([f, a, b, z]) => [f, mix(a, b, t) + bias, mix(z, 0.752, d)])
  loft(
    [
      binRow(0, 1, 0.041),
      binRow(1, 1),
      binRow(1, 0.24),
      binRow(0.83, 0.08),
      binRow(0, 0),
      binRow(0, 0.11, -0.002),
      binRow(0.9, 0.22),
    ],
    [m.black, m.black, m.dark, m.dark, m.seam, m.black],
    true,
  )
  block(m.ruby, rear ? 0.53 : 0.913, 0.462, 0.751, 0.054, 0.016, 0.007, 0.003)
}
