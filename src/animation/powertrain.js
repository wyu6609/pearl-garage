import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { addEngineInternals } from '../model/engineInternals.js'
import { addHybrid } from '../model/hybridLayout.js'
import { createPowertrainDetails } from './detail.js'
import { packGeometry, restoreGeometry } from './motionGeometry.js'

// Garage geometry is baked into the vehicle frame, in metres. Give each
// rigid body a local pivot, then batch its fasteners, metals and trim into
// one draw. No scene rebuilds or accumulated deltas when the film seeks.
const { sin, cos, PI } = Math
const crankX = -1.583, crankY = 0.511, motorX = -1.339
const rearMotorX = 1.345 + Math.hypot(0.165, 0.075)
const rearCounterX = 1.345 + Math.hypot(0.101, 0.046)

function pivot(parent, name, x = 0, y = 0, z = 0) {
  const group = new T.Group()
  group.name = name
  group.position.set(x, y, z)
  parent.add(group)
  return group
}

function batchParts(root, prepared, capture) {
  const batches = new Map()
  const material = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.42, roughness: 0.34 })
  function add(body, geometry, color) {
    if (!body) return
    const count = geometry.attributes.position.count
    if (!geometry.index) geometry.setIndex(Array.from({ length: count }, (_, i) => i))
    geometry.deleteAttribute('uv')
    const tint = new T.Color(color)
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) tint.toArray(colors, i * 3)
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
    if (!batches.has(body)) batches.set(body, [])
    batches.get(body).push(geometry)
  }
  function attach(body, geometry) {
    const mesh = new T.Mesh(geometry, material)
    mesh.name = body.name + ' assembly'
    body.add(mesh)
  }
  function finish() {
    if (prepared) {
      // Each rigid body has a unique name, even the individual pistons.
      for (const [name, data] of Object.entries(prepared.batches)) {
        attach(root.getObjectByName(name), restoreGeometry(data))
      }
      return
    }
    for (const [body, parts] of batches) {
      const p = body.getWorldPosition(new T.Vector3())
      const geometry = mergeGeometries(parts).translate(-p.x, -p.y, -p.z)
      if (capture) capture.batches[body.name] = packGeometry(geometry)
      attach(body, geometry)
    }
    batches.clear()
  }
  return { add: prepared ? null : add, finish }
}

// The last crank journal ends at Z=73 mm. Expose the drive connection in
// the follow shot by sliding the whole planetary unit down its common axis.
// Only this cutaway lengthens the visible splines; the car stays assembled.
const exposedLength = 0.185
function inputShaft(root, plate, add) {
  const shaft = pivot(root, 'Input shaft', crankX, crankY, 0.183)
  const exposed = pivot(shaft, 'Exposed splines')
  const seated = pivot(shaft, 'Seated splines')
  if (add) buildInputShaft(shaft, exposed, seated, plate, add)
  return (view, crank, engineVisible) => {
    shaft.visible = engineVisible || view === 'shaft'
    shaft.rotation.z = crank
    exposed.visible = view === 'shaft'
    seated.visible = !exposed.visible
  }
}

function buildInputShaft(shaft, exposed, seated, plate, add) {
  const steel = 0x636f7b, bright = 0xd9e1e6, bronze = 0xeea13c, dark = 0x263240
  function turned(body, color, from, to, radius, end = radius) {
    const g = new T.CylinderGeometry(end, radius, to - from, 40).rotateX(PI / 2)
    add(body, g.translate(crankX, crankY, (from + to) / 2), color)
  }
  function bolts(body, radius, z, size) {
    for (let i = 0; i < 6; i++) {
      const a = i * PI / 3
      const head = new T.CylinderGeometry(size, size, 0.005, 6).rotateX(PI / 2).rotateZ(a)
      add(body, head.translate(crankX + radius * cos(a), crankY + radius * sin(a), z), bright)
    }
  }
  // A bolted flange couples the shaft to the crank. One dark spline
  // makes rotation visible against the otherwise repeating pattern.
  turned(shaft, steel, 0.072, 0.081, 0.042)
  turned(shaft, bright, 0.073, 0.075, 0.043)
  turned(shaft, bronze, 0.081, 0.087, 0.028, 0.021)
  bolts(shaft, 0.035, 0.083, 0.0045)
  for (const body of [seated, exposed]) {
    const end = 0.099 + (body === exposed ? exposedLength : 0)
    turned(body, bronze, 0.086, end, 0.019)
    for (let i = 0; i < 16; i++) {
      const rib = new T.BoxGeometry(0.003, 0.004, end - 0.087)
        .translate(0.0195, 0, 0).rotateZ(i * PI / 8)
      add(body, rib.translate(crankX, crankY, (0.087 + end) / 2), i === 0 ? dark : 0xffce72)
    }
  }
  // Keep the shoulders and bolt heads round as the assembly separates.
  for (const z of [0.112, 0.253]) {
    turned(exposed, steel, z, z + 0.008, 0.0225)
    turned(exposed, bright, z + 0.002, z + 0.006, 0.023)
  }
  turned(plate, bright, 0.098, 0.106, 0.022, 0.032)
  turned(plate, steel, 0.106, 0.12, 0.032)
  turned(plate, bronze, 0.108, 0.111, 0.033)
  bolts(plate, 0.042, 0.117, 0.005)
}

