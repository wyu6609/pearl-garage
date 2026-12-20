import { mix, samples } from './parts'

// Closed airfoil sections, swept from right to left. Separate end faces
// preserve a sharp outside corner without flattening the rolled edges.
function sweep(kit, finish, stations, section) {
  const rows = stations.map((z) => section(z).map(([x, y]) => [x, y, z]))
  const n = rows[0].length
  const faces = []
  for (let r = 1; r < rows.length; r++) {
    for (let j = 0; j < n; j++) {
      const a = (r - 1) * n + j
      const b = (r - 1) * n + ((j + 1) % n)
      faces.push(a, a + n, b, b, a + n, b + n)
    }
  }
  kit.mesh(finish, rows.flat(), faces)
  kit.patch(finish, rows[0])
  kit.patch(finish, rows.at(-1))
}

const both = (half) => [
  ...half
    .slice(1)
    .reverse()
    .map((w) => -w),
  ...half,
]
const smooth = (w, from, to) => {
  const t = Math.min(1, Math.max(0, (w - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

export function addSpoiler(kit, optics) {
  const { m, rear, strip } = kit
  const lacquer = m.gloss.clone()
  lacquer.color.set(0x0b0d10)
  lacquer.envMapIntensity = 0.72
  const root = (w) => rear(1.57, w) + 0.003 + 0.017 * smooth(w, 0.68, 0.733)
  const lip = (w) => 2.053 - 0.043 * (w / 0.74) ** 2 - 0.032 * (w / 0.74) ** 10
  const deck = (w) => 1.618 - 0.019 * (w / 0.74) ** 2
  // Shorten both tiers and the lamp together, anchored to the curved hatch seam.
  const reach = 0.68
  const depthAt = (w, x) => mix(root(w), x, reach)

  // The mounting edge follows the top of the hatch glass. The underside
  // extends farther down at the two corners and frames the centre lamp.
  sweep(
    kit,
    lacquer,
    both([
      0, 0.09, 0.16, 0.185, 0.205, 0.224, 0.25, 0.31, 0.4, 0.5, 0.58, 0.63, 0.666, 0.68, 0.694,
      0.708, 0.72, 0.73, 0.737, 0.742,
    ]),
    (z) => {
      const w = Math.abs(z)
      const a = root(w)
      const x = lip(w)
      const y = deck(w) - 0.006 * smooth(w, 0.735, 0.742)
      const corner = smooth(w, 0.565, 0.734)
      const low = 1.557 - 0.023 * smooth(w, 0.18, 0.224) - 0.002 * corner
      // The lower seam follows the rake of the rear glass, regardless of reach.
      const heel = mix(rear(low + 0.004, w) + 0.004, depthAt(w, x - 0.061), corner)
      const section = [
        [a, 1.57],
        [a + 0.003, y - 0.009],
        [a + 0.009, y - 0.003],
        [a + 0.023, y],
        [mix(a, x, 0.5), y + 0.002],
        [x - 0.009, y + 0.001],
        [x - 0.003, y],
        [x, y - 0.004],
        [x, y - 0.009],
        [x - 0.004, y - 0.012],
        [x - 0.009, y - 0.014],
        [x - 0.012, y - 0.016],
        [x - 0.015, y - 0.034],
        [x - 0.019, y - 0.037],
        [x - 0.028, y - 0.038],
        [x - 0.044, low + 0.004],
        [x - 0.054, low],
      ].map(([depth, h]) => [depthAt(w, depth), h])
      section.push([heel, low + 0.004])
      return section
    },
  )

  // Two genuine openings. The central saddle drops to the deck and the
  // trailing edge sweeps back and up over the shoulders of the hatch.
  // Set the rise independently of the overhang.
  const riseScale = 0.84
  const blade = (w) => 2.094 + 0.025 * smooth(w, 0.13, 0.26) - 0.044 * (w / 0.75) ** 5
  const height = (w) => 1.644 + 0.059 * smooth(w, 0.132, 0.213) - 0.005 * (w / 0.75) ** 4
  const spans = [
    0, 0.042, 0.09, 0.12, 0.132, 0.142, 0.15, 0.16, 0.172, 0.185, 0.198, 0.21, 0.22, 0.236, 0.26,
    0.33, 0.43, 0.51, 0.554, 0.583, 0.601, 0.617, 0.636, 0.66, 0.68, 0.706, 0.725, 0.74, 0.746,
    0.75,
  ]
  sweep(kit, lacquer, both(spans), (z) => {
    const w = Math.abs(z)
    const outer = smooth(w, 0.495, 0.642)
    const foot = Math.max(1 - smooth(w, 0.153, 0.218), outer)
    const x = blade(w) - 0.007 * smooth(w, 0.74, 0.75)
    const y = height(w) - 0.015 * smooth(w, 0.32, 0.75) - 0.008 * smooth(w, 0.735, 0.75)
    // Wrap the outside edges forward alongside the roof, clear of the hinge.
    const wrap = smooth(w, 0.706, 0.74)
    const nose = mix(x - 0.112, root(w) + 0.01 - 0.076 * wrap, outer)
    const bottom = mix(y - 0.042, deck(w) - 0.009, foot) - 0.029 * smooth(w, 0.725, 0.746)
    const toe = mix(x - 0.044, lip(w) - 0.02, foot) + 0.044 * outer - 0.047 * wrap
    // Round the end supports into the roofline instead of a straight ramp
    // to the tips. Keep the open spans of the blade thin and level.
    const shoulder = mix(bottom + 0.017, y - 0.043 + 0.006 * wrap, outer)
    return [
      [nose + 0.01 * wrap, bottom + 0.007],
      [nose + 0.004, shoulder],
      [mix(nose, x, 0.08), mix(shoulder, y, 0.14 + 0.33 * outer)],
      [mix(nose, x, 0.19), mix(shoulder, y, 0.25 + 0.42 * outer)],
      [mix(nose, x, 0.46), mix(shoulder, y, 0.5 + 0.36 * outer)],
      [x - 0.032, y - 0.003],
      [x - 0.012, y],
      [x - 0.005, y],
      [x - 0.001, y - 0.002],
      [x, y - 0.006],
      [x - 0.003, y - 0.016],
      [x - 0.008, y - 0.025],
      [x - 0.013, y - 0.028],
      [mix(x - 0.023, toe + 0.028, outer), mix(y - 0.029, bottom + 0.02, outer)],
      [toe + 0.01, bottom + 0.006],
      [toe, bottom],
      [nose + 0.012 + 0.034 * wrap, bottom],
      [nose + 0.004 + 0.023 * wrap, bottom + 0.002],
    ].map(([depth, h]) => [depthAt(w, depth), mix(deck(w), h, riseScale)])
  })

  // The center lamp shares the taillights' powered lens and brighter LED
  // guides, so it stays lit across Hybrid's EV and gas phases.
  function lens(w, h, depth, material) {
    const edge = (dy) =>
      samples(24, (t) => {
        const z = (2 * t - 1) * w
        const span = Math.abs(z)
        return [depthAt(span, lip(span) - depth), deck(span) - 0.026 + dy, z]
      })
    strip(material, edge(-h), edge(h))
  }
  lens(0.182, 0.012, 0.01, m.black)
  lens(0.165, 0.009, 0.009, optics.tail)
  for (let i = -8; i <= 8; i++) {
    const w = Math.abs(i * 0.019)
    optics.guide.userData.emitters.push([depthAt(w, lip(w)) + 0.004, deck(w) - 0.026, i * 0.019])
    kit.box(
      optics.guide,
      [depthAt(w, lip(w) - 0.008), deck(w) - 0.026, i * 0.019],
      [0.003 * reach, 0.009, 0.013],
      0.001 * reach,
    )
  }
}
