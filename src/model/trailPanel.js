import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const black = 0x17191c,
  graphite = 0x30343a,
  steel = 0xa8b1b7
const red = 0xdc1c19,
  rim = 0xff3530,
  emboss = 0xbc1414
const turn = Math.PI * 2
const tilt = -0.35
const origin = [1.365, 1.43, 0.817]

// Rounded slots cut through both faces, including the material around the handles.
function slot(shape, x, y, w, h, radius = Math.min(w, h) / 2) {
  const a = w / 2,
    b = h / 2,
    r = radius
  const p = new T.Path()
  p.moveTo(x - a + r, y - b)
  p.lineTo(x + a - r, y - b)
  p.quadraticCurveTo(x + a, y - b, x + a, y - b + r)
  p.lineTo(x + a, y + b - r)
  p.quadraticCurveTo(x + a, y + b, x + a - r, y + b)
  p.lineTo(x - a + r, y + b)
  p.quadraticCurveTo(x - a, y + b, x - a, y + b - r)
  p.lineTo(x - a, y - b + r)
  p.quadraticCurveTo(x - a, y - b, x - a + r, y - b)
  shape.holes.push(p)
}
function sheet(profile, depth, bevel = 0) {
  return new T.ExtrudeGeometry(profile, {
    depth,
    bevelEnabled: !!bevel,
    bevelSegments: 2,
    bevelThickness: bevel,
    bevelSize: bevel,
    curveSegments: 5,
  })
}

// Batch each removable component by finish and bake its local millimetre datum.
function casting(name, offset, build, metalness) {
  const parts = []
  function add(color, g, x = 0, y = 0, z = 0) {
    if (g.index) g = g.toNonIndexed()
    g.translate(x, y, z)
    g.deleteAttribute('uv')
    const tint = new T.Color(color).multiplyScalar(65535)
    const rgb = new Uint16Array(g.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3, true))
    parts.push(g)
  }
  const bar = (color, x, y, z, w, h, d, r = 0, angle = 0) => {
    const g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d)
    add(color, g.rotateZ(angle), x, y, z)
  }
  const pin = (color, x, y, z, r, d, n = 16) =>
    add(color, new T.CylinderGeometry(r, r, d, n).rotateX(Math.PI / 2), x, y, z)
  build({ add, bar, pin })
  const geometry = mergeGeometries(parts).scale(0.001, 0.001, 0.001)
  for (const g of parts) g.dispose()
  const mesh = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, metalness, roughness: 0.43 }),
  )
  mesh.name = name
  mesh.userData.trailPart = { section: 'trailPanel', name, offset }
  return mesh
}

const clamps = [1170, 1460]
function bracket({ add, bar, pin }) {
  // The top channel clamps through the rear pair of Prinsu side rail slots.
  const channel = new T.Shape()
  channel.moveTo(1128, 1704)
  channel.lineTo(1128, 1763)
  channel.lineTo(1508, 1763)
  channel.quadraticCurveTo(1535, 1763, 1535, 1738)
  channel.lineTo(1535, 1704)
  channel.closePath()
  for (const x of [1222, 1308, 1394, 1480]) slot(channel, x, 1744, 66, 10)
  add(graphite, sheet(channel, 5), 0, 0, 637)
  for (const x of clamps) {
    pin(black, x, 1744, 635, 11, 10)
    pin(steel, x, 1744, 643, 9, 3)
    pin(black, x, 1744, 647, 6, 5, 6)
    const bend = (y, z, Y, Z) => {
      const angle = Math.atan2(Z - z, Y - y)
      add(
        black,
        new T.BoxGeometry(46, Math.hypot(Y - y, Z - z) + 2, 6).rotateX(angle),
        x,
        (Y + y) / 2,
        (Z + z) / 2,
      )
    }
    bend(1707, 640, 1683, 718)
    bend(1683, 718, 1587, 753)
  }
  bar(black, 1320, 1707, 639, 374, 5, 7)
}

