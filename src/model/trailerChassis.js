import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { camperGear, camperTongue } from './camperFrame.js'
import { axle } from '../towing.js'

// Millimetres in the jig, metres in the scene. The trailer rotates about
// the ball, while the receiver and plug bracket follow Pearl's suspension.
export const trailerTyreRadius = 0.32
// ST175/80-13, the standard Abode wheel. The caster and cradle share the
// same approach and lift curves so all three tires stay planted at hookup.
export const camperTyreRadius = (13 * 25.4 / 2 + 175 * 0.8) / 1000
const halfPi = Math.PI / 2
const { smoothstep, lerp } = T.MathUtils
export const trailerApproach = fit => 1.8 * (1 - smoothstep(fit, 0.25, 0.67))
export const trailerLift = fit => 0.104 * (1 - smoothstep(fit, 0.67, 0.8))
const black = 0x191d21, charcoal = 0x343a42, steel = 0x727a81, zinc = 0xb8bfc4
const bright = 0xe1e4e5, ivory = 0xeee9dc, amber = 0xf1a423
const circuits = [0xeeeeea, 0x81462a, 0xffcf32, 0x459047]
const vector = (x, y, z) => new T.Vector3(x, y, z)
const outline = (points) => new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))

function plate(shape, depth) {
  return new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 5 })
    .translate(0, 0, -depth / 2)
}

function lathe(profile, n = 48) {
  return new T.LatheGeometry(profile.map(([r, z]) => new T.Vector2(r, z)), n).rotateX(halfPi)
}

// One draw per moving assembly. Each wheel shares the same finished buffers.
function batch(name, build, metalness = 0.38, roughness = 0.43) {
  const pieces = []
  // Every add emits complete, unindexed triangles. Record service boundaries
  // before merging so inspection can spread a batch without splitting Park.
  const ranges = []
  let count = 0
  function part(name, ...offset) {
    ranges.push({ end: count, assembly: { section: 'towFrame', name, offset } })
  }
  function add(color, geometry, x = 0, y = 0, z = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.deleteAttribute('uv')
    g.translate(x, y, z)
    const tint = new T.Color(color).multiplyScalar(65535)
    const rgb = new Uint16Array(g.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3, true))
    pieces.push(g)
    count += g.attributes.position.count
    if (ranges.length) ranges.at(-1).end = count
  }
  function box(color, x, y, z, w, h, d, r = 0) {
    add(color, r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), x, y, z)
  }
  function bolt(color, x, y, z, r, length, axis = 'z', n = 10) {
    const g = new T.CylinderGeometry(r, r, length, n)
    if (axis === 'z') g.rotateX(halfPi)
    if (axis === 'x') g.rotateZ(halfPi)
    add(color, g, x, y, z)
  }
  function beam(color, a, b, width, height) {
    const from = vector(...a), to = vector(...b)
    const g = new T.BoxGeometry(from.distanceTo(to), height, width)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(vector(1, 0, 0), to.clone().sub(from).normalize()))
    add(color, g, ...from.lerp(to, 0.5).toArray())
  }
  function tube(color, points, radius) {
    const path = new T.CatmullRomCurve3(points.map((v) => vector(...v)))
    add(color, new T.TubeGeometry(path, points.length * 2, radius, 6))
  }
  build({ add, box, bolt, beam, tube, part })
  const geometry = mergeGeometries(pieces).scale(0.001, 0.001, 0.001)
  if (ranges.length) geometry.userData.pieces = ranges
  for (const part of pieces) part.dispose()
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, metalness, roughness }))
  mesh.name = name
  return mesh
}

const rimName = 'Vented steel rim, five lugs and bearing cap'

