import * as T from 'three'
import { frontalBody, frontalMotion, frontalProfile } from '../crashTest.js'
import { sideMotion, sideProfile } from '../sideMotion.js'
import { sectionMatrix } from './shellFailure.js'

// Illustration threshold for the dyed test liquid, not a failure prediction.
export const leakMph = 60
const { smoothstep } = T.MathUtils
const gravity = 9.81
const floor = 0.011
const X = new T.Vector3(1, 0, 0)
const Y = new T.Vector3(0, 1, 0)
const Z = new T.Vector3(0, 0, 1)

// Work in fixed hall coordinates. Follow the cooling pack in a frontal
// test or the struck-side underfloor lines in a side test, even after a tear.
function outlet({ side, mph }, profile, impactTime) {
  const test = { side, mph, impactTime }
  const point = new T.Vector3()
  if (side) {
    const { yaw, roll, shift, intrusion } = sideMotion(impactTime, side, mph)
    point
      .set(0.67, 0.26, side * (0.73 - 0.16 * intrusion))
      .applyMatrix4(sectionMatrix(test, true))
      .applyAxisAngle(X, roll)
    point.y -= 0.025 * Math.abs(roll)
    point.z -= 0.46 * Math.sin(roll)
    point.applyAxisAngle(Y, yaw)
    point.z -= side * shift
  } else {
    const { x, crush } = frontalMotion(impactTime, profile)
    const body = frontalBody(test)
    point
      .set(-2.07 + 0.94 * crush, 0.29, 0.64)
      .applyMatrix4(sectionMatrix(test, false))
      .applyAxisAngle(Z, body.pitch)
    point.x += x + body.x
    point.y += body.y
  }
  point.y = Math.max(point.y, 0.06)
  return point
}

