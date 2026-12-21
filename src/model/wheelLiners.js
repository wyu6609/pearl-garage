// Follow the inside edge of the original fender at |Z| = .594. Each pair
// of stations maps a point on the outer arch to the cradle relief below.
// The lower skirts extend to the engine and floor shields behind the tire.
const profile = [
  [0.449, 0.239, 0.177, 0.239],
  [0.449, 0.27, 0.177, 0.271],
  [0.45, 0.31, 0.175, 0.307],
  [0.451, 0.405, 0.171, 0.367],
  [0.426, 0.535, 0.155, 0.395],
  [0.369, 0.685, 0.126, 0.416],
  [0.3, 0.785, 0.101, 0.429],
  [0.238, 0.819, 0.071, 0.437],
  [0.125, 0.841, 0.041, 0.443],
  [0, 0.844, 0, 0.445],
]
const arch = profile.concat(
  profile
    .slice(0, -1)
    .reverse()
    .map(([x, y, u, v]) => [-x, y, -u, v]),
)

export function addWheelLiners(kit) {
  kit.assembly('wheelLiner', () => {
    for (const axle of [-1.345, 1.345]) {
      for (const side of [-1, 1]) housing(kit, axle, side)
    }
  })
}

function housing({ grid, m, strip }, axle, side) {
  const front = axle < 0
  const point = (x, y, z) => [axle + x, y, side * z]
  // The front wall is deeper at hub height to accommodate the inner
  // shoulder at full steering lock. Recess the rear wall around the spring.
  function station(i, t, bead = 0) {
    const [ox, oy, ix, iy] = arch[i]
    const x = ox + t * (ix - ox)
    const y = oy + t * (iy - oy)
    const crown = Math.max(0, (y - 0.51) / 0.334)
    // Wrap over the outer face of the side member. Tuck the lower pocket
    // inboard around the arc swept by the tire shoulder at full lock.
    const shoulder = Math.max(0, Math.min(1, (Math.abs(x) - 0.267) / 0.045, (y - 0.37) / 0.05))
    // At parking lock the inner tire shoulder sweeps into the lower pocket.
    const relief = 0.024 * Math.max(0, Math.min(1, (0.53 - y) / 0.12, (0.3 - Math.abs(x)) / 0.06))
    const depth = front
      ? Math.max(0.489 + 0.046 * crown + 0.018 * t, 0.489 + shoulder * 0.041) - relief
      : 0.582 - 0.053 * Math.exp(-(((x - 0.09) / 0.114) ** 2)) + 0.013 * t
    return point(x, y, depth + bead)
  }
  const curve = (t, bead) => arch.map((_, i) => station(i, t, bead))
  const flange = (z, inset) =>
    arch.map(([x, y]) => {
      const a = Math.atan2(y - 0.364, x)
      // The last few centimetres are tucked inside the rocker/bumpers.
      const end = Math.max(0, (0.27 - y) / 0.031)
      return point(x - inset * Math.cos(a), y - inset * Math.max(0, Math.sin(a)), z - end * 0.014)
    })
  const outer = flange(0.594, 0)
  // Roll the upper return just inside the arch strip. It ends behind the
  // decorative flare so that it doesn't change the exterior silhouette.
  strip(m.black, outer, flange(0.618, 0.006))
  strip(m.dark, flange(0.618, 0.006), flange(0.761, 0.009))
  strip(m.black, flange(0.761, 0.009), flange(0.777, 0.004))
  strip(m.dark, outer, curve(0.035, 0.019))
  const folds = [
    [0.035, 0.019],
    [0.079, 0.002],
    [0.14, 0],
    [0.161, 0.006],
    [0.194, 0.006],
    [0.216, 0],
    [0.42, -0.005],
    [0.61, -0.004],
    [0.642, 0.003],
    [0.679, 0.003],
    [0.705, -0.003],
    [0.91, 0],
    [0.97, 0.004],
    [1, 0],
  ]
  grid(m.black, arch.length - 1, folds.length - 1, (u, v) =>
    station(Math.round(u * (arch.length - 1)), ...folds[Math.round(v * (folds.length - 1))]),
  )
  // Form a small U-shaped return into the axle and control-arm aperture.
  strip(m.dark, curve(1), curve(1, -0.019))

  // Low-profile expanding retainers follow the broad outer pressed bead.
  for (const i of [5, 6, 8, 10, 12, 13]) {
    const [x, y, z] = station(i, 0.178, 0.006)
    const rings = [
      [0.011, -0.005],
      [0.011, 0.001],
      [0.008, 0.004],
      [0.004, 0.004],
      [0.003, 0.006],
      [0, 0.006],
    ]
    grid(m.dark, 10, rings.length - 1, (u, v) => {
      const [r, h] = rings[Math.round(v * (rings.length - 1))]
      const a = u * Math.PI * 2
      return [x + r * Math.cos(a), y + r * Math.sin(a), z + side * h]
    })
  }
}
