import * as T from 'three'
import { brakeMotion } from '../pearlWheels.js'
import { headlampMotion } from './headlamps.js'
import { trekComponents } from './trek.js'
import { boxModel } from '../roofKit.js'
import { addEngineInternals } from './engineInternals.js'
import { addHybridAncillaries } from './hybridAncillaries.js'
import { addBodyHarness } from './bodyHarness.js'
import { addEngineHarness } from './engineHarness.js'
import { addDriverAssist } from './driverAssist.js'
import { addHybrid } from './hybridLayout.js'
import { backrestFold } from './seats.js'
import { addChassisParts, chassisMotion } from './chassis.js'
import { addSideDoorParts, sideDoorMotion } from './sideDoorParts.js'
import { addLiftgateParts, liftgateMotion } from './liftgate.js'
import { addFrontBumperParts, frontBumperMotion } from './frontBumper.js'
import { addRearBumperParts, rearBumperMotion } from './rearBumper.js'
import { hitchMotion } from './curtHitch.js'
import { forEachTrailerPart, spreadTrailer, trailerPart, towSections } from './trailerInspection.js'
import { addRoofFasteners } from './roofFasteners.js'
import { addSpareBay, cargoPose, cargoSections } from './spareBay.js'
import { addUnderpinnings } from './underpinnings.js'

// The garage batches by finish. Inspection keeps those batches, with one
// translation vector per vertex. Every triangle in a part moves rigidly.
const transmission = ['transaxle', 'powerSplit', 'MG1', 'MG2']
// Component IDs are also the render-batch keys used by the part picker.
const roofAssembly = ['roofSkin', 'moonroof', 'roofRailLeft', 'roofRailRight']
const sportAero = ['sportFront', 'sportSides', 'sportRear']
const sportSections = [...sportAero, 'sportWheels']
const wheelSections = new Set(['wheels', 'trailWheels', 'sportWheels'])
const trailRoof = ['trailRoof', 'trailLights']
const trailFront = ['trailGrille', 'trailGuard']
const trailTent = [...trailRoof, 'tentkit']
const trailSections = [...trailTent, ...trailFront, 'trailDitch', 'trailPanel', 'trailGear', 'trailCarrier', 'trailWheels']
const engineElectrical = ['engineHardware', 'engineWiring']
const cabinElectrical = ['wiring', 'distribution', 'roofWiring', 'forwardCamera']
const bodySections = new Set([
  ...towSections,
  ...sportSections, ...trailSections, ...cargoSections, ...cabinElectrical, ...roofAssembly, ...engineElectrical, 'underCover',
  'backupCamera', 'frontRadar', 'leftRadar', 'rightRadar',
  'chassis', 'leftTrim', 'rightTrim', 'frontLeft', 'frontRight', 'rearLeft', 'rearRight',
  'frontBumper', 'rearBumper', 'hitch', 'liftgate', 'rearLampLeft', 'rearLampRight',
])
const systems = {
  ...Object.fromEntries([...bodySections].map((id) => [id, [id]])),
  sport: sportSections,
  trail: trailSections,
  trailRoof,
  trailTent,
  trailCarrier: ['hitch', 'trailCarrier'],
  hitch: ['hitch', 'trailCarrier', 'towLink'],
  trailer: ['hitch', ...towSections],
  towLink: ['hitch', 'towLink'],
  roofSkin: [...roofAssembly, ...trailTent, 'trailGear', 'trailPanel'],
  wiring: [...cabinElectrical, ...engineElectrical],
  engineWiring: engineElectrical,
  cabinWiring: cabinElectrical,
  frontBumper: ['frontBumper', 'frontRadar', 'sportFront', ...trailFront],
  rearBumper: ['rearBumper', 'leftRadar', 'rightRadar', 'sportRear'],
  liftgate: ['liftgate', 'backupCamera'],
  chassis: ['chassis', ...trailFront, ...sportAero, ...cargoSections, 'leftTrim', 'rightTrim', 'frontBumper', 'rearBumper', 'hitch', 'trailCarrier', 'towLink',
    'frontRadar', 'leftRadar', 'rightRadar'],
  frame: ['chassis', ...cargoSections],
  powerSplit: ['powerSplit'],
  MG1: ['MG1'],
  MG2: ['MG2'],
  lampLeft: ['lampLeft'],
  lampRight: ['lampRight'],
  bikes: ['rack', 'inner', 'outer'],
  rack: ['rack'],
  inner: ['inner'],
  outer: ['outer'],
  engineCore: ['engine'],
  transaxle: transmission,
  inverter: ['inverter'],
  battery: ['battery'],
  rear: ['rear'],
  exhaust: ['exhaust'],
  suspension: ['brakes', 'strut', 'suspension'],
  floor: ['floor', 'underCover'],
  engine: ['engine', ...transmission, 'bay', 'inverter', 'engineHardware'],
  hybrid: ['inverter', ...transmission, 'battery', 'cables', 'rear'],
  underside: ['chassis', 'sparePan', 'hitch', 'suspension', 'exhaust', 'floor', 'underCover', 'rear', 'brakes', 'strut'],
}
const side = (z) => (z < 0 ? -1 : 1)
const layer = (section, name, ...offset) => ({ section, name, offset })

