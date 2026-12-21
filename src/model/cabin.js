import { MathUtils } from 'three'
import { smokedPane } from './glazing.js'
import { addWipers } from './wipers.js'
import { addSpoiler, roofCut } from './spoiler.js'
import { addDoorGlass } from './doors'
import { roofWithOpening } from './moonroof'
import { at, mix, samples } from './parts.js'

// The greenhouse shares its lower edges with the body and both windscreens.
export function addCabin(kit, optics) {
  const { grid, line, m, belt, sill, rear, cowl } = kit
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
  const end = roofCut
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
    [end, 1.622],
  ]
  const roofY = (x) => at(x, profile)
  function roof(x, u, d = 0) {
    const crown = 1 - u ** 4,
      rise = 0.025 * crown + 0.007 * (1 - u * u)
    const front = Math.max(0, 1 - (x - nose) / 0.5)
    const y = roofY(x),
      z = u * width(x, y)
    return [x - front * 0.072 * (1 - u * u), y + rise + d, z]
  }
  // The roof and the upper body share the exact same edge stations.
  // Roll the last 16 mm of sheet metal down to the side of the car.
  const roll = (x) =>
    MathUtils.smoothstep(x, nose, nose + 0.14) * (1 - MathUtils.smoothstep(x, 1.6, end))
  const shoulderY = (x) => roofY(x) - 0.012 * roll(x)
  const crown = (x, u, d) =>
    roof(x, u * (1 - 0.024 * roll(x) * MathUtils.smoothstep(Math.abs(u), 0.7, 1)), d)
  let roofEdge
  kit.assembly('roofSkin', () => {
    roofEdge = roofWithOpening(kit, m.paint, crown, nose, end)
    // The painted return closes the roof above the glass when the gate lifts.
    grid(m.paint, 52, 3, (u, v) => {
      const [x, y, z] = roof(end, 2 * u - 1)
      return [x, mix(y, 1.556, v), mix(z, (2 * u - 1) * width(x, 1.556), v)]
    })
  })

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
  function windshield(surface, pane, low, high, edge) {
    grid(pane, 48, 24, (u, v) => surface(2 * u - 1, v, 0.002))
    // Keep the black frit behind the outer face, including along the header.
    const border = surface === wind ? -0.003 : 0.003
    for (const [start, end] of [
      [0, low],
      [high, 1],
    ]) {
      grid(m.black, 48, 2, (u, v) => surface(2 * u - 1, mix(start, end, v), border))
    }
    for (const s of [-1, 1]) grid(m.black, 5, 24, (u, v) => surface(s * mix(edge(v), 1, u), v, border))
  }
  kit.assembly('windscreen', () => {
    windshield(wind, smokedPane(0.725, 'windshield'), 0.053, 0.966, (v) => 0.97 - 0.037 * v ** 12)
  })
  addWipers(kit, wind)
  kit.section('hatch', () => {
    kit.assembly('gateGlass', () =>
      windshield(glass, smokedPane(0.91, 'rear-glass'), 0.042, 0.951, (v) => 0.906 + 0.043 * v - 0.061 * v ** 9),
    )
  })

  for (const s of [-1, 1]) {
    const frontEdge = samples(20, (t) => mix(start, nose, t))
    const last = roofEdge.length - 1
    kit.assembly('roofSkin', () => {
      grid(m.paint, last, 6, (u, t) => {
        const x = roofEdge[Math.round(u * last)]
        const a = crown(x, s)
        const b = roof(x, s)
        const c = side(x, shoulderY(x), s)
        return a.map((v, i) => mix(mix(v, b[i], t), mix(b[i], c[i], t), t))
      })
    })
    const tailEdge = samples(16, (t) => mix(1.57, 1.29, t))
    const upper = [
      ...frontEdge.slice(0, -1).map((x) => side(x, aPillar(x), s)),
      ...roofEdge.map((x) => side(x, shoulderY(x), s)),
      side(end + 0.001, 1.565, s),
      ...tailEdge.map((y) => side(dPillar(y), y, s)),
    ]
    const panel = addDoorGlass(kit, s, { side, aPillar, roofY: shoulderY, nose, upper })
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
      [1.25, 1.494, 1.54],
      [1.48, 1.508, 1.552],
      [1.601, 1.518, 1.558],
      [1.704, 1.527, 1.564],
      [1.79, 1.534, 1.568],
      [dPillar(1.57), 1.538, 1.57],
    ])
    grid(m.gloss, 8, 18, (u, v) => {
      const y = mix(1.29, 1.57 - 0.012 * u, v)
      const x = dPillar(y) - u * (0.024 + 0.082 * v * v)
      return side(x, y, s, 0.007)
    })

    // Taper the rail in both axes and turn the tips into the roof skin.
    const rail = [
      [-0.03, 0.001],
      [-0.029, 0.009],
      [-0.026, 0.022],
      [-0.019, 0.031],
      [-0.012, 0.034],
      [0.012, 0.034],
      [0.019, 0.032],
      [0.025, 0.026],
      [0.029, 0.012],
      [0.03, 0.001],
      [0.026, -0.003],
      [-0.026, -0.003],
    ]
    const stations = [
      -0.233,
      -0.23,
      -0.222,
      -0.204,
      -0.177,
      -0.14,
      -0.1,
      -0.071,
      ...samples(42, (t) => mix(-0.046, 1.386, t)),
      1.419,
      1.448,
      1.48,
      1.514,
      1.543,
      1.563,
      1.574,
      1.579,
      1.581,
    ]
    kit.assembly(s > 0 ? 'roofRailLeft' : 'roofRailRight', () => {
      kit.loft(
        m.gloss,
        stations.map((x) => {
          const edge = Math.min(x + 0.233, 1.581 - x)
          const breadth = Math.sqrt(MathUtils.smoothstep(edge, -0.003, 0.033))
          const rise = MathUtils.smoothstep(edge, -0.019, 0.169)
          return rail.map(([u, h]) => roof(x, s * (0.891 + breadth * u), 0.001 + h * rise))
        }),
      )
    })
  }

  kit.assembly('roofSkin', () => addAntenna(kit, roof))
  addSpoiler(kit, optics)
  return {
    side: (s) => roofEdge.map((x) => side(x, shoulderY(x), s)),
    header: (front, u) => roof(front ? nose : end, u),
  }
}

