import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { indexGeometry } from './indexedParts.js'
import { finishBuild } from '../viewerLoading.js'
import { brakeMotion } from '../pearlWheels.js'
import { headlampMotion } from './headlamps.js'
import { trekComponents } from './trek.js'
import { boxModel } from '../roofKit.js'
import { addEngineInternals } from './engineInternals.js'
import { addEngineSystems } from './engineSystems.js'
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
  fuel: ['fuel'],
  cooling: ['cooling'],
  manifold: ['manifold'],
  transaxle: transmission,
  inverter: ['inverter'],
  battery: ['battery'],
  rear: ['rear'],
  exhaust: ['exhaust'],
  suspension: ['brakes', 'strut', 'suspension'],
  floor: ['floor', 'underCover'],
  engine: ['engine', ...transmission, 'bay', 'inverter', 'engineHardware', 'fuel', 'cooling', 'manifold'],
  hybrid: ['inverter', ...transmission, 'battery', 'cables', 'rear'],
  underside: ['chassis', 'sparePan', 'hitch', 'suspension', 'exhaust', 'manifold', 'floor', 'underCover', 'rear', 'brakes', 'strut'],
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
function* mechanicalBatches(output, paintTint, guard, animated) {
  const buckets = new Map()
  const tint = new T.Color()
  function add(section, name, g, color, move, metalness = 0.45, roughness = 0.4, painted = false) {
    const key = [section, metalness, roughness, painted].join('/')
    if (!buckets.has(key)) buckets.set(key, { section, metalness, roughness, painted, items: [] })
    // These untextured parts are generated solely for inspection. Keep
    // sharp edges by comparing normals as well as positions, within one
    // part only. Drop temporary UVs before queuing thousands of pieces.
    g.deleteAttribute('uv')
    if (!g.attributes.normal) g.computeVertexNormals()
    if (!g.index) indexGeometry(g)
    buckets.get(key).items.push({ name, g, color, move })
  }
  addEngineSystems(add)
  yield 'hybrid'
  if (!animated) {
    addEngineInternals(add)
    addHybrid(add)
  }
  addHybridAncillaries(add)
  yield 'chassis'
  addUnderpinnings(add, guard)
  addChassisParts(add)
  addSpareBay(add)
  addRoofFasteners(add)
  yield 'wiring'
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
  yield 'doors'
  addSideDoorParts(add)
  addLiftgateParts(add)
  addFrontBumperParts(add)
  addRearBumperParts(add)
  yield 'grouping'
  for (const { section, metalness, roughness, painted, items } of buckets.values()) {
    let count = 0,
      indices = 0
    for (const { g } of items) {
      count += g.attributes.position.count
      indices += g.index?.count ?? g.attributes.position.count
    }
    const g = new T.BufferGeometry()
    // Positions and displacements retain their original float precision.
    // Normalized shorts halve normal/color storage without changing edges.
    const xyz = new Float32Array(count * 3),
      normals = new Int16Array(count * 3),
      rgb = new Uint16Array(count * 3)
    const index = count > 65535 ? new Uint32Array(indices) : new Uint16Array(indices)
    let n = 0,
      k = 0
    const pieces = []
    for (const { g: part, name, color, move } of items) {
      const position = part.attributes.position
      xyz.set(position.array, n * 3)
      const source = part.attributes.normal.array
      tint.set(color)
      const red = Math.round(tint.r * 65535)
      const green = Math.round(tint.g * 65535)
      const blue = Math.round(tint.b * 65535)
      for (let j = 0, dest = n * 3; j < source.length; j += 3, dest += 3) {
        normals[dest] = Math.round(source[j] * 32767)
        normals[dest + 1] = Math.round(source[j + 1] * 32767)
        normals[dest + 2] = Math.round(source[j + 2] * 32767)
        rgb[dest] = red
        rgb[dest + 1] = green
        rgb[dest + 2] = blue
      }
      const size = part.index?.count ?? position.count
      const indexStart = k
      for (let i = 0; i < size; i++) index[k++] = n + (part.index ? part.index.getX(i) : i)
      pieces.push({
        name,
        first: n,
        end: n + position.count,
        indexStart,
        until: k,
        offset: move,
        bounds: measure(position, 0, position.count),
      })
      n += position.count
      part.dispose()
    }
    items.length = 0
    g.setAttribute('position', new T.BufferAttribute(xyz, 3))
    g.setAttribute('normal', new T.BufferAttribute(normals, 3, true))
    g.setAttribute('color', new T.BufferAttribute(rgb, 3, true))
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
const accessoryTypes = {
  'WingBar Edge': 'bars',
  [boxModel]: 'box',
  'Wedge roof tent': 'tent',
  'Yakima RidgeBack 2': 'rack',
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
    firstIndex = 0,
    upright
  for (const { end, assembly, until } of ranges) {
    const start = first
    const indexStart = firstIndex
    first = end
    // Advance both cursors even when a hidden backing or an unrelated
    // finish will be omitted. Indexed pieces have independent vertices.
    firstIndex = until ?? g.index?.count ?? end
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
    groups.get(key).pieces.push({ ...motion, bounds, first: start, end, indexStart, until: firstIndex })
  }
  for (const { pose, pieces } of groups.values()) {
    // Share intact batches. For split paint/trim batches pack only the
    // matching triangles so each section gets a compact morph buffer.
    const copy = new T.BufferGeometry()
    copy.userData.indexedSource = !!g.userData.indexedParts
    let length = 0, indices = 0
    for (const p of pieces) {
      length += p.end - p.first
      indices += p.until - p.indexStart
    }
    if (length === position.count) {
      for (const [key, attribute] of Object.entries(g.attributes)) copy.setAttribute(key, attribute)
      copy.setIndex(g.index)
      // The detached meshes that bake the trailer's flexible connections
      // are inspection-only. Park owns all other intact source buffers.
      copy.userData.borrowed = kind !== 'trailer' || !!source.parent
    } else {
      for (const [key, { array, itemSize, normalized }] of Object.entries(g.attributes)) {
        const compact = new array.constructor(length * itemSize)
        let cursor = 0
        for (const { first, end } of pieces) {
          compact.set(array.subarray(first * itemSize, end * itemSize), cursor)
          cursor += (end - first) * itemSize
        }
        copy.setAttribute(key, new T.BufferAttribute(compact, itemSize, normalized))
      }
      const index = g.index && (length > 65535 ? new Uint32Array(indices) : new Uint16Array(indices))
      let vertex = 0, cursor = 0
      for (const p of pieces) {
        const offset = vertex - p.first
        const count = p.until - p.indexStart
        if (index) {
          for (let j = p.indexStart; j < p.until; j++) index[cursor++] = g.index.array[j] + offset
        } else cursor += count
        p.first = vertex
        p.end += offset
        vertex = p.end
        p.indexStart = cursor - count
        p.until = cursor
      }
      if (index) copy.setIndex(new T.BufferAttribute(index, 1))
    }
    output(pieces[0].section, copy, source.material, pieces, pose)
  }
}

// Park keeps doors and hinged sections independent. In inspection their
// hinge transforms are fixed. Combine compatible opaque finishes while
// retaining each range's face and vertex address.
function copyBody(parts, equipment, output, trail) {
  const batches = new Map()
  function emit(section, g, material, pieces, pose) {
    // Only Park's indexed body and mapped inserts use this shortcut.
    // Preserve local vertex motion for custom shaders and the original
    // transparent sort bounds. Other assemblies have their own timelines.
    const offset = pieces[0].offset
    const rigid = (g.userData.indexedSource || !!material.map) &&
      !material.transparent && !material.transmission && !material.isShaderMaterial &&
      pieces.every(p => p.offset[0] === offset[0] && p.offset[1] === offset[1] && p.offset[2] === offset[2])
    output(section, g, material, pieces, pose, rigid)
  }
  function collect(section, g, material, pieces, pose) {
    const first = pieces[0]
    if (material.transparent || material.transmission || first.sportFinish || first.onGate)
      return emit(section, g, material, pieces, pose)
    // Normals can be computed before or after paint. Attribute insertion
    // order has no effect on whether the two buffers can share a draw.
    const layout = Object.entries(g.attributes)
      .map(([name, a]) => [name, a.itemSize, a.array.constructor.name, a.normalized].join(':'))
      .sort().join(',')
    const key = [section, material.id, !!g.index, layout, pose.elements].join('/')
    if (!batches.has(key)) batches.set(key, { section, material, pose, geometries: [], ranges: [] })
    const batch = batches.get(key)
    batch.geometries.push(g)
    batch.ranges.push(pieces)
  }
  for (const unit of parts) {
    const kind = unit.name === 'engine-bay' ? 'bay' : (unit.userData.panel ?? unit.userData.assembly)
    unit.traverseVisible((mesh) => {
      if (mesh.isMesh && !equipment.has(mesh)) copyAssembly(mesh, kind, collect, trail)
    })
  }
  for (const { section, material, pose, geometries, ranges } of batches.values()) {
    if (geometries.length === 1) {
      emit(section, geometries[0], material, ranges[0], pose)
      continue
    }
    const merged = mergeGeometries(geometries)
    merged.userData.indexedSource = geometries.every(g => g.userData.indexedSource)
    const pieces = []
    let vertex = 0, index = 0
    for (let i = 0; i < geometries.length; i++) {
      const g = geometries[i]
      for (const p of ranges[i]) {
        p.first += vertex
        p.end += vertex
        p.indexStart += index
        p.until += index
        pieces.push(p)
      }
      vertex += g.attributes.position.count
      index += g.index?.count ?? g.attributes.position.count
      g.dispose()
    }
    emit(section, merged, material, pieces, pose)
  }
}

export function makeExploded(...args) {
  return finishBuild(assembleExploded(...args))
}

export function* assembleExploded(parts, wheels, trail = null, trailerRoots = null, paintTint = null, tentRoots = [], { animated = false } = {}) {
  const root = new T.Group(),
    batches = [],
    visible = [],
    extras = new Set()
  let rangeCount = 0
  root.name = 'Exploded view'
  const ownedMaterials = new Set()
  const point = vec(),
    direction = vec()
  function output(section, g, mat, pieces, transform, rigidBody = false) {
    // Translating the mesh avoids a float morph texture when every
    // vertex follows the same path. Keep wheel stacks independently pickable.
    const rigid = rigidBody || (pieces.length === 1 &&
      (wheelSections.has(section) || section === 'brakes' || section === 'strut'))
    if (!rigid) {
      const deltas = new Float32Array(g.attributes.position.count * 3)
      const inverse = transform ? new T.Matrix3().setFromMatrix4(transform).invert() : null
      for (const piece of pieces) {
        direction.fromArray(piece.offset)
        if (inverse) direction.applyMatrix3(inverse)
        for (let i = piece.first; i < piece.end; i++) direction.toArray(deltas, i * 3)
      }
      g.morphTargetsRelative = true
      g.morphAttributes.position = [new T.BufferAttribute(deltas, 3)]
    }
    // Relative morph bounds contain both endpoints of every linear
    // trajectory. Matrix changes, including the cargo deck, apply outside.
    g.computeBoundingSphere()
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
    mesh.userData.rigid = rigid
    mesh.userData.ranges = pieces
    mesh.matrixAutoUpdate = false
    mesh.userData.cargo = cargoSections.includes(section)
    if (section === 'cargoDeck') {
      for (const p of pieces) p.closed = p.bounds.clone()
    }
    batches.push(mesh)
    rangeCount += pieces.length
    root.add(mesh)
  }
  let selected, built = false
  try {
    // Keep the subframes, suspension, cooling, fuel and exhaust in the
    // cutaway. Only the animated powertrain has its own moving replacement.
    yield* mechanicalBatches((section, geometry, material, pieces) => {
      ownedMaterials.add(material)
      output(section, geometry, material, pieces)
    }, paintTint, trail?.guard, animated)
    yield 'panels'
    // Some accessories travel with a hinged body panel. Collect them once
    // and keep their hardware and light effects out of the painted shell.
    const equipment = new Set()
    for (const assembly of [...(trail?.inspectionRoots ?? []), ...tentRoots]) {
      assembly.traverseVisible((mesh) => {
        if (mesh.isMesh) equipment.add(mesh)
      })
    }
    copyBody(parts, equipment, output, trail)
    yield 'equipment'
    wheels.traverseVisible((mesh) => {
      if (mesh.isMesh && !mesh.userData.rearSuspension) copyAssembly(mesh, 'wheel', output, trail)
    })
    for (const mesh of equipment) {
      if (mesh.userData.sportPart || mesh.userData.trailPart || mesh.geometry.userData.pieces)
        copyAssembly(mesh, 'accessory', output)
    }
    if (trailerRoots) {
      forEachTrailerPart(trailerRoots, (mesh) => copyAssembly(mesh, 'trailer', output, trail))
    }
    yield 'draw'
    built = true
  } finally {
    // Done or Back can cancel a partially constructed inspection.
    if (!built) dispose()
  }
  function accessories(children) {
    for (const obj of children) {
      const kind = obj.name === 'Trek Madone road bike' ? obj.userData.station : accessoryTypes[obj.name]
      if (!kind || extras.has(obj) || !obj.visible) continue
      extras.add(obj)
      obj.traverseVisible((mesh) => {
        if (mesh.isMesh) copyAssembly(mesh, kind, output)
      })
    }
  }
  selected = new T.Mesh(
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
  root.add(selected)
  // Keep the CPU picking surface, projected bounds and the GPU morph
  // in the same space. Lift the bikes off the cradles before disassembly.
  function spread(mesh, amount, mode) {
    if (towSections.includes(mesh.name)) return spreadTrailer(mesh, amount, mode)
    const base = stations[mesh.name]
    const delta = mesh.userData.travel
    if (mesh.userData.rigid) {
      const { offset, nuts } = mesh.userData.ranges[0]
      delta.fromArray(offset).multiplyScalar(amount)
      // Unseat the lug nuts before the rim without leaving the hub axis.
      if (nuts) delta.z += Math.sign(offset[2]) * 0.085 * (T.MathUtils.smoothstep(amount, 0, 0.13) - amount)
      mesh.position.copy(mesh.userData.origin).add(delta)
      return
    }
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
      .multiplyScalar(mesh.userData.rigid ? 0 : mesh.morphTargetInfluences[0])
      .add(mesh.userData.travel)
  const ray = new T.Raycaster(),
    pointer = new T.Vector2(),
    localRay = new T.Ray(),
    inverseRoot = new T.Matrix4(),
    pickBounds = new T.Box3(),
    hits = [],
    focus = vec(),
    home = vec()
  let selection
  // Cull against each posed part before testing triangles. Narrow the
  // private wrapper's draw range for the raycast to preserve face indices.
  function nearestHit(camera, x, y) {
    ray.setFromCamera(pointer.set(x, y), camera)
    localRay.copy(ray.ray).applyMatrix4(inverseRoot.copy(root.matrixWorld).invert())
    let cursor = 0, nearest
    for (const mesh of visible) {
      const g = mesh.geometry
      const { start, count } = g.drawRange
      try {
        for (const p of mesh.userData.ranges) {
          pickBounds.min.fromArray(posed, cursor)
          pickBounds.max.fromArray(posed, cursor + 3)
          cursor += 6
          if (localRay.intersectsBox(pickBounds.expandByScalar(1e-5))) {
            g.setDrawRange(p.indexStart, p.until - p.indexStart)
            mesh.raycast(ray, hits)
            for (const hit of hits) {
              if (!nearest || hit.distance < nearest.distance) nearest = hit
            }
            hits.length = 0
          }
        }
      } finally {
        g.setDrawRange(start, count)
      }
    }
    return nearest
  }
  function pick(camera, x, y) {
    selection = null
    selected.visible = false
    const hit = nearestHit(camera, x, y)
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
    for (const mesh of groupByName ? visible : [object]) {
      if (mesh.name !== object.name) continue
      for (const range of mesh.userData.ranges) {
        const samePart = groupByName
          ? range.name === part.name && range.offset.every((v, i) => v === part.offset[i])
          : range === part
        if (samePart) {
          spans.push({ mesh, start: range.indexStart, end: range.until })
          count += range.until - range.indexStart
        }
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
    selected.geometry.computeBoundingSphere()
    selected.visible = true
    return part.name
  }
  const center = vec(), guideStart = vec(),
    out = vec(), right = vec(), top = vec(), normal = vec(), lastUp = vec(),
    extents = new T.Box3(), assembled = new T.Box3()
  let previousMode, previousEquipment, previousCount, previousAmount
  let lastAngle, lastElevation, lastAspect, radius
  // Six world-aligned extrema per visible range. Keep double precision to
  // match the original Box3 framing, even for portrait trailer views.
  let posed = new Float64Array(0), used = 0
  function filter(mode, bike, box, tent) {
    const wheel = mode === 'frontWheel' || mode === 'rearWheel'
    const brake = mode === 'frontBrake' || mode === 'rearBrake'
    const front = mode.startsWith('front')
    visible.length = 0
    assembled.makeEmpty()
    for (const mesh of batches) {
      const { name } = mesh
      const first = mesh.userData.ranges[0]
      if (wheel || brake) {
        mesh.visible = (name === 'brakes' || (wheel && wheelSections.has(name))) &&
          first.bounds.min.z > 0 && (first.bounds.min.x < 0) === front
      } else {
        const installed = name === 'rack' || name === 'inner' || name === 'outer' ? bike
          : name === 'bars' || name === 'roofkit' ? box
          : name === 'tentkit' ? tent : true
        mesh.visible = !!installed && (mode === 'all'
          ? name !== 'roofWiring' && name !== 'wiring'
          : systems[mode].includes(name) ||
            (mode === 'sport' && first.sportFinish === true) ||
            (mode === 'trail' && !!trail?.carrierEye && name === 'hitch') ||
            (mode === 'liftgate' && first.onGate === true))
      }
      if (!mesh.visible) continue
      visible.push(mesh)
      for (const p of mesh.userData.ranges) assembled.union(p.closed ?? p.bounds)
    }
  }
  function pose(amount, mode) {
    if (posed.length < 6 * rangeCount) posed = new Float64Array(6 * rangeCount)
    used = 0
    extents.makeEmpty()
    for (const mesh of visible) {
      spread(mesh, amount, mode)
      mesh.updateMatrix()
      const { travel, rigid, ranges } = mesh.userData
      const weight = rigid ? 0 : mesh.morphTargetInfluences[0]
      for (const { bounds, offset } of ranges) {
        const x = offset[0] * weight + travel.x
        const y = offset[1] * weight + travel.y
        const z = offset[2] * weight + travel.z
        posed[used++] = point.x = bounds.min.x + x
        posed[used++] = point.y = bounds.min.y + y
        posed[used++] = point.z = bounds.min.z + z
        extents.min.min(point)
        posed[used++] = point.x = bounds.max.x + x
        posed[used++] = point.y = bounds.max.y + y
        posed[used++] = point.z = bounds.max.z + z
        extents.max.max(point)
      }
    }
  }
  function fit(camera, a, e) {
    out.set(-Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e))
    right.crossVectors(camera.up, out).normalize()
    top.crossVectors(out, right)
    radius = 1
    const slope = Math.tan((camera.fov * Math.PI) / 360) * 0.91
    // Fit against the four planes of the original projection. Pose and
    // bounds are invariant under orbit, and zoom changes neither.
    for (let plane = 0; plane < 4; plane++) {
      const axis = plane < 2 ? top : right
      const sign = plane % 2 ? 1 : -1
      normal.copy(axis).multiplyScalar(sign / (slope * (axis === top ? 1 : camera.aspect))).add(out)
      const ix = normal.x < 0 ? 0 : 3
      const iy = normal.y < 0 ? 1 : 4
      const iz = normal.z < 0 ? 2 : 5
      for (let i = 0; i < used; i += 6) {
        const d = (posed[i + ix] - center.x) * normal.x +
          (posed[i + iy] - center.y) * normal.y + (posed[i + iz] - center.z) * normal.z
        if (d > radius) radius = d
      }
    }
    lastAngle = a
    lastElevation = e
    lastAspect = camera.aspect
    lastUp.copy(camera.up)
  }
  function frame(camera, a, e, zoom, { mode, amount, part }, bike, roof, kind = 'box') {
    const box = roof && kind === 'box'
    const tent = roof && kind === 'tent'
    const equipmentMask = (bike ? 1 : 0) | (box ? 2 : 0) | (tent ? 4 : 0)
    const changed = mode !== previousMode || previousEquipment !== equipmentMask ||
      previousCount !== batches.length
    if (!part || mode !== previousMode) selection = null
    if (changed) {
      filter(mode, bike, box, tent)
      if (selection && !selection.object.visible) selection = null
      previousMode = mode
      previousEquipment = equipmentMask
      previousCount = batches.length
    }
    selected.visible = !!selection
    const moved = changed || amount !== previousAmount
    if (moved) {
      pose(amount, mode)
      previousAmount = amount
    }
    extents.getCenter(center)
    camera.fov = 18
    camera.near = 0.02
    camera.far = 140
    camera.zoom = zoom
    if (moved || lastAngle !== a || lastElevation !== e || lastAspect !== camera.aspect ||
        !lastUp.equals(camera.up)) fit(camera, a, e)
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
  function project(svg, world, camera, width, height, i) {
    const line = svg.children[0]
    const circle = svg.children[i]
    point.copy(world).project(camera)
    const x = ((1 + point.x) * width) / 2
    const y = ((1 - point.y) * height) / 2
    circle.setAttribute('cx', x)
    circle.setAttribute('cy', y)
    line.setAttribute(i === 1 ? 'x1' : 'x2', x)
    line.setAttribute(i === 1 ? 'y1' : 'y2', y)
  }
  function guide(svg, camera, width, height) {
    if (!svg) return
    const visibility = selection ? 'visible' : 'hidden'
    if (svg.style.visibility !== visibility) svg.style.visibility = visibility
    if (!selection) return
    project(svg, guideStart, camera, width, height, 1)
    project(svg, focus, camera, width, height, 2)
  }
  // A wheel change invalidates the cached inspection. Only dispose the
  // copies and inspection finishes. Park still owns the original materials.
  function dispose() {
    root.removeFromParent()
    for (const { geometry } of batches) {
      // WebGLGeometries drops GPU buffers by attribute identity on
      // dispose. Keep the borrowed Park buffers and release the morph.
      if (geometry.userData.borrowed) {
        geometry.setIndex(null)
        for (const name in geometry.attributes) geometry.deleteAttribute(name)
      }
      geometry.dispose()
    }
    for (const material of ownedMaterials) material.dispose()
    selected?.geometry.dispose()
    selected?.material.dispose()
  }
  return { root, frame, accessories, pick, guide, trail, tentMounted: tentRoots.length > 0, dispose }
}