function bodyMotion(panel, assembly, center, extent, source) {
  const { x, y, z } = center,
    s = side(z)
  const name = source.name
  if (panel === 'hood') return layer('shell', 'Hood and insulation', -0.43, 2.02, 0)
  // Resolve the two complete service units before falling back to the
  // moving liftgate or fixed quarter. The side return belongs to the outer.
  if (assembly === 'liftgateLamp' || assembly === 'quarterLamp') {
    const section = s > 0 ? 'rearLampLeft' : 'rearLampRight'
    const label = s > 0 ? 'Left ' : 'Right '
    return assembly === 'liftgateLamp'
      ? { ...layer(section, label + 'liftgate lamp · Reverse', 1.54, 1.43, 0.24 * s), onGate: true }
      : layer(section, label + 'outer lamp · Stop and turn', 1.45, 1.39, 0.49 * s)
  }
  if (panel === 'hatch') {
    const part = liftgateMotion(assembly, s, center, source)
    if (assembly === 'gateCamera') part.section = 'backupCamera'
    return part
  }
  const lamp = headlampMotion(assembly, s)
  if (lamp) return lamp
  const bodyPart =
    sideDoorMotion(panel, assembly, s) ??
    hitchMotion(assembly, s) ??
    frontBumperMotion(assembly, s) ??
    rearBumperMotion(assembly, s) ??
    chassisMotion(assembly === 'wheelLiner' ? 'chassisLiner' : assembly, s, center)
  if (bodyPart) return bodyPart
  if (assembly === 'visor') return layer('shell', 'Auto Clover rain guard', 0.12, 1.63, s * 0.4)
  switch (assembly) {
    // One translation per component, even where different finishes or a
    // moonroof opening divide a continuous stamping into multiple meshes.
    case 'roofSkin':
      return layer(assembly, 'Roof panel and headliner', 0, 1.94, 0)
    case 'moonroof':
      return layer(assembly, 'Moonroof glass and seal', 0, 2.32, 0)
    case 'roofRailLeft':
    case 'roofRailRight':
      return layer(assembly, (s > 0 ? 'Left' : 'Right') + ' · Gloss black flush rail', 0, 2.16, s * 0.3)
    case 'windscreen':
      return layer('shell', 'Windshield and mirror', -0.2, 1.67, 0)
    case 'pillarLiner':
      return layer('shell', 'A-pillar trim', -0.04, 1.48, s * 0.1)
    case 'bulkhead':
      return layer('shell', 'Engine bay structure', 0.17, 1.06, 0.16 * z)
    case 'intake':
      return layer('bay', 'Intake manifold', -0.19, 0.18, -0.32)
    case 'cover':
      return layer('bay', 'Engine cover', -0.14, 0.65, -0.35)
    case 'inverterLid':
      return layer('inverter', 'Power control unit cover', 0.08, 0.25, 0.38)
    case 'inverterBolts':
      return layer('inverter', 'Cover fastener', 0.08, 0.305, 0.38)
    case 'inverter':
      return layer('inverter', 'High-voltage connector and loom', 0.08, 0.37, 0.38)
    case 'coolant':
      return layer('bay', 'Coolant reservoir', -0.35, 0.32, 0.6 * s)
    case 'airbox':
      return layer('bay', 'Air intake and electrical hardware', 0.04, 0.54, 0.73 * s)
    case 'bay':
      return layer('bay', 'Radiator support', -0.65, 0.13, 0)
    case 'outlet':
      return layer('exhaust', 'Exhaust outlet', 0, -1.44, 0)
    case 'foldedBackrest':
    case 'seats':
      return layer(
        'shell',
        x > 0.15 ? 'Rear seat' : 'Front seat',
        x > 0.15 ? 0.08 : -0.12,
        1.03 + 0.24 * y,
        0.32 * z,
      )
    case 'dash':
      return layer('shell', name || 'Dashboard and console', -0.22, 1.07, 0.08 * z)
    case 'trim':
      return layer('shell', 'Interior trim', 0.07 * x, 0.67 + 0.29 * y, 0.18 * z)
    case 'tail':
      if (Math.abs(z) > 0.48 && x > 1)
        return layer('shell', 'Cargo side trim', 0.47, 0.89, 0.73 * s)
      return layer('shell', name || (y > 0.83 ? 'Rear quarter trim' : 'Cargo area trim'), 0.76,
        0.55 + 0.18 * y, 0.22 * z)
    case 'roof':
      if (x < -0.76) return layer('shell', 'Windshield and cowl', -0.2, 1.67, 0)
      return layer('shell', 'Pillars and quarter glass', 0.08 * x, 1.48, 0.14 * z)
    default:
      if (x < -2.03 && extent.z > 1) return layer('shell', 'Front fascia', -1.09, 0.74, 0)
      if (x > 2.06 && extent.z > 1) return layer('shell', 'Rear valance', 0.76, 0.65, 0)
      if (y < 0.4 && extent.x > 3.9) return layer('shell', 'Floor pan', 0, 0.48, 0)
      if (Math.abs(z) > 0.55)
        return layer(
          'shell',
          x > 1 ? 'Rear quarter panel' : x < -0.98 ? 'Front fender' : 'Rocker trim',
          0.15 * x,
          0.79 + 0.16 * y,
          0.65 * z,
        )
      return layer('shell', name || 'Body structure', 0.13 * x, 0.87, 0.39 * z)
  }
}

