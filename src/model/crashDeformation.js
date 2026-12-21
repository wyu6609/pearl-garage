import * as T from 'three'
import { nose, maxCrush, crushAtContact, frontalProfile } from '../crashTest.js'
import { makeImpactChips } from './impactChips.js'
import {
  cowlX,
  fold,
  plateTravel,
  carrierRelease,
  frontalOffsets,
  collapse,
} from './crushPanels.js'
import { makeCrashSeparation } from './crashSeparation.js'

const { clamp, smoothstep } = T.MathUtils
const gravity = 9.81

const delta = new T.Vector3()
const tangent = new T.Vector3()
const slope = new T.Vector3()
const cross = new T.Vector3()
const normal = new T.Vector3()

// Carry the original smooth normals through each fold. Recomputing them on
// the non-indexed finish batches would harden every triangle edge.
function bendNormal(input, target, i, x, y, z, assembly, stage, severity) {
  const h = 0.002
  const n = normal.fromBufferAttribute(input, i)
  tangent
    .set(0, 0, 0)
    .setComponent(Math.abs(n.y) < 0.8 ? 1 : 0, 1)
    .cross(n)
    .normalize()
  slope.crossVectors(n, tangent)
  for (const v of [tangent, slope]) {
    fold(cross, x + h * v.x, y + h * v.y, z + h * v.z, assembly, stage, severity)
    v.multiplyScalar(h).add(cross).sub(delta)
  }
  cross.crossVectors(tangent, slope).normalize().sub(n)
  target.setXYZ(i, cross.x, cross.y, cross.z)
}

// Visual release thresholds (mph), compression pulse fraction, rebound,
// outboard and lift speeds (m/s), turns and yaw. Each part is sampled at its
// actual launch pose, including when the car only partially compresses.
const fractures = {
  lampCover: [18, 0.26, 1.2, 3.55, 1.43, 1, 2.8],
  frontBumperSideInsert: [12, 0.49, 1.9, 3.2, 0.63, 1, 2.65],
  lampMarker: [22, 0.68, 2.38, 4.67, 1.91, 1, 2.8],
  frontBumperChin: [15, 0.61, 0.22, 3.36, 0.23, 0.5, 0.48],
  frontBumperCover: [32, 0.8, 1.27, 3.45, 0.03, 0.5, 1.7],
  lampCarrier: [carrierRelease.mph, carrierRelease.phase - 0.04, 0.6, 2.03, 0.34, 0.5, 1.28],
  frontBumperLowerGrille: [29, 0.83, 0.4, 3.7, 0.41, 0.5, 1.18],
  grilleWing: [26, 0.73, 0.18, 3.63, 0.71, 0.5, 0.96],
  hood: [90, 0.86],
  fender: [120, 0.74],
  mirror: [105, 0.9],
  grille: [37, 0.96, 0, 0, 0, 0, 0],
}

// The unpainted internal lamp parts stay together. The body-side connector
// and pigtail stay in the car. Higher speeds can tear both sides loose.
function release(assembly, x, y, z, mph) {
  if (assembly === 'hood') {
    const edge = -0.045 + 0.21 * (x + 1.64) + 0.04 * Math.sin(35 * x) + 0.014 * Math.sin(93 * x)
    if (z < edge) return 'hood right'
    return
  }
  if (assembly === 'body') {
    if (y > 0.71 && z > 0.575 && x < -1.02 + 0.082 * Math.sin(y * 21) + 0.067 * Math.sin(z * 53))
      return 'fender left'
    return
  }
  if (assembly === 'mirror' && z > 0) return 'mirror left'
  const side = z >= 0 ? 1 : -1
  if (assembly === 'frontBumperLowerGrille' && side < 0 && mph < 70) return
  if (assembly === 'frontBumperCover') {
    // A tear crosses the narrow strip of paint between the grille opening
    // and the side duct, then follows the wheel opening back.
    if (side < 0 && mph < 95) return
    if (Math.abs(z) < 0.566 + 0.084 * (0.82 - y) + 0.018 * Math.sin(59 * y)) return
  } else if (assembly === 'frontBumperGrille' || assembly === 'frontBumperHeritage') {
    // Split through the mesh itself so the departing chunk has its own
    // real lattice, edge moulding and tricolour badge.
    return z > 0.119 + 0.08 * (y - 0.75) + 0.013 * Math.sin(108 * y) ||
      assembly === 'frontBumperHeritage'
      ? 'grilleWing'
      : 'grille'
  } else if (assembly === 'frontBumperEmblem' || assembly === 'frontBumperGarnish') {
    return 'grille'
  } else if (assembly?.startsWith('lamp') && !fractures[assembly]) {
    if (assembly === 'lampHarness' || (side < 0 && mph < 80)) return
    return side > 0 ? 'lampCarrier left' : 'lampCarrier right'
  }
  if (fractures[assembly]) return assembly + (side > 0 ? ' left' : ' right')
}

