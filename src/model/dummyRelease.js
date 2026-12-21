import * as T from 'three'
import { frontalBody, frontalMotion } from '../crashTest.js'
import { sideMotion } from '../sideMotion.js'
import { dummyReleaseTime as releaseTime } from '../rupture.js'
import { sectionMatrix } from './shellFailure.js'

// A staged hardware failure for the maximum-speed lab run. These are
// animation cues, not measured restraint limits or injury thresholds.
const clearTime = 0.24
const { smoothstep } = T.MathUtils
const vec = (x, y, z) => new T.Vector3(x, y, z)
const matrix = () => new T.Matrix4()

// Return the body pose in the level, car-centred coordinates of the hall.
// Remove chassis pitch and roll from the falling ATD and freeze its heading
// on exit, so the spinning car cannot sweep it back around after landing.
function floorFrame(test) {
  if (test.side) {
    const frame = matrix().makeRotationX(test.roll)
    frame.setPosition(0, 0, -0.46 * Math.sin(test.roll))
    return frame.premultiply(matrix().makeRotationY(test.yaw))
  }
  const { pitch, x, y } = frontalBody(test)
  return matrix().makeRotationZ(pitch).setPosition(x, y, 0)
}

function hinge(parts, pivot) {
  const home = parts.map((part) => {
    part.updateMatrix()
    part.matrixAutoUpdate = false
    return part.matrix.clone()
  })
  const toJoint = matrix().makeTranslation(pivot)
  const fromJoint = toJoint.clone().invert()
  const bend = matrix()
  return (roll, pitch) => {
    bend
      .makeRotationFromEuler(new T.Euler(roll, 0, pitch))
      .premultiply(toJoint)
      .multiply(fromJoint)
    parts.forEach((part, i) => part.matrix.multiplyMatrices(bend, home[i]))
  }
}

function contactShadows(root) {
  const pixels = new Uint8Array(32 * 32 * 4)
  for (let i = 0; i < pixels.length / 4; i++) {
    const radius = Math.hypot((i % 32) - 15.5, Math.floor(i / 32) - 15.5)
    pixels.set([14, 19, 26, 255 * (1 - smoothstep(radius, 0, 15.5))], i * 4)
  }
  const map = new T.DataTexture(pixels, 32, 32)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  const plane = new T.PlaneGeometry().rotateX(-Math.PI / 2)
  const create = () => {
    const shadow = new T.Mesh(
      plane,
      new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    )
    root.add(shadow)
    return shadow
  }
  const cast = create(),
    arm = create()
  return {
    cast,
    arm,
    dispose() {
      cast.material.dispose()
      arm.material.dispose()
      plane.dispose()
      map.dispose()
    },
  }
}

// Cache the *posed* vertices, including the folded footwell morph. Project
// them on the floor normal at each angle instead of grounding a bounding box.
function landing(group, shadow) {
  const local = matrix()
  const point = vec()
  const supports = group.children.map((part) => {
    const { geometry } = part
    const count = geometry.attributes.position.count
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) part.getVertexPosition(i, point).toArray(positions, 3 * i)
    return [part, positions]
  })
  return (age, contact) => {
    let bottom = Infinity,
      x0 = Infinity,
      x1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity
    for (const [part, p] of supports) {
      if (!part.visible) continue
      if (part.matrixAutoUpdate) part.updateMatrix()
      const e = local.multiplyMatrices(group.matrix, part.matrix).elements
      for (let i = 0; i < p.length; i += 3) {
        bottom = Math.min(bottom, e[1] * p[i] + e[5] * p[i + 1] + e[9] * p[i + 2] + e[13])
        if (i % 24 === 0) {
          const x = e[0] * p[i] + e[4] * p[i + 1] + e[8] * p[i + 2] + e[12]
          const z = e[2] * p[i] + e[6] * p[i + 1] + e[10] * p[i + 2] + e[14]
          x0 = Math.min(x0, x)
          x1 = Math.max(x1, x)
          z0 = Math.min(z0, z)
          z1 = Math.max(z1, z)
        }
      }
    }
    const bounce = Math.max(0, (age - contact) / 0.2)
    const lift = Math.max(0, 0.004 - bottom) + Math.max(0, 0.196 * bounce * (1 - bounce))
    group.matrix.elements[13] += lift
    shadow.material.opacity = 0.56 * (1 - smoothstep(bottom + lift, 0, 0.64))
    shadow.scale.set((x1 - x0) * 1.36 + 0.16, 1, (z1 - z0) * 1.36 + 0.16)
    shadow.position.set((x0 + x1) / 2, 0.008, (z0 + z1) / 2)
  }
}