// Keep the rotor, spacer, tire, rim and fasteners coaxial as they spread.
// Travel is measured from the installed wider stance, not the stock rim.
const sportTravel = {
  spacer: ['2-inch wheel spacer · 50.8 mm', 1.115],
  tire: ['Continental SportContact 7 · 255/25 R22', 1.395],
  rim: ['22-inch gloss black five-spoke wheel', 1.76],
  lugs: ['Wheel lug nuts', 1.99],
}
const ko2Travel = {
  spacer: ['1-inch wheel spacer · 25.4 mm', 1.115],
  tire: ['BFGoodrich All-Terrain T/A KO2', 1.395],
  rim: ['17-inch bronze wheel', 1.76],
  lugs: ['Wheel lug nuts', 1.99],
}

function wheelMotion(source, z) {
  const { name, userData } = source
  const s = side(z)
  const component = userData.sportWheel ?? userData.ko2
  if (component) {
    const sport = !!userData.sportWheel
    const [label, distance] = (sport ? sportTravel : ko2Travel)[component]
    return {
      ...layer(sport ? 'sportWheels' : 'trailWheels', label, 0, -0.532, distance * s),
      nuts: component === 'lugs',
    }
  }
  if (/strut|coil|damper/i.test(name)) return layer('strut', name, 0, -0.22, 0.65 * s)
  const out = /tire|casing/i.test(name) ? 1.24 : /cap|lug/i.test(name) ? 1.91 : 1.61
  return layer('wheels', name, 0, -0.49, out * s)
}

const vec = () => new T.Vector3()
function measure(position, first, last, transform) {
  const bounds = new T.Box3(),
    point = vec()
  for (let i = first; i < last; i++) bounds.expandByPoint(point.fromBufferAttribute(position, i))
  return transform ? bounds.applyMatrix4(transform) : bounds
}

