import * as T from 'three'

const gravity = 9.81
const { smoothstep } = T.MathUtils

// One thin, irregular pentagonal flake, scaled differently per fragment.
// The flat faces let the chip come to rest on either painted side.
function flake() {
  const outline = new T.Shape()
  outline.moveTo(-0.5, -0.24)
  outline.lineTo(-0.16, -0.5)
  outline.lineTo(0.5, -0.32)
  outline.lineTo(0.26, 0.45)
  outline.lineTo(-0.37, 0.5)
  outline.closePath()
  return new T.ExtrudeGeometry(outline, { depth: 1, bevelEnabled: false })
    .translate(0, 0, -0.5)
    .rotateX(-Math.PI / 2)
}

function batch(root, name, geometry, material, capacity) {
  // Per-instance RGBA lets successive strikes fade independently in one draw.
  const rgba = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  rgba.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('color', rgba)
  const mesh = new T.InstancedMesh(geometry, material, capacity)
  mesh.name = name
  mesh.count = 0
  mesh.layers.set(1)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  root.add(mesh)
  return mesh
}

export function makeImpactChips() {
  const root = new T.Group()
  root.name = 'Free Drive · Impact fragments'
  root.visible = false
  const chips = batch(
    root,
    'Trim and paint chips',
    flake(),
    new T.MeshStandardMaterial({
      transparent: true,
      vertexColors: true,
      roughness: 0.62,
      metalness: 0.08,
    }),
    48,
  )
  const sparks = batch(
    root,
    'Impact sparks',
    new T.OctahedronGeometry(0.5),
    new T.MeshBasicMaterial({
      transparent: true,
      vertexColors: true,
      toneMapped: false,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
    8,
  )
  const pose = new T.Object3D()
  const direction = new T.Vector3()
  const axis = new T.Vector3(1, 0, 0)
  const color = new T.Color()
  let seed = 1
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function emit(mesh, hex, alpha) {
    const index = mesh.count++
    color.setHex(hex)
    mesh.geometry.attributes.color.setXYZW(index, color.r, color.g, color.b, alpha)
    pose.updateMatrix()
    mesh.setMatrixAt(index, pose.matrix)
  }

  // Evaluate the arc from the original contact rather than accumulating
  // velocities. Cabin, chase and rear-camera renders agree at any frame rate.
  function scatter(hit, t, fade) {
    const c = Math.cos(hit.yaw),
      s = Math.sin(hit.yaw)
    const x = hit.x + hit.localX * c + hit.localZ * s
    const z = hit.z - hit.localX * s + hit.localZ * c
    const severity = Math.min(1, (hit.speed - 5) / 14)
    // A bumper strike throws fragments across the bumper. A door scrape
    // sheds them along the sill instead.
    const end = Math.abs(hit.localX) > 1.96
    const normal = hit.normalX != null && hit.normalZ != null
    const tx = normal ? hit.normalZ : end ? s : c,
      tz = normal ? -hit.normalX : end ? c : -s
    seed = (hit.time * 100003 + hit.x * 313 + hit.z * 109) >>> 0
    const n = Math.min(5 + Math.round(11 * severity), chips.instanceMatrix.count - chips.count)
    for (let i = 0; i < n; i++) {
      const pearl = i % 3 === 1
      const length = (pearl ? 0.014 : 0.023) + random() * (pearl ? 0.021 : 0.039)
      const width = length * (0.35 + random() * 0.48)
      const thickness = pearl ? 0.002 : 0.004
      const h = 0.36 + random() * 0.22,
        vy = (0.35 + random() * 1.95) * (0.52 + 0.48 * severity)
      const landing = Math.sqrt(vy * vy + 2 * gravity * h)
      const flight = (vy + landing) / gravity,
        bounce = landing * (0.13 + random() * 0.13)
      const hop = (2 * bounce) / gravity,
        grounded = Math.max(0, t - flight)
      const y =
        t < flight
          ? h + t * (vy - 0.5 * gravity * t)
          : Math.max(0, grounded * (bounce - 0.5 * gravity * grounded))
      const skid = Math.min(1, grounded / (hop + 0.13))
      const travel = Math.min(t, flight) + 0.36 * (hop + 0.13) * skid * (1 - 0.5 * skid)
      const lateral = (i % 2 ? 1 : -1) * (0.48 + random() * 2.4) * (0.54 + 0.46 * severity)
      const across = normal ? 0.02 + random() * 0.56 : (random() - 0.5) * 1.25
      const along = (random() - 0.5) * 0.18 + travel * lateral
      const spin = travel * (8 + random() * 20)
      const turn = 1 - smoothstep(grounded, 0, hop)
      const pitch = (random() * 3 + spin) * turn,
        roll = spin * 0.57 * turn
      pose.rotation.set(pitch, random() * Math.PI * 2 + spin, roll, 'YXZ')
      pose.scale.set(length, thickness, width)
      // Conservatively lift the rotating chip by its projected half-height.
      const lift =
        0.5 *
        (Math.abs(Math.cos(pitch)) *
          (length * Math.abs(Math.sin(roll)) + thickness * Math.abs(Math.cos(roll))) +
          width * Math.abs(Math.sin(pitch)))
      pose.position.set(
        x + tx * along - tz * across * travel,
        y + lift + 0.002,
        z + tz * along + tx * across * travel,
      )
      emit(chips, pearl ? 0xe8e8de : i % 2 ? 0x242930 : 0x424751, fade * (1 - smoothstep(t, 1.45, 2)))
    }

    if (hit.speed < 10 || t >= 0.16) return
    const streaks = 2 + Math.round(2 * severity)
    for (let i = 0; i < streaks && sparks.count < sparks.instanceMatrix.count; i++) {
      const life = 0.08 + random() * 0.08
      const along = (i % 2 ? 1 : -1) * (2.1 + random() * 2.3)
      const across = normal ? random() * 0.91 : random() * 1.8 - 0.9,
        vy = random() * 2.4 - 1.1
      if (t >= life) continue
      const vx = tx * along - tz * across,
        vz = tz * along + tx * across
      pose.position.set(x + t * vx, 0.46 + t * (vy - 0.5 * gravity * t), z + t * vz)
      pose.quaternion.setFromUnitVectors(axis, direction.set(vx, vy - gravity * t, vz).normalize())
      pose.scale.set(0.072 - (0.046 * t) / life, 0.007, 0.007)
      emit(sparks, i % 2 ? 0xffcc76 : 0xff9540, fade * (1 - smoothstep(t, 0, life)))
    }
  }

  function update(car) {
    root.visible = false
    chips.count = sparks.count = 0
    if (!car?.hits?.length || car.reduced) return
    const fade = 1 - (car.parking?.blend ?? 0)
    if (fade <= 0) return
    root.position.set(-car.x, 0, -car.z)
    // Prioritize the latest contact if several collisions overlap.
    for (let i = car.hits.length - 1; i >= 0 && chips.count < chips.instanceMatrix.count; i--) {
      const hit = car.hits[i],
        t = car.courseTime - hit.time
      if (t < 0 || t >= 2 || hit.speed < 5 || hit.kind === 'cone') continue
      scatter(hit, t, fade)
    }
    for (const mesh of root.children) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      mesh.geometry.attributes.color.needsUpdate = true
      root.visible = true
    }
  }
  function dispose() {
    for (const mesh of root.children) {
      mesh.dispose()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
  return { root, update, dispose }
}
