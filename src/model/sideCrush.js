import * as T from 'three'
import { hitX, impactMph, peakTime, severeImpact, sideMotion, sideProfile } from '../sideMotion.js'
import { makeCrashSeparation } from './crashSeparation.js'

const { smoothstep, clamp, lerp } = T.MathUtils
const skinDepth = 0.29
// Illustrative break points in mph. Each failure occurs at a fixed phase
// of the compression stroke, even when the launcher shortens that stroke.
function impactProfile(mph) {
  const stroke = sideProfile(mph)
  const duration = stroke.peakTime / peakTime
  const ratio = mph / impactMph
  const release = {
    sideMolding: mph >= 15 ? 0.048 * duration : Infinity,
    doorPane: mph >= 24 ? 0.038 * duration : Infinity,
    handle: mph >= 34 ? 0.071 * duration : Infinity,
    mirror: mph > 75 ? 0.043 * duration : Infinity,
    rearPane: mph >= 80 ? 0.053 * duration : Infinity,
    rearMolding: mph >= 90 ? 0.061 * duration : Infinity,
    fender: mph > 100 ? 0.068 * duration : Infinity,
  }
  // Normal translation is inherited from the vehicle. Outward spring
  // energy in the trim and glass tapers once the door is fully compressed.
  const spread = ratio <= 1 ? Math.sqrt(ratio) : 1 + 0.34 * (Math.sqrt(ratio) - 1)
  return {
    mph,
    ratio,
    spread,
    release,
    fold: severeImpact(mph),
    tear: smoothstep(mph, 92, 150),
    depth: Math.max(skinDepth, stroke.peakIntrusion),
    ceiling: Number.isFinite(release.doorPane) ? 1.27 : 0.99,
  }
}
const gravity = 9.81
const crease = (x, width) => 1 - smoothstep(Math.abs(x), 0, width)