// Pack the newly modeled mechanical internals in a few indexed draws.
// Each range retains its source name for hit testing, including small fixings.
function mechanicalBatches(output, paintTint, guard) {
  const buckets = new Map()
  function add(section, name, g, color, move, metalness = 0.45, roughness = 0.4, painted = false) {
    const key = [section, metalness, roughness, painted].join('/')
    if (!buckets.has(key)) buckets.set(key, { section, metalness, roughness, painted, items: [] })
    buckets.get(key).items.push({ name, g, color, move })
  }
  addEngineInternals(add)
  addHybrid(add)
  addHybridAncillaries(add)
  addUnderpinnings(add, guard)
  addChassisParts(add)
  addSpareBay(add)
  addRoofFasteners(add)
  // Insulated runs live behind the trim. Uncover them only in the wiring
  // diagrams, with the headliner branch separated from the floor looms.
  addBodyHarness(
    add,
    (_, ...item) => add('distribution', ...item),
    (_, name, g, color, move, ...finish) =>
      add('roofWiring', name, g, color, [-0.07, 1.67, 0.035], ...finish),
  )
  addEngineHarness(add)
  const sensors = { wiring: 'forwardCamera', liftgate: 'backupCamera', frontBumper: 'frontRadar' }
  addDriverAssist((section, name, g, color, move, ...finish) => {
    const id = section === 'rearBumper' ? (move[2] > 0 ? 'leftRadar' : 'rightRadar') : sensors[section]
    add(id, name, g, color, move, ...finish)
  })
  addSideDoorParts(add)
  addLiftgateParts(add)
  addFrontBumperParts(add)
  addRearBumperParts(add)
  for (const { section, metalness, roughness, painted, items } of buckets.values()) {
    let count = 0,
      indices = 0
    for (const { g } of items) {
      count += g.attributes.position.count
      indices += g.index?.count ?? g.attributes.position.count
    }
    const g = new T.BufferGeometry()
    const xyz = new Float32Array(count * 3),
      normals = new Float32Array(count * 3),
      rgb = new Float32Array(count * 3)
    const index = count > 65535 ? new Uint32Array(indices) : new Uint16Array(indices)
    let n = 0,
      k = 0
    const pieces = []
    for (const { g: part, name, color, move } of items) {
      const position = part.attributes.position
      if (!part.attributes.normal) part.computeVertexNormals()
      xyz.set(position.array, n * 3)
      normals.set(part.attributes.normal.array, n * 3)
      const tint = new T.Color(color)
      for (let i = 0; i < position.count; i++) tint.toArray(rgb, (n + i) * 3)
      const size = part.index?.count ?? position.count
      for (let i = 0; i < size; i++) index[k++] = n + (part.index ? part.index.getX(i) : i)
      pieces.push({
        name,
        first: n,
        end: n + position.count,
        until: k,
        offset: move,
        bounds: measure(position, 0, position.count),
      })
      n += position.count
      part.dispose()
    }
    g.setAttribute('position', new T.BufferAttribute(xyz, 3))
    g.setAttribute('normal', new T.BufferAttribute(normals, 3))
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    g.setIndex(new T.BufferAttribute(index, 1))
    const material = new T.MeshStandardMaterial({ metalness, roughness, vertexColors: true, side: T.DoubleSide })
    if (painted && paintTint) material.color = paintTint
    output(section, g, material, pieces)
  }
}

// First detach the tongue from the receiver, then lift the mast, fork
// the two bikes apart and unpack each in its own handed coordinate frame.
function rackMotion(name) {
  if (name === 'Fixed hitch tongue') return layer('rack', name, 1.43, 0.1, 0)
  if (name === 'RidgeBack mast and tilt hinge') return layer('rack', name, 1.64, 0.38, 0)
  if (name === 'Upper cradle straps') return layer('rack', name, 1.77, 0.93, 0)
  return layer('rack', name, 1.77, 0.67, 0)
}
const stations = {
  inner: new T.Vector3(2.89, 0.87, 0.33),
  outer: new T.Vector3(3.78, 0.87, -0.33),
}
function bikeMotion(station, assembly, transform) {
  const { name, offset } = trekComponents[assembly]
  const delta = vec().fromArray(offset).applyMatrix3(new T.Matrix3().setFromMatrix4(transform))
  return layer(station, name, ...delta.add(stations[station]).toArray())
}