function engineRig(engine, crank, prepared, capture) {
  const sump = pivot(engine, 'Sump')
  const cams = [-1, 1].map(s => pivot(engine, s < 0 ? 'Intake cam' : 'Exhaust cam', crankX + s * 0.054, 0.882))
  const cylinders = [0, 3, 1, 2].map((firingSlot, i) => {
    const offset = i === 0 || i === 3 ? 0.05174 : -0.05174
    const z = -0.295 + i * 0.1
    const piston = pivot(engine, 'Piston ' + (i + 1), crankX, crankY + offset + 0.159, z)
    const rod = pivot(engine, 'Connecting rod ' + (i + 1), crankX, crankY + offset, z)
    const valves = ['Intake', 'Exhaust'].map((side, j) => ({
      head: pivot(engine, side + ' valve ' + (i + 1)),
      spring: pivot(engine, side + ' springs ' + (i + 1), crankX, 0.802, z),
      start: firingSlot + (j === 0 ? 2 : 1),
    }))
    return { offset, piston, rod, valves }
  })
  // Rollers arrive in arc-length order along the original chain guides.
  const track = prepared ? prepared.track.map(p => new T.Vector3().fromArray(p)) : []
  let rollers
  const matrix = new T.Matrix4()
  function chain(geometry) {
    rollers = new T.InstancedMesh(geometry, new T.MeshStandardMaterial({
      color: 0xc3cbd2, metalness: 0.56, roughness: 0.35,
    }), 104)
    rollers.name = 'Timing chain'
    engine.add(rollers)
  }
  if (prepared) chain(restoreGeometry(prepared.roller))
  function body(name, p, geometry) {
    if (name === 'Timing chain roller') {
      if (!rollers) {
        chain(geometry.center())
        if (capture) {
          capture.roller = packGeometry(geometry)
          capture.track = []
        }
      }
      if (capture) capture.track.push(p.toArray())
      track.push(p.clone())
      return
    }
    if (/^(Crank(?! ladder)|Main journal|Pulley groove)/.test(name)) return crank
    const side = p.x < crankX ? 0 : 1
    if (/phaser|camshaft|Cam lobe|Timing sprocket/i.test(name)) return cams[side]
    const cylinder = cylinders[Math.round((p.z + 0.295) / 0.1)]
    if (/^(Piston|Wrist pin|Compression ring|Oil control ring)/.test(name)) return cylinder.piston
    if (/^(Small end|Connecting rod|Rod |Big end)/.test(name)) return cylinder.rod
    if (name === 'Valve spring') return cylinder.valves[side].spring
    if (/^(Valve stem|Hydraulic lifter|Spring retainer|Intake valve|Exhaust valve)/.test(name))
      return cylinder.valves[side].head
    if (/^(Sump|Oil |Drain plug|Crank ladder bolt|Main bearing cap)/.test(name)) return sump
    if (/^(Cam |Bearing cap|Bore lip|Spark plug|Main bearing|Chain guide)/.test(name)) return engine
  }
  function update(angle, spread) {
    for (const cam of cams) cam.rotation.z = angle * 0.5
    sump.position.y = -spread * 0.24
    for (const { offset, piston, rod, valves } of cylinders) {
      // Solve the wrist pin on the bore axis. The 159 mm rod never stretches.
      const x = -offset * sin(angle), y = crankY + offset * cos(angle)
      const rise = Math.sqrt(0.159 ** 2 - x ** 2)
      piston.position.y = y + rise
      rod.position.x = crankX + x
      rod.position.y = y
      rod.rotation.z = Math.atan2(x, rise)
      for (const { head, spring, start } of valves) {
        const phase = (angle / PI - start + 8) % 4
        const lift = phase < 1 ? 0.008 * sin(PI * phase) ** 2 : 0
        head.position.y = -lift
        spring.scale.y = 1 - lift / 0.043
      }
    }
    const n = track.length
    const travel = (angle * 0.023 / 1.08009) % 1
    for (let i = 0; i < n; i++) {
      const index = i + n * (1 - travel), a = Math.floor(index)
      const p = track[a % n], q = track[(a + 1) % n], u = index - a
      rollers.setMatrixAt(i, matrix.makeTranslation(p.x + (q.x - p.x) * u, p.y + (q.y - p.y) * u, p.z))
    }
    rollers.instanceMatrix.needsUpdate = true
  }
  return { body, update }
}