function groupFor(groups, name, profile) {
  if (!groups.has(name)) {
    const assembly = name.split(' ')[0]
    const side = name.endsWith('right') ? -1 : 1
    const [threshold, phase] = fractures[assembly]
    if (profile.mph < threshold) {
      groups.set(name, null)
      return null
    }
    const time = profile.pulse * (phase + (side > 0 ? 0.04 : 0))
    const crush = crushAtContact(time, profile.mph)
    const group = new T.Group()
    group.name = name
    groups.set(name, { group, assembly, side, time, crush })
  }
  return groups.get(name)
}

// Map compression to the half-stroke and full-stroke displacement targets.
function weights(crush) {
  const f = clamp(crush / maxCrush, 0, 1)
  const { buckle } = frontalOffsets(crush)
  const full = Math.max(0, 2 * f - 1)
  return [2 * f - 2 * full, full - buckle, buckle]
}

// Copy only released triangles. Combine hundreds of original material
// ranges (reflectors, ribs, grille cells) into one draw per finish per part.
function separate(piece, mesh, indices, morph, tilt, stages) {
  const geometry = new T.BufferGeometry()
  const { crush, group, assembly } = piece
  const influence = weights(crush)
  const attrs = mesh.geometry.attributes
  for (const name of ['position', 'normal', 'color']) {
    const source = attrs[name]
    if (!source || (name === 'color' && !mesh.material.vertexColors)) continue
    const output = new T.BufferAttribute(new Float32Array(indices.length * 3), 3)
    const targets = name === 'position' ? morph : name === 'normal' ? tilt : null
    for (let i = 0; i < indices.length; i++) {
      const j = indices[i]
      delta.fromBufferAttribute(source, j)
      if (targets) {
        for (let k = 0; k < stages.length; k++)
          delta.addScaledVector(cross.fromBufferAttribute(targets[k], j), influence[stages[k]])
        if (name === 'normal') delta.normalize()
      }
      output.setXYZ(i, delta.x, delta.y, delta.z)
    }
    geometry.setAttribute(name, output)
  }
  // Release bakes in crush and recentres the fragment. Keep the original
  // surface coordinates only where the lab's optical targets can detach.
  if (mesh.material.name === 'pearl-paint' && (assembly === 'hood' || assembly === 'fender')) {
    const rest = new T.BufferAttribute(new Float32Array(indices.length * 3), 3)
    for (let i = 0; i < indices.length; i++) rest.copyAt(i, attrs.position, indices[i])
    geometry.setAttribute('labRest', rest)
  }
  // Detached mirror glass no longer samples a live render target.
  const material = mesh.material.isShaderMaterial
    ? new T.MeshStandardMaterial({
        color: 0x818b95,
        metalness: 0.76,
        roughness: 0.18,
        side: T.DoubleSide,
      })
    : mesh.material.clone()
  material.vertexColors = !!geometry.attributes.color
  if (assembly === 'lampCover') {
    material.opacity = 0.68
    material.color.setHex(0x9daeba)
  }
  if (material.emissive) material.emissive.set(0)
  const part = new T.Mesh(geometry, material)
  part.layers.set(1)
  group.add(part)
}

