import * as T from 'three'

const coats = [0x344560, 0xd19e64, 0xa75038, 0xdfd7c9, 0x2d6369, 0x332d35, 0x982448, 0x836881]
const pants = [0x303241, 0x516581, 0x262730, 0x776758]
const skin = [0xe6b291, 0xb47750, 0x7d4b36, 0xf4c8a4]
const hair = [0x251d1e, 0x553427, 0x222336, 0xb89866]
const radius = 0.78
const turn = Math.PI * radius

// Two streams of walkers turn back around the corners of each block.
// Distances are measured from the start of the avenue, even in the mirrors.
export function makePeople() {
  const walkers = []
  let seed = 1729
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const pick = (colors) => colors[Math.floor(random() * colors.length)]
  function person() {
    return {
      height: 0.9 + random() * 0.16,
      coat: pick(coats),
      pants: pick(pants),
      skin: pick(skin),
      hair: pick(hair),
      shoes: random() < 0.55 ? 0xe4dfd7 : 0x222126,
      bag: random() < 0.33,
      canopy: random() < 0.68,
    }
  }
  for (const side of [-1, 1]) {
    for (const [a, b] of [
      [0, 43],
      [57, 143],
      [157, 240],
      [260, 343],
      [357, 400],
    ]) {
      const length = b - a - 5
      const loop = 2 * (length + turn)
      const count = Math.round(loop / 13)
      const speed = 1.17 + random() * 0.25
      for (let i = 0; i < count; i++) {
        walkers.push({
          right: -a - 2.5,
          z: (side < 0 ? -5.5 : 12.8) + 2.45 * side,
          start: ((i + random() * 0.76) * loop) / count,
          length,
          loop,
          speed,
          ...person(),
        })
      }
    }
  }

  const waiting = []
  const crossings = []
  for (const side of [-1, 1]) {
    const edge = side < 0 ? -5.5 : 12.8
    for (const station of [20, 68, 69, 120, 167, 206, 207, 226, 267, 298, 326, 381]) {
      const x = -station + 0.65 * side
      waiting.push({
        ...person(),
        x,
        z: edge + 4.15 * side,
        yaw: (side * Math.PI) / 2 + random() - 0.5,
      })
    }
    // Keep the two directions separated and stagger the starts. The lead
    // walker clears the far curb first and leaves room for the next one.
    for (const station of [241.5, 258.5]) {
      const delay = random() * 0.015
      for (let i = 0; i < 2; i++) {
        crossings.push({
          ...person(),
          x: -station + side * (0.74 + i * 0.12),
          side,
          z: edge + side * (0.54 + i * 1.05),
          delay: delay + i * 0.015,
        })
      }
    }
  }

  // One draw for the whole crowd. The avenue's existing sun and sky
  // lights shade the silhouettes through weather and time changes.
  const group = new T.InstancedMesh(
    new T.DodecahedronGeometry(1),
    new T.MeshLambertMaterial(),
    (walkers.length + waiting.length + crossings.length) * 22,
  )
  group.name = 'Avenue pedestrians'
  group.frustumCulled = false
  group.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const body = new T.Object3D()
  const shape = new T.Object3D()
  const matrix = new T.Matrix4()
  const color = new T.Color()
  function part(tint, x, y, z, depth, height, width, angle = 0) {
    shape.position.set(x, y, z)
    shape.rotation.z = angle
    shape.scale.set(depth, height, width)
    shape.updateMatrix()
    matrix.multiplyMatrices(body.matrix, shape.matrix)
    group.setMatrixAt(group.count, matrix)
    group.setColorAt(group.count++, color.setHex(tint))
  }
  function link(tint, ax, ay, bx, by, z, r) {
    const dx = bx - ax,
      dy = by - ay
    part(
      tint,
      (ax + bx) / 2,
      (ay + by) / 2,
      z,
      r,
      Math.hypot(dx, dy) * 0.61,
      r,
      Math.atan2(dx, -dy),
    )
  }
  function step(person, phase, wet, stride = 1) {
    const { coat, pants, hair, skin, bag, shoes } = person
    const hip = 0.859 + 0.017 * (1 - stride + stride * Math.cos(2 * phase))
    const umbrella = wet && person.canopy
    part(0x58565b, -0.04, 0.006, 0, 0.49, 0.008, 0.3)
    part(coat, 0.025, hip + 0.275, 0, 0.18, 0.395, 0.246, -0.065)
    part(skin, 0.075, hip + 0.737, 0, 0.132, 0.175, 0.121)
    part(hair, 0.036, hip + 0.798, 0, 0.144, 0.14, 0.135)
    if (bag) part(0x403737, -0.157, hip + 0.32, 0, 0.13, 0.267, 0.185, -0.1)
    for (const side of [-1, 1]) {
      const z = side * 0.098
      const foot = 0.315 * Math.sin(phase) * side * stride
      const lift = 0.075 + 0.125 * Math.max(0, Math.cos(phase) * side) * stride
      // Bend the knee forward between a swinging foot and a level hip.
      const reach = Math.hypot(foot, hip - lift)
      const bend = Math.sqrt(Math.max(0, 0.43 ** 2 - reach ** 2 / 4)) / reach
      const kx = foot / 2 + bend * (hip - lift)
      const ky = (hip + lift) / 2 + bend * foot
      link(pants, 0, hip, kx, ky, z, 0.113)
      link(pants, kx, ky, foot, lift, z, 0.084)
      part(shoes, foot + 0.055, lift - 0.019, z, 0.162, 0.07, 0.081)
      const holding = umbrella && side === 1
      const elbow = holding ? 0.085 : -0.06 - foot * 0.34
      const hand = holding ? 0.255 : 0.08 - foot * 0.69
      const y = hip + (holding ? 0.38 : -0.05 + foot * foot)
      link(coat, 0.04, hip + 0.505, elbow, hip + 0.24, z * 2.12, 0.086)
      link(coat, elbow, hip + 0.24, hand, y, z * 2.12, 0.07)
      part(skin, hand, y, z * 2.12, 0.061, 0.075, 0.059)
    }
    if (umbrella) {
      part(0x514a4a, 0.255, 1.585, 0.205, 0.015, 0.45, 0.015)
      part(pants, 0.15, 1.995, 0.07, 0.723, 0.188, 0.723)
    }
  }
  function update(s, { rain = 0 }, elapsed, signal) {
    group.count = 0
    for (const p of walkers) {
      const travel = p.start + p.speed * elapsed
      const u = travel % p.loop
      const back = u >= p.length + turn
      const d = back ? u - p.length - turn : u
      const theta = Math.max(0, d - p.length) / radius
      const x = Math.min(p.length, d) + radius * Math.sin(theta)
      const px = p.right - (back ? x : p.length - x)
      if (Math.abs(px + s) > 96) continue
      body.position.set(px, 0.15, p.z + (back ? radius : -radius) * Math.cos(theta))
      body.rotation.y = -(back ? Math.PI + theta : theta)
      body.scale.setScalar(p.height)
      body.updateMatrix()
      step(p, (travel * Math.PI) / (0.69 * p.height), rain > 0.32)
    }
    for (const p of waiting) {
      if (Math.abs(p.x + s) > 96) continue
      body.position.set(p.x, 0.15, p.z)
      body.rotation.y = p.yaw + 0.1 * Math.sin(p.x + elapsed)
      body.scale.setScalar(p.height)
      body.updateMatrix()
      step(p, 0, false, 0)
    }
    const walk = signal?.walk ?? 0
    for (const p of crossings) {
      if (Math.abs(p.x + s) > 96) continue
      const t = signal?.active
        ? T.MathUtils.clamp((walk - p.delay) / 0.965, 0, 1)
        : Number(walk >= 1)
      const travel = 20.43 * t
      const z = p.z - p.side * travel
      const curb = T.MathUtils.smoothstep(Math.max(-5.5 - z, z - 12.8), -0.15, 0.24)
      const stride = T.MathUtils.smoothstep(Math.min(t, 1 - t), 0, 0.025)
      body.position.set(p.x, 0.025 + 0.125 * curb, z)
      body.rotation.y = (p.side * Math.PI) / 2
      body.scale.setScalar(p.height)
      body.updateMatrix()
      step(p, (travel * Math.PI) / (0.75 * p.height), false, stride)
    }
    group.instanceMatrix.needsUpdate = true
    if (group.instanceColor) group.instanceColor.needsUpdate = true
  }
  group.count = 0
  return { group, update }
}
