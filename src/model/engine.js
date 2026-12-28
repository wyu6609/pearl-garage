import { CatmullRomCurve3, Group, Vector3 } from 'three'
import { batchParts, makeKit, mix, samples } from './parts.js'
import { panels } from '../inspection.js'
import { hoodPoint, hoodRows, hoodSegments, openingPoint } from './hood.js'

// The bonnet skin and its rolled edge share the same coordinates. The acoustic
// blanket follows the stamping and has its own rounded perimeter and fasteners.
function bonnet(kit, hood) {
  const { m, grid, strip, line } = kit
  const point = (u, t, depth) => hoodPoint(hood, u, t, depth)
  const across = (v, d, width = 1) => samples(52, (t) => point((2 * t - 1) * width, v, d))
  const [pivotX, pivotY] = panels.hood.pivot
  const hinge = (side) => [pivotX, pivotY, side * 0.55]
  kit.section('hood', () => {
    // Stitch the 13 mm hem to the same stations as both skins. The dark
    // reveal is on the vertical edge, not a tube straddling two panels.
    grid(m.paint, hoodSegments, hoodRows, (u, t) => point(2 * u - 1, t, 0.013))
    const hem = (edge) => {
      strip(m.seam, edge(0), edge(0.006))
      strip(m.paint, edge(0.006), edge(0.013))
    }
    for (const v of [0, 1]) hem((d) => samples(hoodSegments, (u) => point(2 * u - 1, v, d)))
    for (const side of [-1, 1]) hem((d) => samples(hoodRows, (t) => point(side, t, d)))
    const felt = (a, b, d, scale = 1) => {
      const t = (b - 0.5) * 0.64 * scale
      const width = 0.825 - 0.09 * Math.pow(t / 0.32, 10)
      return point((2 * a - 1) * width * scale, 0.54 + t, d)
    }
    grid(m.dark, 32, 18, (a, b) => felt(a, b, 0.039))
    for (const v of [0, 1]) {
      for (const section of [(u, d, k) => felt(v, u, d, k), (u, d, k) => felt(u, v, d, k)]) {
        const edge = (d, k) => samples(26, (t) => section(t, d, k))
        strip(m.black, edge(0.039, 1), edge(0.031, 1.02))
        strip(m.paint, edge(0.031, 1.02), edge(0.032, 1.08))
        strip(m.paint, edge(0.032, 1.08), edge(0.013, 1.12))
      }
    }
    for (const s of [-1, 1]) {
      for (const t of [0.04, 0.19, 0.42, 0.62, 0.81, 0.95]) {
        const [x, y, z] = point(s * 0.95, t, 0.013)
        kit.box(m.black, [x, y, z], [0.014, 0.004, 0.014], 0)
      }
      for (const t of [0.1, 0.88]) {
        const [x, y, z] = point(0.71 * s, t * 0.64 + 0.22, 0.039)
        kit.box(m.black, [x, y, z], [0.026, 0.006, 0.026], 0.003)
      }
      for (const u of [0.22, 0.39, 0.61, 0.73]) {
        line(m.paint, [point(s * u, 0.046, 0.012), point(s * u, 0.16, 0.012)], 0.009)
      }
      for (const u of [0.31, 0.8]) {
        const [x, y, z] = point(s * u, 0.083, 0.013)
        kit.box(m.dark, [x, y, z], [0.014, 0.005, 0.014], 0)
      }
      // Bring both hinge arms to the actual rotation axis beneath the
      // cowl so they stay joined when the hood rises for the lamp install.
      line(m.gunmetal, [
        point(0.87 * s, 0.87, 0.012),
        point(0.87 * s, 0.95, 0.024),
        [-1.085, 1.146, s * 0.55],
        hinge(s),
      ], 0.008)
    }
    line(m.black, across(0.027, 0.016, 0.94), 0.006)
    line(
      m.gunmetal,
      [
        point(-0.034, 0.108, 0.012),
        point(-0.034, 0.108, 0.056),
        point(0.034, 0.108, 0.056),
        point(0.034, 0.108, 0.012),
      ],
      0.005,
    )
  })

  // Fixed return flanges and rubber weather seals. Close the gap between
  // the headlight housings, inner wings and the upper radiator crossmember.
  for (const s of [-1, 1]) {
    const rail = (d, k) => samples(hoodRows, (t) => point(s * k, t, d))
    const flange = (d) => samples(hoodRows, (t) => openingPoint(hood, s, t, d))
    strip(m.seam, flange(0), flange(0.021))
    strip(m.seam, flange(0.021), rail(0.032, 0.986))
    strip(m.paint, rail(0.032, 0.986), rail(0.036, 0.9))
    // Step above the back of the headlamp bowl and its wiring before
    // dropping to the deep inner wing behind the lamp.
    const liner = rail(0.22, 0.885).map(([x, y, z]) => [x, x < -1.85 ? 1.012 : y, z])
    strip(m.dark, rail(0.036, 0.9), liner)
    line(m.black, rail(0.027, 0.975), 0.007)
    line(m.gunmetal, [point(0.87 * s, 0.91, 0.097), [-1.06, 1.097, s * 0.537], hinge(s)], 0.009)
  }
  // The sight shield above the grille unclips separately from the metal
  // radiator tie bar. Leave a return at each end beside the headlamp loom.
  const trim = makeKit(), pins = makeKit()
  const header = (d) => samples(hoodSegments, (u) => openingPoint(hood, 2 * u - 1, 0, d))
  strip(m.seam, header(0), header(0.021))
  trim.strip(m.dark, header(0.021), samples(hoodSegments, (u) => point(2 * u - 1, 0.078, 0.043)))
  const lip = across(0.078, 0.043)
  trim.strip(m.black, lip.slice(11, 42), across(0.078, 0.19).slice(11, 42))
  trim.line(m.black, across(0.018, 0.034, 0.94), 0.009)
  for (const i of [5, 13, 19, 33, 39, 47]) {
    const seat = openingPoint(hood, 2 * i / (lip.length - 1) - 1, 0, 0.021)
    const p = new Vector3(...lip[i]).lerp(new Vector3(...seat), 0.42)
    pins.line(m.black, [p.toArray(), [p.x, p.y + 0.005, p.z]], 0.009)
    pins.oval(m.dark, [p.x, p.y + 0.005, p.z], [0.008, 0.002, 0.008])
  }
  const cover = batchParts(trim.body)
  cover.name = 'Grille sight shield'
  cover.userData.assembly = 'bay'
  const clips = batchParts(pins.body)
  clips.name = 'Grille push clips'
  cover.add(clips)
  kit.body.add(cover)
  // The fixed cowl drops below the hinge bolts. Its back wall runs up
  // to the glass, leaving room for a bracket to hook over the hood hem.
  const channel = (back, depth) => samples(68, (t) => {
    const u = 2 * t - 1
    const [x, y, z] = back ? kit.cowl(u) : hood(u, 1)
    return [x, y - depth, z]
  })
  strip(m.black, channel(true, 0), channel(true, 0.036))
  strip(m.dark, channel(true, 0.036), channel(false, 0.036))
  strip(m.black, across(1, 0.036), across(0.873, 0.045))
  strip(m.black, across(0.873, 0.045), across(0.873, 0.36))
  line(m.dark, across(0.875, 0.045), 0.011)
}