// Separate the trailing rubber lap webbing casting without editing the
// shared ATD geometry. Leave both torn straps behind on the bench.
function releaseBelts(lower, shoulder, bench) {
  const original = lower.geometry
  const colors = original.attributes.color
  let cut = colors.count - 1
  while (cut > 0 && colors.getX(cut - 1) === colors.getX(cut)) cut--
  const boundary = original.index.array.findIndex((i) => i >= cut)
  // Rebase both sets of indices and morph targets so loose strap vertices
  // cannot affect the contact solver or bounds of the separate leg casting.
  function extract(lo, hi, indices) {
    const slice = (a) => new T.BufferAttribute(a.array.slice(lo * 3, hi * 3), 3)
    const geometry = new T.BufferGeometry()
    for (const [name, attr] of Object.entries(original.attributes))
      geometry.setAttribute(name, slice(attr))
    geometry.morphAttributes.position = original.morphAttributes.position.map(slice)
    geometry.setIndex(Array.from(indices, (i) => i - lo))
    return geometry
  }
  const lap = lower.clone()
  lap.name = 'Released lap belt'
  lap.geometry = extract(cut, colors.count, original.index.array.subarray(boundary))
  lower.geometry = extract(0, cut, original.index.array.subarray(0, boundary))
  shoulder.geometry = shoulder.geometry.clone()
  bench.add(shoulder, lap)
  const p = shoulder.geometry.attributes.position
  const home = p.clone()
  const middle = Math.floor(p.count / 4)
  const index = Array.from(shoulder.geometry.index.array)
  index.splice(middle * 6, 6)
  shoulder.geometry.setIndex(index)
  function update(t) {
    const retract = smoothstep(t, 0, 0.16)
    lap.position.set(0.03 * retract, -0.104 * retract, 0)
    for (let i = 0; i < p.count; i++) {
      const upper = i < (middle + 1) * 2
      const u = upper ? i / (middle * 2 + 1) : (p.count - i - 1) / (p.count - 2 * middle - 3)
      const r = retract * u
      p.setXYZ(
        i,
        home.getX(i) + (upper ? 0.43 : 0.19) * r,
        home.getY(i) - (upper ? 0.08 : 0.34) * r,
        home.getZ(i) + (upper ? 0.265 : -0.19) * r,
      )
    }
    p.needsUpdate = true
  }
  return {
    update,
    dispose() {
      for (const m of [lower, lap, shoulder]) m.geometry.dispose()
    },
  }
}