function roadWheel(camper) {
  const wheel = new T.Group()
  const rim = camper ? 13 * 25.4 / (2 * 180) : 1
  const width = camper ? 87.5 / 96 : 1
  const rimColor = camper ? 0xf3f4f3 : ivory
  const pitch = camper ? 57.15 : 57
  const side = [[315, 0], [315, 69], [310, 78], [298, 87], [268, 95], [253, 96],
    [243, 95], [240, 96], [237, 95], [210, 87], [199, 83], [190, 78], [181, 77]]
  if (camper) {
    // Keep the original tread relief, with the tire bead on the smaller rim.
    for (const point of side) {
      point[0] -= 1000 * (trailerTyreRadius - camperTyreRadius)
      point[1] *= width
    }
  }
  wheel.add(batch('Grooved trailer radial', ({ add }) => {
    add(0x242529, lathe([...side.slice(1).reverse().map(([r, z]) => [r, -z]), ...side], 64))
    for (let i = 0; i < 52; i++) {
      const a = i * 2 * Math.PI / 52
      for (const z of [-59, -20, 20, 59]) {
        const g = new T.BoxGeometry(10, camper ? 32 : 35, 33 * width)
        // Keep the skewed outer shoulder inside the nominal rolling radius.
        const radius = side[0][0] - (Math.abs(z) > 30 ? 2 : 0.6)
        g.rotateX(Math.sign(z) * 0.13).translate(radius, 0, z * width)
        add(0x313136, g.rotateZ(a + (z < 0 ? 0.04 : 0)))
      }
    }
  }, 0.02, 0.86))

  wheel.add(batch(rimName, ({ add, bolt, part }) => {
    part('Left wheel hub', 0, -0.4, 0.14)
    bolt(charcoal, 0, 0, camper ? 1 : -8, camper ? 75 : 160, camper ? 72 : 54, 'z', 40)
    if (camper) bolt(steel, 0, 0, -70, 39, 74, 'z', 22)
    part('Left steel rim and valve stem', 0, -0.4, 0.42)
    add(rimColor, lathe([[182, -78], [191, -80], [195, -75], [191, -69], [186, -68],
      [185, 68], [192, 70], [195, 75], [189, 80], [182, 78], [176, 71], [171, 56],
      [158, 40], [148, 37], [144, 43], [141, 48], [155, 25], [168, 31], [177, -71], [182, -78]]).scale(rim, rim, width))
    bolt(black, 151 * rim, 0, 62 * width, 5, 35)
    const disc = new T.Shape()
    disc.absarc(0, 0, 143 * rim, 0, 2 * Math.PI, false)
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4
      const vent = new T.Path()
      vent.absarc(108 * rim * Math.cos(a), 108 * rim * Math.sin(a), 21 * rim, 0, 2 * Math.PI, true)
      disc.holes.push(vent)
    }
    add(rimColor, plate(disc, 8), 0, 0, 44 * width)
    add(rimColor, lathe([[82, 47 * width], [76, 54], [72, 60], [66, 62], [39, 62], [32, 59], [32, 47]]))
    part('Left lug nuts', 0, -0.4, 1.16)
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4
      const x = pitch * Math.cos(a), y = pitch * Math.sin(a)
      bolt(steel, x, y, 62, 13, 4)
      bolt(zinc, x, y, 71, 10.5, 16, 'z', 6)
      bolt(charcoal, x, y, 80, 6, 4)
    }
    part('Left bearing cap', 0, -0.4, 1.37)
    bolt(steel, 0, 0, 64, 36, 33, 'z', 28)
    bolt(zinc, 0, 0, 84, 30, 15, 'z', 28)
    bolt(bright, 0, 0, 92, 25, 3, 'z', 28)
  }))
  return wheel
}

function oppositeWheel(left) {
  const right = left.clone()
  // Share the attribute buffers like the tires, but mirror the service
  // names and world-space offsets independently of wheel rotation.
  const rim = right.getObjectByName(rimName)
  const geometry = new T.BufferGeometry()
  for (const [key, attr] of Object.entries(rim.geometry.attributes)) geometry.setAttribute(key, attr)
  geometry.userData.pieces = rim.geometry.userData.pieces.map(({ end, assembly }) => {
    const [x, y, z] = assembly.offset
    return { end, assembly: { ...assembly, name: assembly.name.replace(/^Left /, 'Right '), offset: [x, y, -z] } }
  })
  rim.geometry = geometry
  right.rotation.y = Math.PI
  return right
}

