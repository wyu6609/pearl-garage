import { MathUtils } from 'three'
import { at, mix, samples } from './parts.js'

// Keep the two sides on matching triangle diagonals so the studio
// reflections and the clearances at the corners are symmetric.
function sweep(kit, finish, half) {
  const other = half
    .slice(1)
    .reverse()
    .map((row) => row.map(([x, y, z]) => [x, y, -z]))
  kit.loft(finish, [...other, ...half], true)
}

// The slip-on moulding follows the same stations as the painted panel.
// Run a narrow sill across the lip, then sweep its inside corners forward
// to the roof cut. Leave the large white centre of the hatch exposed.
function addWrap(kit, finish, skin) {
  // Pairs of half-width and fractional index along the corresponding deck row.
  const innerEdge = [
    [0, 6.93], [0.5, 6.94], [0.56, 6.89], [0.58, 6.82], [0.597, 6.67],
    [0.607, 6.43], [0.613, 6.14], [0.618, 5.57], [0.625, 4.91],
    [0.632, 4.16], [0.635, 3.08], [0.638, 2], [0.73, 2],
  ]
  function section(row, flank = false) {
    const width = row[10][2]
    const start = at(width, innerEdge)
    const bend = MathUtils.smoothstep(width, 0.723, 0.73)
    const join = row[12]
    const edge = [row[0], row[14], row[13], join]
    const edgeWidth = edge.map(([x, , z]) => [x, z])
    // Roll over the outside radius and continue down the same surface
    // to the crease that follows the top of the D-pillar.
    function point(i) {
      const n = Math.floor(i)
      const [x, y, z] = row[n].map((v, axis) => mix(v, row[n + 1][axis], i - n))
      const lead = x - 0.001 * Math.max(0, 3 - i)
      if (!flank) return [lead, y, z]
      const drop = 0.004 * (1 - MathUtils.smoothstep(x, 1.796, 1.873))
      return [lead, at(x, edge) - 0.002 - drop, at(x, edgeWidth) + 1.35 * drop]
    }
    const [x, y, z] = point(start)
    const [bx, by, bz] = row[10]
    const [, bottom] = row[11]
    // A thin bond line follows the crown and curls around the trailing
    // edge. Stop the bottom return above the lamp pocket.
    const flare = (x) => 1 - MathUtils.smoothstep(x, 1.74, 1.81)
    const outer = (x, y, z, height) => [
      x,
      y + (flank ? 0 : height * (1 - 0.58 * bend)),
      z + (0.008 + 0.002 * flare(x)) * bend,
    ]
    const inner = (x, y, z) => [
      x,
      y + (flank ? 0 : 0.0012),
      z + (0.0015 + 0.005 * flare(x)) * bend,
    ]
    const profile = [
      inner(x, y, z),
      outer(x, y, z, 0.004),
      outer(x + 0.001, y, z, 0.006),
      outer(x + 0.003, y, z, 0.007),
    ]
    const contact = []
    for (let j = 1; j <= 12; j++) {
      const p = point(mix(start, 8, j / 12))
      // Ease the shoulder into the rising blade.
      const rise = MathUtils.smoothstep(width, 0.633, 0.68) *
        MathUtils.smoothstep(p[0], 1.78, 1.865) * (1 - MathUtils.smoothstep(p[0], 1.87, 1.916))
      profile.push(outer(...p, 0.008 + 0.005 * rise))
      contact.push(inner(...p))
    }
    const lip = flank ? join[1] - 0.002 : by
    const base = flank ? lip - 0.001 : bottom
    return [
      ...profile,
      outer(bx, lip, bz, 0.009),
      outer(bx + 0.004, lip, bz, 0.008),
      outer(bx + 0.006, lip, bz, 0.005),
      outer(bx + 0.007, lip, bz, 0),
      outer(bx + 0.007, base, bz, 0),
      outer(bx + 0.006, base - 0.0015, bz, 0),
      [bx + 0.002, base - 0.0015, bz + 0.002 * bend],
      inner(bx + 0.001, lip, bz),
      inner(bx - 0.003, flank ? lip : row[9][1], bz),
      ...contact.reverse(),
    ]
  }
  const half = skin.map((row) => section(row))
  half.push(section(skin.at(-1), true))
  sweep(kit, finish, half)
}

