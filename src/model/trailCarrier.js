import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ko2Lugs, ko2Radius } from './ko2.js'
import { makeImpactWrench } from './trailWheels.js'

const { smoothstep, lerp } = T.MathUtils
const black = 0x16191d,
  graphite = 0x32363e,
  steel = 0x686e77,
  zinc = 0xbac1c5
const red = 0xcc161b,
  bright = 0xf52b22,
  darkRed = 0x8d0e11
const pivot = new T.Vector3(2.396, 0, -0.665)
const hub = new T.Vector3(2.565, 0.901, 0.125)
export const carrierEye = new T.Vector3(hub.x + 0.155, hub.y, hub.z)

const part = (name, ...offset) => ({ section: 'trailCarrier', name, offset })

// Build rigid assemblies in vehicle coordinates. Keep each moving piece
// in a single draw, including its welds, bolts, reflectors and cast ribs.
function casting(parent, name, material, build) {
  const parts = []
  const pieces = []
  let end = 0
  // Preserve service boundaries inside a single draw in Park.
  function finish(assembly) {
    pieces.push({ end, assembly })
  }
  function add(color, geometry, xyz) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.deleteAttribute('uv')
    g.translate(...xyz)
    const tint = new T.Color(color)
    const attribute = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
    for (let i = 0; i < attribute.count; i++) attribute.setXYZ(i, tint.r, tint.g, tint.b)
    g.setAttribute('color', attribute)
    end += g.attributes.position.count
    parts.push(g)
  }
  function box(color, xyz, size, radius = 0, roll = 0) {
    const g = radius ? new RoundedBoxGeometry(...size, 1, radius) : new T.BoxGeometry(...size)
    add(color, g.rotateX(roll), xyz)
  }
  function pin(color, xyz, radius, length, axis = 'x', sides = 16) {
    const cylinder = new T.CylinderGeometry(radius, radius, length, sides)
    if (axis === 'x') cylinder.rotateZ(Math.PI / 2)
    if (axis === 'z') cylinder.rotateX(Math.PI / 2)
    add(color, cylinder, xyz)
    return end
  }
  function beam(color, start, end, size) {
    const a = new T.Vector3(...start),
      b = new T.Vector3(...end)
    const g = new RoundedBoxGeometry(size, size, a.distanceTo(b), 1, 0.004)
    const q = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 0, 1),
      b.clone().sub(a).normalize(),
    )
    add(color, g.applyQuaternion(q), a.lerp(b, 0.5).toArray())
  }
  build({ box, pin, beam, finish })
  const mesh = new T.Mesh(mergeGeometries(parts), material)
  for (const g of parts) g.dispose()
  if (pieces.length) mesh.geometry.userData.pieces = pieces
  mesh.name = name
  parent.add(mesh)
  return mesh
}

// During fitting, lift the final piece out of its normal draw and move it
// independently. Restore the exact original batch for Park and inspection.
function looseEnd(mesh, start, name, center) {
  const geometry = new T.BufferGeometry()
  for (const [key, attr] of Object.entries(mesh.geometry.attributes)) {
    const values = attr.array.slice(start * attr.itemSize)
    geometry.setAttribute(key, new T.BufferAttribute(values, attr.itemSize))
  }
  geometry.translate(-center.x, -center.y, -center.z)
  const loose = new T.Mesh(geometry, mesh.material)
  loose.name = name
  loose.position.copy(center)
  function separate(active) {
    if (active === !!loose.parent) return
    mesh.geometry.setDrawRange(0, active ? start : Infinity)
    if (active) mesh.add(loose)
    else loose.removeFromParent()
  }
  return { loose, separate }
}

function opacity(material, alpha) {
  material.opacity = alpha
  material.transparent = alpha < 1
  material.depthWrite = alpha === 1
}