// Color the actual fixed copper turns to trace the rotating field. The
// magnets and screws turn with the rotor, the coils never move with it.
function windingField(motor, prepared, capture) {
  const group = pivot(motor, 'MG2 coils')
  const turns = prepared ? prepared.turns.map(turn => ({ ...turn, base: new T.Color().fromArray(turn.base) })) : []
  const highlight = new T.Color()
  let start = 0, active = false
  function register(geometry, color) {
    geometry.computeBoundingBox()
    const p = geometry.boundingBox.getCenter(new T.Vector3())
    const angle = Math.atan2(p.y - crankY, p.x - motorX)
    const end = start + geometry.attributes.position.count
    const base = new T.Color(color)
    turns.push({ start, end, angle, base })
    if (capture) capture.turns.push({ start, end, angle, base: base.toArray() })
    start = end
    return group
  }
  function update(view, rotation) {
    const enabled = view === 'motor' || view === 'generator'
    if (!enabled && !active) return
    active = enabled
    const attr = group.children[0].geometry.attributes.color
    const tint = view === 'generator' ? 0x56ff94 : 0x58ecff
    for (const { start, end, angle, base } of turns) {
      const power = enabled ? cos(angle - rotation) ** 8 : 0
      highlight.setHex(tint).multiplyScalar(2.2).lerp(base, 1 - power)
      for (let i = start; i < end; i++) attr.setXYZ(i, highlight.r, highlight.g, highlight.b)
    }
    attr.needsUpdate = true
  }
  return { register, update }
}

