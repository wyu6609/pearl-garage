import { MathUtils } from 'three'
import { mix, samples } from './parts.js'

// The side returns belong to the moving blade. The fixed roof corners
// continue the pearl-white body all the way to the liftgate.
const bladeSides = [
  [1.781, 1.63, 1.588, 1.537, 0.754],
  [1.784, 1.633, 1.588, 1.535, 0.758],
  [1.794, 1.634, 1.589, 1.534, 0.761],
  [1.821, 1.635, 1.593, 1.534, 0.763],
  [1.85, 1.638, 1.601, 1.535, 0.764],
  [1.864, 1.64, 1.607, 1.54, 0.764],
  [1.89, 1.645, 1.618, 1.559, 0.763],
  [1.923, 1.652, 1.633, 1.586, 0.762],
  [1.949, 1.659, 1.645, 1.609, 0.761],
  [1.971, 1.663, 1.655, 1.629, 0.76],
  [1.983, 1.664, 1.658, 1.642, 0.758],
  [1.991, 1.664, 1.659, 1.651, 0.755],
]

function addBladeSides(kit, finish) {
  for (const side of [-1, 1]) {
    const rows = bladeSides.map(([x, top, ridge, base, w]) => {
      const at = (y, z) => [x, y, side * z]
      const inner = w - 0.01
      const above = top - ridge
      const below = ridge - base
      const radius = Math.min(1, above / 0.038)
      const depth = Math.min(1, below / 0.038)
      const roll = 0.005 * depth
      return [
        at(top - 0.008, inner),
        at(top - 0.002, inner),
        at(top - 0.0009, inner + 0.00067),
        at(top, w - 0.009 * radius),
        at(top - 0.001, w - 0.006 * radius),
        at(top - 0.003, w - 0.004 * radius),
        at(ridge + 0.6 * above, w - 0.002 * radius),
        at(ridge + 0.12 * above, w),
        at(ridge + 0.05 * above, w),
        at(ridge, w - 0.002 * radius),
        at(ridge - 0.05 * below, w - 0.002 * radius),
        at(ridge - 0.1 * below, w + 0.0006 * depth),
        at(ridge - 0.5 * below, w + 0.58 * roll),
        at(base + 0.15 * below, w + roll),
        at(base + 0.06 * below, w + 0.8 * roll),
        at(base, w + 0.45 * roll),
        at(base, w - 0.006),
        at(ridge - 0.004, inner),
      ]
    })
    kit.loft(finish, rows)
  }
}

// Each station is a closed side profile. Mirror the stations so the two
// tips, their bevels and the openings below them stay exactly symmetric.
function sweep(kit, finish, half) {
  const other = half
    .slice(1)
    .reverse()
    .map((row) => row.map(([x, y, z]) => [x, y, -z]))
  kit.loft(finish, [...other, ...half], true)
}

// Sections in millimetres. Each row gives the distance off centre, the
// front and rear of the upper surface, the heel and the lower front edge.
// The saddle lands on the deck, then the blade bridges two open slots.
// Only the outer ribs run forward along the edge of the roof.
const blade = [
  // z      front      tip        heel       base
  [0, 1965, 1622, 2039, 1630, 2008, 1609, 1605],
  [90, 1965, 1622, 2039, 1630, 2008, 1609, 1605],
  [130, 1966, 1622, 2040, 1630, 2008, 1609, 1605],
  [143, 1967, 1623, 2042, 1631, 2008, 1609, 1605],
  [154, 1968, 1627, 2045, 1635, 2010, 1610, 1606],
  [164, 1970, 1639, 2050, 1649, 2015, 1613, 1607],
  [181, 1977, 1662, 2061, 1679, 2036, 1635, 1624],
  [189, 1981, 1669, 2066, 1687, 2043, 1652, 1637],
  [199, 1984, 1672, 2071, 1691, 2049, 1661, 1644],
  [214, 1986, 1673, 2075, 1692, 2053, 1664, 1647],
  [270, 1989, 1673, 2080, 1692, 2058, 1664, 1647],
  [380, 1992, 1672, 2083, 1691, 2061, 1663, 1646],
  [485, 1991, 1669, 2083, 1689, 2060, 1661, 1643],
  [542, 1988, 1666, 2082, 1687, 2057, 1659, 1640],
  [564, 1983, 1663, 2081, 1686, 2053, 1657, 1635],
  [582, 1973, 1655, 2080, 1683, 2042, 1650, 1627],
  [608, 1950, 1651, 2079, 1682, 2019, 1632, 1608],
  [637, 1916, 1647, 2078, 1681, 1992, 1609, 1586],
  [663, 1891, 1644, 2076, 1680, 1966, 1589, 1566],
  [684, 1886, 1642, 2074, 1679, 1946, 1573, 1561],
  [702, 1884, 1640, 2071, 1678, 1936, 1565, 1557],
  [719, 1877, 1639, 2066, 1677, 1921, 1560, 1556],
  [731, 1876, 1638, 2060, 1676, 1911, 1551, 1563],
  [738, 1873, 1636, 2057, 1675, 1904, 1545, 1566],
  [743, 1866, 1635, 2053, 1674, 1893, 1541, 1553],
  [748, 1814, 1634, 2049, 1673, 1880, 1538, 1542],
  [751, 1783, 1633, 2046, 1672, 1867, 1535, 1535],
  [754, 1781, 1632, 2040, 1670, 1859, 1535, 1536],
  [756, 1782, 1630, 2034, 1668, 1856, 1536, 1537],
  [757, 1784, 1628, 2028, 1664, 1854, 1538, 1539],
]