function copyAssembly(source, kind, output, fitment = null) {
  source.updateWorldMatrix(true, false)
  // Mechanical internals are built in body coordinates. Express the
  // wheels and tow rig in that frame without moving the parked geometry.
  const transform = source.matrixWorld.clone()
  if (kind === 'wheel' || kind === 'trailer') transform.elements[13] -= fitment?.lift ?? 0
  const g = source.geometry,
    position = g.attributes.position
  if (!position || !source.material.visible) return
  const ranges = g.userData.pieces ?? [{ end: position.count, assembly: source.userData.assembly }]
  const groups = new Map()
  let first = 0,
    upright
  for (const { end, assembly, until } of ranges) {
    const start = first
    first = end
    if (assembly === 'occlusion' || assembly === 'inspectionBacking' || start === end) continue
    // Inspection omits trip luggage and shows the complete bench upright.
    // Keep this split local to inspection, even for finishes shared with
    // the body. Apply it before measuring so both backrests spread alike.
    const folded = assembly === 'foldedBackrest'
    if (folded) upright ??= backrestFold.clone().invert().multiply(transform)
    const pose = folded ? upright : transform
    const bounds = measure(position, start, end, pose)
    const center = bounds.getCenter(vec())
    let motion
    if (kind === 'wheel') {
      motion =
        brakeMotion(assembly ?? source.name, side(center.z), center.x < 0) ??
        wheelMotion(source, center.z)
    } else if (kind === 'trailer') {
      motion = assembly ?? trailerPart(source, center)
      if (!motion) continue
    } else if (kind === 'accessory') {
      motion = source.userData.sportPart ?? source.userData.trailPart ?? assembly
      if (!motion) continue
    } else if (kind === 'rack') motion = rackMotion(source.name)
    else if (kind === 'inner' || kind === 'outer') motion = bikeMotion(kind, assembly, pose)
    else if (kind === 'bars') motion = layer('bars', source.name || 'Crossbar', 0, 2.59, 0)
    else if (kind === 'box') motion = layer('roofkit', boxModel, 0, 2.94, 0)
    else if (kind === 'tent') motion = layer('tentkit', 'Roof tent', 0, 3.34, 0)
    else
      motion = bodyMotion(
        kind,
        assembly ?? source.userData.assembly ?? kind,
        center,
        bounds.getSize(vec()),
        source,
      )
    // Isolate upgraded finishes from the rest of each shared batch so the
    // Sport filter can show them without pulling in unrelated hardware.
    if (fitment?.sport && (assembly === 'lampCover' || assembly === 'Caliper')) {
      motion.name = assembly === 'Caliper' ? 'Blue brake caliper' : 'Smoked wraparound lens'
      motion.sportFinish = true
    }
    const suffix = motion.onGate ? 'Gate' : motion.sportFinish ? 'Sport' : motion.deck ? 'Deck' : ''
    const key = folded ? assembly : motion.section + suffix
    if (!groups.has(key)) groups.set(key, { pose, pieces: [] })
    groups.get(key).pieces.push({ ...motion, bounds, first: start, end, until })
  }
  for (const { pose, pieces } of groups.values()) {
    // Share intact batches. For split paint/trim batches pack only the
    // matching triangles so each section gets a compact morph buffer.
    const copy = new T.BufferGeometry()
    let length = 0
    if (!g.index) {
      for (const p of pieces) p.until = length += p.end - p.first
    }
    if (g.index || length === position.count) {
      for (const [key, attribute] of Object.entries(g.attributes)) copy.setAttribute(key, attribute)
      // Indexed bike batches already store index and vertex boundaries.
      if (g.index) {
        copy.setIndex(g.index)
        if (pieces.length === 1) pieces[0].until = g.index.count
      }
    } else {
      for (const [key, { array, itemSize, normalized }] of Object.entries(g.attributes)) {
        const compact = new array.constructor(length * itemSize)
        let cursor = 0
        for (const { first, end, until } of pieces) {
          compact.set(array.subarray(first * itemSize, end * itemSize), cursor)
          cursor = until * itemSize
        }
        copy.setAttribute(key, new T.BufferAttribute(compact, itemSize, normalized))
      }
      for (const p of pieces) {
        p.first = p.until - (p.end - p.first)
        p.end = p.until
      }
    }
    output(pieces[0].section, copy, source.material, pieces, pose)
  }
}