function prepare(mesh, groups, panel, profile) {
  const original = mesh.geometry
  const { position, normal } = original.attributes
  if (!original.boundingBox) original.computeBoundingBox()
  const noseBatch = original.boundingBox.min.x < cowlX
  if (!noseBatch && !profile.severe) return
  // No extra upload for a regular run. Only a single field is necessary
  // for body batches entirely behind the original firewall.
  const stages = noseBatch ? (profile.severe ? [0, 1, 2] : [0, 1]) : [2]
  const g = new T.BufferGeometry()
  g.userData = original.userData
  for (const [name, attr] of Object.entries(original.attributes)) g.setAttribute(name, attr)
  const target = () => new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const morph = stages.map(target)
  const tilt = stages.map(target)
  const breaks = new Map()
  let first = 0
  for (const { end, assembly } of original.userData.pieces) {
    const id = panel === 'hood' ? 'hood' : assembly
    const canBreak =
      (profile.mph >= 12 && (id?.startsWith('frontBumper') || id?.startsWith('lamp'))) ||
      (profile.mph >= 90 && (id === 'hood' || id === 'mirror' || (id === 'body' && noseBatch)))
    const shade =
      id !== 'nose' &&
      !id?.startsWith('lamp') &&
      !['dash', 'seats', 'trim', 'doorCard', 'foldedBackrest'].includes(id)
    for (let i = first; i < end; i++) {
      const x = position.getX(i)
      if (!profile.severe && x >= cowlX) continue
      const y = position.getY(i),
        z = position.getZ(i)
      for (let k = 0; k < stages.length; k++) {
        if (stages[k] < 2 && x >= cowlX) continue
        const stage = (stages[k] + 1) * 0.5
        fold(delta, x, y, z, id, stage, profile.severity)
        morph[k].setXYZ(i, delta.x, delta.y, delta.z)
        if (shade) bendNormal(normal, tilt[k], i, x, y, z, id, stage, profile.severity)
      }
    }
    if (canBreak) {
      for (let i = first; i < end; i += 3) {
        const y = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3
        const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3
        const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3
        const name = release(id, x, y, z, profile.mph)
        if (!name) continue
        const piece = groupFor(groups, name, profile)
        if (!piece) continue
        if (!breaks.has(piece)) breaks.set(piece, [])
        breaks.get(piece).push(i, i + 1, i + 2)
      }
    }
    first = end
  }
  // Put the earliest break at the end of the index. A single, reversible
  // draw range then removes the source triangles on their release frame.
  const cuts = []
  if (breaks.size) {
    const index = new Uint32Array(position.count)
    const loose = new Uint8Array(position.count)
    let offset = index.length
    for (const [piece, indices] of [...breaks].sort(([a], [b]) => a.time - b.time)) {
      separate(piece, mesh, indices, morph, tilt, stages)
      offset -= indices.length
      index.set(indices, offset)
      for (const i of indices) loose[i] = 1
      cuts.unshift([piece.time, offset])
    }
    let fixed = 0
    for (let i = 0; i < position.count; i++) if (!loose[i]) index[fixed++] = i
    g.setIndex(new T.BufferAttribute(index, 1))
  }
  g.morphTargetsRelative = true
  g.morphAttributes.position = morph
  g.morphAttributes.normal = tilt
  const previous = mesh.morphTargetInfluences,
    names = mesh.morphTargetDictionary
  mesh.geometry = g
  mesh.updateMorphTargets()
  return {
    update(influence, t) {
      for (let k = 0; k < stages.length; k++) mesh.morphTargetInfluences[k] = influence[stages[k]]
      if (cuts.length) {
        let count = position.count
        for (const [time, end] of cuts)
          if (t >= time) {
            count = end
            break
          }
        g.setDrawRange(0, count)
      }
    },
    dispose() {
      mesh.geometry = original
      mesh.morphTargetInfluences = previous
      mesh.morphTargetDictionary = names
      for (const name of Object.keys(original.attributes)) g.deleteAttribute(name)
      g.dispose()
    },
  }
}