function guards({ add, box, bolt, beam, tube, part }, s, side) {
  part(side + ' fender', 0, 0.25, s * 0.66)
  // A rolled steel crown with a flanged outer lip and raised step ribs.
  const top = [[-472, 310], [-463, 416], [-294, 668], [-242, 709], [-199, 718],
    [199, 718], [242, 709], [294, 668], [463, 416], [472, 310]]
  const path = outline(top)
  path.lineTo(358, 310)
  path.absarc(0, 310, 358, 0, Math.PI, false)
  path.lineTo(-472, 310)
  add(zinc, plate(path, 12), 2540, 0, s * 1002)
  for (let i = 1; i < top.length; i++) {
    const edge = ([x, y]) => [2540 + x, y, s * 883]
    beam(zinc, edge(top[i - 1]), edge(top[i]), 232, 12)
  }
  tube(bright, top.map(([x, y]) => [2540 + x, y, s * 1006]), 5)
  for (let n = -2; n <= 2; n++) box(steel, 2540, 726, s * (887 + n * 36), 340, 4, 11)
  for (const d of [-1, 1]) {
    const x = 2540 + d * 405
    box(steel, x, 339, s * 866, 55, 44, 215)
    box(charcoal, x, 389, s * 1009, 81, 42, 6, 3)
    box(d > 0 ? 0xae161c : amber, x, 389, s * 1013, 71, 32, 5, 2)
    for (const dx of [-32, 32]) bolt(steel, x + dx, 334, s * 1010, 7, 5, 'z', 6)
  }
  part(side + ' mud flap', 0.29, 0.25, s * 0.66)
  box(black, 2986, 228, s * 882, 10, 204, 216)
  box(steel, 2994, 314, s * 882, 6, 30, 216)
  for (const z of [808, 882, 956]) bolt(zinc, 2998, 314, z * s, 7, 5, 'x', 6)
}

function runningGear(tools) {
  const { box, beam, bolt, part, tube } = tools
  part('Welded A-frame and deck supports', 0, 0, 0)
  for (const x of [1150, 1680, 2180, 2860, 3310, 3605]) box(steel, x, 354, 0, 50, 68, 1420)
  for (const s of [-1, 1]) {
    const z = s * 658
    box(steel, 2370, 341, z, 2510, 96, 65)
    beam(zinc, [102, 414, 15 * s], [1375, 340, z], 61, 92)
    for (const x of [2060, 3020]) {
      box(steel, x, 276, z, 87, 117, 68)
      bolt(zinc, x, 242, z, 14, 94, 'z', 6)
    }
  }
  box(steel, 815, 366, 0, 60, 67, 735)
  box(zinc, 280, 449, 0, 253, 6, 135, 3)
  box(amber, 262, 453, 0, 109, 2, 70)
  for (let i = 0; i < 4; i++) box(charcoal, 234 + i * 16, 455, 0, 7, 2, 55)
  // The fixed feed stays with the frame when the coupler comes off.
  part('Frame lighting lead', 0, -0.36, 0.34)
  tube(black, [[193, 427, 62], [302, 418, 114], [730, 393, 332], [1135, 378, 540]], 7)
  part('Trailer axle and spindles', 0, -0.4, 0)
  bolt(charcoal, 2540, 281, 0, 32, 1570, 'z', 20)
  for (const s of [-1, 1]) {
    bolt(steel, 2540, 301, 753 * s, 33, 74)
    bolt(charcoal, 2540, 320, 795 * s, 49, 45)
  }
  for (const s of [-1, 1]) {
    const side = s > 0 ? 'Left' : 'Right'
    const z = s * 658
    // Laminated leaf pack and square U-bolt saddles below the axle tube.
    part(side + ' leaf spring pack', 0, -0.59, s * 0.08)
    for (let i = 0; i < 4; i++) {
      const r = 480 - 64 * i
      const p = (x) => [2540 + x, 227 + 22 * (x / 480) ** 2 - 9 * i, z]
      for (let n = -3; n < 3; n++) beam(charcoal, p(r * n / 3), p(r * (n + 1) / 3), 52, 8)
    }
    part(side + ' U-bolts and saddle', 0, -0.755, s * 0.08)
    box(steel, 2540, 240, z, 86, 18, 67)
    box(zinc, 2540, 191, z, 116, 10, 81)
    for (const x of [2499, 2581]) {
      for (const dz of [-32, 32]) bolt(zinc, x, 243, z + dz, 5, 136, 'y')
    }
    guards(tools, s, side)
  }
}


