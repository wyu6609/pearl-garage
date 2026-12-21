import * as T from 'three'
import { at, mix, samples } from './parts'
import { shape } from './surface'
import { panels } from '../inspection.js'

const sides = [-1, 1]
const widthAt = (x) =>
  at(x, [
    [1, 0.54],
    [1.37, 0.531],
    [1.51, 0.539],
    [1.57, 0.55],
    [1.658, 0.62],
    [1.742, 0.661],
    [1.91, 0.666],
    [2.016, 0.645],
    [2.083, 0.583],
    [2.166, 0.558],
  ])
const approach = (x, y, z) => [x, y - (shape(x, y, z)[1] - y), z]
const shade = (m, color, roughness = 0.74) => {
  const mat = m.dark.clone()
  mat.color.set(color)
  mat.roughness = roughness
  mat.metalness = 0.034
  return mat
}

// The split floor board is flat to the loading lip. Deflect it back by the
// small bumper rise before the shell's final shape is baked into the mesh.
export function addCargo(kit, skin) {
  const { m, box, oval, grid, strip, line, rear } = kit
  const liner = shade(m, 0x34373d)
  const carpet = shade(m, 0x42454b, 0.96)
  const plastic = shade(m, 0x252831)
  const headlining = shade(m, 0x999894, 0.85)
  const boundary = shade(m, 0x191b1f)
  const p = (x, z, h = 0.75) => approach(x, h, z)
  const deck = (mat, x1, x2, w, h, steps = 12) =>
    grid(mat, steps, 8, (u, v) => {
      const x = mix(x1, x2, u)
      return p(x, (v * 2 - 1) * w(x), h)
    })
  // The loaded garage uses a cheap closed deck. Inspection replaces the
  // entire solid backing, including the tab and seams, with the open bay.
  kit.assembly('inspectionBacking', () => {
    box(m.black, [1.57, 0.632, 0], [1.153, 0.162, 1.385], 0.012)
    deck(boundary, 0.97, 2.144, (x) => widthAt(x) + 0.064, 0.741, 40)
    deck(carpet, 1.013, 2.066, (x) => widthAt(x) - 0.002, 0.75, 49)
  })
  deck(plastic, 2.064, 2.136, () => 0.604, 0.754)
  deck(m.black, 2.136, 2.215, () => 0.623, 0.747)
  deck(m.paint, 2.206, 2.258, () => 0.635, 0.7475)
  // Two liners at the threshold, overlapping the top of the bumper.
  strip(
    m.gloss,
    samples(24, (t) => p(2.25, t * 1.32 - 0.66, 0.7475)),
    samples(24, (t) => [rear(0.746, t * 1.32 - 0.66) + 0.04, 0.746, t * 1.32 - 0.66]),
  )
  for (const [x, z, w] of [
    [1.169, 0, 0.53],
    [1.2, 0, 0.53],
    [2.056, 0, 0.555],
    [2.132, 0, 0.586],
    [2.144, 0, 0.594],
  ]) {
    const h = x < 2.06 ? 0.7505 : x < 2.14 ? 0.754 : 0.747
    const seam = line(boundary, [p(x, z - w, h), p(x, z + w, h)], 0.0025)
    if (x < 2.06) seam.userData.assembly = 'inspectionBacking'
  }
  // Fold-flat pull tab and threshold striker.
  kit.assembly('inspectionBacking', () => {
    box(plastic, p(1.976, 0, 0.748), [0.073, 0.015, 0.156], 0.007)
    box(m.black, p(1.979, 0, 0.755), [0.042, 0.004, 0.121], 0.002)
    box(liner, p(1.963, 0, 0.76), [0.019, 0.008, 0.126], 0.003)
  })
  for (const s of sides) {
    box(liner, p(2.1, s * 0.323, 0.754), [0.066, 0.01, 0.519], 0.005)
    for (let j = 0; j < 30; j++) {
      const z = s * (0.078 + j * 0.0168)
      box(plastic, p(2.099, z, 0.759), [0.05, 0.004, 0.006], 0.002)
    }
    line(
      m.black,
      samples(22, (t) => p(2.148, s * (0.6 * t), 0.75)),
      0.009,
    )
    box(m.black, p(2.165, s * 0.419, 0.746), [0.021, 0.009, 0.09], 0.004)
  }
  box(m.black, p(2.104, 0, 0.753), [0.06, 0.009, 0.106], 0.004)
  line(
    m.metal,
    [p(2.098, -0.026, 0.754), p(2.098, -0.026, 0.776), p(2.098, 0.026, 0.776), p(2.098, 0.026, 0.754)],
    0.005,
  )
  for (const s of sides) {
    // Form the wheel tub, side pockets and cargo cover guides.
    const levels = [
      [0.695, (x) => widthAt(x) + 0.028],
      [0.75, (x) => widthAt(x)],
      [0.818, (x) => widthAt(x) - 0.003],
      [0.881, (x) => widthAt(x) + 0.009],
      [0.973, (x) => widthAt(x) + 0.024],
      [1.01, (x) => widthAt(x) + 0.056],
      [1.045, (x) => 0.727],
      [1.083, (x) => 0.738],
      [1.166, (x) => 0.738],
      [1.275, (x) => 0.726],
    ]
    const wall = (h, fn) =>
      samples(52, (t) => {
        const x = mix(1.005, 2.128, t)
        return approach(x, h, s * fn(x))
      })
    for (let j = 1; j < levels.length; j++)
      strip(j < 8 ? plastic : liner, wall(...levels[j - 1]), wall(...levels[j]))
    line(
      m.black,
      wall(1.08, () => 0.735),
      0.004,
    )
    line(
      m.dark,
      wall(1.195, () => 0.733),
      0.003,
    )
    const seal = samples(38, (t) => p(mix(1.046, 2.065, t), s * (widthAt(mix(1.046, 2.065, t)) - 0.012)))
    line(boundary, seal, 0.0032)
    // Quarter-window shelf, D-pillar and inner roof return.
    const upper = [
      [1.084, 1.235, 1.556],
      [1.172, 1.252, 1.558],
      [1.354, 1.266, 1.55],
      [1.554, 1.274, 1.538],
      [1.72, 1.279, 1.527],
      [1.81, 1.279, 1.494],
    ]
    const row = (top, depth) => upper.map(([x, h, y]) => [x, top ? y : h, s * depth])
    strip(liner, row(false, 0.722), row(false, 0.8))
    strip(headlining, row(true, 0.61), row(true, 0.696))
    const pillar = [
      [1.42, 1.542, 0.624],
      [1.521, 1.455, 0.64],
      [1.65, 1.306, 0.678],
      [1.688, 1.237, 0.703],
      [1.7, 1.222, 0.717],
    ]
    const stop = [
      [1.798, 1.525, 0.567],
      [1.885, 1.452, 0.584],
      [2.034, 1.328, 0.616],
      [2.087, 1.279, 0.661],
      [2.128, 1.225, 0.692],
    ]
    const mirror = (pts) => pts.map(([x, y, z]) => [x, y, s * z])
    strip(headlining, mirror(pillar), mirror(stop))
    line(liner, mirror(stop), 0.01)
    // Close the quarter window behind the side glazing without the white exterior showing through.
    strip(
      m.window,
      mirror(pillar),
      mirror([
        [1.073, 1.539, 0.681],
        [1.073, 1.46, 0.71],
        [1.073, 1.308, 0.744],
        [1.073, 1.254, 0.765],
        [1.073, 1.224, 0.765],
      ]),
    )
    box(liner, [1.272, 1.101, s * 0.707], [0.303, 0.095, 0.078], 0.019)
    box(m.black, [1.255, 1.117, s * 0.666], [0.136, 0.056, 0.018], 0.008)
    box(m.dark, [1.255, 1.107, s * 0.656], [0.105, 0.017, 0.009], 0.004)
    box(boundary, [1.91, 0.876, s * 0.656], [0.198, 0.18, 0.029], 0.012)
    box(liner, [1.91, 0.874, s * 0.647], [0.18, 0.167, 0.023], 0.01)
    if (s === 1) {
      for (let i = 0; i < 8; i++)
        box(m.black, [1.909, 0.822 + 0.0135 * i, s * 0.634], [0.14, 0.006, 0.005], 0.002)
    } else {
      box(m.dark, [1.922, 0.909, s * 0.634], [0.106, 0.054, 0.01], 0.005)
      box(m.black, [1.922, 0.919, s * 0.628], [0.07, 0.017, 0.006], 0.003)
      box(m.black, [1.768, 1.107, s * 0.718], [0.144, 0.095, 0.037], 0.01)
      box(m.led, [1.768, 1.109, s * 0.693], [0.114, 0.061, 0.017], 0.008)
      for (let i = -3; i <= 3; i++)
        box(m.chrome, [1.768 + 0.014 * i, 1.11, s * 0.683], [0.0018, 0.053, 0.003], 0.001)
    }
    // Tie-down rings, bag hooks and outer carpet seams.
    for (const x of [1.154, 1.97]) {
      const z = widthAt(x) - 0.032
      box(boundary, p(x, s * z, 0.749), [0.094, 0.014, 0.059], 0.007)
      line(
        m.mirror,
        [
          [x - 0.022, 0.756, z - 0.014],
          [x - 0.022, 0.767, z + 0.011],
          [x + 0.021, 0.767, z + 0.011],
          [x + 0.021, 0.756, z - 0.014],
        ].map(([x, h, z]) => p(x, s * z, h)),
        0.0032,
      )
    }
    box(m.dark, [1.599, 1.116, s * 0.72], [0.076, 0.087, 0.038], 0.012)
    box(m.black, [1.599, 1.115, s * 0.699], [0.058, 0.06, 0.013], 0.005)
    box(liner, [1.599, 1.124, s * 0.686], [0.04, 0.025, 0.017], 0.005)
    // Painted four-step jamb, weatherstrip and sculpted interior return.
    // The strut socket sits just inside the weatherstrip.
    line(
      m.dark,
      [
        [2.152, 1.124, 0.637 * s],
        [2.166, 1.124, 0.564 * s],
      ],
      0.014,
    )
    const lip = skin.map(([y, , , , w]) => [rear(y, w) - 0.039, y, w])
    lip.push(
      [rear(1.29, 0.681) - 0.04, 1.29, 0.681],
      [2.037, 1.385, 0.689],
      [1.914, 1.474, 0.687],
      [1.809, 1.562, 0.681],
    )
    const inset = (d, w, round = 0) =>
      lip.map(([x, y, z]) => {
        const u = Math.max(0, (y - 1.29) / 0.272)
        const corner = Math.max(0, (y - 1.429) / 0.133) ** 2
        const bottom = Math.max(0, (0.833 - y) / 0.128) ** 2
        return [
          x - d * (1 - 0.57 * u),
          y + round * (bottom - 0.65 * corner),
          s * (z - w - 0.054 * u - round * (0.76 * corner + 0.12 * bottom)),
        ]
      })
    const jamb = [
      mirror(lip),
      inset(0.002, 0.029),
      inset(0.025, 0.044),
      inset(0.032, 0.059, 0.013),
      inset(0.02, 0.069, 0.036),
      inset(0.025, 0.086, 0.049),
      inset(0.054, 0.091, 0.053),
    ]
    // On the upper corners, wrap the outer sheet back to the sidewall.
    const outer = lip.map(([x, y, z]) => [rear(y, z) + 0.002, y, s * z])
    strip(m.paint, outer, jamb[0])
    const up = outer.slice(-4)
    const shoulder = up.map(([, y]) => {
      const w = mix(0.851, 0.714, (y - 1.29) / 0.28)
      return [rear(y, w), y, s * w]
    })
    strip(m.dark, up, shoulder)
    strip(
      m.dark,
      shoulder,
      shoulder.map(([x, y, z]) => [x - 0.045, y, z - s * 0.026]),
    )
    for (let i = 1; i < jamb.length; i++) strip(i < 5 ? m.paint : m.black, jamb[i - 1], jamb[i])
    line(m.black, jamb[5], 0.013)
    const inner = jamb[6].map(([x, y, z]) => [Math.min(2.125, x - 0.049), y, z + s * 0.061])
    strip(plastic, jamb[6], inner)
    strip(
      plastic,
      inner,
      inner.map(([x, y, z]) => [x - 0.03, y, s * (y > 1.25 ? 0.686 : 0.747)]),
    )
    for (const y of [0.858, 1.038, 1.238]) {
      const z = 0.649 * s
      const x = rear(y, z) - 0.038
      oval(m.black, [x, y, z], [0.01, 0.013, 0.013])
      oval(m.gunmetal, [x + 0.008, y, z], [0.006, 0.008, 0.008])
    }
  }
  box(headlining, [1.769, 1.545, 0], [0.093, 0.049, 1.21], 0.019)
  line(
    m.black,
    [
      [1.805, 1.494, -0.547],
      [1.806, 1.524, -0.482],
      [1.806, 1.534, 0],
      [1.806, 1.524, 0.482],
      [1.805, 1.494, 0.547],
    ],
    0.012,
  )
}

