import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { addSpareWheel } from './spareWheel.js'
import { addSpareTools } from './spareTools.js'

// The deck is a removable, carpeted board with a ribbed resin back. Its
// front edge seats in the transverse groove as the pull tab rises.
// 2022 RAV4 Hybrid Owner's Manual, pp. 531-532 and 641-643.
export const cargoSections = [
  'sparePan',
  'spareTrim',
  'cargoDeck',
  'spareWheel',
  'spareScrew',
  'spareHolder',
  'spareJack',
  'spareBag',
]
const graphite = 0x2d3137,
  trim = 0x41474f,
  rubber = 0x181c21
const pivot = new T.Vector3(1.2, 0.742, 0)
const floorTravel = [0.1, 0.559, 0]
const smooth = T.MathUtils.smoothstep

// Lift the board first, then the contents. Keep the center screw on its
// own axis until its shank clears the hub, including during reassembly.
export function cargoPose(id, t, delta, deck, wholeCar = false) {
  delta.fromArray(floorTravel).multiplyScalar(t)
  if (id === 'cargoDeck') {
    const angle = 1.505 * smooth(t, 0, 0.4)
    const seat = smooth(t, 0.31, 0.41)
    const x = pivot.x + delta.x - 0.012 * seat
    const y = pivot.y + delta.y + 0.012 * Math.sin(angle) - 0.031 * seat
    deck.makeRotationZ(angle)
    delta.copy(pivot).applyMatrix4(deck)
    deck.setPosition(x - delta.x, y - delta.y, 0)
    delta.set(0, 0, 0)
    return
  }
  // In the full vehicle separate the removable stack diagonally, clear of
  // the rear glass, quarter panels and the rack. Keep the pan in the floor.
  if (wholeCar && id !== 'sparePan' && id !== 'spareTrim') {
    const clear = smooth(t, 0.77, 1)
    delta.x += 1.17 * clear
    delta.z += 2.09 * clear
  }
  const extract = smooth(t, 0.58, 1)
  switch (id) {
    case 'spareWheel':
      delta.y += 0.23 * extract
      delta.x += 0.2 * smooth(t, 0.78, 1)
      break
    case 'spareScrew':
      delta.y += 0.53 * smooth(t, 0.52, 0.93)
      delta.x += 0.26 * smooth(t, 0.78, 1)
      break
    case 'spareHolder':
      delta.y += 0.72 * smooth(t, 0.41, 0.96)
      delta.x += 0.26 * smooth(t, 0.62, 1)
      break
    case 'spareJack':
      delta.y += 0.97 * smooth(t, 0.4, 1)
      delta.x += 0.26 * smooth(t, 0.62, 1)
      break
    case 'spareBag':
      delta.y += 0.43 * smooth(t, 0.43, 0.92)
      delta.z -= 0.27 * smooth(t, 0.57, 1)
      delta.x += 0.15 * smooth(t, 0.63, 1)
      break
  }
}