// Screw-down handwheel coupler, S-hook eyes and a rolled lifting handle.
// https://www.uhaul.com/Tips/how-to-hook-up-a-u-haul-trailer-1/
function tongue({ add, box, bolt, tube }) {
  box(zinc, 121, 445, 0, 210, 83, 89, 8)
  add(steel, new T.SphereGeometry(38, 20, 10, 0, 2 * Math.PI, 0, 1.97), 0, 457, 0)
  add(zinc, new T.TorusGeometry(36, 4, 6, 20).rotateX(halfPi), 0, 443, 0)
  box(zinc, 66, 466, 0, 125, 47, 72, 10)
  bolt(charcoal, 54, 494, 0, 15, 14, 'y')
  bolt(steel, 54, 519, 0, 7, 54, 'y')
  for (const s of [-1, 1]) {
    for (const x of [103, 173]) bolt(charcoal, x, 443, 47 * s, 11, 9, 'z', 6)
    add(zinc, new T.TorusGeometry(15, 5, 6, 14), 192, 389, 61 * s)
  }
  tube(bright, [[101, 483, 0], [112, 532, 0], [129, 545, 0], [223, 545, 0], [236, 519, 0], [236, 445, 0]], 7)
  bolt(black, 173, 545, 0, 11, 82, 'x')
}

function handwheel({ add, bolt }) {
  add(charcoal, new T.TorusGeometry(34, 7, 8, 20).rotateX(halfPi))
  bolt(steel, 0, 0, 0, 15, 25, 'y', 12)
  bolt(bright, 0, 13, 0, 9, 5, 'y', 6)
  for (let i = 0; i < 3; i++) add(steel, new T.BoxGeometry(68, 7, 6).rotateY(i * Math.PI / 3))
}

function mount({ add, box, bolt }) {
  // Adjustable rise sleeve and chromed 50.8 mm ball.
  box(black, 2398, 382, 0, 93, 86, 86, 4)
  box(charcoal, 2492, 389, 0, 277, 23, 86, 6)
  bolt(zinc, 2398, 377, 0, 10, 103, 'z', 8)
  bolt(zinc, 2580, 373, 0, 25, 8, 'y', 24)
  bolt(steel, 2580, 355, 0, 23, 27, 'y', 6)
  bolt(bright, 2580, 411, 0, 26, 20, 'y', 28)
  bolt(zinc, 2580, 427, 0, 16, 17, 'y', 20)
  add(bright, new T.SphereGeometry(25.4, 24, 16), 2580, 457, 0)
}

function drawbar({ add, box }) {
  // 50.4 mm square shank in the 50.8 mm CURT bore. Drilled to share
  // curtHitch.js's 5/8-inch pin center at x=2.173.
  const shank = outline([[2094, -25.2], [2428, -25.2], [2428, 25.2], [2094, 25.2]])
  const pin = new T.Path()
  pin.absarc(2173, 0, 8.25, 0, 2 * Math.PI, true)
  shank.holes.push(pin)
  add(black, plate(shank, 50.4))
  box(black, 2398, 0, 0, 64, 62, 62, 3)
  for (const s of [-1, 1]) {
    box(amber, 2329, 0, 25.8 * s, 53, 22, 1)
    box(black, 2329, 0, 26.5 * s, 35, 9, 1)
  }
}

function socket({ box, tube, bolt }) {
  // Vehicle-side RAV4 converter pigtail and 4-flat socket. The trailer
  // uses the combined stop/turn feeds, tail lamp feed and ground.
  // https://www.curtmfg.com/56434
  tube(black, [[2040, 315, 299], [2138, 279, 241], [2152, 228, 158], [2216, 230, 131]], 7)
  box(steel, 2163, 212, 80, 44, 7, 116)
  box(steel, 2197, 212, 128, 78, 7, 45)
  box(black, 2247, 230, 131, 64, 25, 51, 4)
  box(steel, 2226, 225, 131, 9, 34, 57, 4)
  for (let i = 0; i < 4; i++) {
    const z = 116 + i * 10
    bolt(circuits[i], 2203, 230, z, 2.6, 34, 'x')
    bolt(i === 0 ? bright : black, 2279, 230, z, 3.2, i === 0 ? 14 : 3, 'x')
  }
}

