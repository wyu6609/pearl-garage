import * as T from 'three'
import { indexGeometry } from './indexedParts.js'
import { finishBuild } from '../viewerLoading.js'
import { addEngineInternals } from './engineInternals.js'
import { addEngineSystems } from './engineSystems.js'
import { addHybridAncillaries } from './hybridAncillaries.js'
import { addBodyHarness } from './bodyHarness.js'
import { addEngineHarness } from './engineHarness.js'
import { addDriverAssist } from './driverAssist.js'
import { addHybrid } from './hybridLayout.js'
import { addChassisParts } from './chassis.js'
import { addSideDoorParts } from './sideDoorParts.js'
import { addLiftgateParts } from './liftgate.js'
import { addFrontBumperParts } from './frontBumper.js'
import { addRearBumperParts } from './rearBumper.js'
import { addRoofFasteners } from './roofFasteners.js'
import { addSpareBay } from './spareBay.js'
import { addUnderpinnings } from './underpinnings.js'

export const wheelSections = new Set(['wheels', 'trailWheels', 'sportWheels'])

export function prepareMotionBounds(section, g, pieces, transform, rigidBody = false) {
  // Translating the mesh avoids a float morph texture when every
  // vertex follows the same path. Keep wheel stacks independently pickable.
  const rigid = rigidBody || (pieces.length === 1 &&
    (wheelSections.has(section) || section === 'brakes' || section === 'strut'))
  if (!rigid && !g.morphAttributes.position) {
    const direction = new T.Vector3()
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
  if (!g.boundingSphere) g.computeBoundingSphere()
  return rigid
}

function* addSharedParts(add, guard) {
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
}

function geometryFor({ xyz, normals, rgb, index, deltas, center, radius }) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(xyz, 3))
  g.setAttribute('normal', new T.BufferAttribute(normals, 3, true))
  g.setAttribute('color', new T.BufferAttribute(rgb, 3, true))
  g.setIndex(new T.BufferAttribute(index, 1))
  if (deltas) {
    g.morphTargetsRelative = true
    g.morphAttributes.position = [new T.BufferAttribute(deltas, 3)]
  }
  if (center) g.boundingSphere = new T.Sphere(new T.Vector3().fromArray(center), radius)
  return g
}

// Pack the newly modeled mechanical internals in a few indexed draws.
// Each range retains its source name for hit testing, including small fixings.
function* buildBatches(guard, includeCommon, includeInternals) {
  const common = [], internals = includeInternals ? [] : null
  const buckets = new Map()
  const tint = new T.Color()
  function queue(target, section, name, g, color, move, metalness = 0.45, roughness = 0.4, painted = false) {
    const key = [section, metalness, roughness, painted, target === internals].join('/')
    if (!buckets.has(key)) buckets.set(key, { target, section, metalness, roughness, painted, items: [] })
    // These untextured parts are generated solely for inspection. Keep
    // sharp edges by comparing normals as well as positions, within one
    // part only. Drop temporary UVs before queuing thousands of pieces.
    g.deleteAttribute('uv')
    if (!g.attributes.normal) g.computeVertexNormals()
    if (!g.index) indexGeometry(g)
    buckets.get(key).items.push({ name, g, color, move })
  }
  const add = queue.bind(null, common)
  if (includeCommon) addEngineSystems(add)
  yield 'hybrid'
  if (includeInternals) {
    // The battery case and its auxiliaries can share a finish. Keep their
    // batches separate so the tour can substitute the moving internals.
    const addInternal = queue.bind(null, internals)
    addEngineInternals(addInternal)
    addHybrid(addInternal)
  }
  if (includeCommon) yield* addSharedParts(add, guard)
  yield 'grouping'
  for (const { target, section, metalness, roughness, painted, items } of buckets.values()) {
    let count = 0,
      indices = 0
    for (const { g } of items) {
      count += g.attributes.position.count
      indices += g.index?.count ?? g.attributes.position.count
    }
    // Positions and displacements retain their original float precision.
    // Normalized shorts halve normal/color storage without changing edges.
    const xyz = new Float32Array(count * 3),
      normals = new Int16Array(count * 3),
      rgb = new Uint16Array(count * 3)
    const index = count > 65535 ? new Uint32Array(indices) : new Uint16Array(indices)
    let n = 0,
      k = 0
    const pieces = []
    const bounds = new T.Box3()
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
      bounds.setFromBufferAttribute(position)
      pieces.push({
        name,
        first: n,
        end: n + position.count,
        indexStart,
        until: k,
        offset: move,
        bounds: bounds.max.toArray(bounds.min.toArray(), 3),
      })
      n += position.count
      part.dispose()
    }
    items.length = 0
    const batch = { section, metalness, roughness, painted, xyz, normals, rgb, index, pieces }
    const g = geometryFor(batch)
    prepareMotionBounds(section, g, pieces)
    batch.deltas = g.morphAttributes.position?.[0].array
    batch.center = g.boundingSphere.center.toArray()
    batch.radius = g.boundingSphere.radius
    target.push(batch)
  }
  return { guard, common, internals }
}

// The worker transfers only CPU arrays and part records. The two views get
// independent Three objects so releasing either never invalidates the other.
export function prepareMechanics(guard = false, includeInternals = true) {
  return finishBuild(buildBatches(!!guard, true, includeInternals))
}

export function* mechanicalBatches(output, paintTint, guard, animated, prepared) {
  let common = prepared?.guard === !!guard ? prepared.common : null
  let internals = animated ? null : prepared?.internals
  if (!common || (!animated && !internals)) {
    const missing = yield* buildBatches(!!guard, !common, !animated && !internals)
    common ??= missing.common
    internals ??= missing.internals
  }
  for (const batch of internals ? common.concat(internals) : common) {
    const { section, metalness, roughness, painted } = batch
    const material = new T.MeshStandardMaterial({ metalness, roughness, vertexColors: true, side: T.DoubleSide })
    if (painted && paintTint) material.color = paintTint
    // Cargo animation mutates its own bounds during a scrub.
    const pieces = batch.pieces.map(({ bounds, ...piece }) => ({
      ...piece,
      offset: piece.offset.slice(),
      bounds: new T.Box3(new T.Vector3().fromArray(bounds), new T.Vector3().fromArray(bounds, 3)),
    }))
    output(section, geometryFor(batch), material, pieces)
  }
}