// Horizontal sections of the fin, in millimetres from the roof mount.
// The rounded nose sweeps up to a broad crest. The short rear face cups
// inward between its two shoulders and flares back out at the foot.
function addAntenna({ m, loft }, roof) {
  const half = [
    [0, 0], [0.006, 0.14], [0.024, 0.27], [0.063, 0.4], [0.14, 0.54],
    [0.26, 0.68], [0.42, 0.81], [0.61, 0.92], [0.77, 0.98], [0.9, 1],
    [0.954, 0.994], [0.976, 0.965], [0.99, 0.895], [0.997, 0.75], [1, 0.42], [1, 0],
  ]
  const outline = [...half, ...half.slice(1, -1).reverse().map(([u, v]) => [u, -v])]
  const ring = ([height, nose, tail, width]) =>
    outline.map(([u, v]) => {
      const x = 1.412 + mix(nose, tail, u) / 1000
      const z = v * width / 1000
      return [x, roof(x, 0)[1] + height / 1000, z]
    })
  // A recessed rubber gasket beds into the roof beneath a rolled lacquer lip.
  const foot = [2.8, -102, 100, 37.5]
  loft(m.black, [[-3, -101, 99, 37], [1.7, -102.5, 100.5, 38], foot].map(ring))
  loft(m.paint, [
    foot,
    [3.6, -103.5, 101.5, 38.5],
    [5.4, -104, 102, 39],
    [7.5, -103, 101, 38.6],
    [9.5, -100, 98.5, 37.6],
    [12, -93, 95, 36.1],
    [16, -85, 90.5, 33.9],
    [23, -74, 84.5, 30.4],
    [33, -60, 79, 26],
    [44, -44, 75.8, 21.8],
    [54, -28, 74.2, 18.2],
    [63, -10, 73.5, 15],
    [69, 7, 73.2, 12.7],
    [72.5, 22, 72.6, 10.6],
    [74, 33, 71.3, 8.2],
    [75, 44, 68, 4.9],
    [75.4, 51, 64, 2.4],
  ].map(ring))
}