export function addEngine(exterior, hood, { deferEngine = false } = {}) {
  bonnet(exterior, hood)
  // Rigging, damage and inspection retain this same group from the first frame.
  const bay = new Group()
  bay.name = 'engine-bay'
  exterior.body.add(bay)
  const paint = exterior.m.paint
  let built = false, pending
  function* prepare(index) {
    const kit = makeKit()
    // The paint controller already registered the exterior finish during startup.
    if (deferEngine) kit.m.paint = paint
    yield* buildBay(kit, hood)
    // Batch off the vehicle so its current tilt and lift never bake into the vertices.
    // Keep the original material and part order but finish one draw at a time.
    const finishes = new Map()
    for (const mesh of [...kit.body.children]) {
      if (!finishes.has(mesh.material)) finishes.set(mesh.material, new Group())
      finishes.get(mesh.material).add(mesh)
    }
    const ready = []
    for (const group of finishes.values()) {
      batchParts(group)
      yield
      if (index) {
        index(group)
        yield
      }
      ready.push(...group.children)
    }
    // Inspection and the hood must never see a partially assembled bay.
    bay.add(...ready)
    built = true
  }
  function* warm(index) {
    try {
      while (!built) {
        pending ??= prepare(index)
        if (!pending.next().done) yield
      }
    } finally {
      // Canceled work has no GPU resources and can be discarded off-scene.
      pending?.return()
      pending = undefined
    }
    return bay
  }
  function ensureEngine() {
    // A hood click during idle preparation finishes the same job immediately.
    if (!built) {
      const steps = warm()
      while (!steps.next().done) {}
    }
    return bay
  }
  ensureEngine.warm = warm
  if (!deferEngine) ensureEngine()
  return ensureEngine
}

