import { mix, samples } from './parts.js'

const clamp = (t) => Math.max(0, Math.min(1, t))
const smooth = (t) => t * t * (3 - 2 * t)
export const hoodSegments = 116
export const hoodRows = 24

// Parameter across half the body. Flare a little behind the lamps, then
// blend back to the original cut before the hinge and wiper recess.
export function hoodWidth(t) {
  const corner = clamp(1 - t / 0.175)
  return 0.84 - 0.015 * corner ** 2 - 0.075 * smooth(clamp((t - 0.175) / 0.7))
}
const cut = (t) => hoodWidth(t) + 0.005

// Both the upper skin and its fittings use normalized panel coordinates.
// Allow 6 mm at the nose for the hem's initial forward travel on opening.
export function hoodPoint(surface, u, t, depth = 0) {
  const [x, y, z] = surface(u * hoodWidth(t), t)
  return [x + 0.006 * (1 - smooth(clamp(t / 0.25))), y - depth, z]
}

// Leave about 4 mm on each side for the recessed joint.
export function openingPoint(surface, u, t, depth = 0) {
  const [x, y, z] = surface(u * cut(t), t)
  return [x, y - depth, z]
}

// Match the existing 32 mm subdivisions of the bumper's upper paint edge
// in nose.js. Resampling its curve on the finer hood grid leaves slivers.
export function headerEdge(front) {
  const half = [0]
  for (const end of [377, 463, 710, 820]) {
    const start = half.at(-1)
    const count = Math.ceil((end - start) / 32)
    for (let i = 1; i <= count; i++) half.push(mix(start, end, i / count))
  }
  return [...half.slice(1).reverse().map((z) => -z), ...half]
    .map((z) => [front(1.046, z / 1000), 1.046, z / 1000])
}

export function addHood(kit) {
  const { front, belt, sill, cowl, grid, mesh, m } = kit
  const nose = front(1.047, 0.82)
  // Crown and pressed ridges of the bonnet.
  const hood = (u, t) => {
    const w = Math.abs(u),
      c = cowl(u)
    // Leave a recessed wiper channel between the rolled hood edge and
    // the glass. Taper the channel to zero at the base of each A-pillar.
    const channel = 0.032 * clamp((1 - w) / 0.235)
    const x = mix(front(1.047, 0.82 * u), c[0] - channel, t)
    const along = mix(nose, -0.96, t)
    const z = sill(along) * u
    // A shallow central dish opens into two broad shoulders. Both folds run
    // continuously from the grille to the cowl and widen towards the glass.
    const arc = 4 * t * (1 - t)
    const crest = mix(0.555, 0.695, t)
    const rise = clamp(1 + (w - crest) / 0.194)
    const shoulder = rise * rise * (3 - 2 * rise)
    const crown = arc * (0.017 - 0.008 * w * w + 0.036 * shoulder)
    // Roll the outer wings into the wheel shoulders. The movable hood and
    // its fixed neighbours share the same profile on both sides of the gap.
    const roll = clamp((w - crest) / (1 - crest)) ** 2
    const edge = belt(along) - mix(1.047, 1.16, t)
    const y = mix(1.047, c[1], t) + mix(crown, edge, roll)
    // The fixed header bows forward over the emblem, then sweeps back
    // above the lamps. Keep the outer shoulder and cowl stations fixed.
    const lip = (1 - smooth(clamp(t / 0.4))) * clamp((1 - w) / 0.17)
    const corner = smooth(clamp((w - 0.54) / 0.34))
    const setback = 0.006 + 0.012 * w * w + 0.044 * corner
    const lift = 0.002 + 0.005 * w * w + 0.008 * corner
    return [x + lip * setback, y + lip * lift, z]
  }

  // Continue the painted header from the original bumper to the new opening.
  // Use the wing and centre grid stations so both corners join exactly.
  const wing = 18
  const outer = samples(wing, (i) => mix(cut(0), 1, i)).slice(1)
  const header = [
    ...outer.map((u) => -u).reverse(),
    ...samples(hoodSegments, (i) => cut(0) * (2 * i - 1)),
    ...outer,
  ]
  // Stitch the two unequal rows in lateral order without T-junctions.
  const lower = headerEdge(front)
  const upper = header.map((u) => hood(u, 0))
  const faces = []
  let a = 0, b = 0
  while (a + 1 < lower.length || b + 1 < upper.length) {
    const nextLower = lower[a + 1]?.[2] ?? Infinity
    const nextUpper = upper[b + 1]?.[2] ?? Infinity
    faces.push(a, lower.length + b)
    if (nextLower < nextUpper) faces.push(++a)
    else faces.push(lower.length + ++b)
  }
  mesh(m.paint, [...lower, ...upper], faces)
  for (const s of [-1, 1])
    grid(m.paint, wing, hoodRows, (i, t) => hood(s * mix(cut(t), 1, i), t))
  kit.section('hood', () => {
    grid(m.paint, hoodSegments, hoodRows, (i, t) => hoodPoint(hood, 2 * i - 1, t))
  })
  return hood
}
