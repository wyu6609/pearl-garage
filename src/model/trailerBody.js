import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { trailerWrap, printFace } from './trailerWrap.js'

// Ball-relative metres. Interior dimensions and rear aperture follow the AV.
// https://www.uhaul.com/Trailers/5x8-Cargo-Trailer-Rental/AV/
const zinc = 0xb7bec0, steel = 0x768087, rubber = 0x252728
const white = 0xf8f8f4, amber = 0xe75e05, red = 0xa50814
const halfPi = Math.PI / 2
const sides = [-1, 1]

// Batch each independently moving panel, including paint, fasteners and vinyl.
// Unprinted faces sample the empty white corner of the shared wrap texture.
function batch(parent, name, material, draw) {
  const parts = []
  // Preserve the material batches in Park. Inspection can move each
  // contiguous range and reunite the finishes of the same service part.
  const pieces = []
  let vertices = 0
  function part(section, name, ...offset) {
    pieces.push({ assembly: { section, name, offset }, end: vertices })
  }
  function deck(name, ...offset) {
    part('towBox', name, ...offset)
    pieces.at(-1).assembly.deck = true
  }
  function add(geometry, color, xyz, print = false) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.translate(...xyz)
    const c = new T.Color(color)
    const { uv, position } = g.attributes
    const tint = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
    for (let i = 0; i < tint.count; i++) {
      tint.setXYZ(i, c.r, c.g, c.b)
      if (!print) uv.setXY(i, 0.85, 0.16)
    }
    g.setAttribute('color', tint)
    parts.push(g)
    vertices += position.count
    if (pieces.length) pieces.at(-1).end = vertices
  }
  function box(color, xyz, size, radius = 0) {
    add(radius ? new RoundedBoxGeometry(...size, 1, radius) : new T.BoxGeometry(...size), color, xyz)
  }
  function rivet(xyz, axis = 'x', radius = 0.006, length = 0.005, color = zinc) {
    const g = new T.CylinderGeometry(radius, radius, length, 8)
    if (axis === 'x') g.rotateZ(halfPi)
    if (axis === 'z') g.rotateX(halfPi)
    add(g, color, xyz)
  }
  function decal(key, xyz, angle, ...dimensions) {
    add(printFace(key, ...dimensions).rotateY(angle), 0xffffff, xyz, true)
  }
  draw({ add, box, rivet, decal, part, deck })
  const mesh = new T.Mesh(mergeGeometries(parts), material)
  if (pieces.length) mesh.geometry.userData.pieces = pieces
  mesh.name = name
  mesh.userData.trailerBody = true
  parent.add(mesh)
  for (const geometry of parts) geometry.dispose()
  return mesh
}

// Wrap both front corners continuously. The inner contour leaves a real
// cavity and an open back, even when looking in at a shallow angle.
function sheet(low, high, hollow = false) {
  const s = new T.Shape()
  s.moveTo(3.6, 0.765)
  s.lineTo(1.2, 0.765)
  s.absarc(1.2, 0.645, 0.12, halfPi, Math.PI, false)
  s.lineTo(1.08, -0.645)
  s.absarc(1.2, -0.645, 0.12, Math.PI, 3 * halfPi, false)
  s.lineTo(3.6, -0.765)
  if (hollow) {
    s.lineTo(3.6, -0.711)
    s.lineTo(1.2, -0.711)
    s.absarc(1.2, -0.645, 0.066, 3 * halfPi, Math.PI, true)
    s.lineTo(1.134, 0.645)
    s.absarc(1.2, 0.645, 0.066, Math.PI, halfPi, true)
    s.lineTo(3.6, 0.711)
  }
  s.closePath()
  return new T.ExtrudeGeometry(s, {
    bevelEnabled: false, depth: high - low, curveSegments: 5,
  }).rotateX(halfPi).translate(0, high, 0)
}