// The inner liftgate shell moves with the glass, spoiler and latch.
export function addLiner(kit, skin) {
  const { m, box, grid, strip, line, rear, oval } = kit
  const trim = shade(m, 0x303339)
  const cloth = shade(m, 0x3f4148)
  const edge = (y, z, d) => [rear(y, z) + d, y, z]
  const rows = skin.concat([
    [1.16, 0, 0, 0, 0.681, 0.047],
    [1.26, 0, 0, 0, 0.681, 0.03],
    [1.29, 0, 0, 0, 0.681, 0.003],
  ])
  for (const s of sides) {
    const rim = (dz, dx) => rows.map(([y, , , , w, d]) => edge(y, s * (w - dz), dx ?? d))
    strip(m.paint, rim(0), rim(0.002, -0.035))
    strip(m.paint, rim(0.002, -0.035), rim(0.026, -0.046))
    strip(m.paint, rim(0.026, -0.046), rim(0.056, -0.047))
    strip(m.black, rim(0.056, -0.047), rim(0.077, -0.057))
    strip(trim, rim(0.077, -0.057), rim(0.105, -0.077))
    const q = (u, d = 0) =>
      samples(16, (t) => {
        const y = mix(1.29, 1.57, t)
        return edge(y, s * mix(0.794, 0.693, t) * u, d)
      })
    strip(m.black, q(1), q(0.963, -0.033))
    strip(trim, q(0.963, -0.033), q(0.877, -0.041))
    strip(m.dark, q(0.877, -0.041), q(0.861, -0.01))
    strip(m.paint, rim(0.004, -0.03).slice(-2), [q(1)[0], q(0.979, -0.03)[0]])
    strip(
      trim,
      [q(0.979, -0.03)[0], q(0.87, -0.041)[0]],
      [rim(0.01, -0.046).at(-1), rim(0.11, -0.077).at(-1)],
    )
    // Upper hinge covers and mounting bosses.
    const [hx, hy] = panels.hatch.pivot
    box(m.dark, [hx + 0.09, hy - 0.051, s * 0.453], [0.084, 0.045, 0.097], 0.012)
    box(m.black, [hx + 0.059, hy - 0.029, s * 0.453], [0.034, 0.032, 0.065], 0.005)
    line(
      m.black,
      [
        [1.912, 1.486, 0.646 * s],
        [1.912, 1.486, 0.613 * s],
      ],
      0.013,
    )
    oval(m.black, [1.912, 1.486, s * 0.646], [0.021, 0.026, 0.024])
  }
  const sill = (y, d, w) => samples(36, (t) => edge(y, (2 * t - 1) * w, d))
  const lip = [
    sill(0.705, 0.009, 0.644),
    sill(0.705, -0.044, 0.641),
    sill(0.713, -0.05, 0.598),
    sill(0.726, -0.077, 0.566),
  ]
  for (let j = 1; j < lip.length; j++) strip(j === 1 ? m.paint : trim, lip[j - 1], lip[j])
  const top = [sill(1.29, 0.002, 0.784), sill(1.29, -0.046, 0.69), sill(1.29, -0.077, 0.581)]
  strip(m.black, top[0], top[1])
  strip(trim, top[1], top[2])
  const upper = [
    sill(1.57, 0.002, 0.693),
    sill(1.57, -0.041, 0.674),
    sill(1.538, -0.063, 0.636),
    sill(1.527, -0.049, 0.628),
    sill(1.527, -0.003, 0.625),
  ]
  for (let j = 1; j < upper.length; j++) strip(trim, upper[j - 1], upper[j])
  grid(trim, 32, rows.length - 1, (u, v) => {
    const [y, , , , w] = rows[Math.round(v * (rows.length - 1))]
    return edge(y, (2 * u - 1) * (w - 0.105), -0.077)
  })
  grid(cloth, 24, 8, (u, v) => {
    const half = 0.489 + 0.033 * Math.sin(v * Math.PI)
    return edge(
      0.844 + 0.391 * v,
      (2 * u - 1) * half,
      -0.08 - 0.012 * Math.sin(v * Math.PI) * (1 - (2 * u - 1) ** 8),
    )
  })
  // Latch, pull recess, power-lift switch and rubber stops.
  box(m.black, [2.207, 0.694, 0], [0.045, 0.042, 0.085], 0.008)
  box(m.mirror, [2.21, 0.683, 0], [0.022, 0.027, 0.043], 0.005)
  for (const s of sides) {
    box(m.black, edge(0.728, 0.482 * s, -0.077), [0.028, 0.029, 0.034], 0.006)
    box(m.dark, edge(0.965, 0.439 * s, -0.095), [0.008, 0.107, 0.082], 0.003)
    box(trim, edge(0.965, 0.439 * s, -0.1), [0.006, 0.098, 0.077], 0.002)
  }
  box(m.black, edge(0.782, -0.33, -0.079), [0.018, 0.071, 0.182], 0.009)
  box(trim, edge(0.765, -0.33, -0.094), [0.018, 0.025, 0.153], 0.009)
  box(m.black, edge(0.78, 0.331, -0.083), [0.012, 0.062, 0.107], 0.005)
  box(cloth, edge(0.78, 0.331, -0.09), [0.007, 0.048, 0.088], 0.003)
  line(
    m.chrome,
    [
      [2.124, 0.771, 0.35],
      [2.124, 0.783, 0.344],
      [2.124, 0.785, 0.32],
      [2.124, 0.79, 0.308],
    ],
    0.002,
  )
}

