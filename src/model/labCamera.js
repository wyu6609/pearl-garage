import { Vector3, Euler } from 'three'
import { contactTime, finish as defaultFinish, frontalBody, severeImpact } from '../crashTest.js'
import { impactMph } from '../sideMotion.js'
import { dummyReleaseTime } from '../rupture.js'
import { sectionMatrix, separation } from './shellFailure.js'
import { frontalOffsets } from './crushPanels.js'

// Allow for a camera behind either end of the extended 236 m hall.
const hallFar = 260

const clamp = (v, low, high) => Math.max(low, Math.min(high, v))
function smooth(time, start, duration) {
  const u = clamp((time - start) / duration, 0, 1)
  return u * u * (3 - 2 * u)
}

function pose(x, y, z, tx, ty, tz, span) {
  return { x, y, z, tx, ty, tz, span }
}

function blend(a, b, amount) {
  if (!amount) return a
  if (amount === 1) return b
  const mix = (u, v) => u + (v - u) * amount
  return pose(
    mix(a.x, b.x),
    mix(a.y, b.y),
    mix(a.z, b.z),
    mix(a.tx, b.tx),
    mix(a.ty, b.ty),
    mix(a.tz, b.tz),
    mix(a.span, b.span),
  )
}

// The rig moves around the car. Frame the event in car-relative metres so
// manual inspection, slow playback and seeking all start from the same pose.
function programView(test, aspect, auto) {
  const m = test.motion
  const t = test.impactTime
  const fit = (height, width) => Math.max(height, width / aspect)
  switch (test.program) {
    case 'rollover': {
      // Sweep around the nose to the unloaded wheels before the peak.
      const u = auto ? smooth(t, -3.4, 2.6) : 1
      return pose(
        -4.7 - 1.8 * Math.sin(Math.PI * u),
        1.45 - 0.59 * u,
        4 - 8 * u,
        0,
        0.78,
        0,
        fit(3.45, 6.46),
      )
    }
    case 'roof':
      return blend(
        pose(-3.65, 2.56, 5.78, 0, 1.53, 0, fit(5.1, 6.64)),
        pose(-1.7, 1.98, 3, -0.22, 1.54, 0.54, fit(1.64, 2.75)),
        auto ? smooth(t, -1.4, 2.2) * (1 - smooth(t, 4.9, 1.6)) : 0,
      )
    case 'restraint':
      return blend(
        pose(-3.2, 2.2, 3.4, 0.05, 0.86, 0, fit(3.12, 4.63)),
        pose(-0.045, 1.35, 1.35, -0.06, 1.23, 0.385, fit(0.78, 0.77)),
        auto ? smooth(m.time, -0.14, 0.13) * (1 - smooth(m.time, 0.26, 0.34)) : 0,
      )
    case 'night': {
      const elapsed = test.elapsed - 3
      const high = auto ? smooth(elapsed, 7.2, 1.2) * (1 - smooth(elapsed, 14, 1.3)) : 0
      return pose(
        8.6,
        4.6 + 2.9 * high,
        -0.9,
        -3 + 2.2 * high,
        0.5 - 0.5 * high,
        0.6 * high,
        fit(9.26, 8.52),
      )
    }
    case 'rear': {
      const wide = test.variant === 'crossing'
      return pose(-1.2, 5.6, 7.3, 2.1, 0.5, 0, fit(wide ? 8.75 : 6.6, wide ? 11.6 : 9.5))
    }
    case 'front': {
      const car = test.variant === 'vehicle'
      const chase = pose(7, 4.2, 2.6, -3.6, 0.55, 0, fit(8.76, 7.5))
      const detail = pose(
        0,
        3.68,
        8.62,
        car ? -2.47 : -1.52,
        0.74,
        0,
        car ? fit(6.78, 13.4) : fit(4.74, 9.35),
      )
      return blend(chase, detail, auto ? 1 - smooth(m.gap, 0.8, car ? 10 : 6) : 0)
    }
  }
}