export function makeExploded(parts, wheels, trail = null, trailerRoots = null, paintTint = null, tentRoots = []) {
  const root = new T.Group(),
    batches = [],
    extras = new Set()
  root.name = 'Exploded view'
  const ownedMaterials = new Set()
  const point = vec(),
    direction = vec()
  function output(section, g, mat, pieces, transform) {
    const deltas = new Float32Array(g.attributes.position.count * 3)
    const inverse = transform ? new T.Matrix3().setFromMatrix4(transform).invert() : null
    for (const piece of pieces) {
      direction.fromArray(piece.offset)
      if (inverse) direction.applyMatrix3(inverse)
      for (let i = piece.first; i < piece.end; i++) direction.toArray(deltas, i * 3)
    }
    g.morphTargetsRelative = true
    g.morphAttributes.position = [new T.BufferAttribute(deltas, 3)]
    // Keep smoked lenses legible under the inspection lights even when
    // entering the viewer with the car switched off or reversing.
    if (section === 'rearLampLeft' || section === 'rearLampRight') {
      mat = mat.clone()
      ownedMaterials.add(mat)
      mat.color.multiplyScalar(1.5)
      if (mat.isMeshStandardMaterial) mat.envMapIntensity *= 1.6
      if (mat.userData.runningIntensity) mat.emissiveIntensity = mat.userData.runningIntensity * 0.16
      if (mat.name === 'reverse-lamp') mat.emissiveIntensity = 0
    }
    const mesh = new T.Mesh(g, mat)
    if (transform) mesh.applyMatrix4(transform)
    mesh.name = section
    mesh.userData.origin = mesh.position.clone()
    mesh.userData.travel = vec()
    mesh.frustumCulled = false
    mesh.userData.ranges = pieces
    mesh.userData.cargo = cargoSections.includes(section)
    if (section === 'cargoDeck') {
      for (const p of pieces) p.closed = p.bounds.clone()
    }
    batches.push(mesh)
    root.add(mesh)
  }
  mechanicalBatches((section, geometry, material, pieces) => {
    ownedMaterials.add(material)
    output(section, geometry, material, pieces)
  }, paintTint, trail?.guard)
  // Some accessories travel with a hinged body panel. Collect them once
  // and keep their hardware and light effects out of the painted shell.
  const equipment = new Set()
  for (const assembly of [...(trail?.inspectionRoots ?? []), ...tentRoots]) {
    assembly.traverseVisible((mesh) => {
      if (mesh.isMesh) equipment.add(mesh)
    })
  }
  for (const unit of parts) {
    const kind =
      unit.name === 'engine-bay' ? 'bay' : (unit.userData.panel ?? unit.userData.assembly)
    unit.traverseVisible((mesh) => {
      if (mesh.isMesh && !equipment.has(mesh)) copyAssembly(mesh, kind, output, trail)
    })
  }
  wheels.traverseVisible((mesh) => {
    if (mesh.isMesh) copyAssembly(mesh, 'wheel', output, trail)
  })
  for (const mesh of equipment) {
    if (mesh.userData.sportPart || mesh.userData.trailPart || mesh.geometry.userData.pieces)
      copyAssembly(mesh, 'accessory', output)
  }
  if (trailerRoots) {
    forEachTrailerPart(trailerRoots, (mesh) => copyAssembly(mesh, 'trailer', output, trail))
  }
  function accessories(children) {
    for (const obj of children) {
      const kind = {
        'WingBar Edge': 'bars',
        [boxModel]: 'box',
        'Wedge roof tent': 'tent',
        'Yakima RidgeBack 2': 'rack',
        'Trek Madone road bike': obj.userData.station,
      }[obj.name]
      if (!kind || extras.has(obj) || !obj.visible) continue
      extras.add(obj)
      obj.traverseVisible((mesh) => {
        if (mesh.isMesh) copyAssembly(mesh, kind, output)
      })
    }
  }
  const selected = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshBasicMaterial({
      color: 0xff3616,
      opacity: 0.63,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  )
  const board = new T.Matrix4()
  selected.visible = false
  selected.frustumCulled = false
  root.add(selected)
  // Keep the CPU picking surface, projected bounds and the GPU morph
  // in the same space. Lift the bikes off the cradles before disassembly.
  function spread(mesh, amount, mode) {
    if (towSections.includes(mesh.name)) return spreadTrailer(mesh, amount, mode)
    const base = stations[mesh.name]
    const delta = mesh.userData.travel
    const weight = base ? T.MathUtils.smoothstep(amount, 0.28, 1) : amount
    if (mesh.userData.cargo) {
      cargoPose(mesh.name, amount, delta, board, mode === 'all')
      if (mesh.name === 'cargoDeck') {
        board.decompose(mesh.position, mesh.quaternion, mesh.scale)
        for (const p of mesh.userData.ranges) p.bounds.copy(p.closed).applyMatrix4(board)
      } else {
        mesh.position.copy(mesh.userData.origin).add(delta)
      }
    } else if (mesh.name === 'trailCarrier') {
      // Follow the CURT beam until the transverse pin clears the receiver.
      // The complete carrier slides out before the arm and spare separate.
      const release = T.MathUtils.smoothstep(amount, 0, 0.16)
      const slide = T.MathUtils.smoothstep(amount, 0.16, 0.56)
      const unpack = T.MathUtils.smoothstep(amount, 0.34, 1)
      const { pin, offset } = mesh.userData.ranges[0]
      delta.set(
        0.8 * (amount - unpack) + 0.52 * (slide - unpack),
        -0.52 * (amount - unpack),
        pin ? offset[2] * (release - unpack) : 0,
      )
      mesh.position.copy(mesh.userData.origin).add(delta)
      mesh.morphTargetInfluences[0] = unpack
      return
    } else if (mesh.userData.ranges[0].nuts) {
      // Unseat the lug nuts ahead of the rim. Stay on the hub axis.
      const side = Math.sign(mesh.userData.ranges[0].offset[2])
      delta.z = side * 0.085 * (T.MathUtils.smoothstep(amount, 0, 0.13) - amount)
      mesh.position.copy(mesh.userData.origin).add(delta)
    } else if (base) {
      const release = T.MathUtils.smoothstep(amount, 0, 0.76)
      delta.copy(base).multiplyScalar(release - weight)
      delta.x += 1.77 * (amount - release)
      delta.y += 0.26 * Math.sin(Math.PI * release)
      mesh.position.copy(mesh.userData.origin).add(delta)
    }
    mesh.morphTargetInfluences[0] = weight
  }
  const shift = (mesh, p) =>
    direction
      .fromArray(p.offset)
      .multiplyScalar(mesh.morphTargetInfluences[0])
      .add(mesh.userData.travel)
  const ray = new T.Raycaster(),
    focus = vec(),
    home = vec()
  let selection
  function pick(camera, x, y) {
    selection = null
    selected.visible = false
    ray.setFromCamera({ x, y }, camera)
    const hit = ray.intersectObjects(
      batches.filter((m) => m.visible),
      false,
    )[0]
    if (!hit) return null
    const { object, faceIndex } = hit
    const part = object.userData.ranges.find((p) => p.until > faceIndex * 3)
    if (!part) return null
    selection = { object, part, picked: hit.point.clone() }
    focus.copy(hit.point)
    // The deck rotates about a moving edge. Retain the picked point and
    // highlight in its closed coordinate frame for reversible scrubbing.
    home.copy(hit.point)
    if (part.closed) {
      selection.inverse = board.clone().invert()
      home.applyMatrix4(selection.inverse)
    } else home.sub(shift(object, part))
    selected.position.set(0, 0, 0)
    selected.quaternion.identity()
    // A service part may span several finishes. Follow the entire rigid
    // part but keep any identically named pieces on other layers separate.
    const groupByName =
      (!wheelSections.has(object.name) && bodySections.has(object.name)) ||
      (object.name === 'battery' && /^Li-ion cell C\d{3}$/.test(part.name))
    const spans = []
    let count = 0
    for (const mesh of groupByName ? batches : [object]) {
      if (!mesh.visible || mesh.name !== object.name) continue
      let start = 0
      for (const range of mesh.userData.ranges) {
        const samePart = groupByName
          ? range.name === part.name && range.offset.every((v, i) => v === part.offset[i])
          : range === part
        if (samePart) {
          spans.push({ mesh, start, end: range.until })
          count += range.until - start
        }
        start = range.until
      }
    }
    const vertices = new Float32Array(3 * count)
    let next = 0
    for (const { mesh, start, end } of spans) {
      const { index } = mesh.geometry
      for (let i = start; i < end; i++) {
        mesh.getVertexPosition(index ? index.getX(i) : i, point)
        point.applyMatrix4(mesh.matrixWorld).toArray(vertices, 3 * next++)
      }
    }
    selected.geometry.dispose()
    selected.geometry = new T.BufferGeometry().setAttribute(
      'position',
      new T.BufferAttribute(vertices, 3),
    )
    selected.visible = true
    return part.name
  }
  let previousMode
  const center = vec(),
    guideStart = vec(),
    assembled = new T.Box3()
  function frame(camera, a, e, zoom, { mode, amount, part }, bike, roof, kind = 'box') {
    if (!part || mode !== previousMode) selection = null
    selected.visible = !!selection
    previousMode = mode
    const extents = new T.Box3()
    assembled.makeEmpty()
    const installed = {
      rack: !!bike,
      inner: !!bike,
      outer: !!bike,
      bars: roof && kind === 'box',
      roofkit: roof && kind === 'box',
      tentkit: roof && kind === 'tent',
    }
    const wheel = mode === 'frontWheel' || mode === 'rearWheel'
    const brake = mode === 'frontBrake' || mode === 'rearBrake'
    for (const mesh of batches) {
      if (wheel || brake) {
        const bounds = mesh.userData.ranges[0].bounds
        mesh.visible =
          (mesh.name === 'brakes' || (wheel && wheelSections.has(mesh.name))) &&
          bounds.min.z > 0 &&
          bounds.min.x < 0 === mode.startsWith('front')
      } else {
        mesh.visible =
          (installed[mesh.name] ?? true) &&
          (mode === 'all'
            ? mesh.name !== 'roofWiring' && mesh.name !== 'wiring'
            : systems[mode].includes(mesh.name) ||
              (mode === 'sport' && mesh.userData.ranges[0].sportFinish === true) ||
              (mode === 'trail' && !!trail?.carrierEye && mesh.name === 'hitch') ||
              (mode === 'liftgate' && mesh.userData.ranges[0].onGate === true))
      }
      if (!mesh.visible) continue
      spread(mesh, amount, mode)
      for (const p of mesh.userData.ranges) {
        if (selection) assembled.union(p.closed ?? p.bounds)
        shift(mesh, p)
        extents.expandByPoint(point.copy(p.bounds.min).add(direction))
        extents.expandByPoint(point.copy(p.bounds.max).add(direction))
      }
    }
    extents.getCenter(center)
    // Fit the projected bounds of each part, including detached hardware.
    // Nearer parts get more space. Recompute for portrait and landscape.
    camera.fov = 18
    camera.near = 0.02
    camera.far = 140
    camera.zoom = zoom
    const out = vec().set(-Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e))
    const right = vec().crossVectors(camera.up, out).normalize()
    const top = vec().crossVectors(out, right)
    let radius = 1
    const slope = Math.tan((camera.fov * Math.PI) / 360) * 0.91
    for (const axis of [top, right])
      for (const sign of [-1, 1]) {
        const n = axis
          .clone()
          .multiplyScalar(sign / (slope * (axis === top ? 1 : camera.aspect)))
          .add(out)
        for (const mesh of batches)
          if (mesh.visible)
            for (const p of mesh.userData.ranges) {
              const { min, max } = p.bounds
              point.set(n.x < 0 ? min.x : max.x, n.y < 0 ? min.y : max.y, n.z < 0 ? min.z : max.z)
              point.add(shift(mesh, p)).sub(center)
              radius = Math.max(radius, point.dot(n))
            }
      }
    if (trailerRoots && (mode === 'all' || mode === 'trailer')) {
      // Preserve depth precision when framing a long rig in portrait.
      camera.near = Math.max(0.02, (radius - 12) * 0.12)
      camera.far = Math.max(140, radius + 24)
    }
    if (selection) {
      // The fit camera recenters an isolated system as it leaves the car.
      // Trace local travel within that system, cancelling the camera pan.
      guideStart.copy(home).add(center).sub(assembled.getCenter(point))
      if (selection.inverse) {
        focus.copy(home).applyMatrix4(board)
        selected.matrix.multiplyMatrices(board, selection.inverse)
        selected.matrix.decompose(selected.position, selected.quaternion, selected.scale)
      } else {
        focus.copy(home).add(shift(selection.object, selection.part))
        selected.position.copy(focus).sub(selection.picked)
      }
      center.lerp(focus, T.MathUtils.smoothstep(zoom, 1, 2.5))
    }
    camera.position.copy(center).addScaledVector(out, radius)
    camera.lookAt(center)
    camera.updateProjectionMatrix()
  }
  // Screen-space witness line from the assembled mounting point to the
  // exact spot touched. Project it again after each orbit and separation.
  function guide(svg, camera, width, height) {
    if (!svg) return
    svg.style.visibility = selection ? 'visible' : 'hidden'
    if (!selection) return
    const [line, start, end] = svg.children
    const project = (world, circle, i) => {
      point.copy(world).project(camera)
      const x = ((1 + point.x) * width) / 2
      const y = ((1 - point.y) * height) / 2
      circle.setAttribute('cx', x)
      circle.setAttribute('cy', y)
      line.setAttribute('x' + i, x)
      line.setAttribute('y' + i, y)
    }
    project(guideStart, start, 1)
    project(focus, end, 2)
  }
  // A wheel change invalidates the cached inspection. Only dispose the
  // copies and inspection finishes. Park still owns the original materials.
  function dispose() {
    root.removeFromParent()
    for (const mesh of batches) mesh.geometry.dispose()
    for (const material of ownedMaterials) material.dispose()
    selected.geometry.dispose()
    selected.material.dispose()
  }
  return { root, frame, accessories, pick, guide, trail, tentMounted: tentRoots.length > 0, dispose }
}
