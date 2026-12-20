import { addDoorGlass } from './doors'
import { at, mix, samples } from './parts.js'

// The greenhouse shares its lower edges with the body and both windscreens.
export function addCabin(kit, optics) {
  const { grid, strip, line, m, belt, sill, rear, cowl } = kit
  const start = cowl(1)[0]
  const nose = -0.328
  const width = (x, y) => {
    const q = (y - belt(x)) / (1.625 - belt(x))
    return mix(sill(x), 0.687, q) + 0.049 * q * (1 - q)
  }
  const side = (x, y, s, d = 0) => [x, y, s * (width(x, y) + d)]
  const aPillar = (x) =>
    at(x, [
      [start, cowl(1)[1]],
      [-0.61, 1.384],
      [-0.44, 1.485],
      [nose, 1.55],
    ])
  function dPillar(y) {
    let x = rear(y, 0.87)
    for (let i = 0; i < 5; i++) x = rear(y, width(x, y))
    return x
  }
  const end = dPillar(1.57)
  const profile = [
    [nose, 1.55],
    [-0.264, 1.58],
    [-0.15, 1.612],
    [0.006, 1.635],
    [0.26, 1.652],
    [0.55, 1.657],
    [0.96, 1.66],
    [1.28, 1.655],
    [1.5, 1.646],
    [1.649, 1.632],
    [1.765, 1.613],
    [end, 1.57],
  ]
  const roofY = (x) => at(x, profile)
  function roof(x, u, d = 0) {
    const crown = 1 - u ** 4,
      rise = 0.025 * crown + 0.007 * (1 - u * u)
    const front = Math.max(0, 1 - (x - nose) / 0.5)
    const back = Math.max(0, 1 - (end - x) / 0.16)
    const y = roofY(x),
      z = u * width(x, y)
    return [x - front * 0.072 * (1 - u * u) + back * (rear(1.57, z) - end), y + rise * (1 - back) + d, z]
  }
  grid(m.paint, 44, 28, (a, b) => roof(mix(nose, end, a), 2 * b - 1))

  function wind(u, v, d = 0) {
    const bottom = cowl(u)
    const top = roof(nose, u)
    const x = mix(start, nose, v)
    const arch = 4 * v * (1 - v) * (1 - u * u)
    const y = aPillar(x)
    return [
      mix(bottom[0], top[0], v) - 0.009 * arch - d * 0.52,
      y + mix(bottom[1] - aPillar(start), top[1] - 1.55, v) + 0.009 * arch + d * 0.86,
      u * width(x, y) + (1 - v) * (bottom[2] - u * width(start, bottom[1])),
    ]
  }
  function glass(u, v, d = 0) {
    const y = 1.29 + 0.28 * v
    const z = u * width(dPillar(y), y)
    return [rear(y, z) + d, y, z]
  }
  // Thin ceramic border around the windscreen and rear glass. Leave actual
  // openings here so parallax reveals the seats behind the tinted glass.
  function windshield(surface, material, low, high, edge) {
    const pane = material.clone()
    pane.transparent = true
    pane.userData.exteriorTint = pane.opacity = surface === wind ? 0.7 : 0.86
    pane.depthWrite = false
    pane.forceSinglePass = true
    grid(pane, 36, 18, (u, v) => surface(2 * u - 1, v, 0.002))
    for (const [start, end] of [
      [0, low],
      [high, 1],
    ]) {
      grid(m.black, 36, 2, (u, v) => surface(2 * u - 1, mix(start, end, v), 0.003))
    }
    for (const s of [-1, 1]) grid(m.black, 5, 18, (u, v) => surface(s * mix(edge(v), 1, u), v, 0.003))
  }
  windshield(wind, m.window, 0.053, 0.966, (v) => 0.97 - 0.037 * v ** 12)
  // Camera housing behind the windscreen and parked blades along the cowl.
  grid(m.black, 6, 5, (u, v) => wind((2 * u - 1) * (0.107 - 0.03 * v), mix(0.821, 0.977, v), 0.005))
  grid(m.smoke, 4, 3, (u, v) => wind((2 * u - 1) * 0.039, mix(0.877, 0.939, v), 0.007))
  for (const [from, to, h] of [
    [-0.89, -0.022, 0.077],
    [-0.058, 0.856, 0.063],
  ]) {
    line(
      m.dark,
      samples(16, (t) => wind(mix(from, to, t), h + 0.017 * Math.sin(t * Math.PI), 0.008)),
      0.006,
    )
  }
  kit.section('hatch', () =>
    windshield(glass, m.glass, 0.042, 0.951, (v) => 0.906 + 0.043 * v - 0.061 * v ** 9),
  )

  for (const s of [-1, 1]) {
    const frontEdge = samples(20, (t) => mix(start, nose, t))
    const roofEdge = samples(44, (t) => mix(nose, end, t))
    const tailEdge = samples(16, (t) => mix(1.57, 1.29, t))
    const upper = [
      ...frontEdge.slice(0, -1).map((x) => side(x, aPillar(x), s)),
      ...roofEdge.slice(0, -1).map((x) => side(x, roofY(x), s)),
      ...tailEdge.map((y) => side(dPillar(y), y, s)),
    ]
    const panel = addDoorGlass(kit, s, { side, aPillar, roofY, nose, upper })
    line(
      m.black,
      frontEdge.map((x) => side(x, aPillar(x), s)),
      0.006,
    )
    line(
      m.gloss,
      tailEdge.map((y) => side(dPillar(y), y, s)),
      0.009,
    )

    // Floating roof break and smoked trim at the edge of the liftgate.
    panel(m.gloss, 0.009, [
      [1.284, 1.496, 1.542],
      [1.48, 1.508, 1.552],
      [1.678, 1.522, 1.563],
      [end, 1.538, 1.569],
    ])
    grid(m.gloss, 8, 18, (u, v) => {
      const y = mix(1.29, 1.57, v)
      const x = dPillar(y) - u * (0.024 + 0.082 * v * v)
      return side(x, y, s, 0.007)
    })

    // Rounded flush rails taper into the painted roof at each end.
    grid(m.gloss, 40, 12, (t, v) => {
      const angle = v * 2 * Math.PI,
        f = Math.min(1, t * 11, (1 - t) * 11)
      return roof(
        mix(-0.233, 1.566, t),
        s * (0.891 + 0.028 * Math.cos(angle)),
        f * (0.015 + 0.02 * Math.sin(angle)),
      )
    })
    line(
      m.gloss,
      samples(30, (t) => roof(mix(-0.211, 1.568, t), s * 0.899, 0.005)),
      0.006,
    )
  }

  // Two panoramic glass panels and their narrow perimeter seal.
  grid(m.gloss, 24, 24, (a, b) => roof(mix(-0.123, 1.27, a), 0.787 * (b * 2 - 1), 0.004))
  for (const [x0, x1] of [
    [-0.108, 0.478],
    [0.496, 1.255],
  ]) {
    grid(m.glass, 14, 24, (a, b) => roof(mix(x0, x1, a), 0.765 * (b * 2 - 1), 0.007))
  }
  // Shark-fin antenna.
  grid(m.paint, 20, 8, (a, b) => {
    const alpha = 2 * Math.PI * a
    const x = 1.412 + 0.069 * b + 0.109 * Math.cos(alpha) * (1 - b)
    return [x, roof(x, 0)[1] - 0.004 + 0.064 * b, 0.035 * Math.sin(alpha) * (1 - b)]
  })

  kit.section('hatch', () => {
    // Liftgate spoiler, end caps and recessed high-level stop lamp.
    function wing(u, v, dy = 0) {
      const z = (0.73 + 0.014 * Math.sin(Math.PI * v) - 0.007 * v) * u,
        outer = rear(1.57, z)
      return [
        mix(outer - 0.064, outer + 0.147 - 0.044 * u ** 10, v),
        1.628 - 0.019 * u * u - 0.012 * u ** 8 - 0.018 * v * v + dy,
        z,
      ]
    }
    grid(m.gloss, 24, 6, (a, b) => wing(a * 2 - 1, b))
    grid(m.black, 24, 6, (a, b) => wing(a * 2 - 1, b, -0.038))
    for (const s of [-1, 1]) {
      // Black spoiler buttresses blend into the side mouldings.
      grid(m.gloss, 12, 8, (u, v) => {
        const p = wing(s * 0.98, u, -0.031)
        const low = glass(s * 0.986, 0.77 + 0.13 * u, 0.004)
        return p.map((coord, i) => mix(coord, low[i], v))
      })
      strip(
        m.gloss,
        samples(6, (v) => wing(s, v)),
        samples(6, (v) => wing(s, v, -0.038)),
      )
    }
    for (const v of [0, 1]) {
      strip(
        m.gloss,
        samples(24, (a) => wing(a * 2 - 1, v)),
        samples(24, (a) => wing(a * 2 - 1, v, -0.038)),
      )
    }
    strip(
      optics.ruby,
      samples(16, (a) => wing((a * 2 - 1) * 0.32, 1.01, -0.009)),
      samples(16, (a) => wing((a * 2 - 1) * 0.32, 1.01, -0.031)),
    )
    line(
      optics.red,
      samples(14, (a) => wing((a * 2 - 1) * 0.295, 1.018, -0.02)),
      0.005,
    )
  })
}
