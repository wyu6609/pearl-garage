import * as T from 'three'
import { hitX, impactMph, peakTime, sideMotion, sideProfile } from '../sideMotion.js'

const { smoothstep, clamp } = T.MathUtils
const maxDepth = 0.29
// Illustrative break points in mph. Each failure occurs at a fixed phase
// of the compression stroke, even when the launcher shortens that stroke.
function impactProfile(mph) {
  const duration = sideProfile(mph).peakTime / peakTime
  const ratio = mph / impactMph
  const release = {
    sideMolding: mph >= 15 ? 0.048 * duration : Infinity,
    doorPane: mph >= 24 ? 0.038 * duration : Infinity,
    handle: mph >= 34 ? 0.071 * duration : Infinity,
  }
  // Normal translation is inherited from the vehicle. Outward spring
  // energy in the trim and glass tapers once the door is fully compressed.
  const spread = ratio <= 1 ? Math.sqrt(ratio) : 1 + 0.34 * (Math.sqrt(ratio) - 1)
  return { mph, ratio, spread, release, ceiling: Number.isFinite(release.doorPane) ? 1.27 : 0.99 }
}
const gravity = 9.81
const crease = (x, width) => 1 - smoothstep(Math.abs(x), 0, width)

// A folded outer skin against the intrusion beam. The leading frame and
// B-post are harder than the spans between them. Leave room for the front
// bolster and compress the trim against it before the outer sheet arrives.
function offset(out, x, y, z, side, hit, liner, ceiling) {
  const w = side * z
  const u = x - hit,
    h = y - 0.64
  const edge = smoothstep(y, 0.31, 0.55) * (1 - smoothstep(y, 0.76, ceiling))
  const span = smoothstep(x, -0.83, -0.45) * (1 - smoothstep(x, 0.28, 0.81))
  const post = smoothstep(x, 0.005, 0.151) * (1 - smoothstep(x, 0.217, 0.388))
  const front = 1 - smoothstep(Math.abs(u), 0.055, 0.48)
  const crush = edge * span
  const bend = crease(h - 0.13 - 0.38 * u, 0.106) - 0.73 * crease(h + 0.14 + 0.35 * u, 0.09)
  const diagonal = crease(u + 0.32 - 0.41 * h, 0.13) - 0.82 * crease(u - 0.24 + 0.39 * h, 0.097)
  let depth = maxDepth * crush * (0.46 + 0.54 * front - 0.14 * bend + 0.105 * diagonal)
  depth *= 1 - 0.9 * post
  // Interior backing strips span the entire door in two triangles. Draw
  // them in enough along their whole length to stay under the dent.
  if (liner) depth = Math.max(depth, liner * edge)
  const stop = 0.63 + 0.033 * (1 - smoothstep(y, 0.56, 0.66)) + 0.14 * (w - 0.64)
  depth = clamp(depth, 0, Math.max(0, w - stop))
  return out.set(
    crush * (0.023 * bend - 0.03 * u),
    crush * (0.034 * diagonal - 0.051 * h - 0.018 * bend),
    -side * depth,
  )
}

const delta = new T.Vector3(),
  dx = new T.Vector3(),
  dy = new T.Vector3(),
  n = new T.Vector3()

// Evaluate each detached part once in world space at its own release time.
// Its trajectory depends only on the playhead, including after a replay seek.
function releasePart(groups, mesh, start, end, key, morph, side, profile) {
  const { intrusion, shift, yaw, roll } = sideMotion(profile.release[key], side, profile.mph)
  let group = groups.get(key)
  if (!group) {
    group = new T.Group()
    group.name = key
    groups.set(key, group)
  }
  const { position, normal } = mesh.geometry.attributes
  const geometry = new T.BufferGeometry()
  const p = new T.BufferAttribute(position.array.slice(3 * start, 3 * end), 3)
  for (let j = 0; j < p.array.length; j++)
    p.array[j] += (morph.array[3 * start + j] * intrusion) / maxDepth
  geometry.setAttribute('position', p)
  geometry.setAttribute('normal', new T.BufferAttribute(normal.array.slice(3 * start, 3 * end), 3))
  geometry
    .rotateX(roll)
    .translate(0, -0.025 * Math.abs(roll), -0.46 * Math.sin(roll))
    .rotateY(yaw)
    .translate(0, 0, -side * shift)
  const material = mesh.material.clone()
  material.vertexColors = false
  const loose = new T.Mesh(geometry, material)
  loose.layers.set(1)
  group.add(loose)
}

