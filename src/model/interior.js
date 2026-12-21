import { at, mix, samples } from './parts'
import { mirrorGlass } from './reflections'
import { mirrorCenter, rearMirrorRotation } from './sightlines.js'
import { roofWithOpening } from './moonroof'

export function addInterior(kit, roofEdge) {
  const { box, m, strip, grid, line } = kit
  const liner = m.dark.clone()
  liner.color.setHex(0x45474c)
  liner.roughness = 0.91
  const carpet = m.dark.clone()
  carpet.roughness = 0.97
  const trim = m.gunmetal.clone()
  trim.color.setHex(0x737579)
  trim.metalness = 0.12
  // The cabin floor sits above the undertray and below the raised seat rails.
  box(carpet, [-0.0075, 0.399, 0], [1.905, 0.054, 1.478], 0.014)
  box(m.black, [-0.937, 0.705, 0], [0.061, 0.6, 1.475], 0.01)
  box(carpet, [-0.843, 0.473, 0], [0.224, 0.145, 1.46], 0.026).rotation.z = -0.56
  box(carpet, [0.43, 0.445, 0], [0.594, 0.086, 0.2], 0.035)
  box(carpet, [0.97, 0.531, 0], [0.38, 0.283, 1.184], 0.033)
  box(carpet, [1.032, 0.68, 0], [0.26, 0.152, 1.177], 0.022)
  const roofHeight = (x) =>
    at(x, [
      [-0.396, 1.518],
      [-0.255, 1.541],
      [0, 1.588],
      [0.42, 1.615],
      [0.92, 1.621],
      [1.45, 1.604],
      [1.793, 1.535],
    ])
  const roof = (x, z, h = 0) => [x, roofHeight(x) - 0.052 * Math.pow(z / 0.68, 4) + h, z]
  kit.assembly('roofSkin', () => {
    const end = roofEdge.header(false, 0)[0] - 0.035
    const stations = roofWithOpening(kit, liner, (x, u, h) => roof(x, u * 0.665, h), -0.388, end, true)
    // Close the sides and both headers to the painted perimeter. The
    // headliner stays attached when the entire panel is lifted off.
    for (const s of [-1, 1]) {
      strip(liner, stations.map((x) => roof(x, s * 0.665)), roofEdge.side(s))
    }
    for (const front of [true, false]) {
      const x = front ? stations[0] : stations.at(-1)
      strip(
        liner,
        samples(48, (t) => roof(x, mix(-0.665, 0.665, t))),
        samples(48, (t) => roofEdge.header(front, 2 * t - 1)),
      )
    }
  })
  for (const s of [-1, 1]) {
    // Covered A-pillar and the rubber gasket by the forward glass.
    kit.assembly('pillarLiner', () => {
      const pillar = [
        [-0.976, 1.108, 0.752],
        [-0.84, 1.22, 0.712],
        [-0.575, 1.378, 0.665],
        [-0.364, 1.51, 0.602],
        [-0.297, 1.555, 0.576],
      ]
      const along = (dx, dy, dz) => pillar.map(([x, y, z]) => [x + dx, y + dy, s * (z + dz)])
      strip(liner, along(-0.014, 0.013, 0.001), along(0.056, -0.015, -0.003))
      strip(liner, along(0.056, -0.015, -0.003), along(0.082, -0.03, 0.062))
      strip(liner, along(0.082, -0.03, 0.062), along(0.022, 0.006, 0.073))
      line(m.black, along(0.001, 0.015, 0), 0.009)
    })
    // Folded visors and overhead passenger grips.
    kit.assembly('roofSkin', () => {
      box(liner, [-0.227, 1.539, s * 0.36], [0.201, 0.026, 0.416], 0.012).rotation.z = 0.15
      box(trim, [-0.218, 1.525, s * 0.36], [0.118, 0.009, 0.217], 0.004).rotation.z = 0.15
      for (const x of [-0.056, 0.767]) {
        if (x < 0 && s > 0) continue
        const y = roofHeight(x) - 0.055
        for (const d of [-0.079, 0.079])
          box(liner, [x + d, y + 0.005, s * 0.605], [0.036, 0.034, 0.062], 0.011)
        line(
          trim,
          [
            [x - 0.083, y, s * 0.601],
            [x - 0.059, y - 0.02, s * 0.567],
            [x + 0.059, y - 0.02, s * 0.567],
            [x + 0.083, y, s * 0.601],
          ],
          0.012,
        )
      }
    })
  }
  // A short stem keeps the upper edge clear of the raked windshield.
  // Align the glass, shell, day/night tab and reflection camera together.
  kit.assembly('windscreen', () => {
    const center = mirrorCenter(0)
    const backing = (material, offset, dims, radius) => {
      const part = box(material, offset, dims, radius)
      part.rotation.copy(rearMirrorRotation)
      part.position.applyQuaternion(part.quaternion).add(center)
      return part
    }
    const knuckle = backing(m.black, [-0.031, 0.03, 0], [0.029, 0.031, 0.032], 0.013)
    line(
      m.black,
      [[-0.333, 1.513, 0], [-0.401, 1.501, 0], [-0.489, 1.489, 0], knuckle.position.toArray()],
      0.008,
    )
    backing(m.black, [-0.026, 0, 0], [0.043, 0.081, 0.26], 0.016)
    backing(m.gloss, [-0.005, 0, 0], [0.006, 0.072, 0.249], 0.003)
    backing(mirrorGlass(0), [-0.002, 0, 0], [0.004, 0.062, 0.236], 0.002)
    backing(m.dark, [-0.011, -0.042, 0], [0.022, 0.009, 0.039], 0.004)
  })
  kit.assembly('roofSkin', () => {
    box(liner, [-0.224, 1.53, 0], [0.239, 0.049, 0.216], 0.018)
    for (const s of [-1, 1]) box(m.chrome, [-0.248, 1.503, s * 0.059], [0.08, 0.006, 0.07], 0.003)
    box(m.black, [-0.165, 1.504, 0], [0.052, 0.007, 0.12], 0.003)
  })
}