// The live passenger solver can skip repeated timestamps. Capture the same
// release pose even on a seek straight from countdown to the result.
function hardware(body, occupants, mount, test) {
  const { side, mph } = test
  const direction = -side || 1
  const pose = side ? sideMotion(releaseTime, side, mph) : frontalMotion(releaseTime, test)
  const release = { ...test, ...pose, impactTime: releaseTime }
  occupants.update(release)
  mount.updateMatrix()
  const seat = mount.matrix.clone()
  const cast = mount.clone()
  occupants.update(test)
  mount.updateMatrix()

  const root = new T.Group(),
    bench = new T.Group(),
    arm = new T.Group()
  root.name = 'Released test hardware'
  root.userData.dummyRelease = true
  root.visible = false
  cast.name = 'Released ATD'
  arm.name = 'Detached shoulder assembly'
  bench.name = 'Broken restraint'
  for (const group of [root, bench, cast, arm]) group.matrixAutoUpdate = false
  body.add(root)
  root.add(bench, cast, arm)
  const [lower, , neck, head, belt, upper, forearm, grip, ...inboard] = cast.children
  const belts = releaseBelts(lower, belt, bench)
  arm.add(upper, forearm, grip)
  const headJoint = hinge([neck, head], neck.position)
  const shoulder = hinge(inboard, inboard[0].position)
  const hip = hinge([lower], vec(-0.134, 0.748, 0.394))
  const alloy = new T.MeshStandardMaterial({ color: 0xb1bfc8, metalness: 0.67, roughness: 0.28 })
  const pin = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 0.084, 12), alloy)
  pin.rotation.x = Math.PI / 2
  pin.position.copy(upper.position)
  arm.add(pin)
  const socket = new T.Mesh(new T.TorusGeometry(0.03, 0.007, 6, 20), alloy)
  socket.position.copy(upper.position)
  socket.position.z += 0.038
  cast.add(socket)
  const shadows = contactShadows(root)
  const landDummy = landing(cast, shadows.cast),
    landArm = landing(arm, shadows.arm)

  const base = floorFrame(release).multiply(sectionMatrix(release, true))
  const start = base.clone().multiply(seat)
  const origin = vec(-0.216, 0.91, 0.394).applyMatrix4(start)
  const initialYaw = release.yaw || 0
  const yawAt = (age) => (side ? sideMotion(releaseTime + age, side, mph).yaw : 0)
  const yAxis = vec(0, 1, 0)
  const flat = new T.Quaternion()
    .setFromAxisAngle(yAxis, initialYaw)
    .multiply(new T.Quaternion().setFromRotationMatrix(base).invert())
  const local = origin.clone().applyAxisAngle(yAxis, -initialYaw)
  const centered = start.clone().premultiply(matrix().makeTranslation(origin.clone().negate()))
  // First pull forwards through the open B-post, then clear the sill on
  // the far side. Follow the opening only until free of the rotating shell.
  function exit(age) {
    const u = age / clearTime
    return vec(
      local.x - 1.08 * u * (1 - 0.2 * u),
      local.y,
      local.z + direction * u * (0.16 + u),
    ).applyAxisAngle(yAxis, yawAt(age))
  }
  const edge = exit(clearTime)
  function launch(t) {
    const roll = direction * (2.02 * smoothstep(t, 0.065, 0.53) - 0.56 * smoothstep(t, 0.53, 0.83))
    const yaw = yawAt(Math.min(t, clearTime)) + 0.52 * direction * smoothstep(t, 0, 0.79)
    const pitch = 0.45 * smoothstep(t, 0, 0.44) - 0.28 * smoothstep(t, 0.44, 0.87)
    const unroll = new T.Quaternion().slerp(flat, smoothstep(t, 0.1, 0.45))
    return matrix()
      .makeRotationFromEuler(new T.Euler(roll, yaw, pitch, 'YXZ'))
      .multiply(matrix().makeRotationY(-initialYaw))
      .multiply(matrix().makeRotationFromQuaternion(unroll))
      .multiply(centered)
  }
  const free = launch(clearTime)
  const elbow = forearm.position.clone().applyMatrix4(free)
  const freeArm = free.clone().premultiply(matrix().makeTranslation(elbow.clone().negate()))
  const turn = (u) =>
    new T.Quaternion().setFromEuler(new T.Euler(direction * 3.7 * u, 2.1 * u, 5.2 * u))
  // The three pins settle in one plane instead of balancing on a knuckle.
  const normal = upper.position
    .clone()
    .applyMatrix4(freeArm)
    .cross(grip.position.clone().applyMatrix4(freeArm))
    .normalize()
    .applyQuaternion(turn(1))
  const layFlat = new T.Quaternion().setFromUnitVectors(normal, vec(0, Math.sign(normal.y) || 1, 0))
  function update(test, section, age) {
    root.visible = age >= 0
    if (age < 0) return
    const frame = floorFrame(test)
    bench.matrix.copy(frame).multiply(section).multiply(seat)
    root.matrix.copy(frame).invert()
    belts.update(age)
    const dt = Math.max(0, age - clearTime)
    const freeTime = Math.min(age, clearTime)
    const progress = Math.min(1, dt / 0.94)
    const slide = progress * (2 - progress)
    const pos = exit(freeTime)
    pos.x += (side ? 1.41 : -0.58) * slide
    pos.y += 1.04 * age - 4.905 * age * age
    pos.z += (side || 1) * (side ? 2.47 : 1.18) * slide
    cast.matrix.makeTranslation(pos).multiply(launch(age))
    const swing = smoothstep(dt, 0, 0.29)
    const settle = smoothstep(dt, 0.29, 0.63)
    headJoint(-0.29 * swing + 1.25 * settle, 0.63 * swing - 0.45 * settle)
    shoulder(-1.38 * swing + 1.08 * settle, 0.48 * swing)
    hip(0, -0.43 * swing + 0.31 * settle)
    pin.visible = socket.visible = shadows.arm.visible = dt > 0
    if (!dt) arm.matrix.copy(cast.matrix)
    else {
      const spin = Math.min(1, dt / 0.85)
      const tumble = spin * (2 - spin)
      const pivot = edge.clone().add(elbow)
      pivot.x += (side ? 0.51 : 0.68) * tumble
      pivot.y += 1.04 * clearTime - 4.905 * clearTime ** 2 + 0.32 * dt - 4.905 * dt ** 2
      pivot.z += (side || 1) * (side ? 2.98 : 1.55) * tumble
      const settle = new T.Quaternion().slerp(layFlat, smoothstep(dt, 0.34, 0.8))
      arm.matrix
        .makeRotationFromQuaternion(settle.multiply(turn(tumble)))
        .setPosition(pivot)
        .multiply(freeArm)
      landArm(dt, 0.45)
    }
    landDummy(age, 0.5)
  }
  function dispose() {
    root.removeFromParent()
    belts.dispose()
    shadows.dispose()
    pin.geometry.dispose()
    socket.geometry.dispose()
    alloy.dispose()
  }
  return { update, dispose }
}

export function makeDummyRelease({ body, occupants }, test) {
  const mount = occupants.root.children[test.side > 0 ? 2 : 1]
  const { visible, matrixAutoUpdate } = mount
  const release = test.mph === 150 ? hardware(body, occupants, mount, test) : null
  mount.matrixAutoUpdate = false
  function update(test) {
    const section = sectionMatrix(test, true)
    mount.updateMatrix()
    mount.matrix.premultiply(section)
    const age = test.impactTime - releaseTime
    mount.visible = visible && (!release || age < 0)
    release?.update(test, section, age)
  }
  function dispose() {
    release?.dispose()
    mount.visible = visible
    mount.matrixAutoUpdate = matrixAutoUpdate
    mount.updateMatrix()
  }
  return { mount, update, dispose }
}