// Reuse one actual KO2 nut for five independently moving fasteners. All
// temporary geometry is detached outside the service interval. The shared
// batch remains untouched on the four driven wheels.
function spareFasteners(spare) {
  const batch = spare.getObjectByName('Lug nuts')
  const order = [0, 2, 4, 1, 3].map((i) => ko2Lugs[i])
  const geometry = new T.BufferGeometry()
  const { attributes, index } = batch.geometry
  for (const [key, attr] of Object.entries(attributes)) {
    const values = attr.array.slice(0, attr.array.length / order.length)
    geometry.setAttribute(key, new T.BufferAttribute(values, attr.itemSize))
  }
  geometry.setIndex(new T.BufferAttribute(index.array.slice(0, index.count / order.length), 1))
  geometry.translate(...order[0].map((v) => -v))
  const service = new T.Group()
  service.name = 'Spare wheel service'
  const nuts = order.map(() => {
    const nut = new T.Mesh(geometry, batch.material)
    nut.name = 'Spare threaded lug'
    return nut
  })
  const { body, socket } = makeImpactWrench()
  body.add(socket)
  service.add(...nuts, body)

  function update(progress) {
    batch.visible = progress >= 0.94 || progress <= 0
    if (progress < 0.54 || batch.visible) {
      service.removeFromParent()
      return
    }
    if (!service.parent) spare.add(service)
    // Run down ten turns at 1.5 mm pitch. Back the socket clear of all
    // five studs before crossing the hub to engage the next nut.
    const pass = (progress - 0.54) / 0.08
    const i = Math.min(4, Math.floor(pass))
    const t = pass - i
    for (let j = 0; j < nuts.length; j++) {
      const [x, y, z] = order[j]
      const start = j * 0.06
      const approach = 1 - smoothstep(pass, start, start + 0.19)
      const turns = 10 * smoothstep(pass - j, 0.24, 0.5)
      const nut = nuts[j]
      nut.position.set(x, y, z + 0.105 * approach + 0.0015 * (10 - turns))
      nut.rotation.z = -turns * 2 * Math.PI
      nut.visible = pass >= start
    }
    const current = nuts[i]
    const next = nuts[Math.min(4, i + 1)]
    const withdraw = smoothstep(t, 0.56, 0.75)
    const approach = 1 - smoothstep(t, 0, 0.22)
    const entry = 1 - smoothstep(pass, 0, 0.22)
    const exit = smoothstep(pass, 4.75, 5)
    const shift = smoothstep(t, 0.75, 1)
    body.position.copy(current.position).lerp(next.position, shift)
    body.position.z += 0.086 * (withdraw + approach) + 0.22 * (entry + exit)
    body.rotation.z = 0.21 + 0.075 * Math.sin(Math.PI * smoothstep(t, 0.42, 0.61))
    socket.rotation.z = current.rotation.z - body.rotation.z
    const visibility = 1 - entry - exit
    opacity(body.material, visibility)
    opacity(socket.material, visibility)
  }
  function dispose() {
    update(0)
    geometry.dispose()
    for (const tool of [body, socket]) {
      tool.geometry.dispose()
      tool.material.dispose()
    }
  }
  return { update, dispose }
}