function panelBatch(mesh, front, groups, side, profile) {
  const { release, ceiling } = profile
  const home = mesh.geometry
  const { position, normal } = home.attributes
  const g = new T.BufferGeometry()
  for (const [name, attr] of Object.entries(home.attributes)) g.setAttribute(name, attr)
  g.userData = home.userData
  const morph = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const tilt = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const cuts = []
  let first = 0
  for (const { assembly, end } of home.userData.pieces) {
    const liner = assembly === 'doorCard' || assembly === 'occlusion' ? (front ? 0.2 : 0.082) : 0
    for (let i = first; i < end; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i)
      // Below the glass threshold, taper the dent out below the beltline.
      // The undamaged pane, guides and upper door frame stay aligned.
      if (y >= ceiling || (!liner && x >= 0.81) || assembly === 'mirror') continue
      offset(delta, x, y, z, side, hitX, liner, ceiling)
      morph.setXYZ(i, delta.x, delta.y, delta.z)
      // Tilt smooth normals across the bent sheet without faceting the paint.
      const h = 0.003
      offset(dx, x + h, y, z, side, hitX, liner, ceiling)
      offset(dy, x, y + h, z, side, hitX, liner, ceiling)
      n.fromBufferAttribute(normal, i)
      dx.set(n.x - (n.z * (dx.z - delta.z)) / h, n.y - (n.z * (dy.z - delta.z)) / h, n.z)
        .normalize()
        .sub(n)
      tilt.setXYZ(i, dx.x, dx.y, dx.z)
    }
    if (front && Number.isFinite(release[assembly])) {
      cuts.push({ first, end, time: release[assembly] })
      releasePart(groups, mesh, first, end, assembly, morph, side, profile)
    }
    first = end
  }
  // Release by moving the draw limit, never removing the underlying door.
  if (cuts.length) {
    let count = position.count
    const index = new Uint32Array(count)
    const detached = new Uint8Array(count)
    for (const part of cuts.sort((a, b) => a.time - b.time)) {
      count -= part.end - part.first
      part.limit = count
      detached.fill(1, part.first, part.end)
      for (let i = part.first; i < part.end; i++) index[count + i - part.first] = i
    }
    let cursor = 0
    for (let i = 0; i < position.count; i++) if (!detached[i]) index[cursor++] = i
    g.setIndex(new T.BufferAttribute(index, 1))
  }
  g.morphAttributes.position = [morph]
  g.morphAttributes.normal = [tilt]
  g.morphTargetsRelative = true
  const names = mesh.morphTargetDictionary,
    weights = mesh.morphTargetInfluences
  mesh.geometry = g
  mesh.updateMorphTargets()
  return {
    update(f, t) {
      mesh.morphTargetInfluences[0] = f
      if (!cuts.length) return
      let count = position.count
      for (const cut of cuts) if (t >= cut.time) count = cut.limit
      g.setDrawRange(0, count)
    },
    dispose() {
      mesh.geometry = home
      mesh.morphTargetDictionary = names
      mesh.morphTargetInfluences = weights
      for (const name of Object.keys(home.attributes)) g.deleteAttribute(name)
      g.dispose()
    },
  }
}

function arc(height, lift) {
  const strike = Math.sqrt(lift * lift + 2 * gravity * height)
  const landing = (lift + strike) / gravity
  const hop = (0.39 * strike) / gravity
  const slide = hop + 0.28
  return (age, state) => {
    const ground = Math.max(0, age - landing)
    const skid = Math.min(ground, slide)
    state.travel = Math.min(age, landing) + 0.52 * skid * (1 - skid / (2 * slide))
    state.y =
      age < landing
        ? height + age * (lift - gravity * 0.5 * age)
        : 0.5 * gravity * ground * Math.max(0, hop - ground)
    state.spin = Math.min(1, age / landing)
    return state
  }
}

function trim(root, group, side, { release, ratio, spread }) {
  const handle = group.name === 'handle'
  const bounds = new T.Box3().setFromObject(group)
  const center = bounds.getCenter(new T.Vector3())
  const half = bounds.getSize(new T.Vector3()).multiplyScalar(0.5)
  for (const part of group.children) part.geometry.translate(-center.x, -center.y, -center.z)
  const flight = arc(center.y - half.y, (handle ? 1.6 : 1.07) * spread)
  const state = {}
  root.add(group)
  return (test) => {
    const age = test.impactTime - release[group.name]
    group.visible = age >= 0
    if (!group.visible) return
    const { travel, y, spin } = flight(age, state)
    group.rotation.set(
      side * spin * 2 * Math.PI,
      side * (handle ? 0.85 : -0.63) * spin,
      (handle ? 2 : 1) * Math.PI * spin,
      'YXZ',
    )
    const m = group.matrix.makeRotationFromEuler(group.rotation).elements
    const floor = Math.abs(m[1]) * half.x + Math.abs(m[5]) * half.y + Math.abs(m[9]) * half.z
    // The long spring strip kicks clear of its clips before tumbling.
    const kick = handle ? 0 : 0.21 * spread * (1 - Math.exp(-48 * travel))
    group.position.set(
      center.x + (handle ? 4.7 : -5.4) * spread * travel,
      Math.max(floor, half.y + y) + 0.002,
      center.z + side * (test.shift + kick - (handle ? 6.6 : 6.25) * ratio * travel),
    )
  }
}