const holes = [
  [1170 - 1365, 180],
  [1460 - 1365, 180],
]
function panel({ add, pin }) {
  const p = new T.Shape()
  p.moveTo(-227, 210)
  p.lineTo(128, 210)
  p.quadraticCurveTo(148, 210, 151, 191)
  p.lineTo(156, 150)
  p.lineTo(201, 150)
  p.quadraticCurveTo(226, 150, 238, 126)
  p.lineTo(382, -123)
  p.quadraticCurveTo(415, -194, 343, -194)
  p.lineTo(-132, -194)
  p.quadraticCurveTo(-201, -194, -207, -139)
  p.lineTo(-232, 183)
  p.quadraticCurveTo(-234, 210, -227, 210)
  for (const [x, y] of holes) slot(p, x, y, 11, 37)
  for (const y of [183, 198]) slot(p, -50, y, 230, 4)
  for (const y of [104, 130]) {
    slot(p, -105, y, 185, 6)
    slot(p, 123, y, 165, 6)
  }
  for (const y of [-166, -143]) {
    slot(p, -54, y, 214, 7)
    slot(p, 207, y, 247, 7)
  }
  for (const x of [-157, -93, 134, 198]) {
    for (const y of [-82, 53]) slot(p, x, y, 10, 49)
  }
  for (const y of [-121, -29, 0]) {
    slot(p, -122, y, 145, 7)
    slot(p, 178, y, 171, 7)
  }
  for (const x of [-36, 0, 36]) for (const y of [-38, 0, 38]) slot(p, x, y, 14, 8)
  // Lower standoffs brace the panel against the fixed quarter glass.
  for (const x of [-122, 120]) {
    pin(black, x, -137, -19, 11, 34)
    pin(0x121419, x, -137, -37, 16, 5)
  }
  add(0x23262b, sheet(p, 4), 0, 0, -2)
}

function bolts({ pin }) {
  for (const [x, y] of holes) {
    pin(steel, x, y, -4, 4, 22)
    pin(steel, x, y, 4, 10, 3)
    pin(black, x, y, 8, 7, 6, 6)
    pin(steel, x, y, 11, 3, 1, 6)
  }
}

function mount({ pin, bar }) {
  bar(graphite, 0, 0, 7, 99, 99, 10, 4)
  for (const x of [-36, 36])
    for (const y of [-38, 38]) {
      pin(steel, x, y, 13, 7, 3)
      pin(black, x, y, 17, 5, 5, 6)
    }
  pin(black, 0, 0, 19, 49, 14, 28)
  pin(steel, 0, 0, 66, 18, 80, 24)
  pin(graphite, 0, 0, 104, 22, 6)
}

function can({ add, bar }) {
  // Moulded flats and corner notches follow the outline of a flat fuel pack.
  // Both handles and the central lock are openings through the entire body.
  // prettier-ignore
  const p = new T.Shape([
    [-146,-123],[-130,-153],[-62,-153],[-46,-135],[41,-135],[58,-153],
    [124,-153],[147,-130],[147,-68],[136,-55],[136,54],[147,68],[147,134],
    [119,166],[-45,166],[-66,146],[-104,146],[-146,132],
  ].map(([x,y])=>new T.Vector2(x,y)))
  slot(p, 9, 137, 116, 32, 12)
  slot(p, 107, 0, 33, 123, 13)
  p.holes.push(new T.Path().absarc(0, 0, 36, 0, turn, true))
  add(red, sheet(p, 79, 8), 0, 0, 34)
  add(emboss, sheet(p, 2, 9), 0, 0, 72)
  add(emboss, new T.TorusGeometry(48, 3, 6, 32), 0, 0, 120)
  // Small raised lettering strokes, mould lines and diagonal stiffeners.
  for (const s of [-1, 1]) {
    bar(rim, -130, s * 70, 120, 10, 105, 6, 3)
    bar(rim, 9, s * 97, 120, 105, 7, 5, 2)
    bar(emboss, -73, s * 65, 120, 64, 8, 4, 2, s * 0.68)
    bar(emboss, 75, s * 80, 120, 40, 8, 4, 2, s * 0.8)
  }
  for (const y of [-70, -76, -82]) bar(emboss, 0, y, 120.6, y === -70 ? 59 : 87, 2, 1)
  // Angled filler neck.
  add(red, new T.CylinderGeometry(29, 34, 38, 24).rotateZ(0.24), -115, 144, 73)
}

