import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeImpactCar } from './impactCar.js'

const black = 0x171f29
const slate = 0x36485d
const silver = 0xadbcc8
const white = 0xf5faff
const orange = 0xff6212
const yellow = 0xffbd16
const halfPi = Math.PI / 2

// Bake each independently moving section to a single indexed draw.
function kit() {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })
  const pieces = []
  function add(geometry, color, x, y, z) {
    const { count } = geometry.attributes.position
    const rgb = new T.Color(color)
    const colors = new T.BufferAttribute(new Float32Array(count * 3), 3)
    for (let i = 0; i < count; i++) colors.setXYZ(i, rgb.r, rgb.g, rgb.b)
    geometry.setAttribute('color', colors)
    pieces.push(geometry.translate(x, y, z))
  }
  function box(color, x, y, z, l, h, w) {
    add(new T.BoxGeometry(l, h, w), color, x, y, z)
  }
  function drum(color, y, height, top, bottom = top, depth = 1) {
    add(new T.CylinderGeometry(top, bottom, height, 20).scale(1, 1, depth), color, 0, y, 0)
  }
  function oval(color, x, y, z, a, b, c) {
    add(new T.SphereGeometry(1, 16, 12).scale(a, b, c), color, x, y, z)
  }
  function bake(parent, name, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(mergeGeometries(pieces), material)
    pieces.forEach((geometry) => geometry.dispose())
    pieces.length = 0
    mesh.position.set(x, y, z)
    mesh.name = name
    parent.add(mesh)
    return mesh
  }
  return { box, drum, oval, bake }
}

function parkingPost(target, { drum, oval, bake }) {
  drum(black, 0.034, 0.055, 0.209)
  drum(slate, 0.081, 0.042, 0.143, 0.196)
  drum(orange, 0.571, 0.94, 0.128)
  for (const y of [0.18, 0.49, 0.8]) drum(black, y, 0.116, 0.13)
  drum(white, 0.945, 0.081, 0.13)
  drum(black, 1.046, 0.032, 0.135)
  oval(slate, 0, 1.059, 0, 0.13, 0.04, 0.13)
  for (const x of [-0.12, 0.12])
    for (const z of [-0.12, 0.12]) oval(silver, x, 0.061, z, 0.015, 0.011, 0.015)
  bake(target, 'Offset parking post')
}

// A soft pedestrian target on a low-profile powered carrier. Local +Z
// points across the lane. Drive the joints by distance, including on replay.
function mannequin(target, { box, drum, oval, bake }) {
  box(black, 0, 0.057, 0, 0.49, 0.068, 1.13)
  box(slate, 0, 0.094, 0, 0.44, 0.013, 1.07)
  for (const s of [-1, 1]) {
    box(yellow, 0.246 * s, 0.065, 0, 0.005, 0.028, 1.02)
    box(silver, 0, 0.056, 0.567 * s, 0.456, 0.027, 0.006)
  }
  bake(target, 'Pedestrian carrier')

  oval(black, 0, 0.045, 0, 0.163, 0.12, 0.105)
  drum(orange, 0.288, 0.438, 0.194, 0.143, 0.72)
  drum(white, 0.16, 0.047, 0.163, 0.157, 0.72)
  drum(white, 0.25, 0.041, 0.174, 0.169, 0.72)
  oval(orange, 0, 0.49, 0, 0.201, 0.076, 0.138)
  drum(black, 0.578, 0.09, 0.059)
  oval(silver, 0, 0.704, 0.015, 0.092, 0.124, 0.106)
  oval(silver, 0, 0.651, 0.064, 0.073, 0.071, 0.055)
  for (const s of [-1, 1]) {
    box(white, 0.103 * s, 0.379, 0, 0.037, 0.248, 0.236)
    // Black and yellow fiducials on the temples.
    oval(black, s * 0.089, 0.717, 0.012, 0.009, 0.033, 0.033)
    oval(yellow, s * 0.096, 0.717, 0.012, 0.006, 0.019, 0.019)
  }
  const torso = bake(target, 'Pedestrian surrogate')
  const joints = [-1, 1].map((side) => {
    oval(slate, 0, 0, 0, 0.061, 0.069, 0.064)
    drum(slate, -0.145, 0.249, 0.061, 0.044)
    oval(black, 0, -0.274, 0, 0.045, 0.05, 0.045)
    const arm = bake(torso, 'Shoulder', side * 0.209, 0.465, 0)
    drum(slate, -0.14, 0.244, 0.044, 0.031)
    drum(white, -0.223, 0.034, 0.038)
    oval(silver, 0, -0.308, 0, 0.036, 0.081, 0.051)
    const elbow = bake(arm, 'Elbow', 0, -0.274, 0)
    drum(slate, -0.203, 0.384, 0.083, 0.058)
    oval(black, 0, -0.418, 0, 0.059, 0.058, 0.057)
    const leg = bake(torso, 'Hip', side * 0.091, 0, 0)
    drum(slate, -0.214, 0.371, 0.061, 0.042)
    drum(white, -0.31, 0.031, 0.051)
    const knee = bake(leg, 'Knee', 0, -0.418, 0)
    oval(black, 0, -0.016, 0.055, 0.061, 0.058, 0.133)
    oval(silver, 0, -0.055, 0.057, 0.062, 0.022, 0.135)
    const shoe = bake(knee, 'Foot', 0, -0.417, 0)
    return { side, arm, elbow, leg, knee, shoe }
  })

  return (travel) => {
    const stride = (2 * Math.PI * travel) / 1.45
    const weight = T.MathUtils.smoothstep(Math.min(travel, 9.2 - travel), 0, 0.55)
    let reach = 0
    for (const { side, arm, elbow, leg, knee, shoe } of joints) {
      const swing = weight * side * Math.sin(stride)
      const bend = weight * Math.max(0, side * Math.cos(stride))
      arm.rotation.x = 0.33 * swing
      elbow.rotation.x = -0.19 - 0.23 * bend
      leg.rotation.x = -0.34 * swing - 0.27 * bend
      knee.rotation.x = 0.08 + 0.69 * bend
      shoe.rotation.x = -leg.rotation.x - knee.rotation.x
      reach = Math.max(reach, 0.418 * Math.cos(leg.rotation.x) + 0.417 * Math.cos(shoe.rotation.x))
    }
    torso.position.y = 0.178 + reach
  }
}