// Time-based motion preserves the same impact, bounce and slide at any
// replay speed. Distances in X are measured from the stationary barrier.
function flight(height, speed) {
  const strike = Math.sqrt(speed * speed + 2 * gravity * height)
  const duration = (speed + strike) / gravity
  const hop = (0.43 * strike) / gravity
  const slide = hop + 0.26
  return (t, out) => {
    const age = Math.max(0, t - duration)
    const drag = Math.min(slide, age)
    out.travel = Math.min(t, duration) + 0.58 * drag * (1 - drag / (2 * slide))
    out.height =
      t < duration
        ? height + t * (speed - 0.5 * gravity * t)
        : Math.max(0, 0.5 * gravity * age * (hop - age))
    out.spin = Math.min(1, t / duration)
    out.bounce = age < hop ? Math.sin((Math.PI * age) / hop) : 0
    return out
  }
}

// The remaining web is retained by the far (passenger) corner. It pivots
// out of the cooling pack as the rebounding vehicle clears the barrier.
function hangGrille(root, { group, time, crush }) {
  const pivot = new T.Vector3(crush - nose + 0.116, 0.846, -0.48)
  for (const part of group.children) part.geometry.translate(-pivot.x, -pivot.y, -pivot.z)
  const { min, max } = new T.Box3().setFromObject(group)
  root.add(group)
  return (t, x) => {
    group.visible = t >= time
    if (!group.visible) return
    const elapsed = t - time
    const drop = smoothstep(elapsed, 0, 0.46)
    const swing =
      drop + 0.11 * Math.sin(21 * elapsed) * drop * Math.exp(-4 * Math.max(0, elapsed - 0.35))
    group.rotation.set(0.52 * swing, -0.14 * drop, -0.23 * drop)
    // Project the rotated grille onto the barrier normal. Its most
    // forward corner sets the limit while the body rebounds.
    const m = group.matrix.makeRotationFromEuler(group.rotation).elements
    const tip =
      m[0] * (m[0] < 0 ? max.x : min.x) +
      m[4] * (m[4] < 0 ? max.y : min.y) +
      m[8] * (m[8] < 0 ? max.z : min.z)
    group.position.set(
      Math.max(-x - tip + 0.005, pivot.x - 0.068 * drop),
      pivot.y - 0.08 * drop,
      pivot.z,
    )
  }
}

function shadowMap() {
  const image = new Uint8Array(32 * 32 * 4)
  for (let i = 0; i < 1024; i++) {
    const r = (((i % 32) - 15.5) ** 2 + ((i >> 5) - 15.5) ** 2) / 256
    image.set([0, 0, 0, Math.round(255 * Math.max(0, 1 - r) ** 2)], i * 4)
  }
  const map = new T.DataTexture(image, 32, 32)
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}
function tumble(root, { group, assembly, side, time, crush }, map, { scatterScale, severity }) {
  const [, , vx, vz, vy, turns, yaw] = fractures[assembly]
  const box = new T.Box3().setFromObject(group)
  const center = box.getCenter(new T.Vector3())
  const half = box.getSize(new T.Vector3()).multiplyScalar(0.5)
  for (const part of group.children) part.geometry.translate(-center.x, -center.y, -center.z)
  group.visible = false
  root.add(group)
  const start = nose - crush + center.x
  const rest = Math.min(half.x, half.y, half.z)
  const pitch = rest === half.z ? Math.PI / 2 : 0
  const roll = rest === half.x ? Math.PI / 2 : 0
  const arc = flight(center.y - rest, vy * severity)
  const state = {}
  const travel = (side > 0 ? 1 : 0.81) * scatterScale
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.layers.set(1)
  root.add(shadow)
  const move = (t, x) => {
    shadow.visible = group.visible = t >= time
    if (!group.visible) return
    const { spin, height, bounce, travel: d } = arc(t - time, state)
    const turn = 2 * Math.PI * turns * spin + 0.21 * bounce
    group.rotation.set(
      (turn + pitch * spin) * side,
      (side > 0 ? 1 : 0.81) * spin * yaw * side,
      turn + roll * spin,
      'YXZ',
    )
    const m = group.matrix.makeRotationFromEuler(group.rotation).elements
    const extent = (i) =>
      half.x * Math.abs(m[i]) + half.y * Math.abs(m[i + 4]) + half.z * Math.abs(m[i + 8])
    const ex = extent(0),
      ey = extent(1),
      ez = extent(2)
    // A part trapped between the cooler and the slab has to slide out
    // along the wall before it can move back along the side of the car.
    const z = center.z + side * d * vz * travel
    const clear = smoothstep(Math.abs(z) - ez, 0.64, 1.04)
    group.position.set(
      Math.max(ex + 0.005, start + d * vx * severity * (0.08 + 0.92 * clear)) - x,
      Math.max(ey, rest + height) + 0.002,
      z,
    )
    shadow.position.set(group.position.x, 0.013, z)
    shadow.scale.set(3.55 * ex + 0.13, 3.55 * ez + 0.13, 1)
    shadow.material.opacity = 0.53 * (1 - smoothstep(group.position.y - ey, 0.01, 0.4))
  }
  move.dispose = () => {
    shadow.geometry.dispose()
    shadow.material.dispose()
  }
  return move
}