function fixed({ box, pin, beam }) {
  // The shank slides into the existing 50.8 mm bore, centered below the
  // bumper. The cross pin shares the holes in the CURT receiver cheeks.
  box(black, [2.239, 0.232, 0], [0.238, 0.0504, 0.0504], 0.0025)
  box(graphite, [2.311, 0.232, 0], [0.051, 0.06, 0.06], 0.004)
  beam(black, [2.326, 0.232, 0], [2.397, 0.291, 0], 0.058)
  box(black, [pivot.x, 0.286, -0.059], [0.066, 0.06, 1.206], 0.004)
  for (const s of [-1, 1]) {
    beam(black, [2.317, 0.236, s * 0.025], [2.396, 0.283, s * 0.225], 0.032)
    box(graphite, [2.431, 0.286, s * 0.435], [0.006, 0.034, 0.117], 0.003)
    box(0xab1019, [2.435, 0.286, s * 0.435], [0.004, 0.028, 0.11], 0.002)
    for (let i = -2; i <= 2; i++)
      box(bright, [2.438, 0.287, s * 0.435 + 0.02 * i], [0.001, 0.021, 0.016])
  }
  // Greasable passenger-side spindle with thrust washers.
  for (const [y, r, h, c] of [
    [0.288, 0.045, 0.079, black],
    [0.323, 0.044, 0.007, steel],
    [0.355, 0.041, 0.057, graphite],
    [0.387, 0.044, 0.007, steel],
    [0.399, 0.037, 0.018, black],
  ]) {
    pin(c, [pivot.x, y, pivot.z], r, h, 'y', 24)
  }
  pin(zinc, [pivot.x, 0.414, pivot.z], 0.021, 0.013, 'y', 6)
  pin(graphite, [pivot.x, 0.422, pivot.z], 0.009, 0.005, 'y')
  box(graphite, [pivot.x, 0.287, 0.553], [0.077, 0.066, 0.048], 0.005)
}

function gate({ box, pin, beam, finish }) {
  box(black, [pivot.x, 0.355, -0.027], [0.065, 0.062, 1.204], 0.005)
  box(graphite, [pivot.x, 0.355, 0.574], [0.063, 0.059, 0.01], 0.003)
  // Triangulate the load path between the hub flange and swing arm.
  box(black, [pivot.x, 0.644, hub.z], [0.054, 0.541, 0.064], 0.004)
  for (const s of [-1, 1]) {
    beam(black, [pivot.x, 0.752, hub.z + s * 0.021], [pivot.x, 0.373, hub.z + s * 0.338], 0.044)
    box(graphite, [pivot.x, 0.393, hub.z + s * 0.32], [0.062, 0.022, 0.087], 0.003)
    for (const y of [0.403, 0.732])
      pin(steel, [2.43, y, hub.z + s * (y === 0.403 ? 0.32 : 0.027)], 0.01, 0.007, 'x', 6)
  }
  finish(part('Swing arm and wheel support', 1.87, -0.28, 0))
  pin(black, [2.408, hub.y, hub.z], 0.062, 0.062)
  pin(graphite, [2.498, hub.y, hub.z], 0.037, 0.137)
  pin(black, [hub.x + 0.006, hub.y, hub.z], 0.078, 0.012, 'x', 32)
  // The spare's +Z face points aft, so the wheel's X coordinate becomes
  // negative vehicle Z. The studs engage the same five holes as the hubs.
  for (const [x, y] of ko2Lugs) {
    pin(steel, [hub.x + 0.014, hub.y + y, hub.z - x], 0.011, 0.004)
    pin(zinc, [hub.x + 0.038, hub.y + y, hub.z - x], 0.006, 0.046, 'x', 10)
  }
  finish(part('Five-stud spare flange', 2.11, -0.28, 0))
  // Can saddle, rubber pads and threaded retention boss.
  box(black, [2.395, 0.514, -0.446], [0.049, 0.29, 0.059], 0.004)
  box(graphite, [2.43, 0.629, -0.446], [0.021, 0.157, 0.233], 0.006)
  box(black, [2.484, 0.426, -0.446], [0.18, 0.015, 0.286], 0.005)
  box(graphite, [2.485, 0.438, -0.446], [0.161, 0.012, 0.27], 0.004)
  for (const z of [-0.583, -0.309]) box(black, [2.485, 0.458, z], [0.172, 0.072, 0.009], 0.004)
  pin(steel, [2.468, 0.639, -0.446], 0.027, 0.063)
  finish(part('Can cradle and saddle', 2.02, -0.24, -0.19))
  // Low, rear-facing plate bracket sits clear of the tire.
  for (const s of [-1, 1]) {
    box(black, [2.543, 0.363, hub.z + s * 0.105], [0.244, 0.035, 0.025], 0.003)
    pin(steel, [2.68, 0.463, hub.z + s * 0.091], 0.005, 0.004, 'x', 6)
  }
  box(black, [2.669, 0.393, hub.z], [0.016, 0.172, 0.327], 0.006)
  box(graphite, [2.677, 0.481, hub.z], [0.031, 0.011, 0.116], 0.003)
  box(0xe8ecea, [2.685, 0.474, hub.z], [0.012, 0.004, 0.091])
  finish(part('Rear plate bracket and lamp', 2.12, -0.51, 0))
}

