import * as T from 'three'
import { dropTrim } from './loosePart.js'
import { makeImpactChips } from './impactChips.js'

const { clamp, smoothstep } = T.MathUtils
const hardFront = 27 * 0.44704
// Release real trim along its existing assembly seams. Speeds are normal
// contact speeds (m/s), so skimming a barrier does less than hitting it square.
function releaseAt(hit, part, panel, z) {
  const { localX: x, localZ, side } = hit
  const outboard = Math.abs(localZ)
  if (side && Math.abs(x) < 1.12) {
    const door = (x < 0.19 ? 'front' : 'rear') + (localZ > 0 ? 'Left' : 'Right')
    if (panel === door) {
      if (part === 'sideMolding') return 4
      if (part === 'doorGarnish') return 8
    }
  } else if (x < -1.5) {
    if (!side && hit.speed > hardFront) {
      if (part === 'frontBumperEmblem' && outboard < 0.54) return hardFront + outboard * 5
      if (part === 'lampCover' && (outboard < 0.25 || z * localZ > 0))
        return 13 + 2 * (1 - outboard)
    }
    if (part === 'frontBumperSideInsert' && outboard > 0.38 && z * localZ > 0) return 5
    if (part === 'frontBumperChin') return 7 + 4 * outboard
    if (part === 'frontBumperGarnish' && outboard < 0.76) return 13
  } else if (x > 1.5 && x < 2.5) {
    if (part === 'rearBumperReflector' && outboard > 0.3 && z * localZ > 0) return 3.7
    if (part === 'rearBumperValance') return 4.7 + 1.6 * outboard
  }
  return Infinity
}

// The closed body and hinged panels share car-local vertex coordinates.
// Index the existing finish batches once, only after the first hard contact.
function panelBatches(parts) {
  const batches = [],
    decals = []
  for (const obj of parts) {
    const panel = obj.userData.panel
    for (const mesh of panel ? obj.children[0].children : [obj]) {
      const geometry = mesh.geometry
      const pieces = geometry?.userData.pieces
      if (!pieces) {
        if (mesh.userData.plate || mesh.name.endsWith('plate frame wordmark'))
          decals.push({ mesh, home: mesh.position.clone() })
        continue
      }
      const ranges = []
      let first = 0
      for (const { end, assembly } of pieces) {
        if (
          /^(body$|frontBumper|rearBumper|tail$|lamp|quarterLamp|liftgateLamp|nose$|chassis|door|sideMolding|handle|gate|occlusion|inspectionBacking|awd)/.test(
            assembly,
          )
        )
          ranges.push({ first, end, assembly })
        first = end
      }
      if (ranges.length) batches.push({ mesh, geometry, panel, ranges })
    }
  }
  return { batches, decals }
}