// Ball joints stay attached to the body and moving gate respectively. The
// rod slides into its barrel instead of scaling the entire support.
export function addStruts(body) {
  const origin = new T.Vector3(...panels.hatch.pivot)
  const axis = new T.Vector3(0, 0, 1)
  const up = new T.Vector3(0, 1, 0)
  const dark = new T.MeshStandardMaterial({ color: 0x191a1e, metalness: 0.24, roughness: 0.38 })
  const steel = new T.MeshStandardMaterial({ color: 0x969a9f, metalness: 0.71, roughness: 0.23 })
  const make = (g, m) => {
    const part = new T.Mesh(g, m)
    part.userData.liftgateStrut = true
    body.add(part)
    return part
  }
  const struts = sides.map((s) => {
    const anchor = new T.Vector3(...shape(2.166, 1.124, 0.564 * s))
    const pivot = new T.Vector3(...shape(1.912, 1.486, 0.613 * s)).sub(origin)
    const joint = make(new T.SphereGeometry(0.021, 10, 8), dark)
    joint.position.copy(anchor)
    const section = (radius, mat) =>
      make(new T.CylinderGeometry(radius, radius, 1, 10).translate(0, 0.5, 0), mat)
    const barrel = section(0.014, dark)
    const shaft = section(0.006, steel)
    const collar = section(0.016, dark)
    // The flexible loom boots extend between the upper jamb and the two
    // hinge covers as the long hatch header swings away from the roof.
    const boot = section(0.014, dark)
    const socket = new T.Vector3(...shape(1.755, 1.565, s * 0.453)).sub(origin)
    boot.position.set(...shape(1.75, 1.555, s * 0.453))
    const vec = new T.Vector3()
    return (angle) => {
      vec.copy(socket).applyAxisAngle(axis, angle).add(origin).sub(boot.position)
      boot.scale.y = vec.length()
      boot.quaternion.setFromUnitVectors(up, vec.normalize())
      vec.copy(pivot).applyAxisAngle(axis, angle).add(origin).sub(anchor)
      const distance = vec.length()
      vec.normalize()
      function set(part, from, length) {
        part.position.copy(anchor).addScaledVector(vec, from)
        part.scale.y = length
        part.quaternion.setFromUnitVectors(up, vec)
      }
      set(barrel, 0, 0.322)
      set(collar, 0.3, 0.026)
      set(shaft, 0.318, distance - 0.318)
    }
  })
  const update = (angle) => {
    for (const tick of struts) tick(angle)
  }
  update(0)
  return update
}