function markings(root, variant, { box, bake }) {
  if (variant === 'pedestrian') {
    for (let i = -7; i <= 7; i++) box(white, 0, 0.008, i * 0.65, 1.79, 0.003, 0.32)
    for (const s of [-1, 1]) box(slate, s * 0.157, 0.014, 0, 0.063, 0.012, 10.46)
  } else if (variant === 'crossing') {
    for (const s of [-1, 1])
      for (let i = -6; i <= 6; i++) box(white, s * 1.42, 0.008, i, 0.082, 0.003, 0.58)
  } else {
    const post = variant === 'obstacle'
    for (const i of [-1, 1]) {
      for (const j of [-1, 1]) {
        const x = i * (post ? 0.45 : 2.54)
        const z = j * (post ? 0.45 : 1.13)
        box(yellow, x, 0.008, z - 0.18 * j, 0.07, 0.003, 0.43)
        box(yellow, x - 0.21 * i, 0.008, z, 0.35, 0.003, 0.07)
      }
    }
  }
  return bake(root, 'Target lane')
}

// The projected sensor fan tracks the nearest part of the passing target.
// Keep the waves tied to the physical clock so paused frames stay still.
function radar(root, reverse, crossing) {
  const fan = new T.Group()
  fan.name = 'Detection field'
  fan.position.set(reverse ? 2.28 : -2.28, 0.03, 0)
  root.add(fan)
  const angle = reverse ? 0.86 : 0.36
  function sector(inner, opacity) {
    const geometry = new T.RingGeometry(inner, 1, 48, 1, -angle, angle * 2)
    const material = new T.MeshBasicMaterial({
      transparent: true,
      opacity,
      depthWrite: false,
      toneMapped: false,
    })
    const mesh = new T.Mesh(geometry.rotateX(-halfPi), material)
    fan.add(mesh)
    return mesh
  }
  const field = sector(0.035, 0.15)
  const bands = [sector(0.952, 0.72), sector(0.963, 0.6), sector(0.974, 0.48)]
  return (motion, reduced) => {
    const { hit, braking, speed, warning, targetZ, gap, time } = motion
    const stopped = braking && speed === 0
    const color = hit
      ? 0xff402a
      : stopped
        ? 0x1afaba
        : braking
          ? 0xff402a
          : warning
            ? 0xffb616
            : 0x08c6ff
    const dz = crossing ? targetZ - T.MathUtils.clamp(targetZ, -2.32, 2.32) : targetZ
    const length = Math.min(reverse ? 3.55 : 7.4, Math.hypot(gap, dz))
    fan.rotation.y = Math.atan2(-dz, reverse ? gap : -gap)
    fan.visible = !hit && length > 0.07 && !(stopped && Math.abs(targetZ) > 2.9)
    field.material.color.setHex(color)
    field.scale.setScalar(length)
    const phase = reduced || stopped ? 0.65 : (time * 1.3) % 1
    bands.forEach((band, i) => {
      band.material.color.setHex(color)
      band.scale.setScalar(length * ((i + phase) / 3))
    })
  }
}

export function makePreventionRig(ctx, test) {
  const root = new T.Group()
  root.name = 'Crash prevention'
  const reverse = test.program === 'rear'
  const crossing = test.variant === 'crossing'
  const car = crossing || test.variant === 'vehicle' ? makeImpactCar() : null
  const target = car?.root ?? new T.Group()
  target.name = 'AEB target'
  target.rotation.y = crossing ? halfPi : 0
  root.add(target)
  const parts = kit()
  const walk = test.variant === 'pedestrian' ? mannequin(target, parts) : null
  if (test.variant === 'obstacle') parkingPost(target, parts)
  const lane = markings(root, test.variant, parts)
  const scan = radar(root, reverse, crossing)
  // The dummy model pivots each head at its neck coupling. Read neutral
  // angles on the first seated frame, after the previous test is cleared.
  const heads = []
  for (const occupant of [ctx.dummy, ctx.occupants]) {
    occupant?.root.traverse((mesh) => {
      if (mesh.name === 'ATD head') heads.push({ mesh })
    })
  }
  root.traverse((part) => part.layers.set(1))

  function update({ motion }, reduced) {
    const { targetX, targetZ, targetTravel } = motion
    target.position.set(targetX, 0, targetZ)
    lane.position.set(
      targetX + (car && !crossing ? targetTravel : 0),
      0,
      test.variant === 'obstacle' ? targetZ : 0,
    )
    car?.update({ travel: targetTravel, side: 1 })
    walk?.(targetTravel)
    scan(motion, reduced)
    for (const head of heads) {
      head.home ??= head.mesh.rotation.z
      head.mesh.rotation.z = head.home + motion.nod
    }
  }

  function dispose() {
    for (const { mesh, home } of heads) if (home != null) mesh.rotation.z = home
    car?.dispose()
    root.removeFromParent()
    const materials = new Set()
    root.traverse((part) => {
      part.geometry?.dispose()
      if (part.material) materials.add(part.material)
    })
    for (const material of materials) material.dispose()
  }
  return { root, update, dispose }
}