function fillerCap({ add }) {
  const band = (color, r, h, y) => add(color, new T.CylinderGeometry(r, r, h, 28), 0, y, 0)
  band(black, 32, 29, 0)
  band(graphite, 34, 5, -13)
  band(0x22252a, 28, 2, 15)
  for (let i = 0; i < 24; i++) {
    const a = (turn * i) / 24
    add(0x383b3e, new T.BoxGeometry(3.6, 23, 3).rotateY(a), 32 * Math.sin(a), 1, 32 * Math.cos(a))
  }
}

function lock({ pin, bar }) {
  pin(black, 0, 0, 112, 33, 16, 32)
  pin(graphite, 0, 0, 121, 46, 7, 32)
  pin(black, 0, 0, 129, 34, 10, 32)
  bar(black, 0, 0, 146, 32, 109, 32, 8, -0.32)
  bar(graphite, 0, 0, 162, 18, 94, 4, 2, -0.32)
  pin(steel, 0, 0, 166, 9, 4)
  bar(black, 0, 0, 169, 3, 11, 2)
}

export function makeTrailPanel() {
  const root = new T.Group()
  root.name = 'Prinsu side carrier'
  const frame = new T.Group()
  frame.position.set(...origin)
  frame.rotation.x = tilt
  root.add(frame)
  const stages = []
  function part(
    name,
    build,
    offset,
    start,
    end,
    distance,
    metal = 0.32,
    parent = frame,
    home = [0, 0, 0],
  ) {
    const piece = casting(name, offset, build, metal)
    parent.add(piece)
    stages.push({ piece, start, end, distance, home: new T.Vector3(...home) })
    return piece
  }
  // Centre the bracket before scaling so its first motion stays outside the body.
  const hanger = part(
    'Prinsu quarter panel bracket',
    bracket,
    [0.3, 2.17, 0.8],
    0.36,
    0.58,
    0.18,
    0.42,
    root,
    [1.32, 1.68, 0.68],
  )
  hanger.geometry.translate(-1.32, -1.68, -0.68)
  part('Slotted accessory panel', panel, [0.35, 2.2, 1.13], 0.45, 0.7, 0.32)
  part('Panel mounting bolts', bolts, [0.35, 2.2, 1.34], 0.62, 0.76, 0.19, 0.6)
  part('Fuel pack mount', mount, [0.35, 2.2, 1.28], 0.59, 0.76, 0.39)
  part('Red fuel pack', can, [0.35, 2.2, 1.46], 0.66, 0.93, 0.54, 0.03)
  const cap = part(
    'Fuel pack cap',
    fillerCap,
    [0.35, 2.42, 1.46],
    0.66,
    0.93,
    0.54,
    0.1,
    frame,
    [-0.122, 0.17, 0.073],
  )
  cap.rotation.z = 0.24
  const knob = part('Quarter-turn fuel pack lock', lock, [0.35, 2.2, 1.68], 0.8, 0.96, 0.51, 0.16)
  function update(progress) {
    root.visible = progress > 0.36
    knob.rotation.z = (Math.PI / 2) * (1 - T.MathUtils.smoothstep(progress, 0.95, 1))
    for (const { piece, start, end, distance, home } of stages) {
      const t = T.MathUtils.smoothstep(progress, start, end)
      piece.visible = t > 0
      piece.position.copy(home)
      piece.position.z += distance * (1 - t)
      piece.scale.setScalar(T.MathUtils.smoothstep(t, 0, 0.13))
    }
  }
  update(0)
  return { root, update }
}