// A shallow lens with a scalloped, rolled edge to catch the hall lights.
function wetPatch() {
  const vertices = [0, 0.004, 0],
    indices = []
  const n = 64
  for (const [r, h] of [
    [0.84, 0.004],
    [0.98, 0.003],
    [1, 0],
  ]) {
    const start = vertices.length / 3
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n
      const d =
        r *
        (1 +
          0.09 * Math.sin(3 * a) +
          0.07 * Math.cos(5 * a) +
          0.035 * Math.sin(9 * a + 1) +
          0.018 * Math.cos(17 * a))
      vertices.push(d * Math.cos(a), h, -d * Math.sin(a))
      const j = start + i,
        k = start + ((i + 1) % n)
      if (start === 1) indices.push(0, j, k)
      else indices.push(j - n, j, k, k, k - n, j - n)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function makeLabFluid(test) {
  const root = new T.Group()
  root.name = 'Dyed test fluid'
  root.visible = false
  const { side, mph } = test
  if (test.program || !(mph >= leakMph))
    return {
      root,
      update() {},
      dispose() {
        root.removeFromParent()
      },
    }

  const profile = side ? sideProfile(mph) : { mph, ...frontalProfile(mph) }
  const stop = side ? profile.stopTime : 0.68 + profile.pulse
  const strength = (mph - leakMph) / (150 - leakMph)
  const source = (t) => outlet(test, profile, t)
  const start = side ? profile.peakTime : profile.pulse
  const center = source(stop + 0.3)
  // Let the puddle creep outboard from beneath the sill as the slide ends.
  const yaw = side ? sideMotion(stop, side, mph).yaw : 0
  center.addScaledVector(Z.clone().applyAxisAngle(Y, yaw), (side || 1) * 0.28)
  center.y = floor
  const radius = 0.36 + 0.44 * strength

  // Precompute a pressure pulse followed by a diminishing trickle. Each
  // droplet inherits the outlet velocity, then follows a ballistic arc.
  const drops = []
  let seed = 44
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  for (let t = start; t < stop + (side ? 0.32 : 1.43); ) {
    const pulse = Math.exp(-14 * (t - start))
    const from = source(t)
    const v = source(t + 0.001)
      .sub(from)
      .multiplyScalar(1000)
    const angle = (side ? sideMotion(t, side, mph).yaw : 0) + (rand() - 0.5) * 2.4
    const jet = (side || 1) * (0.3 + rand() * (1.7 + (2 + strength) * pulse))
    v.x += Math.sin(angle) * jet
    v.z += Math.cos(angle) * jet
    v.y = -0.35 - rand() * 1.2 + 0.72 * pulse
    const flight = (v.y + Math.sqrt(v.y * v.y + 2 * gravity * (from.y - floor))) / gravity
    // Leave room for the wet footprint to spread without crossing the wall.
    if (!side) v.x = Math.max(v.x, (0.12 - from.x) / flight)
    const size = (0.007 + rand() * 0.009) * (0.8 + 0.45 * strength)
    drops.push({ t, from, v, flight, size })
    t += (0.018 + 0.04 * rand()) / (1 + 14 * pulse + strength)
  }

  const wet = new T.MeshStandardMaterial({
    color: 0x472060,
    roughness: 0.23,
    metalness: 0.1,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  })
  const pool = new T.Mesh(wetPatch(), wet)
  pool.name = 'Test fluid pool'
  pool.position.copy(center)
  pool.rotation.y = yaw
  pool.layers.set(1)
  pool.renderOrder = 0.2
  root.add(pool)
  const spots = new T.CircleGeometry(1, 10).rotateX(-Math.PI / 2)
  const stains = new T.InstancedMesh(spots, wet, drops.length)
  stains.name = 'Test fluid trail'
  const spray = new T.InstancedMesh(
    new T.SphereGeometry(1, 6, 4),
    new T.MeshStandardMaterial({ color: 0x67308e, roughness: 0.18 }),
    drops.length,
  )
  spray.name = 'Test fluid drips'
  for (const mesh of [spray, stains]) {
    mesh.layers.set(1)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    root.add(mesh)
  }
  stains.renderOrder = 0.1
  const matrix = new T.Matrix4()
  const scale = new T.Vector3()
  let previousTime, previousReduced
  function update(frame, reduced) {
    const time = frame.impactTime
    root.visible = !frame.program && frame.phase !== 'ready' && time > start
    if (!root.visible || (time === previousTime && previousReduced === reduced)) return
    previousTime = time
    previousReduced = reduced
    root.position.set(side ? 0 : -frame.x, 0, side ? side * frame.shift : 0)
    stains.count = spray.count = 0
    const spread = smoothstep(time, side ? stop - 0.16 : start + 0.19, side ? stop + 0.36 : 1.66)
    pool.visible = spread > 0
    if (spread) {
      const r = radius * Math.sqrt(spread)
      const length = side ? r : Math.min(center.x * 0.78, r)
      pool.scale.set(length, 1, 1.12 * r)
    }
    for (const { t, from, v, flight, size } of drops) {
      const age = time - t
      if (age < 0) break
      const dt = Math.min(age, flight)
      const x = from.x + v.x * dt,
        z = from.z + v.z * dt
      if (age < flight) {
        if (reduced) continue
        const y = from.y + (v.y - 0.5 * gravity * dt) * dt
        const height = Math.min(y, size * (1 + Math.abs(v.y - gravity * dt) * 0.6))
        matrix.makeScale(size, height, size).setPosition(x, y, z)
        spray.setMatrixAt(spray.count++, matrix)
      } else {
        const r = size * (1 + 2.9 * smoothstep(age - flight, 0, 0.08))
        const streak = Math.min(0.16, Math.hypot(v.z, v.x) * 0.006)
        matrix
          .makeRotationY(Math.atan2(-v.z, v.x))
          .scale(scale.set(r + streak, 1, r))
          .setPosition(x, floor, z)
        stains.setMatrixAt(stains.count++, matrix)
      }
    }
    stains.instanceMatrix.needsUpdate = spray.instanceMatrix.needsUpdate = true
  }
  function dispose() {
    root.removeFromParent()
    pool.geometry.dispose()
    for (const mesh of [spray, stains]) {
      mesh.dispose()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
  return { root, update, dispose }
}