const hand = (s) => s > 0 ? 'Left' : 'Right'
function shell({ add, box, decal, rivet, part, deck }) {
  const walls = () => part('towBox', 'Wrapped front and side walls', 0, 0.3, 0)
  const roof = () => part('towBox', 'Aluminum roof and seams', 0, 0.85, 0)
  deck('Steel deck pan', 0, -0.09, 0)
  add(sheet(0.39, 0.47), steel, [0, 0, 0])
  walls()
  add(sheet(0.47, 2.004, true), white, [0, 0, 0])
  roof()
  add(sheet(2.004, 2.06), white, [0, 0, 0])
  // Roof seams, rolled upper rails, white side skins and front cap.
  for (let i = 0; i < 6; i++)
    box(0xdce0de, [1.38 + 0.403 * i, 2.06, 0], [0.03, 0.007, 1.405], 0.003)
  walls()
  decal('front', [1.078, 1.24, 0], -halfPi, 1.29, 1.49)
  for (const s of sides) {
    if (s > 0) walls()
    decal('side', [2.4, 1.24, s * 0.767], s > 0 ? 0 : Math.PI, 2.4, 1.49)
    // Painted stripe carried around the radiused nose between the prints.
    const curve = new T.CylinderGeometry(0.122, 0.122, 0.323, 12, 1, true,
      s > 0 ? -halfPi : Math.PI, halfPi)
    add(curve, 0xf34816, [1.2, 1.478, s * 0.645])
    for (const y of [0.508, 1.985, 2.032]) {
      if (y > 2) roof()
      box(zinc, [2.4, y, s * 0.764], [2.417, 0.042, 0.016], 0.005)
      box(steel, [2.4, y - 0.016, s * 0.773], [2.4, 0.004, 0.002])
    }
    walls()
    for (let i = 0; i <= 6; i++) {
      const x = 1.216 + 0.394 * i
      box(0xc1c5c0, [x, 1.24, s * 0.7675], [0.002, 1.448, 0.001])
      for (let j = 0; j <= 10; j++) rivet([x, 0.509 + j * 0.148, s * 0.77], 'z', 0.005)
    }
    deck(hand(s) + ' reflective sill strips', 0, -0.09, s * 0.14)
    for (const [x, length] of [[1.61, 0.83], [3.37, 0.43]]) {
      box(steel, [x, 0.452, s * 0.765], [length, 0.077, 0.023], 0.005)
      for (let i = 0; i < 4; i++)
        box(i % 2 ? white : 0xc51011, [x + (i - 1.5) * length / 5, 0.45, s * 0.778],
          [length / 5 - 0.002, 0.028, 0.004])
    }
  }
  walls()
  for (const y of [0.504, 1.997]) {
    box(zinc, [1.08, y, 0], [0.018, 0.048, 1.29], 0.006)
    for (let i = -5; i <= 5; i++) rivet([1.071, y, i * 0.12])
  }
}

function liner({ box, rivet, part, deck }) {
  // Tongue-and-groove ply deck, anchor rails and galvanized scuff plates.
  deck('Plywood cargo floor', 0, 0.06, 0)
  for (let i = -5; i <= 5; i++)
    box(i % 2 ? 0x977150 : 0x997656, [2.373, 0.475, i * 0.129], [2.45, 0.01, 0.127])
  for (const y of [0.72, 1.1, 1.56]) {
    part('towBox', 'Front tie rails', 0.04, 0.3, 0)
    box(0x926c48, [1.146, y, 0], [0.027, 0.091, 1.337], 0.003)
    for (const s of sides) {
      part('towBox', hand(s) + ' tie rails', 0.04, 0.3, -s * 0.18)
      box(0x9c734c, [2.366, y, s * 0.696], [2.38, 0.085, 0.029], 0.003)
      box(0xb68b5a, [2.366, y + 0.028, s * 0.681], [2.36, 0.005, 0.002])
      for (let i = 0; i < 8; i++) {
        const x = 1.291 + i * 0.309
        box(0x393431, [x, y, s * 0.681], [0.067, 0.019, 0.003], 0.001)
        rivet([x + 0.069, y, s * 0.681], 'z', 0.007)
      }
    }
  }
  for (const s of sides) {
    part('towBox', hand(s) + ' scuff plate', 0, 0.15, -s * 0.07)
    box(steel, [2.366, 0.543, s * 0.709], [2.38, 0.126, 0.008])
    box(zinc, [2.366, 0.607, s * 0.704], [2.38, 0.009, 0.008])
    part('towBox', hand(s) + ' overhead door track', 0, 0.24, -s * 0.12)
    box(steel, [2.74, 1.959, s * 0.629], [1.733, 0.04, 0.027])
  }
  part('towBox', 'Roof bows', 0, 0.56, 0)
  for (let i = 0; i < 6; i++)
    box(0xa7adaa, [1.285 + i * 0.422, 1.996, 0], [0.032, 0.016, 1.422])
}