function frontDrive(split, transmission, mg1, mg2, add, prepared, capture) {
  const carrier = pivot(split, 'Planet carrier', crankX, crankY)
  const plate = pivot(carrier, 'Carrier plate')
  const shaftPose = inputShaft(split.parent, plate, add)
  const ring = pivot(split, 'Ring gear', crankX, crankY)
  const sun = pivot(split, 'Sun gear', crankX, crankY)
  const planets = [0, 1, 2, 3].map(i => {
    const a = i * PI / 2
    return pivot(carrier, 'Planet ' + (i + 1), 0.05265 * cos(a), 0.05265 * sin(a))
  })
  const generator = pivot(mg1, 'MG1 rotor', crankX, crankY)
  const traction = pivot(mg2, 'MG2 rotor', motorX, crankY)
  const field = windingField(mg2, prepared, capture)
  const output = pivot(transmission, 'Traction pinion', motorX, crankY)
  // Both pitch circles must meet the same countershaft.
  const primary = 102 * 0.00166, secondary = 65 * 0.00166
  const dx = (primary ** 2 - secondary ** 2) / 0.488 + 0.122
  const dy = -Math.sqrt(primary ** 2 - dx ** 2)
  const counter = pivot(transmission, 'Countershaft', crankX + dx, crankY + dy)
  const diff = pivot(transmission, 'Front differential', -1.345, 0.364)
  const sump = pivot(transmission, 'Lower casting')
  const leads = pivot(transmission, 'Motor leads')
  function body(id, name, geometry, color) {
    if (id === 'powerSplit') {
      // Clock the authored tooth lands into the adjoining gaps at rest.
      // The exported planets are already turned by half the pin angle.
      if (name === 'Planet pinion') {
        const planet = planets[planetIndex]
        const a = planetIndex++ * PI / 2
        const x = crankX + planet.position.x, y = crankY + planet.position.y
        const phase = (PI - (78 - 23) * a) / 23 - a / 2
        geometry.translate(-x, -y, 0).rotateZ(phase).translate(x, y, 0)
        return planet
      }
      if (name === 'MG1 sun gear') {
        geometry.translate(-crankX, -crankY, 0).rotateZ(-0.28 * 2 * PI / 30).translate(crankX, crankY, 0)
        return sun
      }
      if (name === 'Planet carrier' || name === 'Input hub') return plate
      if (/^(Internal ring|Compound output)/.test(name)) return ring
      if (/^(Carrier pin|Pinion retainer)/.test(name)) return carrier
      if (name === 'Ring thrust washer') return split
      return
    }
    if (id === 'MG1' || id === 'MG2') {
      if (/ case| bearing shield/.test(name)) return
      if (/ rotor| shaft| magnet/.test(name)) return id === 'MG1' ? generator : traction
      if (id === 'MG2' && / winding| end turn/.test(name)) return field.register(geometry, color)
      return id === 'MG1' ? mg1 : mg2
    }
    if (name === 'MG2 reduction gear') return output
    if (/^(Counter|Final drive)/.test(name)) return counter
    if (/^(Front differential|Differential bolt|Differential ring)/.test(name)) return diff
    if (/^(Power terminal|Motor phase)/.test(name)) return leads
    if (/^(Transaxle lower|Lower case|Tray fin|Transaxle baffle|Magnetic plug)/.test(name)) return sump
    if (/^(Axle seal|Differential side)/.test(name)) return transmission
  }
  let planetIndex = 0
  function update(crank, road, spread, view) {
    const shaft = -road * 78 / 20
    const rim = -shaft * 49 / 53
    // Willis equation for the carrier, 30-tooth sun and 78-tooth ring.
    // The engine can stand still while MG1 runs backwards.
    carrier.rotation.z = crank
    ring.rotation.z = rim
    sun.rotation.z = generator.rotation.z = (108 * crank - 78 * rim) / 30
    for (const planet of planets) planet.rotation.z = (rim - crank) * 78 / 23
    output.rotation.z = traction.rotation.z = -shaft * 49 / 16
    field.update(view, traction.rotation.z)
    counter.rotation.z = shaft
    diff.rotation.z = road
    const open = view === 'split' ? spread : 0
    plate.visible = view === 'split' || view === 'shaft' || view === 'all' || view === 'awd'
    plate.position.z = -0.18 * open
    ring.position.z = -0.095 * open
    sun.position.z = 0.095 * open
    mg1.position.z = mg2.position.z = 0.22 * spread
    traction.position.z = view === 'motor' || view === 'generator' ? 0.24 * spread : 0
    leads.position.z = mg1.position.z
    sump.position.y = -0.16 * spread
  }
  return { body, update, shaftPose }
}

function rearDrive(rear) {
  const rotor = pivot(rear, 'Rear rotor', rearMotorX, 0.364)
  const pinion = pivot(rear, 'Rear pinion', rearMotorX, 0.364)
  const counter = pivot(rear, 'Rear countershaft', rearCounterX, 0.364)
  const diff = pivot(rear, 'Rear differential', 1.345, 0.364)
  function body(name, p) {
    if (/^(Gear case|End bell|Case |Cover rib|Bearing retainer|Pinion cap|Motor barrel|Casting rib|Barrel stud|Bearing boss)/.test(name))
      return
    if (/^(Reduction gear|Gear shoulder)/.test(name))
      return p.x > 1.49 ? pinion : p.x > 1.4 ? counter : diff
    if (name === 'Countershaft') return counter
    if (name === 'Pinion spindle') return pinion
    if (/^(Permanent magnet|Rotor (shaft|magnet|balance))/.test(name)) return rotor
    if (/^(Spider |Differential cage|Output spline|Spline land|Differential side|Crown wheel|Ring bolt|Ring gear)/.test(name))
      return diff
    return rear
  }
  function update(road, spread) {
    diff.rotation.z = road
    counter.rotation.z = -road * 71 / 18
    rotor.rotation.z = pinion.rotation.z = -counter.rotation.z * 41 / 15
    counter.position.z = pinion.position.z = diff.position.z = 0.22 * spread
    rotor.position.z = -0.29 * spread
  }
  return { body, update }
}