// Shorten the overhang from the forward edge of the black side rib.
// Keep the mounting feet fitted to the hatch and retain the edge radii.
const root = Math.min(...blade.map(([, front]) => front)) / 1000
const reach = (x) => mix(x, root, 0.15 * MathUtils.smoothstep(x, 1.895, 1.965))

function bladeSection(row) {
  const [z, nose, low, end, high, foot, bottom, base] = row.map((mm) => mm / 1000)
  const front = reach(nose)
  const tip = reach(end)
  const heel = reach(foot)
  // The side rib starts nearly level with the belt of black D-pillar
  // trim. It kicks up in a long diagonal, ending in a rolled back edge.
  const ramp = Math.max(0, (z - 0.56) / 0.19)
  const crown = (t, h) => [mix(front, tip, t), mix(low, high, h)]
  return [
    [front, base + 0.008],
    [front, low - 0.006],
    [front + 0.002, low - 0.002],
    [front + 0.006, low],
    crown(0.16, 0.15 - 0.12 * ramp),
    crown(0.29, 0.32 - 0.17 * ramp),
    crown(0.55, 0.61 - 0.14 * ramp),
    crown(0.82, 0.9 - 0.04 * ramp),
    [tip - 0.012, high],
    [tip - 0.005, high],
    [tip - 0.001, high - 0.002],
    [tip, high - 0.005],
    [tip - 0.003, high - 0.013],
    [tip - 0.009, high - 0.023],
    [mix(tip, heel, 0.52), mix(high - 0.023, bottom, 0.48)],
    [heel + 0.006, bottom + 0.001],
    [heel, bottom],
    [mix(front, heel, 0.42), mix(base, bottom, 0.26)],
    [front + 0.011, base],
    [front + 0.004, base + 0.002],
  ].map(([x, y]) => [x, y, z])
}

const spoilerFinish = 'Gloss black roof spoiler'

export function addSpoiler(kit, optics) {
  const { m } = kit
  const lacquer = m.gloss.clone()
  lacquer.name = spoilerFinish
  lacquer.color.set(0x131519)
  lacquer.envMapIntensity = 0.86
  kit.section('hatch', () => {
    kit.assembly('gateSpoiler', () => {
      addBladeSides(kit, lacquer)
      sweep(kit, lacquer, blade.map(bladeSection))
    })
    kit.assembly('gateRoofCap', () => addDeck(kit, optics))
  })
}

// Move in hatch-local coordinates so the fitted blade follows the hinge.
export function spoilerMotion(body) {
  let wing,
    previous = 1
  body.getObjectByName('hatch')?.traverse((part) => {
    if (part.material?.name === spoilerFinish) wing = part
  })
  return (progress = 1) => {
    if (!wing || previous === progress) return
    previous = progress
    const lift = 1 - MathUtils.smoothstep(progress, 0.16, 1)
    const fade = MathUtils.smoothstep(progress, 0, 0.22)
    wing.visible = progress > 0
    wing.position.set(0.11 * lift ** 2, 0.29 * lift, 0)
    wing.material.transparent = fade < 1
    wing.material.depthWrite = fade === 1
    wing.material.opacity = fade
  }
}

// The liftgate seam sits just behind the rails, well forward of the glass.
export const roofCut = 1.726