function recoveryCan({ box, pin, beam, finish }) {
  // A molded red pack with open carry handle, crossed ribs, threaded
  // filler cap and the black quarter-turn fastener through its middle.
  const z = -0.446
  box(darkRed, [2.504, 0.639, z], [0.129, 0.39, 0.261], 0.026)
  box(red, [2.5, 0.639, z], [0.145, 0.376, 0.25], 0.025)
  box(red, [2.5, 0.639, z], [0.149, 0.345, 0.219], 0.024)
  box(bright, [2.499, 0.639, z], [0.009, 0.392, 0.265], 0.004)
  for (const s of [-1, 1]) {
    const end = z + s * 0.104
    for (const d of [-1, 1]) {
      const y = 0.639 + d * 0.161
      box(red, [2.57, y, end], [0.026, 0.05, 0.034], 0.009)
      box(
        red,
        [2.575, 0.639 + d * 0.084, z + s * 0.053],
        [0.016, 0.182, 0.029],
        0.007,
        s * d * 0.562,
      )
    }
    box(bright, [2.579, 0.639, z + s * 0.106], [0.009, 0.171, 0.013], 0.003)
  }
  beam(red, [2.5, 0.811, z + 0.089], [2.5, 0.913, z + 0.096], 0.039)
  beam(red, [2.5, 0.811, z - 0.032], [2.5, 0.913, z - 0.032], 0.036)
  box(bright, [2.5, 0.91, z + 0.031], [0.044, 0.037, 0.166], 0.012)
  pin(red, [2.5, 0.844, z - 0.088], 0.033, 0.056, 'y')
  finish(part('Rear recovery can', 2.37, -0.1, -0.38))
  pin(black, [2.5, 0.877, z - 0.088], 0.039, 0.033, 'y', 18)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    pin(
      graphite,
      [2.5 + 0.038 * Math.cos(a), 0.877, z - 0.088 + 0.038 * Math.sin(a)],
      0.003,
      0.029,
      'y',
      6,
    )
  }
  pin(graphite, [2.5, 0.896, z - 0.088], 0.029, 0.005, 'y')
  finish(part('Rear can cap', 2.37, 0.035, -0.38))
  pin(darkRed, [2.579, 0.639, z], 0.068, 0.014, 'x', 28)
  pin(black, [2.593, 0.639, z], 0.05, 0.026, 'x', 20)
  box(black, [2.613, 0.639, z], [0.031, 0.038, 0.174], 0.01, 0.39)
  pin(graphite, [2.63, 0.639, z], 0.025, 0.011)
  pin(steel, [2.637, 0.639, z], 0.013, 0.005)
  box(black, [2.64, 0.639, z], [0.002, 0.014, 0.003])
  finish(part('Rear can locking handle', 2.57, -0.1, -0.38))
}

// Share the editable plate faces with the car. Only the empty factory
// mounting recess stays on the hatch. Never own a copy of its textures.
function plateOnGate(root, arm) {
  const plates = []
  const mount = () => {
    let parent = root.parent
    while (parent && !parent.getObjectByName('hatch')) parent = parent.parent
    const hatch = parent?.getObjectByName('hatch')
    for (const [name, y] of [
      ['rear license plate', 0.399],
      ['rear plate frame wordmark', 0.321],
    ]) {
      const source = hatch?.getObjectByName(name)
      if (!source) continue
      const copy = source.clone()
      copy.name = 'Carrier ' + name
      copy.userData.trailPart = part('Carrier license plate and frame', 2.31, -0.51, 0)
      copy.position.set(2.678, y, hub.z)
      arm.add(copy)
      plates.push({ source, copy, visible: source.visible })
      source.visible = false
    }
  }
  return (installed) => {
    if (installed && !plates.length) mount()
    if (!installed && plates.length) {
      for (const { source, copy, visible } of plates) {
        source.visible = visible
        copy.removeFromParent()
      }
      plates.length = 0
    }
  }
}