function electricalRig(pack, inverter, prepared, capture) {
  const blower = pivot(pack, 'Battery fan', 0.693, 0.5, -0.546)
  const cells = pivot(pack, 'Cell banks')
  const bus = pivot(cells, 'Busbars')
  const layers = new Map()
  if (prepared) for (const [lift, name] of prepared.layers) layers.set(lift, pivot(inverter, name))
  function body(id, name, move) {
    if (id === 'inverter') {
      // Use the authored separation of the capacitor, cooling, switching
      // and control layers. All the contacts stay attached to their boards.
      const lift = move[1]
      if (!layers.has(lift)) {
        layers.set(lift, pivot(inverter, name))
        if (capture) capture.layers.push([lift, name])
      }
      return layers.get(lift)
    }
    if (/^(Pack lid|Lid |Upper mounting|Case |Pressed cover|Electrical hazard|High voltage|Pack data|Data plate|Terminal shield|Blower cover|Cooling louvre)/.test(name))
      return
    if (/^(Fan plate|Impeller blade)/.test(name)) return blower
    if (/^(Copper link|String bridge|Terminal nut)/.test(name)) return bus
    if (/^(Li-ion|Cell |Dielectric|Terminal |End plate|Compression beam|Insulating rail|Stack tension)/.test(name))
      return cells
    return pack
  }
  function update(road, spread) {
    blower.rotation.y = road * 7
    cells.position.y = 0.25 * spread
    bus.position.y = 0.1 * spread
    for (const [lift, layer] of layers) layer.position.y = lift * spread
  }
  return { body, update }
}

// Reuse TubeGeometry's authored path (in mm), including its bend radii.
// DC leaves the battery opposite the path's winding. During recovery only
// the direction of electrical transfer changes, not the direction of travel.
function flowTracer(parent, path, rear) {
  const count = rear ? 13 : 9
  const material = new T.MeshBasicMaterial({ toneMapped: false })
  const lights = new T.InstancedMesh(new T.SphereGeometry(0.019, 10, 8), material, count)
  lights.name = rear ? 'Rear power flow' : 'Battery power flow'
  const halo = new T.InstancedMesh(lights.geometry, new T.MeshBasicMaterial({
    toneMapped: false, transparent: true, opacity: 0.26, depthWrite: false, blending: T.AdditiveBlending,
  }), count)
  parent.add(lights, halo)
  const matrix = new T.Matrix4(), p = new T.Vector3()
  return (view, seconds) => {
    const regen = view === 'regen'
    lights.visible = halo.visible = view === 'awd' || (!rear && (view === 'ev' || regen))
    if (!lights.visible) return
    material.color.setHex(regen ? 0x64ff97 : 0x6dfaff)
    halo.material.color.copy(material.color)
    for (let i = 0; i < count; i++) {
      const t = (seconds * (rear ? 0.38 : 0.51) + i / count) % 1
      path.getPointAt(rear || regen ? t : 1 - t, p).multiplyScalar(0.001)
      p.y += 0.023
      lights.setMatrixAt(i, matrix.makeTranslation(p))
      halo.setMatrixAt(i, matrix.makeScale(1.65, 1.65, 1.65).setPosition(p))
    }
    lights.instanceMatrix.needsUpdate = halo.instanceMatrix.needsUpdate = true
  }
}