export function addSpareBay(add) {
  addSpareWheel(add)
  addSpareTools(add)
  function finish(section, name, metalness = 0.055, roughness = 0.64) {
    function part(g, color) {
      add(section, name, g.scale(0.001, 0.001, 0.001), color, [0, 0, 0], metalness, roughness)
    }
    function box(color, x, y, z, l, h, w, r = 0) {
      const g = r ? new RoundedBoxGeometry(l, h, w, 1, r) : new T.BoxGeometry(l, h, w)
      part(g.translate(x, y, z), color)
    }
    return { part, box }
  }
  const board = finish('cargoDeck', 'Folding cargo deck')
  board.box(rubber, 1629, 740, 0, 860, 16, 990, 6)
  board.box(0x494e55, 1629, 748, 0, 854, 4, 984, 2)
  // Shallow flutes, perimeter bead and inset panels on the washable face.
  for (const z of [-475, 475]) board.box(trim, 1629, 731, z, 817, 2, 6, 1)
  for (const x of [1220, 2037]) board.box(trim, x, 731, 0, 6, 2, 954, 1)
  for (let i = -18; i <= 18; i++) {
    const short = Math.abs(i) < 4
    board.box(graphite, short ? 1575 : 1627, 731, i * 25, short ? 662 : 766, 2, 10, 1)
  }
  for (const y of [731, 751]) {
    board.box(trim, 1976, y, 0, 71, 4, 149, 2)
    board.box(rubber, 1976, y + (y < 740 ? -2 : 2), 0, 53, 3, 128, 1)
  }
  board.box(0x626973, 1962, 756, 0, 17, 6, 119, 3)
  // Folded webbing in the recessed pull handle.
  board.box(0x464b51, 1978, 728, 0, 31, 4, 50, 2)
  board.box(0x757c83, 1993, 726, 0, 6, 4, 50, 2)
  const runner = finish('spareTrim', 'Deck board support and guide')
  runner.box(graphite, 1096, 741, 0, 168, 18, 1064, 6)
  runner.box(rubber, 1184, 715, 0, 35, 6, 995, 2)
  runner.box(graphite, 1200, 724, 0, 5, 16, 990, 2)
  runner.box(graphite, 2044, 651, 0, 35, 169, 999, 3)
  runner.box(graphite, 1230, 648, 0, 52, 163, 999, 5)
  for (const s of [-1, 1]) {
    // Side flaps stay on the wheel arches while the central panel opens.
    const cover = finish('spareTrim', (s > 0 ? 'Left' : 'Right') + ' side deck cover')
    const profile = [
      [1169, 499],
      [1169, 532],
      [1510, 536],
      [1570, 548],
      [1658, 619],
      [1742, 659],
      [1910, 663],
      [2016, 644],
      [2064, 599],
      [2064, 499],
    ]
    const sh = new T.Shape(profile.map(([x, z]) => new T.Vector2(x, -s * z)))
    const g = new T.ExtrudeGeometry(sh, {
      depth: 14,
      bevelSize: 1,
      bevelThickness: 1,
      bevelSegments: 1,
    })
    cover.part(g.rotateX(-Math.PI / 2).translate(0, 735, 0), 0x41464d)
    runner.box(0x262a2e, 1632, 685, 481 * s, 860, 92, 34, 5)
    runner.box(trim, 1628, 641, 482 * s, 846, 8, 49, 3)
    runner.box(trim, 1191, 729, 491 * s, 42, 16, 14, 2)
    // Molded inserts on either side of the wheel.
    const side = finish('spareTrim', s === 1 ? 'Storage recess' : 'Tool bag channel')
    const h = s === 1 ? 612 : 664
    side.box(0x373d44, 1638, (565 + h) / 2, 409 * s, 774, h - 565, 107, 6)
    for (const z of [357, 458]) side.box(trim, 1638, (h + 724) / 2, z * s, 775, 724 - h, 6, 2)
    for (const x of [1263, 2013]) side.box(trim, x, (h + 724) / 2, 408 * s, 15, 724 - h, 101, 3)
    if (s === -1) {
      for (const x of [1419, 1857]) side.box(graphite, x, 687, -384, 9, 52, 49, 3)
      side.box(graphite, 1638, 683, -408, 428, 38, 6, 2)
    }
    // Radial ribs reinforce the pressed well outside the center boss.
    const pan = finish('sparePan', 'Spare wheel well', 0.38, 0.45)
    for (let i = -2; i <= 2; i++) {
      const a = ((i + 0.5) * Math.PI) / 5
      pan.part(
        new RoundedBoxGeometry(184, 7, 21, 1, 3)
          .rotateY(-a)
          .translate(1638 + s * 188 * Math.cos(a), 542, s * 188 * Math.sin(a)),
        0x8c99a2,
      )
    }
    for (const z of [-175, 175]) {
      const pad = finish('spareTrim', 'Spare tire cushion')
      const a = Math.atan2(z, s * 223)
      pad.part(
        new RoundedBoxGeometry(52, 14, 70, 1, 4).rotateY(-a).translate(1638 + s * 223, 548.5, z),
        rubber,
      )
    }
  }
  const screw = finish('spareScrew', 'Spare wheel hold-down', 0.38, 0.4)
  const center = (r1, r2, y, h, color) =>
    screw.part(new T.CylinderGeometry(r1, r2, h, 36).translate(1638, y, 0), color)
  center(6, 6, 577, 68, 0x939da6)
  center(38, 48, 604, 9, 0x464d56)
  center(28, 38, 611, 5, 0x717b84)
  center(18, 18, 618, 11, graphite)
  screw.box(graphite, 1638, 629, 0, 17, 24, 81, 5)
  screw.box(trim, 1638, 640, 0, 11, 3, 64, 1)
}
