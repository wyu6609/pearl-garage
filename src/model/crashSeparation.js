import * as T from 'three'
import { nose, severeImpact } from '../crashTest.js'
import { sideMotion } from '../sideMotion.js'

const up = new T.Vector3(0, 1, 0)
const wall = new T.Vector3(1, 0, 0)
const step = 1 / 144

// The split follows existing triangles on either side of the stamped rib.
// Find unmatched edges in that strip, including across the paint batches,
// and turn the exposed sheet back on itself to give the tear a cut face.
function tornLip(group) {
  const edges = new Map()
  function key(p) {
    return [p.x, p.y, p.z].map((v) => Math.round(v * 1e4)).join('/')
  }
  const a = new T.Vector3(),
    b = new T.Vector3()
  for (const part of group.children) {
    const { position } = part.geometry.attributes
    const index = part.geometry.index
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      for (let j = 0; j < 3; j++) {
        const from = i + j,
          to = i + ((j + 1) % 3)
        a.fromBufferAttribute(position, index ? index.getX(from) : from)
        b.fromBufferAttribute(position, index ? index.getX(to) : to)
        if (Math.max(Math.abs(a.z), Math.abs(b.z)) > 0.26) continue
        const start = key(a),
          end = key(b)
        if (start === end) continue
        const id = start < end ? start + ':' + end : end + ':' + start
        if (edges.has(id)) edges.delete(id)
        else edges.set(id, [a.clone(), b.clone()])
      }
    }
  }
  const vertices = []
  function bend(p) {
    const notch = Math.sin(147 * p.x + 91 * p.y)
    return new T.Vector3(p.x, p.y - 0.014 - 0.005 * notch, p.z + 0.007 + 0.008 * notch)
  }
  for (const [a, b] of edges.values()) {
    const c = bend(a),
      d = bend(b)
    for (const p of [a, b, c, c, b, d]) vertices.push(p.x, p.y, p.z)
  }
  if (!vertices.length) return
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.computeVertexNormals()
  const lip = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({
      color: 0x8798a5,
      metalness: 0.72,
      roughness: 0.46,
      side: T.DoubleSide,
    }),
  )
  lip.name = 'Torn hem'
  lip.layers.set(1)
  group.add(lip)
}

// Project the actual bent sheet onto the plane normal. A box drawn around
// an arch is mostly air and would leave it balancing on invisible corners.
function contactShape(group) {
  // The paint batches repeat a vertex on every adjacent triangle. Weld the
  // contact samples to 0.1 mm using three signed 16-bit coordinates.
  const seen = new Set()
  const vertices = []
  for (const mesh of group.children) {
    const p = mesh.geometry.attributes.position.array
    for (let i = 0; i < p.length; i += 3) {
      const x = Math.round(p[i] * 1e4),
        y = Math.round(p[i + 1] * 1e4)
      const key = (x * 65536 + y) * 65536 + Math.round(p[i + 2] * 1e4)
      if (seen.has(key)) continue
      seen.add(key)
      vertices.push(p[i], p[i + 1], p[i + 2])
    }
  }
  const p = new Float32Array(vertices)
  const local = new T.Vector3(),
    inverse = new T.Quaternion()
  return (q, normal, point) => {
    local.copy(normal).applyQuaternion(inverse.copy(q).conjugate())
    let distance = Infinity,
      index = 0
    for (let i = 0; i < p.length; i += 3) {
      const d = p[i] * local.x + p[i + 1] * local.y + p[i + 2] * local.z
      if (d < distance) {
        distance = d
        index = i
      }
    }
    point.fromArray(p, index).applyQuaternion(q)
    return distance
  }
}

