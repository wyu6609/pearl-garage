import * as T from 'three'
import { nose, maxCrush, crushAtContact } from '../crashTest.js'
import { makeImpactChips } from './impactChips.js'

const { clamp, smoothstep } = T.MathUtils
const cowlX = -1.12
const gravity = 9.81

// A fixed crush envelope in Pearl's closed-panel coordinates. All finishes
// sample the same field across their seams. The cowl is the rear hard stop.
// This is a visual crumple model, not a structural prediction.
function fold(out, x, y, z) {
  if (x > cowlX) return out.set(0, 0, 0)
  const w = Math.abs(z)
  const shoulder = smoothstep(w, 0.5, 0.89)
  const bow = smoothstep(-x, -cowlX, 1.62)
  const advance = (cowlX - x) / (nose + cowlX)
  const pleat = x + 1.68 - 0.09 * w + 0.033 * Math.sin(z * 10)
  const ridge = Math.max(0, 1 - Math.abs(pleat) / 0.49)
  const bonnet = smoothstep(y, 0.94, 1.075) * (1 - 0.58 * shoulder)
  const crease = Math.sin(33 * x + 8 * y - 4 * z)
  const ripple = Math.sin(16 * y + 4 * z + 6 * x)
  const corner = shoulder * bow
  // Crown folds up, wings bulge around the retreating wheels, and the
  // lower grille tucks under the bumper beam. Reserve room for body pitch.
  const buckle = ridge * bonnet * (0.42 + 0.042 * Math.sin(z * 13))
  const inward = advance * 0.645 + corner * 0.03 * crease + bow * (0.022 * ripple - 0.06 * bonnet)
  const up =
    buckle +
    corner * (0.037 * crease + 0.03) +
    bow * (0.047 * ripple - 0.082 * (1 - smoothstep(y, 0.25, 0.67)))
  const outboard = corner * (0.12 + 0.058 * ripple + 0.045 * crease)
  return out.set(Math.max(-1.65 - x, inward), up, Math.sign(z) * outboard)
}

const delta = new T.Vector3()
const tangent = new T.Vector3()
const slope = new T.Vector3()
const cross = new T.Vector3()
const normal = new T.Vector3()

// Transform the original smooth sheet normals using the local deformation
// gradient. Flat-shading the non-indexed triangles would expose every seam.
function bendNormal(input, target, i, x, y, z) {
  const h = 0.002
  const n = normal.fromBufferAttribute(input, i)
  tangent
    .set(0, 0, 0)
    .setComponent(Math.abs(n.y) < 0.8 ? 1 : 0, 1)
    .cross(n)
    .normalize()
  slope.crossVectors(n, tangent)
  for (const v of [tangent, slope]) {
    fold(cross, x + h * v.x, y + h * v.y, z + h * v.z)
    v.multiplyScalar(h).add(cross).sub(delta)
  }
  cross.crossVectors(tangent, slope).normalize().sub(n)
  target.setXYZ(i, cross.x, cross.y, cross.z)
}

const fractures = {
  lampCover: [0.021, 1.2, 3.55, 1.43],
  frontBumperSideInsert: [0.038, 1.85, 3.04, 0.63],
  lampMarker: [0.054, 2.38, 4.67, 1.91],
}

// Extract the original pieces at their release pose. The retained triangles
// are drawn first so a draw-range change can release each entire piece.
function separate(groups, mesh, range, morph) {
  const { assembly, first, end, time, side } = range
  const id = assembly + side
  if (!groups.has(id)) groups.set(id, { group: new T.Group(), assembly, side, time })
  const { group } = groups.get(id)
  const { position, normal } = mesh.geometry.attributes
  const geometry = new T.BufferGeometry()
  const p = new T.BufferAttribute(position.array.slice(3 * first, 3 * end), 3)
  const f = crushAtContact(time) / maxCrush
  for (let i = 0; i < p.array.length; i++) p.array[i] += f * morph.array[3 * first + i]
  geometry.setAttribute('position', p)
  geometry.setAttribute('normal', new T.BufferAttribute(normal.array.slice(3 * first, 3 * end), 3))
  const material = mesh.material.clone()
  material.vertexColors = false
  if (assembly === 'lampCover') {
    material.opacity = 0.67
    material.color.setHex(0x9daeba)
  }
  const piece = new T.Mesh(geometry, material)
  piece.layers.set(1)
  group.add(piece)
}

