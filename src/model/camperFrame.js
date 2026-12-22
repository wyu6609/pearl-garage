import * as T from 'three'
import { axle } from '../towing.js'

// Abode, high tongue, standard 13-inch option. Ball-relative millimetres.
// https://roadtoadcampers.com/rt-specs.htm
// https://roadtoadcampers.com/abode.htm
const silver = 0xc4c9ce, bright = 0xe7eaea, zinc = 0x9ea5ad, iron = 0x545c65
const charcoal = 0x30343b, black = 0x181b21, brass = 0xb39e68
const sides = [-1, 1]
const { smoothstep, lerp } = T.MathUtils
const halfPi = Math.PI / 2
const axleX = axle * 1000
const armStart = [167, 32], armEnd = [1440, 678]

// Shallow four-facet diamonds catch the changing environment as the camera
// orbits. Build them directly into one buffer on the three flat stretches.
function checkers(stations, side) {
  const vertices = []
  for (const i of [1, 6, 11]) {
    const [x, y] = stations[i - 1]
    const [u, v] = stations[i]
    const length = Math.hypot(u - x, v - y)
    const dx = (u - x) / length, dy = (v - y) / length
    const point = (d, z, h) => [axleX + x + dx * d - dy * h, y + dy * d + dx * h, 893 * side + z]
    for (let row = 0; row < 9; row++) {
      const z = 26 * (row - 4)
      for (let d = 15 + (row % 2) * 13; d < length - 12; d += 26) {
        const sign = row % 2 ? -1 : 1
        const top = point(d, z, 1.8)
        const a = point(d + 9, z + sign * 9, -0.1), b = point(d + sign * 3, z - 3, -0.1)
        const c = point(d - 9, z - sign * 9, -0.1), e = point(d - sign * 3, z + 3, -0.1)
        vertices.push(...a, ...b, ...top, ...b, ...c, ...top, ...c, ...e, ...top, ...e, ...a, ...top)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.computeVertexNormals()
  return g
}

function fender({ part, add, beam, bolt, box }, s, side) {
  part(side + ' aluminum tread plate fender', 0, 0.31, s * 0.65)
  const edge = [[-410, 287], [-310, 648], [-303, 665], [-290, 678], [-274, 686], [-256, 688]]
  const crown = [...edge, ...edge.slice().reverse().map(([x, y]) => [-x, y])]
  function sheet(depth, inset, z) {
    const wall = [...crown, ...crown.slice().reverse().map(([x, y]) =>
      [x - Math.sign(x) * inset, Math.max(287, y - inset)])]
    const path = new T.Shape(wall.map(([x, y]) => new T.Vector2(x, y)))
    const g = new T.ExtrudeGeometry(path, { depth, bevelEnabled: false })
    add(silver, g, axleX, 0, s * z - depth / 2)
  }
  sheet(247, 4, 892)
  sheet(6.85, 32, 1018.925)
  add(bright, checkers(crown, s))
  for (const sign of sides) {
    const x = axleX + sign * 356
    box(zinc, x, 365, s * 763, 36, 36, 128)
    beam(zinc, [x, 365, s * 777], [x - sign * 60, 520, s * 777], 9, 33)
    for (const dy of [0, 1]) bolt(bright, x - sign * dy * 24, 343 + dy * 88, s * 1020, 5, 4, 'z', 6)
  }
}

export function camperGear(tools) {
  const { part, box, bolt, beam, tube } = tools
  part('Aluminum A-frame and crossmembers', 0, 0, 0)
  box(silver, 187, 406, 0, 292, 54, 66)
  for (const s of sides) {
    beam(silver, [armStart[0], 406, armStart[1] * s], [armEnd[0], 406, armEnd[1] * s], 48, 54)
    box(silver, 2272, 406, s * 701, 2320, 54, 44)
    box(iron, 3432, 406, s * 701, 4, 52, 41)
    for (const x of [1495, 2280, 2730, 3320]) bolt(zinc, x, 377, s * 701, 9, 8, 'y', 6)
  }
  box(silver, 791, 406, 0, 47, 54, 678)
  for (const x of [1135, 1690, 2215, 2850, 3398]) box(silver, x, 406, 0, 42, 54, 1358)
  box(zinc, 273, 436, 0, 152, 6, 131)
  box(black, 268, 440, 0, 108, 2, 74)
  box(0xf5b429, 235, 442, 0, 32, 2, 69)
  for (let i = 0; i < 5; i++) box(bright, 264 + i * 10, 442, 0, 4, 2, 55)
  part('Camper four-wire lighting lead', 0, -0.38, 0.36)
  tube(black, [[193, 427, 62], [314, 435, 109], [446, 442, 173], [881, 437, 394], [1127, 425, 517]], 6)
  part('Camper axle and spindles', 0, -0.4, 0)
  bolt(iron, axleX, 305.1, 0, 19.35, 1582, 'z', 20)
  for (const s of sides) {
    const side = s > 0 ? 'Left' : 'Right', z = s * 701
    part(side + ' leaf spring and hangers', 0, -0.56, s * 0.05)
    for (const end of sides) {
      const x = axleX + end * 337
      for (const dz of [-25, 25]) box(zinc, x, 346, z + dz, 52, 78, 6)
      bolt(iron, x, 322, z, 14, 43)
      bolt(bright, x, 322, z + 29 * s, 10, 10, 'z', 6)
    }
    for (let i = 0; i < 3; i++) {
      const point = x => [axleX + x, 274 + 42 * (x / 337) ** 2 - 7 * i, z]
      const step = (337 - i * 72) / 4
      for (let n = -4; n < 4; n++) beam(charcoal, point(step * n), point(step * (n + 1)), 42, 7)
    }
    part(side + ' axle seat and U-bolts', 0, -0.75, s * 0.052)
    box(iron, axleX, 282, z, 65, 10, 55)
    box(zinc, axleX, 252, z, 82, 10, 67)
    for (const dz of [-26, 26]) {
      const loop = [[-25, 238], [-25, 309], [-17, 324], [0, 330], [17, 324], [25, 309], [25, 238]]
      tube(zinc, loop.map(([x, y]) => [axleX + x, y, z + dz]), 5)
      for (const dx of [-25, 25]) bolt(bright, axleX + dx, 243, z + dz, 9, 9, 'y', 6)
    }
    fender(tools, s, side)
  }
}

function coupler({ add, box, bolt }) {
  // The high coupler skirt sits at 17.05 inches. Its socket pivots on the
  // same 50.8 mm ball as the enclosed trailer, with a stamped toggle latch.
  const cup = [[28, -21], [27, -6], [27, 1], [24, 13], [18, 20], [10, 25], [0, 27],
    [0, 35], [13, 33], [24, 26], [32, 15], [35, 1], [34, -12], [32, -21], [28, -21]]
  add(zinc, new T.LatheGeometry(cup.reverse().map(p => new T.Vector2(...p)), 32), 0, 457, 0)
  add(bright, new T.TorusGeometry(31, 3, 6, 24).rotateX(halfPi), 0, 436, 0)
  box(silver, 120, 461, 0, 186, 56, 73, 11)
  box(bright, 120, 436, 0, 189, 6, 86, 2)
  for (const s of sides) {
    box(zinc, 126, 416, 37 * s, 172, 51, 7, 3)
    box(iron, 61, 494, 14 * s, 47, 18, 4, 2)
    for (const x of [77, 158]) bolt(iron, x, 411, s * 42, 11, 10, 'z', 6)
    add(zinc, new T.TorusGeometry(15, 5, 6, 16), 192, 389, 61 * s)
    box(iron, 192, 405, s * 53, 33, 12, 27)
  }
  bolt(bright, 61, 497, 0, 6, 42, 'z', 12)
}

function latch({ box, bolt }) {
  box(zinc, 39, 0, 0, 90, 11, 22, 4)
  box(charcoal, 72, 4, 0, 43, 13, 29, 4)
  bolt(iron, 0, 0, 0, 9, 23)
  for (const x of [58, 68, 78, 88]) box(black, x, 11, 0, 3, 2, 24)
}

export function camperTongue(chassis, batch, radius) {
  function component(name, offset, build, link = false) {
    const mesh = batch(name, build, 0.52, 0.34)
    mesh.userData.assembly = { name, offset, section: link ? 'towLink' : 'towFrame', stage: link ? 'socket' : null }
    chassis.add(mesh)
    return mesh
  }
  component('High-mount two-inch coupler', [0.76, 0.38, 0], coupler, true)
  const lever = component('Coupler toggle latch', [0.76, 0.54, 0], latch, true)
  lever.position.set(0.061, 0.497, 0)
  // Mount the pivot along the diagonal arm, so the folded caster sits
  // beside the tube and clears it throughout the quarter turn.
  const bracket = new T.Group()
  const slope = (armEnd[1] - armStart[1]) / (armEnd[0] - armStart[0])
  bracket.rotation.y = -Math.atan(slope)
  bracket.position.set(0.665, 0.406, (armStart[1] + (665 - armStart[0]) * slope) / 1000)
  chassis.add(bracket)
  const pivot = new T.Group()
  pivot.name = 'Folding tongue jack'
  pivot.position.z = 0.081
  const pivotX = bracket.position.x + pivot.position.z * Math.sin(bracket.rotation.y)
  const swivel = component('Tongue jack swivel plate', [0, 0, 0.59], ({ box, bolt }) => {
    box(iron, 0, 0, 30, 116, 104, 12, 5)
    box(zinc, 0, 0, -29, 116, 102, 9, 3)
    bolt(zinc, 0, 0, 46, 49, 22, 'z', 24)
    for (const x of [-45, 45]) for (const y of [-37, 37]) {
      bolt(zinc, x, y, 0, 5, 92)
      bolt(bright, x, y, 40, 9, 8, 'z', 6)
    }
  })
  bracket.add(swivel, pivot)
  const jack = component('Swivel jack barrel and crank', [0, 0.16, 0.55], ({ bolt, box, tube }) => {
    bolt(iron, 0, 0, -18, 43, 12, 'z', 22)
    bolt(zinc, 0, 30, 0, 26, 330, 'y', 20)
    for (const y of [-130, 186]) bolt(brass, 0, y, 0, 29, 16, 'y', 20)
    tube(bright, [[0, 195, 0], [0, 210, 0], [0, 217, 11], [0, 217, 81], [0, 224, 87], [0, 260, 87]], 6)
    bolt(black, 0, 258, 87, 12, 62, 'y', 12)
    box(black, 0, 118, 26, 28, 66, 2)
    box(0xefa334, 0, 135, 27, 28, 14, 2)
  })
  const leg = component('Telescoping jack leg and fork', [0.26, -0.16, 0.55], ({ bolt, box }) => {
    bolt(silver, 0, 184, 0, 21, 248, 'y', 16)
    bolt(iron, 0, 63, 0, 27, 18, 'y', 16)
    box(brass, 0, 54, 0, 54, 10, 63, 3)
    for (const s of sides) {
      box(brass, 0, 23, s * 28, 38, 76, 7, 3)
      bolt(zinc, 0, 0, s * 34, 11, 10, 'z', 6)
    }
  })
  const caster = component('Jack caster wheel', [0.26, -0.16, 0.78], ({ add, bolt }) => {
    add(black, new T.CylinderGeometry(60, 60, 42, 28).rotateX(halfPi))
    bolt(iron, 0, 0, 0, 36, 44, 'z', 20)
    bolt(zinc, 0, 0, 0, 16, 49, 'z', 16)
  })
  pivot.add(jack, leg)
  leg.add(caster)
  return (fit, clamp, approach, lift) => {
    lever.rotation.z = (1 - clamp) * 1.02
    // Resolve the ground point in the pitching cradle's coordinates. Reel
    // the leg in after seating the ball, then swing it toward the cabin.
    const pitch = -Math.atan2(lift, axle)
    const reach = (0.06 - radius - (pivotX - axle) * Math.sin(pitch)) / Math.cos(pitch)
    leg.position.y = lerp(reach + radius - bracket.position.y, -0.218, smoothstep(fit, 0.81, 0.874))
    leg.rotation.y = -bracket.rotation.y * (1 - smoothstep(fit, 0.81, 0.874))
    caster.rotation.z = -approach / 0.06 - pitch
    pivot.rotation.z = halfPi * smoothstep(fit, 0.874, 0.952)
  }
}