function frontal(test, aspect, auto) {
  if (test.phase === 'ready') {
    // Bake arrival into the pose so grabbing the camera during the
    // transition starts from exactly the view already on screen.
    const entry = auto ? 1 - smooth(test.arrival ?? 1, 0, 1) : 0
    return pose(
      -5.42 + entry * 0.45,
      2.96 + entry * 0.78,
      5.53,
      -0.14,
      0.8,
      0,
      Math.max(3.8, 6.34 / aspect) * (1 + 0.085 * entry),
    )
  }
  // Hold the driver through the side window, then move out to the rail
  // and briefly follow the released trim through the first impact.
  const t = test.impactTime
  const wide = auto ? smooth(test.elapsed, 1.42, 1.55) : 1
  const approach = auto ? 1 - smooth(t, -3.2, 3) : 0
  const follow = smooth(frontalOffsets(test.crush).buckle, 0, 0.65)
  // On a deep hit the cowl reaches the wall before the rear tires land.
  // Leave both the contact patch and the lifting axle in the frame.
  const detail = auto ? smooth(t, 0.032, 0.083) * (1 - smooth(t, 0.25, 0.55)) : 0
  return blend(
    pose(0.06, 1.35, 2.46, -0.24, 1.27, 0.43, Math.max(0.8, 1.08 / aspect)),
    pose(
      -0.63 - 4.54 * approach,
      1.33 + 0.53 * approach + 0.68 * detail,
      8 - 1.55 * approach,
      -0.54 - 0.73 * detail + follow * (0.53 + 0.73 * detail),
      0.87 + 0.17 * follow,
      0,
      Math.max(3.55, 7.15 / aspect) * (1 - (0.42 - 0.33 * follow) * detail),
    ),
    wide,
  )
}

function crossing(test, aspect, auto) {
  const side = test.side
  // Leave room for the observation deck behind the passenger-side lens.
  const reach = side < 0 ? 7.91 : 8.27
  if (test.phase !== 'ready' && !auto)
    return pose(-reach, 3.62, 2.45 * side, 0, 0.89, 1.85 * side, Math.max(5.44, 9.08 / aspect))

  // View the launch along the rail. Swing across it as the gap closes.
  // Bisect the bearings to the two outer corners so the distant striker
  // never slides out of the frame as it draws alongside Pearl.
  const range = Math.max(3.24, Math.abs(test.strikerZ ?? 35))
  // A longer approach at high speed avoids a whip-pan at the last moment.
  const swing = 24.76 + 21 * smooth(test.mph ?? impactMph, impactMph, 100)
  const turn = smooth(swing + 3.24 - range, 0, swing)
  const distance = 4.86 + (reach - 4.86) * turn
  const z = -6.45 + 8.9 * turn
  const left = Math.atan2(-1 - z, distance + (z < -1 ? 2.32 : -2.32))
  const right = Math.atan2(range + 2.32 - z, distance - 1.22)
  const aim = (left + right) * 0.5
  const width = (2.32 * distance * Math.tan((right - left) / 2)) / Math.cos(aim)
  const height = 2.86 + 0.76 * turn
  const target = 0.6 + 0.3 * turn ** 3
  // Leave vertical clearance under the nearest tire on short screens.
  const rangeToAim = distance / Math.cos(aim)
  const near = (distance - 2.32) * Math.cos(aim) - (1 + z) * Math.sin(aim)
  const pitch = Math.atan2(height - target, rangeToAim)
  const bottom = Math.tan(Math.atan2(height, near) - pitch)
  const clearance = (2 * rangeToAim * bottom) / (0.8 * Math.cos(pitch))
  const track = pose(
    -distance,
    height,
    z * side,
    0,
    target,
    (z + distance * Math.tan(aim)) * side,
    Math.max(5.9 - 0.52 * turn, width / aspect, clearance),
  )
  // After a fast impact the cars can slide tens of metres apart. Follow
  // Pearl once clear, leaving room for its full diagonal as it spins.
  const slide = smooth(test.mph ?? impactMph, impactMph, 20) * smooth(test.impactTime, 0.1, 0.4)
  return blend(
    track,
    pose(-7.65, 4.12, side * 1.6, 0, 0.78, 0.44 * side, Math.max(5.6, 7.84 / aspect)),
    slide,
  )
}