function prepare(mesh, groups) {
  const original = mesh.geometry
  const { position, normal } = original.attributes
  const ranges = []
  let first = 0,
    active = false
  for (const { end, assembly } of original.userData.pieces) {
    const side = Math.sign(position.getZ(first)) || 1
    const fracture = fractures[assembly]
    const time = fracture ? fracture[0] + (side > 0 ? 0.003 : 0) : Infinity
    ranges.push({ first, end, assembly, side, time })
    for (let i = first; !active && i < end; i++) active = position.getX(i) < cowlX
    first = end
  }
  if (!active) return
  // Only the morph targets and cut list belong to the lab. Reuse static
  // body buffers, including the undamaged half of each material batch.
  const g = new T.BufferGeometry()
  g.userData = original.userData
  for (const [name, attr] of Object.entries(original.attributes)) g.setAttribute(name, attr)
  const morph = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const tilt = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const cuts = []
  let offset = 0
  const index = ranges.some((r) => isFinite(r.time)) ? new Uint32Array(position.count) : null
  for (const range of ranges.sort((a, b) => b.time - a.time)) {
    const { first, end, assembly, time } = range
    if (isFinite(time)) cuts.push([time, offset])
    for (let i = first; i < end; i++) {
      if (index) index[offset++] = i
      const x = position.getX(i)
      if (x >= cowlX) continue
      const y = position.getY(i),
        z = position.getZ(i)
      if (assembly === 'nose') delta.set(0.648, -0.03, 0)
      else fold(delta, x, y, z)
      morph.setXYZ(i, delta.x, delta.y, delta.z)
      if (assembly !== 'nose' && !assembly?.startsWith('lamp')) bendNormal(normal, tilt, i, x, y, z)
    }
    if (isFinite(time)) separate(groups, mesh, range, morph)
  }
  if (index) g.setIndex(new T.BufferAttribute(index, 1))
  g.morphTargetsRelative = true
  g.morphAttributes.position = [morph]
  g.morphAttributes.normal = [tilt]
  const weights = mesh.morphTargetInfluences,
    names = mesh.morphTargetDictionary
  mesh.geometry = g
  mesh.updateMorphTargets()
  return {
    update(f, t) {
      mesh.morphTargetInfluences[0] = f
      if (index) {
        let count = index.length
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
      mesh.morphTargetInfluences = weights
      mesh.morphTargetDictionary = names
      // Leave the original attribute buffers in the renderer for Free Drive.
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

function tumble(root, { group, assembly, side, time }) {
  const [, vx, vz, vy] = fractures[assembly]
  const box = new T.Box3().setFromObject(group)
  const center = box.getCenter(new T.Vector3())
  const half = box.getSize(new T.Vector3()).multiplyScalar(0.5)
  for (const part of group.children) part.geometry.translate(-center.x, -center.y, -center.z)
  group.name = assembly + (side > 0 ? ' left' : ' right')
  group.visible = false
  root.add(group)
  const start = nose - crushAtContact(time) + center.x
  // End the tumble on the broadest face. The centre follows a parabola
  // until a rotating edge meets the slab.
  const rest = Math.min(half.x, half.y, half.z)
  const pitch = rest === half.z ? Math.PI / 2 : 0
  const roll = rest === half.x ? Math.PI / 2 : 0
  const arc = flight(center.y - rest, vy)
  const state = {}
  const travel = side > 0 ? 1 : 0.81
  return (t, x) => {
    group.visible = t >= time
    if (!group.visible) return
    const { spin, height, bounce, travel: d } = arc(t - time, state)
    const turn = 2 * Math.PI * spin + 0.21 * bounce
    group.rotation.set((turn + pitch * spin) * side, travel * spin * 2.8, turn + roll * spin, 'YXZ')
    const m = group.matrix.makeRotationFromEuler(group.rotation).elements
    const extent = (i) =>
      half.x * Math.abs(m[i]) + half.y * Math.abs(m[i + 4]) + half.z * Math.abs(m[i + 8])
    group.position.set(
      Math.max(extent(0) + 0.004, start + d * vx) - x,
      Math.max(extent(1), rest + height) + 0.002,
      center.z + side * d * vz * travel,
    )
  }
}

function scatter(root) {
  const chips = makeImpactChips()
  root.add(chips.root)
  const impacts = [-1, 0, 1].map((side, i) => ({
    x: nose,
    z: 0,
    yaw: 0,
    speed: 15.65,
    localX: -2.24,
    localZ: 0.74 * side,
    time: 0.011 + 0.014 * i,
    normalX: 1,
    normalZ: 0,
  }))
  const count = 96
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
  const pieces = Array.from({ length: count }, (_, i) => {
    const glass = i % 3 === 0,
      sign = i % 2 ? 1 : -1
    const y = glass ? 0.89 : 0.3 + rand() * 0.55
    return {
      start: 0.016 + 0.049 * rand(),
      side: sign,
      arc: flight(y, rand() * 3.1),
      x: 0.08 + rand() * 0.11,
      z: glass ? 0.76 : 0.48 + 0.38 * rand(),
      vx: rand() ** 2 * 2.1,
      vz: 1.2 + rand() * 6.8,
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

function dust(root) {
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
        const age = t - 0.032 - i * 0.004
        sprite.visible = age > 0 && age < 1.6
        if (!sprite.visible) return
        const f = 1 - Math.exp(-3.7 * age)
        sprite.material.opacity = 0.26 * smoothstep(age, 0, 0.085) * (1 - smoothstep(age, 0.1, 1.6))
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

export function makeCrashDeformation(carParts) {
  const root = new T.Group()
  root.name = 'Impact debris'
  root.visible = false
  const batches = [],
    plates = [],
    groups = new Map()
  for (const obj of carParts) {
    if (obj.userData.panel && obj.userData.panel !== 'hood') continue
    for (const mesh of obj.userData.panel ? obj.children[0].children : [obj]) {
      if (mesh.geometry?.userData.pieces) {
        const batch = prepare(mesh, groups)
        if (batch) batches.push(batch)
      } else if (
        mesh.position.x < 0 &&
        (mesh.userData.plate || mesh.name === 'front plate frame wordmark')
      ) {
        plates.push([mesh, mesh.position.clone()])
      }
    }
  }
  const loose = [...groups.values()].map((piece) => tumble(root, piece))
  const debris = scatter(root)
  const puff = dust(root)
  function update(test) {
    const t = test.impactTime
    const f = t >= 0 ? clamp(test.crush / maxCrush, 0, 1) : 0
    for (const batch of batches) batch.update(f, t)
    for (const [mesh, home] of plates)
      mesh.position.set(home.x + f * 0.648, home.y - f * 0.03, home.z)
    root.visible = t >= 0
    if (!root.visible) return
    for (const move of loose) move(t, test.x)
    debris.update(t, test.x)
    puff.update(t, test.x)
  }
  function dispose() {
    root.removeFromParent()
    for (const batch of batches) batch.dispose()
    for (const [mesh, home] of plates) mesh.position.copy(home)
    for (const { group } of groups.values())
      for (const part of group.children) {
        part.geometry.dispose()
        part.material.dispose()
      }
    debris.dispose()
    puff.dispose()
  }
  return { root, update, dispose }
}