// Millimetres from the centre of the car. The low centre pad sits on
// the sill above the brake light. Twin bridges turn into broad, swept
// shoulders which meet the wrap well forward of the trailing edge.
//   span  leading x/y  tip x/y   heel x/y  leading underside
const blade = [
  [0,   1935, 1633, 2004, 1635, 1980, 1618, 1623],
  [110, 1935, 1633, 2004, 1635, 1980, 1618, 1623],
  [145, 1936, 1633, 2004, 1635, 1980, 1618, 1623],
  [154, 1936, 1634, 2005, 1636, 1980, 1618, 1623],
  [161, 1935, 1638, 2007, 1641, 1981, 1619, 1624],
  [167, 1934, 1648, 2012, 1654, 1983, 1622, 1626],
  [179, 1933, 1668, 2028, 1680, 1999, 1642, 1643],
  [186, 1933, 1671, 2034, 1686, 2009, 1651, 1649],
  [194, 1933, 1672, 2039, 1688, 2015, 1659, 1652],
  [207, 1933, 1672, 2042, 1689, 2018, 1663, 1653],
  [270, 1931, 1672, 2044, 1689, 2020, 1663, 1653],
  [390, 1928, 1670, 2043, 1687, 2019, 1661, 1651],
  [500, 1921, 1667, 2040, 1684, 2016, 1658, 1648],
  [548, 1915, 1665, 2038, 1682, 2013, 1655, 1644],
  [568, 1910, 1663, 2036, 1680, 2006, 1650, 1637],
  [585, 1901, 1658, 2034, 1678, 1981, 1631, 1628],
  [602, 1887, 1650, 2032, 1676, 1957, 1611, 1616],
  [616, 1871, 1639, 2030, 1674, 1950, 1609, 1615],
  [636, 1852, 1627, 2027, 1672, 1943, 1607, 1616],
  [655, 1840, 1622, 2024, 1670, 1938, 1606, 1616],
  [682, 1830, 1620, 2019, 1667, 1935, 1604, 1616],
  [703, 1826, 1620, 2013, 1665, 1933, 1603, 1616],
  [719, 1825, 1618, 2005, 1662, 1933, 1601, 1614],
  [727, 1826, 1616, 1998, 1659, 1932, 1599, 1612],
  [732, 1833, 1611, 1990, 1656, 1930, 1597, 1607],
  [735, 1851, 1608, 1979, 1650, 1926, 1595, 1602],
  [736, 1871, 1605, 1967, 1644, 1921, 1595, 1595],
]

function bladeSection(row) {
  const [z, front, low, tip, high, heel, bottom, base] = row.map((mm) => mm / 1000)
  const ramp = MathUtils.smoothstep(z, 0.565, 0.68)
  const top = (t, height) => [mix(front, tip, t), mix(low, high, height)]
  const depth = Math.min(0.019, (high - bottom) * 0.68)
  const radius = Math.min(0.005, (low - base) * 0.45)
  return [
    [front, base + radius * 0.8],
    [front, low - radius],
    [front + 0.001, low - radius * 0.4],
    [front + 0.005, low],
    top(0.2, 0.21 - 0.11 * ramp),
    top(0.49, 0.55 - 0.14 * ramp),
    top(0.78, 0.86 - 0.04 * ramp),
    [tip - 0.012, high - 0.0005],
    [tip - 0.005, high],
    [tip - 0.001, high - 0.001],
    [tip, high - 0.004],
    [tip - 0.002, high - 0.009],
    [tip - 0.007, high - depth],
    [mix(tip, heel, 0.6), mix(high - depth, bottom, 0.6)],
    [heel + 0.004, bottom + 0.001],
    [heel, bottom],
    [mix(front, heel, 0.44), mix(base, bottom, 0.45)],
    [front + 0.005, base],
    [front + 0.001, base + 0.001],
  ].map(([x, y]) => {
    const taper = MathUtils.smoothstep(z, 0.68, 0.74) * (1 - MathUtils.smoothstep(x, 1.81, 1.94))
    return [x, y, z - 0.018 * taper]
  })
}

const spoilerFinish = 'Gloss black roof spoiler'

export function addSpoiler(kit, optics) {
  const { m } = kit
  const lacquer = m.gloss.clone()
  lacquer.name = spoilerFinish
  lacquer.color.set(0x131519)
  lacquer.envMapIntensity = 0.86
  kit.section('hatch', () => {
    let skin
    kit.assembly('gateRoofCap', () => {
      skin = addDeck(kit, optics)
    })
    kit.assembly('gateSpoiler', () => {
      addWrap(kit, lacquer, skin)
      sweep(kit, lacquer, blade.map(bladeSection))
    })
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
    0, 0.09, 0.16, 0.185, 0.205, 0.224, 0.25, 0.31, 0.4, 0.5, 0.56, 0.58, 0.597,
    0.607, 0.613, 0.618, 0.625, 0.632, 0.635, 0.638, 0.65, 0.66, 0.68, 0.696,
    0.71, 0.718, 0.723, 0.726, 0.728, 0.7295, 0.73,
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
  return skin
}