// Keep the orbit inside the hall. Raising the view exposes more of the
// vehicle's length, so allow extra headroom for an overhead inspection.
function orbit(aspect, yaw, pitch, zoom, test) {
  const side = test.side || 0
  const carYaw = test.yaw ?? 0
  const { buckle } = frontalOffsets(test.crush)
  const focus = smooth(zoom, 1, 1.3)
  const dx = Math.cos(pitch) * Math.sin(yaw)
  const dz = Math.cos(pitch) * Math.cos(yaw)
  // The damaged door can face the opposite direction after a spin.
  const offset = side ? -0.18 : -0.96
  const c = Math.cos(carYaw)
  const s = Math.sin(carYaw)
  const x = 0.6 * dx + (offset * c + 0.45 * side * s) * focus + 0.51 * buckle
  const y = 0.61 + 0.18 * focus
  const z = 0.6 * dz + (0.45 * side * c - offset * s) * focus
  const overhead = smooth(pitch, 0.26, 0.95)
  const required = Math.max(3.48 + 2.54 * overhead, (5.5 + 0.22 * overhead) / aspect)
  return pose(x + 7.3 * dx, y + 7.3 * Math.sin(pitch), z + 7.3 * dz, x, y, z, required / zoom)
}

// A straight dolly to the struck side after a large rotation can pass
// through the wreck. Move on the shortest horizontal arc around it.
function sideFinish(track, end, amount) {
  if (amount === 1) return end
  const start = Math.atan2(track.x, track.z)
  const angle = Math.atan2(end.x, end.z) - start
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle))
  const view = blend(track, end, amount)
  if (Math.abs(turn) < 1) return view
  const radius = Math.hypot(track.x, track.z) * (1 - amount) + Math.hypot(end.x, end.z) * amount
  view.x = radius * Math.sin(start + turn * amount)
  view.z = radius * Math.cos(start + turn * amount)
  return view
}

function inspectPose(test, aspect, base, endYaw, settled) {
  const input = test.inspect
  const yaw = input.yaw ?? 0
  const pitch = clamp(input.pitch ?? 0, -0.26, 0.95)
  const zoom = clamp(input.zoom ?? 1, 0.72, 2.6)
  // Pure zoom changes the field of view of the current camera. A zoom
  // gesture alone must never pull the player out of the dummy camera.
  if (!input.anchor && !yaw && !pitch && !settled) return { ...base, span: base.span / zoom }
  // Start exactly at the live shot. Once the player takes control, hold
  // their angle relative to Pearl instead of fighting the auto dolly.
  if (!input.anchor) {
    const dx = base.x - base.tx
    const dz = base.z - base.tz
    const elevation = Math.atan2(base.y - base.ty, Math.hypot(dx, dz))
    input.anchor = {
      base,
      time: test.elapsed,
      amount: settled ? 1 : 0,
      yaw: settled ? endYaw : Math.atan2(dx, dz),
      pitch: settled ? 0.3 : clamp(elevation, 0.2, 0.48),
    }
  }
  const a = input.anchor
  const movement = Math.max(Math.abs(yaw), Math.abs(pitch) * 1.8, Math.abs(Math.log(zoom)))
  a.amount = Math.max(a.amount, smooth(movement, 0, 0.45), smooth(test.elapsed - a.time, 0, 0.65))
  const target = orbit(aspect, a.yaw + yaw, clamp(a.pitch + pitch, 0.04, 1.25), zoom, test)
  return blend({ ...a.base, span: a.base.span / zoom }, target, a.amount)
}