// Smooth dent with two smaller folds across the impact. Apply the same
// displacement to coincident vertices across paint, seams and lamp lenses.
function dent(hit) {
  const { side, localX, localZ } = hit
  const energy = clamp((hit.speed - 1.5) / 15, 0, 1)
  const x0 = clamp(localX, -2.18, 2.22)
  const z0 = clamp(localZ, -0.84, 0.84)
  const dx = side ? 0 : -Math.sign(x0),
    dz = side ? -Math.sign(z0) : 0
  const depth = (side ? 0.085 : 0.215) * Math.sqrt(energy)
  const radius = 0.46 + 0.59 * energy
  const height = 0.44 + energy * 0.29
  const max = side ? 0.107 : 0.255
  // The bonnet folds up between the latch and hinges. Shift the apex
  // towards an offset strike, easing to zero at the fenders and cowl.
  const severity = !side && x0 < -1.5 ? clamp((hit.speed - hardFront) / 7, 0, 1) : 0
  function buckle(x, y, z) {
    if (x <= -2.14 || x >= -1.16 || y < 1 || Math.abs(z) > 0.76) return 0
    const width = 1 - smoothstep(Math.abs(z), 0.46, 0.76)
    const shoulder = 1 - smoothstep(Math.abs(z - z0 * 0.58), 0.05, 0.82)
    const crease = x + 1.68 - 0.12 * Math.abs(z) + 0.024 * Math.sin(z * 11)
    const ridge = Math.max(0, 1 - Math.abs(crease) / 0.39)
    const fold = Math.max(0, 1 - Math.abs(crease - 0.23) / 0.12)
    const ends = smoothstep(x, -2.14, -1.99) * (1 - smoothstep(x, -1.33, -1.16))
    return severity * width * shoulder * ends * (0.235 * ridge + 0.054 * fold)
  }
  function weight(x, y, z) {
    if (y > 1.2 || y < 0.21 || Math.abs(x - x0) > radius || Math.abs(z - z0) > radius) return 0
    const u = (x - x0) / radius,
      v = (z - z0) / radius,
      h = (y - 0.684) / height
    const q = 1 - u * u - v * v - h * h
    if (q <= 0) return 0
    const k = side ? u : v
    return (
      q *
      q *
      Math.min(1, (1.2 - y) * 9) *
      (0.88 + 0.13 * Math.cos(k * 16 + h * 4) + 0.07 * Math.sin(h * 19 + k * 6))
    )
  }
  function displacement(x, y, z) {
    return depth * weight(x, y, z)
  }
  function plateShift(front) {
    return Math.min(max, displacement(front ? -2.29 : 2.25, front ? 0.508 : 0.955, 0))
  }
  function crush(batch, range) {
    const { mesh, geometry } = batch
    const original = geometry.attributes.position.array
    const plate = range.assembly === 'nose' || range.assembly === 'gatePlate'
    const rigid = plate ? plateShift(range.assembly === 'nose') : 0
    for (let i = range.first * 3; i < range.end * 3; i += 3) {
      const x = original[i],
        y = original[i + 1],
        z = original[i + 2]
      if (severity && x > -1.12) continue
      const d = plate ? rigid : displacement(x, y, z)
      const lift = severity && buckle(x, y, z)
      if (!d && !lift) continue
      // Never mutate the garage geometry. The inspection renderer may
      // already share it, and resetting a run must restore it bit for bit.
      if (mesh.geometry === geometry) mesh.geometry = geometry.clone()
      const { position, normal, color } = mesh.geometry.attributes
      const p = position.array
      const amount = clamp(max - (p[i] - x) * dx - (p[i + 2] - z) * dz, 0, d)
      // Preserve the pleat profile under repeated strikes rather than
      // flattening every high point onto the same height limit.
      const rise = lift && clamp((1.06 * lift) / severity - (p[i + 1] - y), 0, lift)
      if (amount <= 0 && rise <= 0) continue
      p[i + 1] += rise
      p[i] += dx * amount
      p[i + 2] += dz * amount
      if (plate) continue
      // Tilt existing smooth normals along the two transverse gradients
      // without flattening Pearl's shared fender and hood highlights.
      const n = normal.array
      const dot = n[i] * dx + n[i + 2] * dz
      const slope = dot / 0.01
      const k = side ? i : i + 2
      n[k] -= slope * (displacement(x + (side ? 0.01 : 0), y, z + (side ? 0 : 0.01)) - d)
      n[i + 1] -= slope * (displacement(x, y + 0.01, z) - d)
      if (rise > 0) {
        const slopeY = (n[i + 1] * rise) / (0.01 * lift)
        n[i] -= slopeY * (buckle(x + 0.01, y, z) - lift)
        n[i + 2] -= slopeY * (buckle(x, y, z + 0.01) - lift)
      }
      const inv = 1 / Math.sqrt(n[i] ** 2 + n[i + 1] ** 2 + n[i + 2] ** 2 || 1)
      for (let j = i; j < i + 3; j++) n[j] *= inv
      if (color && mesh.material.name === 'pearl-paint') {
        const crease = Math.sin(84 * y + 11 * (side ? x : z))
        const shade = 1 - Math.min(0.75, d * (crease > 0.48 ? 4.9 : 2.1))
        for (let j = i; j < i + 3; j++) color.array[j] *= shade
      }
    }
  }
  function movePlate({ mesh, home }) {
    if (!side && Math.sign(home.x) === Math.sign(x0))
      mesh.position.x =
        home.x + dx * Math.min(max, Math.abs(mesh.position.x - home.x) + plateShift(home.x < 0))
  }
  return { crush, movePlate }
}