function scatter(root, { mph, pulse, velocity, scatterScale, severity }) {
  const chips = makeImpactChips()
  root.add(chips.root)
  const impacts = [-1, 0, 1].map((side, i) => ({
    x: nose,
    z: 0,
    yaw: 0,
    speed: velocity,
    localX: -2.24,
    localZ: 0.74 * side,
    time: pulse * (0.16 + 0.2 * i),
    normalX: 1,
    normalZ: 0,
  }))
  const count = Math.min(256, Math.round(6 * velocity * severity))
  const shards = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshStandardMaterial({ metalness: 0.4, roughness: 0.27, side: T.DoubleSide }),
    count,
  )
  shards.name = 'Lens, grille and paint fragments'
  shards.layers.set(1)
  shards.frustumCulled = false
  root.add(shards)
  const pose = new T.Object3D()
  let seed = 421
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  // Keep small fragments on the slab by the end of the 1.5 s shot.
  // Additional impact energy spreads the spray laterally.
  const lift = Math.min(3.7, 3.1 * scatterScale)
  const pieces = Array.from({ length: count }, (_, i) => {
    const glass = mph >= fractures.lampCover[0] && i % 3 === 0,
      sign = i % 2 ? 1 : -1
    const y = glass ? 0.89 : 0.3 + rand() * 0.55
    return {
      start: pulse * (0.19 + 0.64 * rand()),
      side: sign,
      arc: flight(y, rand() * lift),
      x: 0.08 + rand() * 0.11,
      z: glass ? 0.76 : 0.48 + 0.38 * rand(),
      vx: rand() ** 2 * 2.1 * severity,
      vz: (1.2 + rand() * 6.8) * scatterScale,
      roll: 6 + rand() * 14,
      size: (glass ? 0.023 : 0.039) * (0.31 + rand()),
      color: new T.Color(glass ? 0xb8d3dd : [0x2b3035, 0xd8dadb, 0x181c25, 0x58575a][i % 4]),
    }
  })
  const state = {}
  return {
    update(t, x) {
      chips.update({ courseTime: t, x, z: 0, hits: impacts })
      let n = 0
      for (const p of pieces) {
        if (t < p.start) continue
        const { travel, height, spin, bounce } = p.arc(t - p.start, state)
        const tilt = (1 - spin) * p.roll + bounce * 0.7
        pose.rotation.set(tilt, p.roll + travel, tilt * p.side * 0.72, 'YXZ')
        pose.position.set(
          p.x + travel * p.vx - x,
          height + 0.005 + p.size * Math.min(1, tilt),
          p.side * (p.z + travel * p.vz),
        )
        pose.scale.set(p.size, p.size * 0.074, p.size * 0.43)
        pose.updateMatrix()
        shards.setMatrixAt(n, pose.matrix)
        shards.setColorAt(n++, p.color)
      }
      shards.visible = !!n
      shards.count = n
      if (n) shards.instanceMatrix.needsUpdate = shards.instanceColor.needsUpdate = true
    },
    dispose() {
      chips.dispose()
      shards.dispose()
      shards.geometry.dispose()
      shards.material.dispose()
    },
  }
}