// Cabin-mounted lens just below the rear-view mirror. Follow the sprung
// body through pitch, roll and yaw. Looking around rotates in place.
export function inside(camera, test, rear = false) {
  const motion = test.motion
    ? { y: test.motion.heave ?? 0, pitch: test.motion.pitch }
    : test.side
      ? null
      : frontalBody(test)
  const pitch = motion?.pitch ?? 0
  const roll = test.roll ?? 0,
    yaw = test.yaw ?? 0
  // The seats travel with their own sections of the deformed floor.
  // Keep each virtual lens tied to the row it records.
  const seats = frontalOffsets(test.side ? 0 : test.crush)
  const offset = rear ? seats.rearSeatX : seats.seatX
  const eye = rear ? new Vector3(0.162 + offset, 1.355, 0) : new Vector3(-0.71 + offset, 1.397, 0)
  const focus = new Vector3((rear ? 0.843 : -0.115) + offset, 1.2, 0)
  const look = rear ? test.rearLook : test.inspect
  const dir = focus.sub(eye)
  const depth = dir.length()
  // The heads drop toward the dashboard on rebound. Ease back and lower
  // the sightline as they settle, including the delayed rear row motion.
  const collapse = severeImpact(test.mph) * smooth(test.impactTime, rear ? 0.21 : 0.16, 0.32)
  // Keep the front lens close to the displaced mirror as the cowl folds.
  const cowl = rear ? 0 : seats.buckle
  eye.x += 0.028 * cowl - 0.1 * collapse * (1 - cowl)
  eye.y += 0.128 * collapse * (1 - cowl)
  eye.z -= ((test.side || 0) * (rear ? 0.076 : 0.155) + 0.083 * cowl) * collapse
  const bearing = Math.atan2(dir.z, dir.x) - (look?.yaw ?? 0)
  const tilt = clamp(
    Math.asin(dir.y / depth) +
      cowl * (0.085 + 0.15 * collapse) -
      (rear ? 0.36 : 0.48) * collapse -
      (look?.pitch ?? 0),
    -1.25,
    0.85,
  )
  dir.set(Math.cos(bearing) * Math.cos(tilt), Math.sin(tilt), Math.sin(bearing) * Math.cos(tilt))
  const chassis = new Euler(roll, yaw, pitch, 'YXZ')
  // Keep each feed bolted to its own section when the center joint opens.
  const section = sectionMatrix(test, rear)
  eye.applyMatrix4(section)
  dir.transformDirection(section)
  const translation = new Vector3(
    motion?.x ?? 0,
    motion?.y ?? -0.025 * Math.abs(roll),
    -0.46 * Math.sin(roll),
  )
  camera.position
    .copy(eye)
    .applyEuler(chassis)
    .add(translation.applyAxisAngle(new Vector3(0, 1, 0), yaw))
  camera.up.set(0, 1, 0).transformDirection(section).applyEuler(chassis)
  camera.lookAt(dir.applyEuler(chassis).add(camera.position))
  // Greater belt excursion brings the front dummies closer to the lens.
  // Hold that framing through contact, then make room for both heads.
  const extra = rear || test.side ? 0 : 0.13 * smooth(test.mph ?? impactMph, impactMph, 80)
  const span =
    Math.max(1.05, 1.8 / camera.aspect) *
    (1 + extra * (1 - collapse) + 0.21 * collapse + 0.198 * cowl)
  camera.fov = (Math.atan(span / (2 * depth)) * 360) / Math.PI
  camera.zoom = clamp(look?.zoom ?? 1, 0.72, 2.6)
  // Clear the displaced front headrests in the rear feed.
  camera.near = rear ? 0.055 + 0.32 * collapse : 0.267 - 0.082 * cowl
  camera.far = hallFar
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}