function* buildBay(kit, hood) {
  const { m, box, patch, strip, grid } = kit
  // Component dimensions in mm as viewed from the grille. Positive Z is
  // the driver's side, depth is measured back towards the windscreen.
  const xyz = (z, d, h) => [d * 0.001 - 2.15, h * 0.001, z * 0.001]
  const block = (mat, z, d, h, w, l, t, r = 0) =>
    box(mat, xyz(z, d, h), [l * 0.001, t * 0.001, w * 0.001], r * 0.001)
  const disk = (mat, z, d, h, r, t, n = 16) => {
    const ring = (y) =>
      samples(n, (u) => xyz(z + r * Math.cos(2 * Math.PI * u), d + r * Math.sin(2 * Math.PI * u), y))
    const top = ring(h + t)
    strip(mat, ring(h), top)
    patch(mat, top.slice(0, -1))
  }
  const bolt = (z, d, h, r = 7) => {
    disk(m.gunmetal, z, d, h, r + 2, 2, 10)
    disk(m.metal, z, d, h + 2, r, 5, 6)
  }
  function hose(mat, r, route, ribs = 0) {
    const curve = new CatmullRomCurve3(route.map((v) => new Vector3(...xyz(...v))))
    const n = ribs ? 3 * ribs : Math.max(8, route.length * 3)
    const path = curve.getSpacedPoints(n)
    const { normals, binormals } = curve.computeFrenetFrames(n, false)
    grid(mat, r > 12 ? 10 : 7, n, (u, v) => {
      const j = Math.round(v * n),
        a = u * 2 * Math.PI
      const radius = r * 0.001 * (ribs && j % 3 === 0 ? 0.92 : 1)
      return path[j]
        .clone()
        .addScaledVector(normals[j], Math.cos(a) * radius)
        .addScaledVector(binormals[j], Math.sin(a) * radius)
        .toArray()
    })
  }
  const finish = (color, roughness, metalness = 0.09) => {
    const mat = m.dark.clone()
    mat.color.setHex(color)
    mat.roughness = roughness
    mat.metalness = metalness
    return mat
  }
  const plastic = finish(0x31343a, 0.58)
  const alloy = finish(0xa2a5a6, 0.42, 0.48)
  const orange = finish(0xff5908, 0.36)
  orange.emissive.setHex(0x6b1902)
  const coolant = finish(0xd83873, 0.3)
  const resin = finish(0xe4dfd2, 0.38)
  const yellow = finish(0xfab315, 0.42)

  // The inspection model replaces the solid occlusion volumes with
  // machined internals. Keep the upper assemblies and their fasteners.
  let start = 0
  function mark(section) {
    for (const mesh of kit.body.children.slice(start)) mesh.userData.assembly = section
    start = kit.body.children.length
  }

  // Engine cradle, firewall, strut towers and wiring loom.
  block(m.black, 0, 525, 576, 1240, 1010, 326)
  mark('occlusion')
  block(m.black, 0, 925, 857, 1240, 86, 401)
  block(m.dark, 0, 921, 1079, 1184, 82, 24, 6)
  block(plastic, 0, 892, 1042, 1095, 80, 66, 5)
  for (const z of [-261, -122, 128, 263]) block(alloy, z, 851, 1037, 14, 6, 12, 1)
  for (const z of [-421, -18, 419]) block(m.black, z, 847, 1069, 31, 20, 28, 4)
  block(m.black, 0, 867, 1086, 1195, 32, 22, 7)
  for (let i = -19; i <= 19; i++) block(m.black, i * 19, 913, 1092, 9, 40, 2)
  yield
  for (const s of [-1, 1]) {
    block(m.black, s * 546, 515, 795, 106, 913, 230)
    block(m.paint, s * 534, 687, 936, 96, 400, 127, 23)
    disk(m.paint, s * 497, 753, 913, 89, 95, 24)
    disk(m.gunmetal, s * 497, 753, 1008, 47, 8, 24)
    disk(m.black, s * 497, 753, 1016, 36, 6, 24)
    for (let i = 0; i < 3; i++) {
      const a = (2 * Math.PI * i) / 3
      bolt(s * (497 + 64 * Math.cos(a)), 753 + 64 * Math.sin(a), 1009, 8)
    }
    bolt(s * 497, 753, 1022, 10)
    for (const t of [0.145, 0.31, 0.56, 0.748]) {
      const [x, y, z] = hoodPoint(hood, 0.929 * s, t)
      bolt(z * 1000, (x + 2.15) * 1000, 1000 * y - 34, 6)
    }
    yield
  }
  for (let i = 0; i < 4; i++) {
    const y = 985 - 14 * i
    hose(i % 2 ? m.gunmetal : alloy, 4, [
      [-492, 685, y - 42],
      [-274, 846, y],
      [0, 850, y - 9],
      [264, 834, y],
      [411, 781, y - 31],
    ])
  }

  mark('bulkhead')
  yield
  // A25A engine block, intake runners and alternately staggered fasteners.
  block(m.gunmetal, -132, 552, 810, 498, 412, 211, 22)
  block(alloy, -145, 567, 885, 472, 304, 138, 16)
  mark('occlusion')
  block(m.dark, -147, 600, 962, 416, 272, 66, 14)
  block(alloy, -383, 507, 902, 71, 116, 62, 12)
  for (let i = 0; i < 4; i++) {
    const z = -269 + i * 85
    hose(m.dark, 34, [
      [z, 480, 931],
      [z, 391, 929],
      [z, 331, 895],
      [z, 323, 822],
      [z, 350, 790],
    ])
    block(m.black, z, 448, 953, 50, 69, 32, 7)
    block(m.seam, z, 426, 965, 34, 22, 22, 2)
    bolt(z + 34, 416, 944)
    bolt(z, 317, 912)
  }
  block(m.black, -133, 334, 886, 389, 47, 47, 9)
  mark('intake')
  yield
  // Moulded V face, oil recess, embossed Toyota ovals and dipstick loop.
  const cover = [
    [-351, 475],
    [-329, 467],
    [-185, 467],
    [-175, 486],
    [-150, 491],
    [-132, 491],
    [-108, 486],
    [-98, 467],
    [48, 467],
    [69, 482],
    [69, 543],
    [57, 559],
    [57, 654],
    [74, 680],
    [73, 745],
    [55, 761],
    [-319, 761],
    [-335, 754],
    [-351, 693],
  ]
  const skin = (k, h) =>
    [...cover, cover[0]].map(([z, d]) => xyz(-141 + (z + 141) * k, 618 + (d - 618) * k, h))
  const rows = [skin(1, 942), skin(1, 976), skin(0.982, 984), skin(0.944, 991)]
  for (let j = 1; j < rows.length; j++) strip(plastic, rows[j - 1], rows[j])
  patch(plastic, rows[3].slice(0, -1))
  const vPlate = (h, k) =>
    [
      [-258, 743],
      [-209, 569],
      [-148, 520],
      [-126, 520],
      [-73, 564],
      [-14, 743],
      [-258, 743],
    ].map(([z, d]) => xyz(-137 + (z + 137) * k, d, h))
  strip(m.seam, vPlate(991, 1), vPlate(1000, 0.86))
  patch(m.dark, vPlate(1000, 0.86).slice(0, -1))
  for (const [w, l, center] of [
    [45, 31, 649],
    [15, 28, 649],
    [34, 12, 663],
  ]) {
    kit.line(
      m.badge,
      samples(44, (a) =>
        xyz(-136 + w * Math.cos(a * 2 * Math.PI), center + l * Math.sin(a * 2 * Math.PI), 1003),
      ),
      0.0035,
    )
  }
  disk(m.black, -282, 567, 991, 48, 2, 32)
  const circle = (r, h) =>
    samples(32, (u) => xyz(-282 + r * Math.cos(2 * Math.PI * u), 567 + r * Math.sin(2 * Math.PI * u), h))
  strip(plastic, circle(53, 991), circle(48, 1000))
  strip(m.dark, circle(48, 1000), circle(33, 993))
  disk(m.gloss, -282, 567, 993, 28, 8)
  block(m.dark, -282, 567, 1001, 46, 11, 6, 2)
  hose(m.gunmetal, 5, [
    [-145, 415, 885],
    [-145, 431, 958],
    [-145, 431, 971],
  ])
  kit.line(
    yellow,
    samples(30, (a) =>
      xyz(
        -145 + 17 * Math.cos(a * 2 * Math.PI),
        432 + 12 * Math.sin(a * 2 * Math.PI),
        971 + 7 * Math.sin(a * 2 * Math.PI),
      ),
    ),
    0.005,
  )

  mark('cover')
  yield
  // Hybrid power control unit. The ribbed orange cable turns into the
  // raised high-voltage connector shield beside the engine.
  block(m.gunmetal, 241, 549, 814, 312, 380, 218, 25)
  mark('occlusion')
  block(alloy, 255, 613, 930, 260, 307, 76, 14)
  block(m.gunmetal, 256, 621, 968, 247, 273, 9)
  block(alloy, 256, 621, 973, 240, 266, 13, 6)
  for (let j = 0; j < 6; j++) block(m.metal, 164 + j * 16, 613, 981, 6, 154, 6)
  mark('inverterLid')
  for (const z of [149, 359]) for (const d of [510, 731]) bolt(z, d, 979, 8)
  mark('inverterBolts')
  yield
  block(m.black, 300, 602, 994, 91, 218, 36, 15)
  hose(
    orange,
    24,
    [
      [175, 771, 826],
      [181, 791, 959],
      [195, 789, 1017],
      [263, 779, 1037],
      [292, 747, 1030],
      [294, 694, 1020],
    ],
    31,
  )
  block(orange, 294, 595, 1017, 70, 214, 51, 18)
  block(orange, 294, 659, 1019, 77, 59, 55, 9)
  block(orange, 294, 523, 1017, 73, 37, 55, 8)
  block(orange, 294, 688, 1014, 71, 59, 54, 7)
  block(orange, 318, 599, 1043, 5, 117, 6)
  for (const d of [537, 672]) disk(m.amber, 285, d, 1044, 8, 4, 6)
  block(m.black, 286, 477, 977, 94, 38, 44, 8)
  yield
  for (const z of [183, 220]) {
    block(m.black, z, 575, 988, 28, 61, 21, 4)
    hose(
      m.dark,
      11,
      [
        [z, 575, 995],
        [z, 493, 986],
        [z + 41, 447, 952],
        [354, 407, 914],
        [392, 382, 883],
      ],
      25,
    )
  }
  hose(
    m.dark,
    10,
    [
      [379, 554, 964],
      [402, 458, 991],
      [385, 385, 980],
      [350, 323, 961],
      [351, 249, 893],
    ],
    24,
  )
  mark('inverter')
  yield
  // The deferred bay shows the same twin lever plugs, finned ECM, pump
  // and supply pipe as inspection. Only the visible shells are needed here.
  block(m.gunmetal, 390, 605, 955, 37, 169, 120, 6)
  block(alloy, 371, 605, 955, 6, 161, 112)
  for (let i = 0; i < 14; i++) block(m.metal, 411, 536 + i * 10.5, 955, 12, 4, 94)
  for (const s of [-1, 1]) {
    const d = 605 + s * 43
    block(m.black, 390, d, 1017, 30, 74, 8)
    block(plastic, 390, d, 1032, 35, 72, 22, 3)
    block(resin, 390, d, 1045, 41, 52, 5)
    for (const dz of [-19, 19]) block(resin, 390 + dz, d, 1037, 3, 26, 15)
    hose(m.dark, 8, [[390, d, 1044], [390, d, 1057], [383, d + 26, 1054], [369, 732, 1015]])
  }
  hose(
    m.dark,
    14,
    [
      [369, 732, 1015],
      [394, 764, 996],
      [420, 730, 944],
    ],
    10,
  )
  disk(m.gunmetal, 94, 621, 905, 16, 33)
  disk(alloy, 94, 621, 938, 19, 18)
  disk(m.metal, 94, 621, 944, 20, 2)
  hose(m.black, 5.5, [[100, 630, 928], [100, 669, 928], [100, 730, 915], [100, 787, 892], [111, 825, 842]])
  hose(m.metal, 4, [[96, 613, 924], [113, 603, 924], [116, 580, 917], [100, 551, 897], [88, 466, 897]])
  block(plastic, 100, 669, 928, 15, 27, 15)
  block(alloy, 113, 598, 924, 13, 12, 13)

  mark('inspectionBacking')
  yield
  // Reservoirs with pink coolant, mould lines and warning caps.
  block(coolant, -463, 403, 882, 101, 129, 125, 19)
  block(resin, -463, 403, 962, 106, 134, 59, 17)
  block(resin, -463, 403, 947, 111, 137, 8, 4)
  block(resin, 372, 785, 1007, 103, 99, 77, 12)
  block(resin, 372, 785, 1003, 108, 102, 8, 3)
  disk(resin, -503, 242, 798, 34, 157)
  for (const [z, d, y] of [
    [-464, 422, 990],
    [372, 781, 1045],
    [-501, 242, 953],
    [-364, 201, 912],
  ]) {
    disk(m.dark, z, d, y, 28, 16)
    disk(m.black, z, d, y + 16, 25, 5)
    if (z !== -501) {
      disk(z > 0 ? yellow : resin, z, d, y + 21, 17, 2)
      block(z > 0 ? m.black : m.red, z, d, y + 24, 18, 4, 2)
    }
  }
  mark('coolant')
  yield
  // Fuses, intake air filter, resonator, bellows and throttle assembly.
  for (const [z, d, y, w, l] of [
    [-466, 568, 994, 115, 124],
    [486, 515, 1012, 113, 224],
    [449, 257, 968, 136, 212],
  ]) {
    if (z === 486) mark('airbox')
    block(m.black, z, d, y - 110, w, l, 196, 11)
    block(plastic, z, d, y - 13, w + 6, l + 6, 26, 8)
    block(m.dark, z, d, y - 27, w + 10, l + 10, 6)
    block(m.black, z, d - l / 2 - 5, y - 28, 36, 16, 33, 3)
    if (z === 486) {
      // Raised lid rails and identification plate above the relay carrier.
      for (const edge of [-46, 46]) block(m.gunmetal, z + edge, d, y, 3, 202, 2)
      block(resin, z, 558, y, 48, 69, 1)
      for (let i = 0; i < 11; i++) block(m.black, z, 531 + i * 5.5, y + 1, 28, (i % 3) + 1, 1)
      mark('inspectionBacking')
    }
  }
  yield
  hose(m.dark, 44, [
    [448, 237, 886],
    [290, 237, 886],
    [146, 239, 890],
    [73, 260, 896],
    [39, 341, 917],
  ])
  hose(
    m.black,
    48,
    [
      [337, 237, 886],
      [239, 237, 886],
    ],
    11,
  )
  for (const z of [351, 228, 143])
    hose(z === 143 ? plastic : alloy, 47, [
      [z, 237, 886],
      [z - 8, 237, 886],
    ])
  block(m.dark, 259, 331, 966, 142, 89, 71, 12)
  block(m.black, 259, 331, 949, 144, 91, 7)
  hose(alloy, 42, [
    [37, 337, 914],
    [31, 405, 938],
    [16, 484, 955],
  ])
  for (const s of [-1, 1]) bolt(31 + 36 * s, 393, 963)
  yield
  hose(
    m.black,
    20,
    [
      [78, 585, 927],
      [128, 490, 947],
      [155, 381, 956],
      [227, 344, 958],
    ],
    32,
  )
  hose(m.dark, 13, [
    [-454, 340, 873],
    [-438, 288, 903],
    [-356, 212, 896],
    [-151, 201, 847],
    [-60, 289, 845],
  ])
  hose(
    m.black,
    14,
    [
      [-484, 297, 841],
      [-368, 243, 830],
      [-285, 251, 875],
      [-151, 282, 898],
      [22, 281, 878],
      [139, 395, 909],
      [129, 713, 973],
    ],
    42,
  )
  hose(m.dark, 10, [
    [-514, 513, 911],
    [-423, 483, 936],
    [-324, 428, 961],
    [-290, 375, 926],
    [-60, 365, 916],
    [96, 396, 966],
    [113, 663, 1001],
    [133, 800, 994],
  ])
  yield
  hose(alloy, 8, [
    [-373, 351, 855],
    [-367, 305, 937],
    [-263, 288, 929],
    [-140, 267, 926],
    [-57, 229, 897],
    [38, 232, 867],
  ])
  hose(m.gunmetal, 9, [
    [96, 776, 953],
    [100, 652, 976],
    [73, 464, 988],
    [61, 392, 962],
  ])
  hose(
    m.dark,
    10,
    [
      [-398, 451, 936],
      [-344, 374, 949],
      [-247, 368, 963],
      [-56, 363, 952],
      [9, 407, 972],
    ],
    22,
  )
  hose(m.black, 7, [
    [-383, 714, 940],
    [-412, 596, 994],
    [-383, 523, 988],
    [-358, 433, 970],
    [-187, 401, 959],
    [-61, 399, 941],
  ])
  hose(m.black, 9, [
    [-487, 352, 889],
    [-463, 316, 921],
    [-417, 305, 928],
    [-403, 190, 881],
  ])
  for (const z of [-242, -135, -85]) block(m.seam, z, 364, 957, 15, 27, 27, 2)
  yield
  for (const z of [-320, -233, -145, -56]) {
    block(alloy, z, 406, 957, 18, 35, 14)
    bolt(z, 403, 964, 6)
  }
  block(m.gunmetal, -354, 475, 946, 47, 60, 42, 3)
  bolt(-363, 463, 967, 10)
  block(alloy, 73, 394, 965, 42, 26, 33, 3)
  block(m.black, 190, 360, 947, 33, 44, 31, 4)
  hose(m.gunmetal, 10, [
    [36, 407, 969],
    [68, 395, 983],
    [89, 442, 993],
    [109, 529, 1015],
    [115, 721, 1021],
    [145, 791, 1014],
    [181, 842, 985],
  ])
  hose(
    m.dark,
    16,
    [
      [342, 873, 962],
      [411, 821, 974],
      [484, 686, 971],
      [422, 514, 936],
      [406, 413, 900],
    ],
    28,
  )
  for (const [z, d, y] of [
    [-367, 506, 966],
    [105, 531, 1012],
    [85, 437, 997],
    [155, 795, 1013],
    [406, 437, 963],
  ]) {
    block(alloy, z, d, y, 28, 12, 16, 3)
  }
  block(m.black, 407, 291, 982, 56, 57, 24, 4)
  hose(m.dark, 8, [
    [405, 283, 978],
    [371, 306, 993],
    [329, 339, 971],
    [303, 351, 971],
  ])
  block(resin, 269, 337, 1002, 84, 29, 2)
  block(orange, 269, 346, 1004, 84, 10, 1)
  for (const d of [329, 334, 339]) block(m.gunmetal, 262, d, 1004, 62, 2, 1)
  mark('airbox')
  yield
  // Radiator top trim and central release catch.
  block(m.paint, 0, 133, 916, 1113, 68, 46, 6)
  block(m.dark, 0, 137, 962, 818, 148, 52, 10)
  block(plastic, 185, 149, 986, 220, 154, 41, 10)
  block(m.black, 0, 162, 988, 65, 73, 20, 5)
  block(m.gunmetal, 0, 162, 1001, 14, 50, 17, 4)
  block(yellow, -91, 170, 990, 81, 28, 2)
  block(resin, -81, 170, 991, 60, 28, 2)
  for (const z of [-94, -70]) disk(m.red, z, 170, 993, 8, 1, 14)
  for (const z of [-480, -363, -185, 54, 338, 485]) bolt(z, 149, Math.abs(z) > 450 ? 941 : 989, 9)
  yield
}
