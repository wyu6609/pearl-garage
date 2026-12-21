import { MathUtils } from 'three'
import { smokedPane } from './glazing.js'
import { mix, samples } from './parts'

// One front-row opening shared by the stamped roof and interior headliner.
// The side strips trace quarter circles at each end of the glazing.
export function roofWithOpening(kit, material, surface, start, end, inside = false) {
  const { grid, strip, m } = kit
  const front = inside ? -0.04 : -0.082
  const rear = inside ? 0.429 : 0.471
  const half = inside ? 0.616 : 0.665
  const radius = inside ? 0.045 : 0.067
  const cap = half - radius / 0.68
  const section = (t) => {
    const a = (Math.max(0, 1 - 6 * Math.min(t, 1 - t)) * Math.PI) / 2
    const x = mix(front + radius, rear - radius, Math.max(0, Math.min(1, t * 1.5 - 0.25)))
    return [x + Math.sign(t - 0.5) * radius * Math.sin(a), cap + (radius * Math.cos(a)) / 0.68]
  }
  const leading = samples(6, (t) => mix(start, front, t))
  const trailing = samples(32, (t) => mix(rear, end, t))
  const rim = samples(24, section)
  // Four shallow pressings behind the sunroof. Fade them into the skin
  // at both ends and leave a flat center strip for the antenna foot.
  const rearSegments = inside ? 24 : 96
  function relief(x, u) {
    const pitch = 0.29
    const center = Math.abs(u) < pitch ? pitch / 2 : 1.5 * pitch
    const distance = Math.abs(Math.abs(u) - center)
    const height = 0.0032 * (1 - MathUtils.smoothstep(distance, 0.025, 0.071))
    return (
      height *
      MathUtils.smoothstep(x, rear + 0.04, rear + 0.17) *
      (1 - MathUtils.smoothstep(x, 1.425, 1.565))
    )
  }
  const across = (xs, stamped = false) => {
    const n = xs.length - 1
    for (const [lo, hi, k] of [
      [-1, -cap, 8],
      [-cap, cap, stamped ? rearSegments : 24],
      [cap, 1, 8],
    ]) {
      grid(material, n, k, (u, v) => {
        const x = xs[Math.round(u * n)]
        const w = mix(lo, hi, v)
        return surface(x, w, stamped ? relief(x, w) : 0)
      })
    }
  }
  across(leading)
  across(trailing, !inside)
  for (const side of [-1, 1]) {
    grid(material, 24, 8, (u, v) => {
      const [x, w] = rim[Math.round(u * (rim.length - 1))]
      return surface(x, side * mix(w, 1, v))
    })
  }
  const edge = (inset, height) => {
    const point = (x, z) =>
      surface(
        mix(x, (front + rear) / 2, (inset * 2) / (rear - front)),
        z * (1 - inset / (0.68 * half)),
        height,
      )
    return [
      ...samples(24, (t) => point(front, cap * (2 * t - 1))),
      ...samples(24, (t) => point(...section(t))).slice(1),
      ...samples(rearSegments, (t) => point(rear, cap * (1 - 2 * t))).slice(1),
      ...samples(24, (t) => {
        const [x, w] = section(1 - t)
        return point(x, -w)
      }).slice(1),
    ]
  }
  // Both layers use matching longitudinal stations for the folded edges.
  const stations = [...leading.slice(0, -1), ...rim.slice(0, -1).map(([x]) => x), ...trailing]
  if (inside) {
    strip(m.dark, edge(0, 0), edge(0.006, 0.008))
    strip(m.black, edge(0.006, 0.008), edge(-0.004, 0.043))
    return stations
  }
  strip(m.black, edge(0, 0), edge(0.009, 0.002))
  // The perimeter seal travels with the smoked glass. The lower reveal stays on the roof.
  strip(m.dark, edge(0.034, 0), edge(0.034, -0.041))
  kit.assembly('moonroof', () => {
    strip(m.gloss, edge(0.009, 0.002), edge(0.034, 0))
    const glass = smokedPane(0.81, 'smoked-moonroof')
    grid(glass, 24, 24, (u, v) => {
      const [x, w] = section(u)
      return surface(mix(x, (front + rear) / 2, 0.06), w * (2 * v - 1) * 0.96, -0.002)
    })
  })
  return stations
}