function plug({ box, bolt }) {
  box(black, 20, 0, 0, 41, 22, 48, 4)
  for (const x of [10, 18, 26]) box(charcoal, x, 0, 0, 3, 25, 50, 1.5)
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * 10
    bolt(i === 0 ? black : bright, 0, 0, z, 3, i === 0 ? 3 : 18, 'x')
    bolt(circuits[i], 57, 0, z, 3, 37, 'x')
  }
  box(charcoal, 81, 0, 0, 19, 17, 42, 4)
}

// Move the links and cable segments without generating new geometry as
// the trailer turns. Both attachment points are resolved in Pearl's frame.
function flexibleConnections(adapter, chassis) {
  const leads = new T.Group()
  leads.name = 'Tongue connections'
  const count = 25
  const links = new T.InstancedMesh(
    new T.TorusGeometry(0.012, 0.0031, 5, 12).scale(1.55, 0.83, 1),
    new T.MeshStandardMaterial({ color: zinc, metalness: 0.65, roughness: 0.3 }), count * 2,
  )
  const cable = new T.InstancedMesh(
    new T.CylinderGeometry(0.007, 0.007, 1, 8).rotateZ(halfPi),
    new T.MeshStandardMaterial({ color: black, roughness: 0.76 }), count,
  )
  links.name = 'Crossed safety chains'
  cable.name = 'Trailer lighting loom'
  const connector = batch('Four-flat trailer plug', plug, 0.15)
  leads.add(links, cable, connector)
  const hooks = [-1, 1].map(() => {
    const hook = batch('Safety S-hook', ({ tube }) => {
      tube(zinc, [[-17, -4, 0], [-20, 5, 0], [-13, 14, 0], [1, 10, 0],
        [3, -2, 0], [7, -9, 0], [20, -8, 0], [22, 1, 0], [17, 6, 0]], 4)
    })
    leads.add(hook)
    return hook
  })
  const curve = new T.CatmullRomCurve3(Array.from({ length: 5 }, () => vector()))
  const [start, neck, bend, tail, end] = curve.points
  const a = vector(), b = vector(), delta = vector()
  const axis = vector(1, 0, 0)
  const transform = new T.Object3D()
  for (const mesh of [links, cable]) {
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
  }
  function route(mesh, offset) {
    a.copy(start)
    for (let i = 0; i < count; i++) {
      curve.getPoint((i + 1) / count, b)
      delta.subVectors(b, a)
      const length = delta.length()
      transform.position.copy(a).lerp(b, 0.5)
      transform.quaternion.setFromUnitVectors(axis, delta.normalize())
      if (mesh === links) transform.rotateX(i % 2 ? halfPi : 0)
      transform.scale.x = mesh === links ? (length + 0.007) / 0.0372 : length + 0.002
      transform.updateMatrix()
      mesh.setMatrixAt(offset + i, transform.matrix)
      a.copy(b)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
  return (fit, ride, yaw) => {
    // The hooks and plug travel with the tongue until it seats on the
    // ball. Then the vehicle ends stay still while the tongue pivots.
    const stowed = fit < 0.8
    const parent = stowed ? chassis : adapter
    if (leads.parent !== parent) {
      parent.add(leads)
      leads.position.x = stowed ? -2.58 : 0
    }
    if (stowed) yaw = 0
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const anchor = (x, z, y) => end.set(2.58 + c * x + s * z, y, c * z - s * x)
    for (const side of [-1, 1]) {
      const t = smoothstep(fit, side < 0 ? 0.82 : 0.86, side < 0 ? 0.89 : 0.93)
      anchor(0.192, -0.061 * side, 0.38)
      const hook = hooks[side < 0 ? 0 : 1]
      hook.position.set(lerp(2.825, 2.14, t), lerp(0.457, 0.196 + ride, t), side * lerp(0.088, 0.055, t))
      start.copy(hook.position)
      start.x += 0.015
      neck.copy(start).lerp(end, 0.24)
      neck.x = lerp(2.776, neck.x, t)
      neck.y = lerp(0.295, Math.max(0.026, start.y - 0.051), t)
      neck.z = side * lerp(0.141, 0.094, t)
      bend.copy(start).lerp(end, 0.50)
      bend.x = lerp(2.69, bend.x, t)
      bend.y = lerp(0.186, Math.max(0.031, start.y - 0.049), t)
      bend.z = side * lerp(0.052, 0.087, t)
      tail.copy(start).lerp(end, 0.75)
      tail.y = 0.235 + ride * t * 0.55 + 0.016 * side
      tail.z = lerp(-side * 0.081, tail.z, t)
      route(links, side < 0 ? 0 : count)
    }
    const t = smoothstep(fit, 0.92, 0.995)
    connector.position.set(lerp(2.818, 2.279, t), lerp(0.468, 0.23 + ride, t), lerp(0.095, 0.131, t))
    start.copy(connector.position)
    start.x += 0.089
    anchor(0.193, 0.062, 0.427)
    neck.copy(start).lerp(end, 0.2)
    neck.z += 0.018
    bend.copy(start).lerp(end, 0.5)
    bend.y = 0.24 + ride * t * 0.52
    bend.z += 0.101
    tail.copy(end).lerp(bend, 0.38)
    route(cable, 0)
  }
}

export function makeTrailerChassis(camper = false) {
  const adapter = new T.Group(), chassis = new T.Group()
  adapter.name = 'CURT adjustable ball mount and lighting connection'
  chassis.name = camper ? 'Abode aluminum chassis' : 'AV single axle trailer running gear'
  const post = batch('Rise post', ({ box, bolt }) => {
    box(charcoal, 2398, 500, 0, 59, 1000, 59, 3)
    for (let i = 1; i <= 6; i++) bolt(black, 2398, i * 139, 0, 11, 60)
  })
  const head = batch('Two-inch hitch ball and locking saddle', mount)
  const receiver = batch('Receiver shank', drawbar)
  const pin = batch('Receiver pin and retainer', ({ bolt, tube }) => {
    bolt(zinc, 2173, 0, 0, 7.9, 106, 'z', 16)
    bolt(steel, 2173, 0, -49, 12, 16)
    tube(bright, [[2170, 17, 43], [2170, -12, 43], [2175, -17, 43], [2184, -12, 43], [2180, 18, 43]], 2)
  })
  const port = batch('CURT 56434 four-flat socket', socket, 0.2)
  adapter.add(receiver, post, pin, head, port)
  const wire = flexibleConnections(adapter, chassis)
  const left = roadWheel(camper)
  const right = oppositeWheel(left)
  left.name = 'Left trailer wheel'
  right.name = 'Right trailer wheel'
  const radius = camper ? camperTyreRadius : trailerTyreRadius
  const track = camper ? 0.895 : 0.884
  left.position.set(axle, radius, track)
  right.position.set(axle, radius, -track)
  const frame = batch('A-frame, axle and fenders', camper ? camperGear : runningGear)
  chassis.add(frame, left, right)
  let lock
  if (camper) lock = camperTongue(chassis, batch, radius)
  else {
    const wheel = batch('Coupler handwheel', handwheel)
    chassis.add(batch('AV socket and lifting handle', tongue), wheel)
    lock = (_, clamp) => {
      wheel.position.set(0.054, 0.537 - 0.024 * clamp, 0)
      wheel.rotation.y = -6 * Math.PI * clamp
    }
  }

  let lastFit, lastRide, lastYaw
  function update({ fit = 1, ride = 0, yaw = 0, roll = 0 }) {
    left.rotation.z = roll
    right.rotation.z = -roll
    if (fit === lastFit && ride === lastRide && yaw === lastYaw) return
    lastFit = fit
    lastRide = ride
    lastYaw = yaw
    adapter.visible = fit > 0
    const slide = 0.295 * (1 - smoothstep(fit, 0.005, 0.177))
    const axis = 0.232 + ride
    head.position.x = slide
    receiver.position.set(slide, axis, 0)
    post.position.set(slide, axis, 0)
    post.scale.y = 0.405 - axis
    pin.visible = fit > 0.178
    pin.position.set(0, axis, 0.135 * (1 - smoothstep(fit, 0.178, 0.245)))
    port.position.y = ride
    lock(fit, smoothstep(fit, 0.80, 0.864), trailerApproach(fit), trailerLift(fit))
    wire(fit, ride, yaw)
  }
  update({ fit: 0 })
  return { adapter, chassis, update }
}