// A folded outer skin against the intrusion beam. The leading frame and
// B-post are harder than the spans between them. Leave room for the front
// bolster and compress the trim against it before the outer sheet arrives.
function dent(out, x, y, z, side, liner, ceiling) {
  const w = side * z
  const u = x - hitX,
    h = y - 0.64
  const edge = smoothstep(y, 0.31, 0.55) * (1 - smoothstep(y, 0.76, ceiling))
  const span = smoothstep(x, -0.83, -0.45) * (1 - smoothstep(x, 0.28, 0.81))
  const post = smoothstep(x, 0.005, 0.151) * (1 - smoothstep(x, 0.217, 0.388))
  const front = 1 - smoothstep(Math.abs(u), 0.055, 0.48)
  const crush = edge * span
  const bend = crease(h - 0.13 - 0.38 * u, 0.106) - 0.73 * crease(h + 0.14 + 0.35 * u, 0.09)
  const diagonal = crease(u + 0.32 - 0.41 * h, 0.13) - 0.82 * crease(u - 0.24 + 0.39 * h, 0.097)
  let depth = skinDepth * crush * (0.46 + 0.54 * front - 0.14 * bend + 0.105 * diagonal)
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

// Once the door beams yield, distribute the displacement across the
// entire side. The intrusion field passes through the B-post, returns
// toward the wheel centres and carries the roof rail and lining together.
function frame(out, x, y, w, side, front, liner, tear) {
  const u = x - hitX,
    h = y - 0.65,
    reach = Math.abs(u),
    axle = Math.abs(x)
  const weight = smoothstep(w, -0.16, 0.8) * (1 - smoothstep(axle, 1.42, 1.65))
  if (!weight) return out.set(0, 0, 0)
  const wheel = x < 0 ? 0.07 : 0.04
  const center = 0.2 * crease(u, 0.56) + 0.42 * (1 - smoothstep(reach, 0.235, 1.14))
  const arch = smoothstep(axle, 0.75, 1.13)
  const ridge = crease(u + 0.58 * h - 0.17, 0.09) - crease(u - 0.64 * h + 0.27, 0.105)
  const tuck = crease(h - 0.17 + 0.24 * u, 0.086) - 0.68 * crease(h + 0.14 - 0.4 * u, 0.1)
  const upper = smoothstep(y, 0.83, 1.52)
  const sill = 1 - smoothstep(y, 0.24, 0.56)
  const ribs = 0.055 * ridge + 0.06 * tuck + 0.018 * Math.sin(39 * u + 18 * h) * Math.cos(17 * h)
  const bow = lerp(center, 0.28 * (1 - smoothstep(reach, 0.19, 1.38)), upper)
  const crown =
    crease(h - 0.41 + 0.5 * (axle - 1.18), 0.122) - crease(h - 0.29 - 0.3 * (axle - 1.18), 0.07)
  let depth = lerp(
    bow * (1 - 0.31 * sill) + ribs * (1 - upper),
    wheel + 0.055 * crown * smoothstep(y, 0.7, 1),
    arch,
  )
  // Front and rear door trim include single long triangles which would
  // bridge the folds. Pack this backing under the outermost creases.
  if (liner) depth = Math.max(depth, (front ? 0.645 : 0.404) * (1 - 0.3 * sill - 0.47 * upper))
  // Keep the deepest concertina at the nominal striker face. Above it
  // the door folds back toward the roof rail and leaves room for the bag.
  if (!liner) depth = Math.min(depth, 0.62 - 0.32 * smoothstep(y, 0.73, 1.39))
  const roofBuckle = crease(w - 0.39 + 0.24 * u, 0.14) - 0.69 * crease(w - 0.13 - 0.16 * u, 0.16)
  const opening = front ? tear * smoothstep(x, -0.046, 0.18) : 0
  const lift = 0.084 * sill + 0.04 * ridge - 0.05 * tuck
  const down = upper * (0.109 + 0.055 * crease(u - 0.22, 0.19) - 0.169 * roofBuckle)
  // Pull the trailing return off its striker, leaving the distorted
  // pillar and the unlatched folded sill exposed between the doors.
  return out.set(
    weight *
      ((-0.087 * u + 0.031 * tuck) * (1 - arch) - opening * (0.072 + 0.024 * Math.sin(36 * y))),
    weight *
      ((lift * (1 - upper) - down) * (1 - arch) +
        0.04 * crown * arch +
        opening * (0.069 - 0.156 * upper)),
    -side * weight * (depth - opening * (0.043 + 0.132 * upper)),
  )
}

const severe = new T.Vector3()
function offset(out, x, y, z, part) {
  const { side, front, door, liner, assembly, profile } = part
  const { fold, ceiling } = profile
  if (door && y < ceiling && (liner || x < 0.81) && assembly !== 'mirror')
    dent(out, x, y, z, side, liner, ceiling)
  else out.set(0, 0, 0)
  if (!fold) return out
  const w = side * z
  if (assembly === 'seats' || assembly === 'foldedBackrest') {
    const near = 0.05 + 0.25 * smoothstep(w, -0.16, 0.23) + 0.145 * smoothstep(w, 0.45, 0.68)
    const rear = 0.1 * smoothstep(w, -0.12, 0.35) + 0.025 * smoothstep(w, 0.5, 0.67)
    return out.set(0, 0, -side * fold * lerp(near, rear, smoothstep(x, 0.21, 0.54)))
  }
  if (assembly === 'inspectionBacking') {
    // The undertray has no intermediate stations at the front seats.
    return out.set(
      0,
      0,
      y < 0.39 && Math.abs(x) < 2.1 ? -side * fold * 0.3 * smoothstep(w, 0, 0.59) : 0,
    )
  }
  if (assembly === 'trim' || assembly === 'dash') {
    if (assembly === 'trim' && y < 0.44)
      return out.set(0, 0, -side * fold * 0.45 * smoothstep(w, -0.1, 0.74))
    const move = assembly === 'trim' ? 0.39 : 0.25
    return out.set(
      0,
      0,
      -side * fold * move * smoothstep(w, -0.34, 0.83) * (1 - smoothstep(x, 0.16, 0.97)),
    )
  }
  frame(severe, x, y, w, side, front, liner, profile.tear)
  if (assembly === 'doorGarnish') severe.z += side * 0.017
  return out.lerp(severe, fold)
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
    p.array[j] += (morph.array[3 * start + j] * intrusion) / profile.depth
  geometry.setAttribute('position', p)
  geometry.setAttribute('normal', new T.BufferAttribute(normal.array.slice(3 * start, 3 * end), 3))
  geometry
    .rotateX(roll)
    .translate(0, -0.025 * Math.abs(roll), -0.46 * Math.sin(roll))
    .rotateY(yaw)
    .translate(0, 0, -side * shift)
  // A released mirror can no longer use its camera's live render target.
  const material = mesh.material.isShaderMaterial
    ? new T.MeshStandardMaterial({ color: 0xb0bfcb, metalness: 0.82, roughness: 0.18 })
    : mesh.material.clone()
  material.vertexColors = false
  const loose = new T.Mesh(geometry, material)
  loose.layers.set(1)
  group.add(loose)
}

function releaseKey(assembly, front, door, x, w, profile) {
  if (front) {
    if (assembly === 'fixedPane' && profile.mph >= 95) return 'doorPane'
    return assembly
  }
  if (door) {
    if (assembly === 'doorPane' || (assembly === 'fixedPane' && profile.mph >= 95))
      return 'rearPane'
    if (assembly === 'sideMolding') return 'rearMolding'
  }
  if ((assembly === 'chassisFlare' || assembly === 'chassisArchSeal') && x < 0 && w > 0)
    return 'fender'
}

function structural(assembly) {
  return (
    [
      'body',
      'roof',
      'roofSkin',
      'windscreen',
      'moonroof',
      'pillarLiner',
      'wheelLiner',
      'trim',
      'inspectionBacking',
      'dash',
      'seats',
      'foldedBackrest',
      'visor',
    ].includes(assembly) || /^(chassis|roofRail|doorHingeBase|doorStriker)/.test(assembly)
  )
}

function panelBatch(mesh, groups, side, profile, door = false, front = false) {
  const { release, fold } = profile
  const home = mesh.geometry
  const { position, normal } = home.attributes
  const pieces = home.userData.pieces || [{ assembly: mesh.userData.assembly, end: position.count }]
  if (!door && !pieces.some(({ assembly }) => structural(assembly))) return
  const g = new T.BufferGeometry()
  if (home.index) g.setIndex(home.index)
  for (const [name, attr] of Object.entries(home.attributes)) g.setAttribute(name, attr)
  g.userData = home.userData
  const morph = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const tilt = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const cuts = []
  let first = 0
  for (const { assembly, end } of pieces) {
    if (!door && !structural(assembly)) {
      first = end
      continue
    }
    const liner = assembly === 'doorCard' || assembly === 'occlusion' ? (front ? 0.2 : 0.082) : 0
    const part = { side, assembly, front, door, liner, profile }
    const bend =
      door ||
      assembly === 'body' ||
      assembly === 'roofSkin' ||
      assembly === 'roof' ||
      assembly === 'moonroof' ||
      assembly === 'windscreen' ||
      assembly === 'chassisFlare'
    for (let i = first; i < end; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i)
      // Below the glass threshold, taper the dent out below the beltline.
      // The undamaged pane, guides and upper door frame stay aligned.
      if (!fold && (y >= profile.ceiling || (!liner && x >= 0.81) || assembly === 'mirror'))
        continue
      offset(delta, x, y, z, part)
      if (!delta.lengthSq()) continue
      morph.setXYZ(i, delta.x, delta.y, delta.z)
      if (!bend) continue
      // Tilt smooth normals across the bent sheet without faceting the paint.
      const h = 0.003
      n.fromBufferAttribute(normal, i)
      if (fold && Math.abs(n.y) > 0.6) {
        offset(dx, x + h, y, z, part)
        offset(dy, x, y, z + h, part)
        dx.set(n.x - (n.y * (dx.y - delta.y)) / h, n.y, n.z - (n.y * (dy.y - delta.y)) / h)
          .normalize()
          .sub(n)
      } else {
        offset(dx, x + h, y, z, part)
        offset(dy, x, y + h, z, part)
        dx.set(n.x - (n.z * (dx.z - delta.z)) / h, n.y - (n.z * (dy.z - delta.z)) / h, n.z)
          .normalize()
          .sub(n)
      }
      tilt.setXYZ(i, dx.x, dx.y, dx.z)
    }
    const key = releaseKey(
      assembly,
      front,
      door,
      position.getX(first),
      position.getZ(first) * side,
      profile,
    )
    if (Number.isFinite(release[key])) {
      cuts.push({ first, end, time: release[key] })
      releasePart(groups, mesh, first, end, key, morph, side, profile)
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
      if (home.index) g.setIndex(null)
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
  const rear = group.name === 'rearMolding'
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
      center.x + (handle ? 4.7 : rear ? 5.1 : -5.4) * spread * travel,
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
  chips.name = group.name === 'rearPane' ? 'Rear side glass' : 'Side glass'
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
      const age = test.impactTime - release[group.name]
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
    if (profile.fold && obj.name === 'steering-wheel' && side > 0) {
      const home = obj.position.z
      batches.push({
        update(f) {
          obj.position.z = home - 0.11 * f * profile.fold
        },
        dispose() {
          obj.position.z = home
        },
      })
    }
    const front = panel === 'front' + suffix
    if (!front && panel !== 'rear' + suffix) {
      if (profile.fold && (!panel || panel === 'hood')) {
        for (const mesh of panel ? obj.children[0].children : [obj]) {
          if (
            !mesh.geometry ||
            (!mesh.geometry.userData.pieces &&
              mesh.userData.assembly !== 'seats' &&
              mesh.userData.assembly !== 'foldedBackrest')
          )
            continue
          const batch = panelBatch(mesh, groups, side, profile)
          if (batch) batches.push(batch)
        }
      }
      continue
    }
    for (const mesh of obj.children[0].children)
      if (
        mesh.geometry?.userData.pieces ||
        (mesh.geometry && mesh.userData.assembly === 'doorCard')
      )
        batches.push(panelBatch(mesh, groups, side, profile, true, front))
  }
  const glass = []
  const separation = profile.mph > 75 ? makeCrashSeparation(profile.mph, side) : null
  if (separation) root.add(separation.root)
  for (const [name, group] of groups) {
    if (name === 'mirror' || name === 'fender') {
      const time = profile.release[name]
      separation.add(name, group, time, sideMotion(time, side, mph).intrusion, side)
      groups.delete(name)
    } else if (name === 'doorPane' || name === 'rearPane')
      glass.push(safetyGlass(root, group, side, profile))
    else parts.push(trim(root, group, side, profile))
  }
  return {
    root,
    update(test) {
      const t = test.impactTime
      const f = t < 0 ? 0 : clamp(test.intrusion / profile.depth, 0, 1)
      for (const batch of batches) batch.update(f, t)
      root.visible = t >= 0
      if (!root.visible) return
      separation?.update(test)
      for (const pane of glass) pane.update(test)
      for (const move of parts) move(test)
    },
    dispose() {
      root.removeFromParent()
      for (const batch of batches) batch.dispose()
      separation?.dispose()
      for (const pane of glass) pane.dispose()
      for (const group of groups.values())
        for (const part of group.children) {
          part.geometry.dispose()
          part.material.dispose()
        }
    },
  }
}