function dust(root, { mph, pulse, severity }) {
  const density = smoothstep(mph, 14, 50) + 0.38 * smoothstep(mph, 50, 150)
  const lifetime = 1.6 * severity
  // One soft, noisy sprite shared by a short pressure puff on each side.
  const pixels = new Uint8Array(64 * 64 * 4)
  for (let i = 0; i < 4096; i++) {
    const u = ((i % 64) - 31.5) / 32,
      v = ((i >> 6) - 31.5) / 32
    const r = Math.max(0, 1 - u * u - v * v)
    const alpha =
      r * r * (0.82 + 0.11 * Math.sin(14 * u + 6 * v) + 0.07 * Math.cos(21 * v - 11 * u))
    pixels.set([255, 255, 255, Math.round(255 * alpha)], i * 4)
  }
  const map = new T.DataTexture(pixels, 64, 64)
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const cloud = Array.from({ length: 16 }, (_, i) => {
    const sprite = new T.Sprite(new T.SpriteMaterial({ map, color: 0xd9d4c9, depthWrite: false }))
    sprite.layers.set(1)
    sprite.material.rotation = 7 * i
    root.add(sprite)
    return sprite
  })
  return {
    update(t, x) {
      cloud.forEach((sprite, i) => {
        const age = t - pulse * (0.46 + i * 0.058)
        sprite.visible = age > 0 && age < lifetime
        if (!sprite.visible) return
        const f = severity * (1 - Math.exp(-3.7 * age))
        sprite.material.opacity =
          0.26 * density * smoothstep(age, 0, 0.085) * (1 - smoothstep(age, 0.1, lifetime))
        sprite.scale.setScalar(0.16 + f * (1.1 + 0.1 * (i % 6)))
        sprite.position.set(
          0.17 - x + f * (0.15 + 0.22 * (i % 5)),
          0.33 + 0.27 * (i % 3) + f * 0.38,
          (i % 2 ? 1 : -1) * (0.84 + f * (0.43 + 0.31 * (i % 4))),
        )
      })
    },
    dispose() {
      cloud.forEach((sprite) => sprite.material.dispose())
      map.dispose()
    },
  }
}