function addDeck(kit, optics) {
  const { m, rear, strip } = kit
  // The crown descends from the roof into a thin trailing edge. The ends
  // sweep forward around the glass and the underside climbs towards the tip.
  const lip = (w) => 1.982 - 0.018 * (w / 0.73) ** 2 - 0.026 * (w / 0.73) ** 10
  const deck = (w) => 1.612 - 0.009 * (w / 0.73) ** 2 - 0.005 * (w / 0.73) ** 6
  const skin = []
  const underside = []
  const widths = [
    0, 0.09, 0.16, 0.185, 0.205, 0.224, 0.25, 0.31, 0.4, 0.5, 0.58, 0.63, 0.66,
    0.68, 0.696, 0.71, 0.718, 0.723, 0.726, 0.728, 0.7295, 0.73,
  ]
  for (const w of widths) {
    const u = w / 0.73
    const side = MathUtils.smoothstep(w, 0.59, 0.716)
    const round = 0.007 - Math.sqrt(Math.max(0, 0.007 ** 2 - Math.max(0, w - 0.723) ** 2))
    const seam = roofCut + 0.005
    const top = 1.654 - 0.025 * u ** 4 - 0.007 * u ** 2 - round
    const x = lip(w) - round
    const y = deck(w)
    const tip = y - round
    const edge = y - 0.014 + 0.004 * side
    const front = 0.689 * u
    // The shoulder flares from the roof into the D-pillar, then narrows
    // again past the glass. Share the lower crease with the dark insert.
    const root = [seam + 0.014 * (1 - side), mix(top - 0.026, 1.571, side), 0.717 * u]
    const waist = [1.836, mix(1.61, 1.582, side), 0.726 * u]
    const lower = [mix(1.836, x, 0.54), mix(waist[1], edge, 0.45), 0.729 * u]
    const join = [x - 0.009, edge, w]
    skin.push([
      root,
      [seam + 0.003 * (1 - side), top - 0.009, 0.697 * u],
      [seam, top - 0.003, front],
      [seam + 0.002, top - 0.001, front],
      [seam + 0.009, top - 0.001, 0.69 * u],
      [mix(seam, x, 0.27), mix(top, tip, 0.23), 0.702 * u],
      [mix(seam, x, 0.55), mix(top, tip, 0.56), 0.715 * u],
      [mix(seam, x, 0.8), mix(top, tip, 0.87), 0.725 * u],
      [x - 0.012, tip, w],
      [x - 0.004, tip - 0.0005, w],
      [x, tip - 0.003, w],
      [x - 0.002, edge + 0.001, w],
      join, lower, waist,
    ])
    // Keep a full-depth lamp pocket in the centre. Fade the return into
    // the glass at the outer corners so the side elevation ends in a wedge.
    const corner = MathUtils.smoothstep(w, 0.696, 0.73)
    const low = mix(1.555, 1.534, MathUtils.smoothstep(w, 0.185, 0.224)) + 0.029 * side
    const heel = rear(low + 0.004, w) + 0.004 + 0.027 * side
    const inset = 0.01 + 0.008 * side
    const bottom = y - 0.039 + 0.021 * side
    underside.push([
      root, waist, lower, join,
      [x - inset, edge - 0.002, w],
      [x - inset - 0.001, bottom + 0.004, w],
      [x - inset - 0.005, bottom, w],
      [mix(heel, x - inset, 0.52), mix(low + 0.017 * corner, bottom, 0.46), 0.72 * u],
      [heel + 0.008, low + 0.017 * corner, 0.702 * u],
      [heel, low + 0.004 + 0.013 * corner, 0.699 * u],
      [rear(1.57, w) + 0.017 * side + 0.005, 1.57 + 0.011 * side, 0.674 * u],
      [seam + 0.025, 1.571 + 0.006 * side, 0.665 * u],
    ])
  }
  sweep(kit, m.paint, skin)
  sweep(kit, m.gloss, underside)

  // The center lamp shares the taillights' powered lens and brighter LED
  // guides, so it stays lit across Hybrid's EV and gas phases.
  function lens(w, h, depth, material) {
    const edge = (dy) =>
      samples(24, (t) => {
        const z = (2 * t - 1) * w
        const span = Math.abs(z)
        return [lip(span) - depth, deck(span) - 0.026 + dy, z]
      })
    strip(material, edge(-h), edge(h))
  }
  kit.assembly('gateStopLamp', () => {
    lens(0.182, 0.012, 0.01, m.black)
    lens(0.165, 0.009, 0.009, optics.tail)
    for (let i = -8; i <= 8; i++) {
      const w = Math.abs(i * 0.019)
      optics.guide.userData.emitters.push([lip(w) + 0.004, deck(w) - 0.026, i * 0.019])
      kit.box(
        optics.guide,
        [lip(w) - 0.008, deck(w) - 0.026, i * 0.019],
        [0.002, 0.009, 0.013],
        0.0007,
      )
    }
  })
}
