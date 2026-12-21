import { MathUtils } from 'three'
import { mix, samples } from './parts.js'

// Each station is a closed side profile. Mirror the stations so the two
// tips, their bevels and the openings below them stay exactly symmetric.
function sweep(kit, finish, half) {
  const other = half
    .slice(1)
    .reverse()
    .map((row) => row.map(([x, y, z]) => [x, y, -z]))
  kit.loft(finish, [...other, ...half])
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
  [582, 1973, 1658, 2080, 1685, 2042, 1651, 1627],
  [608, 1950, 1641, 2079, 1684, 2019, 1630, 1608],
  [637, 1916, 1624, 2078, 1683, 1992, 1606, 1586],
  [663, 1891, 1609, 2076, 1682, 1966, 1580, 1566],
  [684, 1886, 1603, 2074, 1681, 1946, 1564, 1561],
  [702, 1884, 1601, 2071, 1680, 1940, 1558, 1557],
  [719, 1877, 1597, 2066, 1679, 1931, 1554, 1556],
  [731, 1863, 1596, 2060, 1678, 1930, 1543, 1563],
  [738, 1848, 1594, 2057, 1677, 1924, 1539, 1566],
  [743, 1816, 1591, 2053, 1676, 1917, 1536, 1553],
  [748, 1791, 1590, 2049, 1675, 1912, 1534, 1542],
  [751, 1783, 1589, 2046, 1674, 1908, 1533, 1535],
  [754, 1781, 1588, 2040, 1672, 1905, 1534, 1536],
  [756, 1782, 1586, 2034, 1669, 1903, 1536, 1537],
  [757, 1784, 1584, 2028, 1665, 1901, 1538, 1539],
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
    crown(0.16, 0.15 - 0.047 * ramp),
    crown(0.29, 0.32 - 0.065 * ramp),
    crown(0.55, 0.61 - 0.06 * ramp),
    crown(0.82, 0.9),
    [tip - 0.012, high],
    [tip - 0.005, high],
    [tip - 0.001, high - 0.002],
    [tip, high - 0.005],
    [tip - 0.003, high - 0.013],
    [tip - 0.009, high - 0.023],
    [mix(tip, heel, 0.52), mix(high - 0.023, bottom, 0.57)],
    [heel + 0.006, bottom + 0.001],
    [heel, bottom],
    [mix(front, heel, 0.42), mix(base, bottom, 0.26)],
    [front + 0.011, base],
    [front + 0.004, base + 0.002],
  ].map(([x, y]) => [x, y, z])
}

export function addSpoiler(kit, optics) {
  const { m, rear, strip } = kit
  const lacquer = m.gloss.clone()
  lacquer.name = 'Gloss black roof spoiler'
  lacquer.color.set(0x131519)
  lacquer.envMapIntensity = 0.86
  const lip = (w) => reach(2.012 - 0.027 * (w / 0.73) ** 2 - 0.022 * (w / 0.73) ** 10)
  const deck = (w) => 1.611 - 0.016 * (w / 0.73) ** 2

  // Carry the deck down the rake of the glass and tuck the outer edges
  // under the swept supports. The inset strip below the lip houses the lamp.
  const widths = [
    0, 0.09, 0.16, 0.185, 0.205, 0.224, 0.25, 0.31, 0.4, 0.5, 0.58, 0.63, 0.66, 0.68, 0.7, 0.716,
    0.723, 0.728, 0.73,
  ]
  const deckSections = widths.map((w) => {
    const shoulder = Math.max(0, (w - 0.58) / 0.15)
    const x = lip(w)
    const y = deck(w) - 0.007 * shoulder ** 6
    // The leading edge swings down past the fixed trim when the hatch rises.
    const relief = 0.016 * Math.max(0, Math.min(1, (w - 0.656) / 0.04))
    const front = rear(1.57, w) + 0.003 + relief
    const low = 1.555 - 0.021 * Math.min(1, Math.max(0, (w - 0.185) / 0.039)) + 0.006 * shoulder
    const heel = rear(low + 0.004, w) + 0.004 + relief
    return [
      [front, 1.57],
      [front + 0.001, y - 0.014],
      [front + 0.005, y - 0.006],
      [front + 0.014, y - 0.002],
      [mix(front, x, 0.55), y],
      [x - 0.009, y + 0.001],
      [x - 0.003, y],
      [x, y - 0.003],
      [x, y - 0.009],
      [x - 0.004, y - 0.012],
      [x - 0.009, y - 0.014],
      [x - 0.0105, y - 0.016],
      [x - 0.0105, y - 0.034],
      [x - 0.013, y - 0.037],
      [x - 0.026, y - 0.039],
      [mix(heel, x - 0.026, 0.45), mix(low, y - 0.039, 0.34)],
      [heel + 0.008, low],
      [heel, low + 0.004],
    ].map(([x, y]) => [x, y, w])
  })
  sweep(kit, lacquer, deckSections)
  sweep(kit, lacquer, blade.map(bladeSection))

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
}