export function makeCrashDeformation(carParts, mph = 50) {
  const motion = frontalProfile(mph)
  // Only runs that exhaust the front rails require the cabin target.
  const profile = {
    ...motion,
    severe: motion.peakCrush > maxCrush,
    mph,
    severity: 0.12 + 0.88 * smoothstep(mph, 5, 36) + 0.2 * smoothstep(mph, 50, 150),
    scatterScale: Math.sqrt(motion.velocity / 16),
  }
  const root = new T.Group()
  root.name = 'Impact debris'
  root.visible = false
  const batches = [],
    rigid = [],
    groups = new Map()
  for (const obj of carParts) {
    if (!profile.severe && obj.userData.panel && obj.userData.panel !== 'hood') continue
    for (const mesh of obj.userData.panel ? obj.children[0].children : [obj]) {
      if (mesh.geometry?.userData.pieces) {
        const batch = prepare(mesh, groups, obj.userData.panel, profile)
        if (batch) batches.push(batch)
      } else {
        const plate = mesh.userData.plate || mesh.name.endsWith('plate frame wordmark')
        const front = plate && mesh.position.x < 0
        if (
          front ||
          (profile.severe &&
            (plate ||
              mesh.name === 'steering-wheel' ||
              mesh.name === 'Hybrid combination meter' ||
              mesh.name === 'Windshield wipers' ||
              mesh.material?.map))
        ) {
          const home = mesh.position.clone()
          const end =
            mesh.name === 'Windshield wipers'
              ? collapse(new T.Vector3(), -1.055, 1.24, 0, 'body')
              : collapse(new T.Vector3(), home.x, home.y, home.z, front ? 'nose' : 'body')
          rigid.push({ mesh, home, end, front })
        }
      }
    }
  }
  // The hatch lift supports are fitted after the body has been batched.
  // Translate both halves of each ram by the same anchor displacement.
  if (profile.severe) {
    for (const mesh of carParts[0]?.parent?.children ?? []) {
      const mat = mesh.name === 'Footwell lining'
      const pedal = mesh.name === 'accelerator-pedal' || mesh.name === 'brake-pedal'
      if (!mesh.userData.liftgateStrut && !mat && !pedal) continue
      const home = mesh.position.clone()
      const end =
        mat || pedal
          ? new T.Vector3(0.48, -0.018, 0)
          : collapse(new T.Vector3(), 2.166, 1.124, 0.564 * Math.sign(home.z), 'body')
      rigid.push({ mesh, home, end })
    }
  }
  // Reuse the actual engine bay behind the torn sheet. The pack folds
  // between the exposed radiator and the advancing bulkhead.
  const bay = mph >= fractures.hood[0] && carParts.find((mesh) => mesh.name === 'engine-bay')
  const bayHome = bay && {
    position: bay.position.clone(),
    scale: bay.scale.clone(),
    visible: bay.visible,
  }
  function setBay(t, crush) {
    if (!bay) return
    bay.visible = t >= motion.pulse * fractures.hood[1]
    if (!bay.visible) return
    const squeeze = 0.46 - 0.17 * frontalOffsets(crush).buckle
    bay.scale.set(squeeze, 0.94, 1)
    bay.position.set(crush - nose + 0.187 + 2.23 * squeeze, 0.038, 0)
  }
  const pieces = []
  const separation = mph >= 90 ? makeCrashSeparation(mph) : null
  if (separation) root.add(separation.root)
  for (const piece of groups.values()) {
    if (!piece) continue
    const { assembly, group, time, crush, side } = piece
    if (['hood', 'fender', 'mirror'].includes(assembly))
      separation.add(assembly, group, time, crush, side)
    else pieces.push(piece)
  }
  const map = pieces.length ? shadowMap() : null
  const loose = pieces.map((piece) =>
    piece.assembly === 'grille' ? hangGrille(root, piece) : tumble(root, piece, map, profile),
  )
  const debris = mph >= 12 ? scatter(root, profile) : null
  const puff = mph > 14 ? dust(root, profile) : null
  function update(test) {
    const t = test.impactTime
    const influence = weights(t >= 0 ? test.crush : 0)
    for (const batch of batches) batch.update(influence, t)
    for (const { mesh, home, end, front } of rigid) {
      mesh.position.copy(home).addScaledVector(end, influence[2])
      if (front) {
        const f = influence[0] * 0.5 + influence[1]
        mesh.position.x += f * plateTravel
        mesh.position.y -= f * 0.03
      }
    }
    setBay(t, test.crush)
    separation?.update(test)
    root.visible = t >= 0 && root.children.length > 0
    if (!root.visible) return
    for (const move of loose) move(t, test.x)
    debris?.update(t, test.x)
    puff?.update(t, test.x)
  }
  function dispose() {
    root.removeFromParent()
    for (const batch of batches) batch.dispose()
    for (const { mesh, home } of rigid) mesh.position.copy(home)
    if (bay) {
      bay.position.copy(bayHome.position)
      bay.scale.copy(bayHome.scale)
      bay.visible = bayHome.visible
    }
    separation?.dispose()
    for (const { group } of pieces)
      for (const part of group.children) {
        part.geometry.dispose()
        part.material.dispose()
      }
    for (const move of loose) move.dispose?.()
    map?.dispose()
    debris?.dispose()
    puff?.dispose()
  }
  return { root, update, dispose }
}