function contactShadow() {
  const pixels = new Uint8Array(32 * 32 * 4)
  for (let i = 0; i < 1024; i++) {
    const d = (((i % 32) - 15.5) ** 2 + ((i >> 5) - 15.5) ** 2) / 256
    pixels[i * 4 + 3] = 255 * Math.max(0, 1 - d) ** 2
  }
  const map = new T.DataTexture(pixels, 32, 32)
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// Integrate once in the stationary laboratory, then interpolate on the
// replay clock. Each impulse acts at the lowest vertex, spinning the part
// about its center. Inertia is a uniform approximation for each loose part.
function trajectory(group, start, q, velocity, spin, size, frontal, contact) {
  const inertia = 6 / Math.max(0.025, size.lengthSq())
  const r = new T.Vector3(),
    arm = new T.Vector3(),
    slip = new T.Vector3()
  const axis = new T.Vector3(),
    dq = new T.Quaternion()
  const p = start.clone()
  const radius = size.length() * 0.5
  function impulse(n, speed) {
    arm.crossVectors(r, n)
    const amount = speed / (1 + inertia * arm.lengthSq())
    velocity.addScaledVector(n, amount)
    spin.addScaledVector(arm, inertia * amount)
  }
  function collide(n) {
    const gap = p.dot(n)
    if (gap > radius + 0.002) return false
    const depth = 0.002 - gap - contact(q, n, r)
    if (depth < 0) return false
    p.addScaledVector(n, depth)
    slip.crossVectors(spin, r).add(velocity)
    const approach = slip.dot(n)
    if (approach < 0) {
      impulse(n, -approach * (approach < -0.8 ? 1.19 : 1))
      slip.crossVectors(spin, r).add(velocity).projectOnPlane(n)
      const speed = Math.min(-0.56 * approach, slip.length())
      if (speed > 0) impulse(slip.normalize(), -speed)
    }
    return true
  }
  const frames = [{ p: p.clone(), q: q.clone() }]
  let quiet = 0
  // Time limit is beyond the longest flight. Objects that are asleep
  // retain their last pose as the vehicle continues sliding beside them.
  for (let age = 0; age < (frontal ? 2.2 : 5.4) && quiet < 10; age += step) {
    velocity.y -= 9.81 * step
    velocity.multiplyScalar(1 / (1 + 0.045 * velocity.length() * step))
    p.addScaledVector(velocity, step)
    dq.setFromAxisAngle(axis.copy(spin).normalize(), spin.length() * step)
    q.premultiply(dq).normalize()
    if (frontal) collide(wall)
    if (collide(up)) {
      spin.multiplyScalar(0.946)
      const speed = Math.hypot(velocity.x, velocity.z)
      const drag = Math.max(0, 1 - (5.2 * step) / Math.max(speed, 1e-5))
      velocity.x *= drag
      velocity.z *= drag
      quiet = velocity.lengthSq() < 0.022 && spin.lengthSq() < 0.28 ? quiet + 1 : 0
    } else quiet = 0
    frames.push({ p: p.clone(), q: q.clone() })
  }
  return (age) => {
    const frame = Math.min(age / step, frames.length - 1)
    const i = Math.floor(frame)
    const a = frames[i],
      b = frames[i + 1] ?? a
    group.position.lerpVectors(a.p, b.p, frame - i)
    group.quaternion.slerpQuaternions(a.q, b.q, frame - i)
  }
}

export function makeCrashSeparation(mph, sideImpact = 0) {
  const root = new T.Group()
  root.name = 'Structural releases'
  const flights = []
  const severity = severeImpact(mph)
  let shadowMap
  function add(name, group, time, crush, side) {
    if (!group.children.length) return
    if (name === 'hood') tornLip(group)
    group.name ||= name
    group.visible = false
    root.add(group)
    const box = new T.Box3().setFromObject(group)
    const size = box.getSize(new T.Vector3())
    const center = box.getCenter(new T.Vector3())
    for (const part of group.children) {
      part.geometry.translate(-center.x, -center.y, -center.z)
      part.material.side = T.DoubleSide
      part.layers.set(1)
    }
    const mirror = name === 'mirror'
    const hood = name === 'hood'
    const launch = new T.Quaternion()
    const velocity = new T.Vector3()
    if (sideImpact) {
      // Side parts already carry the body's roll, yaw and translation at
      // the failure frame. Their velocity retains the lateral impulse.
      const v = sideMotion(time, sideImpact, mph).lateralSpeed
      velocity.set(mirror ? -5.8 : -4.3, mirror ? 3.6 : 2.1, -sideImpact * v * 0.88)
    } else {
      const pitch = 1.35 * 0.057 * Math.sin(17 * time) * Math.exp(-5 * time)
      launch.setFromAxisAngle(new T.Vector3(0, 0, 1), pitch)
      center.applyQuaternion(launch)
      center.x += nose - crush + 0.46 * Math.sin(pitch)
      center.y -= 0.28 * pitch
      // Deflect out of the crushed stack along the barrier. The bonnet
      // springs higher while the wing tears away closer to the ground.
      velocity.set(
        mirror ? 2.35 : 1.1,
        hood ? 4.1 : mirror ? 3.15 : 2.65,
        side * (hood ? 2.65 : mirror ? 4.6 : 3.35),
      )
    }
    const kick = 0.68 + 0.32 * severity
    velocity.x *= kick
    velocity.y *= kick
    if (!sideImpact) velocity.z *= kick
    const spin = new T.Vector3(
      side * (hood ? 5.8 : 8.1),
      side * (mirror ? -5.7 : 2.35),
      mirror ? 14 : -3.2,
    ).multiplyScalar(kick)
    const contact = contactShape(group)
    const move = trajectory(group, center, launch, velocity, spin, size, !sideImpact, contact)
    const r = new T.Vector3()
    shadowMap ??= contactShadow()
    const shadow = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }),
    )
    shadow.layers.set(1)
    shadow.rotation.x = -Math.PI / 2
    shadow.visible = false
    root.add(shadow)
    flights.push((test) => {
      const age = test.impactTime - time
      group.visible = age >= 0
      if (!group.visible) {
        shadow.visible = false
        return
      }
      move(age)
      // Rotation can dip just below a plane between two contact frames.
      const p = group.position
      const floor = 0.002 - contact(group.quaternion, up, r)
      p.y = Math.max(p.y, floor)
      if (sideImpact) p.z += sideImpact * test.shift
      else p.x = Math.max(p.x, 0.002 - contact(group.quaternion, wall, r)) - test.x
      shadow.visible = p.y - floor < 0.5
      if (shadow.visible) {
        const m = group.matrix.makeRotationFromQuaternion(group.quaternion).elements
        const span = (i) =>
          size.x * Math.abs(m[i]) + size.y * Math.abs(m[i + 4]) + size.z * Math.abs(m[i + 8])
        shadow.position.set(p.x, 0.013, p.z)
        shadow.scale.set(span(0) * 1.54 + 0.08, span(2) * 1.54 + 0.08, 1)
        shadow.material.opacity = 0.51 * (1 - T.MathUtils.smoothstep(p.y - floor, 0, 0.5))
      }
    })
  }
  function update(test) {
    for (const move of flights) move(test)
  }
  function dispose() {
    root.removeFromParent()
    root.traverse((node) => {
      node.geometry?.dispose()
      node.material?.dispose()
    })
    shadowMap?.dispose()
    flights.length = 0
  }
  return { root, add, update, dispose }
}