// Many strips can share a lens or emblem. Preserve the original triangles
// and materials but issue just one draw per finish on each loose piece.
function unclip(batch, ranges, group) {
  const { mesh, geometry } = batch
  if (mesh.geometry === geometry) mesh.geometry = geometry.clone()
  const copy = new T.BufferGeometry()
  const count = ranges.reduce((sum, range) => sum + range.end - range.first, 0)
  for (const [name, attr] of Object.entries(mesh.geometry.attributes)) {
    const values = new attr.array.constructor(count * attr.itemSize)
    let offset = 0
    for (const range of ranges) {
      const a = range.first * attr.itemSize,
        b = range.end * attr.itemSize
      values.set(attr.array.subarray(a, b), offset)
      offset += b - a
      if (name === 'position') attr.array.fill(0, a, b)
    }
    copy.setAttribute(name, new T.BufferAttribute(values, attr.itemSize, attr.normalized))
  }
  const part = new T.Mesh(copy, mesh.material.clone())
  part.layers.set(1)
  if (ranges[0].assembly === 'lampCover' && part.material.transparent)
    part.material.opacity = Math.max(0.55, part.material.opacity)
  part.userData.opacity = part.material.opacity
  group.add(part)
}

export function makeCrashDamage(parts) {
  const { batches, decals } = panelBatches(parts)
  const root = new T.Group()
  const chips = makeImpactChips()
  root.add(chips.root)
  const drops = []
  const processed = new WeakSet()
  function impact(car, hit) {
    // The rack protrudes beyond the rear fascia and takes first contact.
    if (hit.localX > 2.5) return
    const released = new Map()
    const { crush, movePlate } = dent(hit)
    for (const batch of batches) {
      const { mesh, geometry, panel } = batch
      const position = geometry.attributes.position
      const detached = new Map()
      for (const range of batch.ranges) {
        if (range.detached) continue
        const part = range.assembly
        const z = position.getZ(range.first)
        if (hit.speed >= releaseAt(hit, part, panel, z)) {
          const id = part === 'lampCover' ? part + (z > 0 ? 'Left' : 'Right') : part
          if (!released.has(id)) released.set(id, new T.Group())
          if (!detached.has(id)) detached.set(id, [])
          detached.get(id).push(range)
          range.detached = true
        } else crush(batch, range)
      }
      for (const [id, ranges] of detached) unclip(batch, ranges, released.get(id))
      if (mesh.geometry !== geometry) {
        for (const attr of Object.values(mesh.geometry.attributes)) attr.needsUpdate = true
        mesh.geometry.boundingSphere = mesh.geometry.boundingBox = null
      }
    }
    decals.forEach(movePlate)
    for (const [part, group] of released) {
      group.name = part
      const box = new T.Box3().setFromObject(group)
      const center = box.getCenter(new T.Vector3())
      for (const child of group.children) child.geometry.translate(-center.x, -center.y, -center.z)
      root.add(group)
      const move = dropTrim(group, hit, center, box)
      drops.push({ group, move })
      const { landAfter, reboundAfter } = move
      car.trimDrops ??= []
      car.trimDrops.push({
        part,
        time: hit.time,
        speed: hit.speed,
        localZ: center.z,
        landAfter,
        reboundAfter,
      })
    }
  }
  function update(car) {
    for (const hit of car.hits) {
      if (processed.has(hit)) continue
      processed.add(hit)
      impact(car, hit)
    }
    chips.update(car)
    for (const { group, move } of drops) {
      move(car)
      const fade = 1 - (car.parking?.blend ?? 0)
      if (fade < 1)
        for (const piece of group.children) {
          piece.material.transparent = true
          piece.material.opacity = piece.userData.opacity * fade
        }
    }
  }
  function dispose() {
    for (const { mesh, geometry } of batches) {
      if (mesh.geometry === geometry) continue
      mesh.geometry.dispose()
      mesh.geometry = geometry
    }
    for (const { mesh, home } of decals) mesh.position.copy(home)
    for (const { group } of drops)
      for (const part of group.children) {
        part.geometry.dispose()
        part.material.dispose()
      }
    chips.dispose()
    root.removeFromParent()
  }
  return { root, update, dispose }
}