// Seed an instanced spray directly on the original window triangles.
function safetyGlass(root, group, side, { release, ratio, spread }) {
  const points = []
  for (const part of group.children) {
    const p = part.geometry.attributes.position
    for (let j = 0; j < p.count; j += 3) points.push(new T.Vector3().fromBufferAttribute(p, j))
  }
  const count = Math.min(192, Math.round(192 * ratio), points.length * 3)
  const chips = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshStandardMaterial({
      color: 0xb9d5dc,
      metalness: 0.47,
      roughness: 0.14,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    }),
    count,
  )
  chips.layers.set(1)
  chips.name = 'Side glass'
  chips.frustumCulled = false
  root.add(chips)
  let seed = 1783
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const shards = Array.from({ length: count }, (_, i) => {
    const start = points[Math.floor((i * points.length) / count)]
    const lift = rand() * 2.7 - 0.37
    const direction = start.x < hitX ? -1 : 1
    // Glass travels down the two sides of the striker bonnet. It retains
    // part of the lateral velocity acquired during contact.
    return {
      start,
      flight: arc(start.y, lift * spread),
      vx: direction * (3.25 + rand() * 3.4) * spread,
      vz: (-6.86 + 0.72 * lift + rand() * 0.68) * ratio,
      size: 0.007 + 0.017 * rand(),
      twist: rand() * 17 + 8,
    }
  })
  const pose = new T.Object3D(),
    state = {}
  return {
    update(test) {
      const age = test.impactTime - release.doorPane
      chips.visible = age >= 0
      if (!chips.visible) return
      for (let i = 0; i < count; i++) {
        const { start, flight, vx, vz, size, twist } = shards[i]
        const { travel, y, spin } = flight(age, state)
        const turn = (1 - spin) * twist
        pose.rotation.set(turn, twist + 0.6 * travel, turn * 0.78, 'YXZ')
        pose.scale.set(size, size * 0.09, size * 0.63)
        pose.position.set(
          start.x + vx * travel,
          y + 0.003 + size * Math.min(1, turn),
          start.z + side * (test.shift + vz * travel),
        )
        pose.updateMatrix()
        chips.setMatrixAt(i, pose.matrix)
      }
      chips.instanceMatrix.needsUpdate = true
    },
    dispose() {
      chips.geometry.dispose()
      chips.material.dispose()
      chips.dispose()
    },
  }
}

export function makeSideCrush(carParts, side, mph = impactMph) {
  const profile = impactProfile(mph)
  const root = new T.Group()
  root.name = 'Side impact debris'
  root.visible = false
  const groups = new Map(),
    batches = [],
    parts = []
  const suffix = side > 0 ? 'Left' : 'Right'
  for (const obj of carParts) {
    const panel = obj.userData.panel
    const front = panel === 'front' + suffix
    if (!front && panel !== 'rear' + suffix) continue
    for (const mesh of obj.children[0].children)
      if (mesh.geometry?.userData.pieces)
        batches.push(panelBatch(mesh, front, groups, side, profile))
  }
  let glass
  for (const [name, group] of groups) {
    if (name === 'doorPane') glass = safetyGlass(root, group, side, profile)
    else parts.push(trim(root, group, side, profile))
  }
  return {
    root,
    update(test) {
      const t = test.impactTime
      const f = t < 0 ? 0 : clamp(test.intrusion / maxDepth, 0, 1)
      for (const batch of batches) batch.update(f, t)
      root.visible = t >= 0
      if (!root.visible) return
      glass?.update(test)
      for (const move of parts) move(test)
    },
    dispose() {
      root.removeFromParent()
      for (const batch of batches) batch.dispose()
      glass?.dispose()
      for (const group of groups.values())
        for (const part of group.children) {
          part.geometry.dispose()
          part.material.dispose()
        }
    },
  }
}