export function frameCrashCamera(camera, test, reduced) {
  const { aspect } = camera
  const side = test.side || 0
  if (test.shot === 'dummy') {
    inside(camera, test)
    return side ? 0 : 1
  }
  const auto = !reduced && test.shot === 'auto'
  const track = test.program
    ? programView(test, aspect, auto)
    : side
      ? crossing(test, aspect, auto)
      : frontal(test, aspect, auto)
  const endYaw = side
    ? (side > 0 ? -0.21 : Math.PI + 0.21) + (test.yaw ?? 0)
    : -0.94 + 0.53 * separation(test)
  // Use playback time for the last move, independent of slow motion.
  const time = test.elapsed - contactTime
  const remaining = (test.finish ?? defaultFinish) - test.elapsed
  const finish =
    auto && !test.program
      ? side
        ? smooth(1.46 - remaining, 0, 1.42)
        : smooth(time, 4.82, 1.84)
      : 0
  let view = track
  if (finish) {
    const end = orbit(aspect, endYaw, 0.3, 1, test)
    view = side ? sideFinish(track, end, finish) : blend(track, end, finish)
  }
  const opening = separation(test)
  if (opening) {
    // Ease the lens back as the two sections slide clear of one another.
    const dx = side ? 0.12 : 0.92,
      dz = side ? 0 : 0.33
    const release = test.mph === 150 ? smooth(test.impactTime, dummyReleaseTime, 0.8) : 0
    view = {
      ...view,
      span: view.span * (1 + opening * (side ? 0.5 : 0.38) + 0.23 * release),
      tx: view.tx + dx * opening,
      ty: view.ty - 0.18 * release,
      tz: view.tz + dz * opening,
    }
  }
  if (test.inspect) view = inspectPose(test, aspect, view, endYaw, finish === 1)
  const { x, y, z, tx, ty, tz, span } = view
  const distance = Math.hypot(x - tx, y - ty, z - tz)
  camera.position.set(x, y, z)
  camera.fov = (Math.atan(span / (2 * distance)) * 360) / Math.PI
  camera.zoom = 1
  camera.near = 0.024
  camera.far = hallFar
  camera.up.set(0, 1, 0)
  camera.lookAt(tx, ty, tz)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()

  if (side) return 0
  const barrier = auto || test.inspect ? 1 - smooth(time, 4.5, 1.02) : 1
  return test.inspect ? barrier * smooth(x + test.x, -0.2, 1.5) : barrier
}

// Cut away the folded sheet metal only during the cabin pass. The
// exterior replay retains the original panels and all loose components.
const cutaways = new WeakMap()
function cabinCutaway(scene, test) {
  if (!scene || test.side || frontalOffsets(test.crush).buckle <= 0.35) return []
  // Separated mesh batches are created on first rupture, sometimes while
  // the live interior feed is open. Rebuild its mask across that boundary.
  const torn = separation(test) > 0
  if (cutaways.get(test)?.torn !== torn) {
    const objects = []
    scene.traverse((part) => {
      if (
        part.userData.panel === 'hood' ||
        part.userData.hideInCrushedCabin ||
        part.material?.name === 'windshield' ||
        [
          'Impact debris',
          'Front structure',
          'engine-bay',
          'Windshield wipers',
          'Windscreen fractures',
          'Impact barrier',
        ].includes(part.name)
      )
        objects.push(part)
    })
    cutaways.set(test, { torn, objects })
  }
  return cutaways.get(test).objects.filter((part) => part.visible)
}

// Both feeds use the same frozen or running simulation pose. Render straight
// to two disjoint scissor rectangles and always restore the full drawing area.
export function splitCabin(renderer, scene, camera, test, width, height) {
  const horizontal = width >= 1.38 * height
  const w = horizontal ? Math.floor(width / 2) : width
  const h = horizontal ? height : Math.floor(height / 2)
  const aspect = camera.aspect
  const zoom = camera.zoom
  const layers = camera.layers.mask
  const masked = cabinCutaway(scene, test)
  renderer.setScissorTest(true)
  function render(rear, x, y, wide, high) {
    renderer.setScissor(x, y, wide, high)
    renderer.setViewport(x, y, wide, high)
    camera.aspect = wide / high
    camera.layers.mask = layers
    camera.layers.disable(rear ? 3 : 2)
    inside(camera, test, rear)
    renderer.render(scene, camera)
  }
  try {
    for (const part of masked) part.visible = false
    render(false, 0, height - h, w, h)
    if (horizontal) render(true, w, 0, width - w, h)
    else render(true, 0, 0, w, height - h)
  } finally {
    camera.layers.mask = layers
    for (const part of masked) part.visible = true
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, width, height)
    renderer.setScissor(0, 0, width, height)
    camera.aspect = aspect
    camera.zoom = zoom
    camera.up.set(0, 1, 0)
    camera.updateProjectionMatrix()
  }
}