export function makeTrailCarrier(spare) {
  const root = new T.Group()
  root.name = 'Trail spare carrier'
  root.userData.trailCarrier = true
  root.visible = false
  const frame = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.43, metalness: 0.37 })
  const plastic = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.52,
    metalness: 0.06,
  })
  const shank = casting(root, 'Two-inch tongue and spindle', frame, fixed)
  let collarStart
  const lock = casting(root, 'Receiver lock pin', frame, ({ pin }) => {
    pin(zinc, [2.173, 0.232, 0], 0.0079, 0.11, 'z')
    pin(black, [2.173, 0.232, 0.053], 0.015, 0.026, 'z')
    collarStart = pin(red, [2.173, 0.232, 0.068], 0.013, 0.005, 'z')
    pin(steel, [2.173, 0.232, -0.05], 0.01, 0.009, 'z')
  })
  const collar = looseEnd(
    lock,
    collarStart,
    'Receiver pin collar',
    new T.Vector3(2.173, 0.232, -0.05),
  )
  const hinge = new T.Group(),
    arm = new T.Group()
  hinge.name = 'Passenger-side swing pivot'
  hinge.position.copy(pivot)
  arm.position.copy(pivot).negate()
  hinge.add(arm)
  root.add(hinge)
  const rail = casting(arm, 'Triangulated wheel carrier', frame, gate)
  const latch = casting(arm, 'Liftgate release', frame, ({ box, pin }) => {
    pin(steel, [pivot.x, 0.344, 0.55], 0.01, 0.122, 'y')
    pin(graphite, [pivot.x, 0.399, 0.55], 0.021, 0.019, 'y')
    box(red, [pivot.x, 0.425, 0.55], [0.039, 0.036, 0.095], 0.009)
    pin(black, [pivot.x, 0.443, 0.55], 0.009, 0.005, 'y')
  })
  const can = casting(arm, 'Red recovery can', plastic, recoveryCan)
  const handle = looseEnd(
    can,
    can.geometry.userData.pieces.at(-2).end,
    'Can quarter-turn handle',
    new T.Vector3(2.579, 0.639, -0.446),
  )
  // A centre-bore camera keeps the spare out of the reversing feed.
  const camera = casting(arm, 'Spare hub camera', frame, ({ pin }) => {
    pin(black, [hub.x + 0.095, hub.y, hub.z], 0.023, 0.094)
    pin(graphite, [hub.x + 0.142, hub.y, hub.z], 0.019, 0.012)
    pin(0x233f59, [hub.x + 0.149, hub.y, hub.z], 0.011, 0.004)
  })
  // First clear the welded CURT receiver, then separate the spare stack
  // along its own rear-facing spindle. The lock pin withdraws sideways.
  shank.userData.trailPart = part('2-inch tongue and swing pivot', 1.32, -0.52, 0)
  lock.userData.trailPart = { ...part('Receiver lock pin', 1.32, -0.52, 0.27), pin: true }
  latch.userData.trailPart = part('Swing arm latch', 1.87, -0.06, 0)
  camera.userData.trailPart = part('Spare hub camera', 3.26, -0.28, 0)
  const stack = {
    tire: part('BFGoodrich KO2 spare tire', 2.51, -0.28, 0),
    rim: part('Spare · 17-inch bronze wheel', 2.87, -0.28, 0),
    lugs: part('Spare wheel lug nuts', 3.12, -0.28, 0),
  }
  for (const mesh of spare.children) mesh.userData.trailPart = stack[mesh.userData.ko2]
  const plate = plateOnGate(root, arm)
  arm.add(spare)
  const fasteners = spareFasteners(spare)

  // The road wheels share the spare's geometry and finishes. Use a separate
  // temporary finish for its entrance rather than fading all five wheels.
  const reveal = new T.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    roughness: 0.64,
  })
  const finishes = []
  spare.traverse((part) => {
    if (part.isMesh) finishes.push([part, part.material])
  })
  function appear(alpha) {
    if (reveal.opacity !== alpha) {
      for (const [part, home] of finishes) part.material = alpha < 1 ? reveal : home
      reveal.opacity = alpha
    }
  }
  function update(progress, open = 0, groundOffset = 0.0738) {
    root.visible = progress > 0
    plate(progress >= 0.245)
    fasteners.update(progress)
    collar.separate(progress > 0.16 && progress < 0.22)
    handle.separate(progress > 0.205 && progress < 0.32)
    if (!root.visible) {
      appear(1)
      return
    }
    // Lift to bore height before insertion, drive the pin through the
    // aligned holes, then lock its larger collar from the other side.
    opacity(frame, smoothstep(progress, 0, 0.04))
    const insert = smoothstep(progress, 0.015, 0.15)
    root.position.x = 0.46 * (1 - insert)
    const room = Math.max(0, 0.202 + groundOffset - 0.01)
    root.position.y = -Math.min(0.043, room) * (1 - smoothstep(progress, 0, 0.066))
    lock.visible = progress > 0.16
    lock.position.z = 0.148 * (1 - smoothstep(progress, 0.16, 0.205))
    collar.loose.position.z =
      -0.05 - lock.position.z - 0.066 * (1 - smoothstep(progress, 0.205, 0.22))

    // Pull the latch before moving the gate. The receiver, crossbeam and
    // spindle never leave the vehicle when the hatch is opened.
    latch.position.y =
      0.062 * Math.max(1 - smoothstep(progress, 0.22, 0.245), smoothstep(open, 0, 0.14))
    hinge.rotation.y = 1.81 * smoothstep(open, 0.12, 1)
    can.visible = progress > 0.205
    opacity(plastic, smoothstep(progress, 0.205, 0.235))
    can.position.x = 0.26 * (1 - smoothstep(progress, 0.205, 0.285))
    can.position.y = 0.19 * (1 - smoothstep(progress, 0.23, 0.3))
    handle.loose.position.x = 2.579 + 0.12 * (1 - smoothstep(progress, 0.276, 0.304))
    handle.loose.rotation.x = (Math.PI / 2) * (1 - smoothstep(progress, 0.3, 0.32))

    // Roll along the floor, then lift axially onto the five-stud flange.
    spare.visible = progress > 0.21
    const distance = 1.28 * (1 - smoothstep(progress, 0.21, 0.365))
    const resting = ko2Radius - groundOffset
    const lift = smoothstep(progress, 0.365, 0.45)
    const seat = smoothstep(progress, 0.45, 0.54)
    spare.position.set(hub.x + 0.406 * (1 - seat), lerp(resting, hub.y, lift), hub.z + distance)
    spare.rotation.set(0, Math.PI / 2, distance / ko2Radius, 'YXZ')
    appear(spare.visible ? smoothstep(progress, 0.21, 0.25) : 1)

    // Only fit the reverse camera after the powered socket is clear.
    camera.visible = progress >= 0.94
    camera.position.x = 0.26 * (1 - smoothstep(progress, 0.94, 0.995))
  }
  function dispose() {
    plate(false)
    appear(1)
    fasteners.dispose()
    for (const piece of [collar, handle]) {
      piece.separate(false)
      piece.loose.geometry.dispose()
    }
    spare.removeFromParent()
    root.removeFromParent()
    for (const obj of [shank, lock, rail, latch, can, camera]) obj.geometry.dispose()
    for (const mat of [frame, plastic, reveal]) mat.dispose()
  }
  return { root, update, dispose }
}