export function createPowertrain(prepared, capture) {
  const root = new T.Group()
  root.name = 'Powertrain'
  const engine = pivot(root, 'Engine')
  const crankshaft = pivot(root, 'Crankshaft', crankX, crankY)
  const split = pivot(root, 'Power split')
  const transmission = pivot(root, 'Transaxle')
  const mg1 = pivot(root, 'MG1'), mg2 = pivot(root, 'MG2')
  const pack = pivot(root, 'Battery'), inverter = pivot(root, 'Inverter')
  const rear = pivot(root, 'Rear drive'), cables = pivot(root, 'Cables')
  const { add, finish } = batchParts(root, prepared, capture)
  const details = createPowertrainDetails({ pack, inverter, transmission, add, prepared, capture })
  const combustion = engineRig(engine, crankshaft, prepared, capture)
  const front = frontDrive(split, transmission, mg1, mg2, add, prepared, capture)
  const axle = rearDrive(rear)
  const electrical = electricalRig(pack, inverter, prepared, capture)
  const pulses = []
  const center = new T.Vector3()
  function register(id, name, geometry, color, move) {
    let body
    if (id === 'engine' || id === 'rear') {
      geometry.computeBoundingBox()
      geometry.boundingBox.getCenter(center)
      body = id === 'engine' ? combustion.body(name, center, geometry) : axle.body(name, center)
    } else if (id === 'inverter' || id === 'battery') {
      body = electrical.body(id, name, move)
    } else if (id === 'cables') {
      if (name === 'Rear motor harness' || (name === 'Battery DC lead' && !pulses.length)) {
        const rear = name === 'Rear motor harness'
        const path = geometry.parameters.path
        if (capture) capture.pulses.push({ path: path.toJSON(), rear })
        pulses.push(flowTracer(cables, path, rear))
      }
      body = cables
    } else if (id === 'transaxle' && name.startsWith('Oil pump')) body = details.oilPump(name)
    else body = front.body(id, name, geometry, color)
    add(body, geometry, name === 'Planet carrier' ? 0x485461 : color)
  }
  if (prepared) {
    for (const { path, rear } of prepared.pulses)
      pulses.push(flowTracer(cables, new T.CatmullRomCurve3().fromJSON(path), rear))
  } else {
    addEngineInternals(register)
    addHybrid(register)
    // The HV inlet normally belongs to the exterior engine-bay cover. Bridge
    // the gap to the loom when that cover is removed in the hybrid cutaway.
    add(cables, new T.BoxGeometry(0.085, 0.053, 0.12).translate(-1.38, 0.774, 0.249), 0xff7217)
    add(cables, new T.BoxGeometry(0.021, 0.065, 0.137).translate(-1.411, 0.774, 0.249), 0x353f4c)
  }
  finish()

  function update(view, seconds, spread = 0) {
    const all = view === 'all'
    const hybrid = all || view === 'awd' || view === 'regen' || view === 'ev'
    const assembled = view === 'transaxle' || hybrid
    engine.visible = all || view === 'engine' || view === 'awd'
    crankshaft.visible = engine.visible || view === 'shaft'
    split.visible = assembled || view === 'split' || view === 'shaft'
    split.position.z = view === 'shaft' ? exposedLength : 0
    transmission.visible = mg1.visible = assembled
    const isolatedMotor = view === 'motor' || view === 'generator'
    mg2.visible = assembled || isolatedMotor
    rear.visible = hybrid || view === 'rear'
    pack.visible = hybrid || view === 'battery'
    inverter.visible = hybrid || view === 'inverter'
    cables.visible = hybrid
    const road = seconds * (view === 'regen' || view === 'generator' ? 0.32 : 0.48)
    // Vary engine speed around 3.4 rad/s at fixed road speed so the
    // electronic CVT demonstration changes MG1 speed independently of MG2.
    const electric = view === 'ev' || view === 'regen' || isolatedMotor
    const crank = electric ? 0 : seconds * 3.4 + 1.5 * (1 - cos(0.75 * seconds))
    const open = hybrid ? 0 : spread
    crankshaft.rotation.z = crank
    front.shaftPose(view, crank, engine.visible)
    if (engine.visible) combustion.update(crank, open)
    if (split.visible || mg2.visible) front.update(crank, road, open, view)
    if (rear.visible) axle.update(road, open)
    if (pack.visible || inverter.visible) electrical.update(road, open)
    details.update(view, road, crank, open)
    if (hybrid) for (const pulse of pulses) pulse(view, seconds)
  }
  update('all', 0)
  return { root, update }
}