function rear({ box, rivet, part }) {
  part('towDoor', 'Door header and seal', 0, 0.17, 0)
  box(zinc, [3.63, 2.0065, 0], [0.06, 0.107, 1.531], 0.006)
  box(rubber, [3.65, 1.956, 0], [0.027, 0.02, 1.228], 0.003)
  part('towDoor', 'Rear threshold', 0, -0.09, 0)
  box(steel, [3.636, 0.435, 0], [0.095, 0.09, 1.534], 0.006)
  box(zinc, [3.67, 0.47, 0], [0.052, 0.017, 1.236])
  for (let i = -4; i <= 4; i++) rivet([3.684, 0.445, i * 0.128], 'x', 0.008)
  for (const s of sides) {
    const z = s * 0.681
    part('towDoor', hand(s) + ' door jamb and seal', 0, 0, s * 0.18)
    box(0xb1b8bb, [3.63, 1.219, z], [0.065, 1.484, 0.168], 0.006)
    box(rubber, [3.651, 1.218, s * 0.599], [0.019, 1.476, 0.012])
    box(steel, [3.632, 1.217, s * 0.748], [0.069, 1.459, 0.009])
    for (let i = 0; i < 11; i++) {
      rivet([3.665, 0.539 + i * 0.145, s * 0.617])
      rivet([3.665, 0.539 + i * 0.145, s * 0.73])
    }
    // Rubber lamp grommet, angled bumper pads and narrow retroreflectors.
    box(rubber, [3.667, 0.906, z], [0.037, 0.225, 0.111], 0.018)
    part('towDoor', hand(s) + ' bumper pad', 0.12, 0, s * 0.18)
    box(rubber, [3.69, 0.458, z], [0.088, 0.137, 0.129], 0.01)
    part('towDoor', hand(s) + ' reflector', 0.12, 0, s * 0.18)
    box(0xc91e24, [3.666, 1.704, z], [0.009, 0.18, 0.041])
    for (let i = 0; i < 7; i++)
      box(0xff5239, [3.672, 1.633 + i * 0.022, z], [0.004, 0.006, 0.036])
    part('towBox', hand(s) + ' side marker mounts', 0, 0.3, s * 0.065)
    for (const x of [1.247, 3.534])
      box(rubber, [x, 1.899, s * 0.774], [0.092, 0.059, 0.017], 0.008)
  }
  // The frame and its lamp stay on the fixed sill as the door rises.
  part('towDoor', 'License plate bracket', 0.11, -0.09, 0)
  box(rubber, [3.689, 0.367, 0.399], [0.019, 0.167, 0.316], 0.009)
  box(zinc, [3.7, 0.45, 0.399], [0.054, 0.026, 0.123], 0.005)
  for (const s of sides) rivet([3.703, 0.431, 0.399 + s * 0.094], 'x', 0.006, 0.008, steel)
}

function lamps(parent) {
  function lens(name, tint, draw) {
    const material = new T.MeshStandardMaterial({
      vertexColors: true, emissive: tint, roughness: 0.21, metalness: 0.22,
    })
    batch(parent, name, material, draw)
    return material
  }
  const stops = sides.map((s) => lens(s > 0 ? 'Left stop and turn' : 'Right stop and turn', 0xff0713,
    ({ box, rivet }) => {
      const z = s * 0.681
      box(0x910712, [3.687, 0.906, z], [0.022, 0.19, 0.086], 0.011)
      for (let i = -3; i <= 3; i++)
        for (let j = -1; j <= 1; j++)
          rivet([3.699, 0.906 + i * 0.023, z + j * 0.023], 'x', 0.009, 0.004, 0xf63830)
    }))
  const back = lens('Rear clearance lamps', 0xff1d11, ({ box, part }) => {
    part('towDoor', 'Rear clearance lamps', 0.12, 0.17, 0)
    for (const z of [-0.688, -0.13, 0, 0.13, 0.688])
      box(red, [3.669, 2.014, z], [0.022, 0.032, 0.07], 0.007)
    for (const s of sides) {
      part('towBox', hand(s) + ' rear side marker', 0, 0.3, s * 0.15)
      box(red, [3.534, 1.899, s * 0.788], [0.078, 0.043, 0.016], 0.007)
    }
  })
  const front = lens('Amber clearance lamps', 0xff7205, ({ box, part }) => {
    for (const s of sides) {
      part('towBox', hand(s) + ' amber side marker', 0, 0.3, s * 0.15)
      box(amber, [1.247, 1.899, s * 0.788], [0.078, 0.043, 0.016], 0.007)
      part('towBox', hand(s) + ' front clearance lamp', -0.14, 0.3, 0)
      box(amber, [1.065, 1.996, s * 0.594], [0.022, 0.032, 0.071], 0.007)
    }
  })
  const plate = lens('License plate lamp', 0xfff6df, ({ box }) =>
    box(white, [3.716, 0.436, 0.399], [0.016, 0.007, 0.095]))
  return ({ running = 0, left = 0, right = 0 }) => {
    stops[0].emissiveIntensity = 0.26 * running + 3.8 * right
    stops[1].emissiveIntensity = 0.26 * running + 3.8 * left
    back.emissiveIntensity = front.emissiveIntensity = 0.86 * running
    plate.emissiveIntensity = running
  }
}

// Hinge pins follow a vertical rail, a quarter-circle and the ceiling rail.
// Solve the next pin along the rail at a fixed chord length. Merely spacing
// pins equally along the arc would shrink the slats through the bend.
const trackX = 3.63, turnY = 1.89, radius = 0.074
const pitch = 0.125, sweep = radius * halfPi
function roller(t) {
  if (t < 0) return [trackX, turnY + t]
  if (t >= sweep) return [trackX - radius - (t - sweep), turnY + radius]
  return [trackX - radius * (1 - Math.cos(t / radius)), turnY + radius * Math.sin(t / radius)]
}

function rollUp(door, material) {
  const panels = Array.from({ length: 12 }, (_, i) => batch(door, 'Shutter panel ' + i, material,
    ({ box, decal, rivet }) => {
      const y = pitch / 2
      box(0x91999a, [0, y, 0], [0.017, pitch - 0.001, 1.209])
      decal('shutter', [0.009, y, 0], halfPi, 1.205, pitch - 0.002, i / 12, (i + 1) / 12)
      for (const s of sides) {
        const z = s * 0.567
        rivet([0, 0, z], 'z', 0.006, 0.076, steel)
        box(zinc, [0.01, 0.02, z], [0.004, 0.035, 0.046])
        for (const bolt of [-0.013, 0.013]) rivet([0.013, 0.021, z + bolt], 'x', 0.004, 0.004, steel)
      }
      if (i === 0) {
        box(rubber, [0, 0.005, 0], [0.023, 0.01, 1.201])
        box(zinc, [0.015, 0.056, 0], [0.011, 0.088, 0.267], 0.005)
        box(rubber, [0.022, 0.057, 0], [0.008, 0.05, 0.213], 0.004)
        rivet([0.035, 0.057, 0], 'z', 0.008, 0.174, steel)
        for (const s of sides) box(zinc, [0.026, 0.057, s * 0.086], [0.024, 0.026, 0.016])
        box(zinc, [0.016, 0.036, -0.196], [0.014, 0.072, 0.054])
        rivet([0.025, 0.036, -0.196], 'x', 0.012, 0.014, rubber)
      }
    }))
  // The pull strap hangs from the bottom rail rather than rolling onto
  // the roof with it. Its slack gathers against the inside of the sill.
  const pull = batch(door, 'Pull strap', material, ({ box, rivet }) => {
    box(rubber, [0, -0.085, 0], [0.006, 0.17, 0.031])
    box(0xd54612, [0.003, -0.085, 0], [0.002, 0.16, 0.004])
    box(0x333634, [0, -0.154, 0], [0.013, 0.051, 0.038], 0.005)
    rivet([0.006, -0.143, 0])
  })
  let previous
  return (open) => {
    if (open === previous) return
    previous = open
    let t = T.MathUtils.lerp(0.48 - turnY, 0.08, open)
    let [x, y] = roller(t)
    pull.position.set(x - 0.015, y, -0.48)
    pull.visible = open > 0
    pull.scale.y = Math.min(1, (y - 0.48) / 0.18)
    for (const panel of panels) {
      if (t >= sweep || t + pitch <= 0) t += pitch
      else {
        let lo = t + pitch, hi = t + pitch * Math.SQRT2
        for (let j = 0; j < 14; j++) {
          const mid = (lo + hi) / 2
          const [a, b] = roller(mid)
          if (Math.hypot(a - x, b - y) < pitch) lo = mid
          else hi = mid
        }
        t = (lo + hi) / 2
      }
      const [endX, endY] = roller(t)
      panel.position.set(x, y, 0)
      panel.rotation.z = Math.atan2(x - endX, endY - y)
      x = endX
      y = endY
    }
  }
}

export function makeTrailerBody(plateMaterial) {
  const group = new T.Group(), door = new T.Group()
  group.name = 'U-Haul 5x8 cargo trailer'
  door.name = 'Overhead cargo door'
  const map = trailerWrap()
  const material = new T.MeshStandardMaterial({
    map, vertexColors: true, roughness: 0.37, metalness: 0.14,
  })
  const metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.48 })
  batch(group, 'AV box and roof', material, shell)
  batch(group, 'Sill and registration', metal, rear)
  // Share Pearl's live plate material so an edit repaints every plate.
  const plate = new T.Mesh(new T.PlaneGeometry(0.3048, 0.142), plateMaterial)
  plate.name = 'Trailer license plate'
  plate.position.set(3.701, 0.367, 0.399)
  plate.rotation.y = halfPi
  plate.userData.plate = true
  group.add(plate)
  batch(group, 'Deck and tie rails', metal, liner)
  const light = lamps(group)
  const move = rollUp(door, material)
  const aperture = new T.Mesh(new T.PlaneGeometry(1.194, 1.473), new T.MeshBasicMaterial({ visible: false }))
  aperture.name = 'Cargo door hit area'
  aperture.rotation.y = halfPi
  aperture.position.set(3.666, 1.2165, 0)
  group.add(door, aperture)
  function update(open, signals = {}) {
    move(open)
    light(signals)
  }
  update(0)
  return { group, door, aperture, plate, update }
}
