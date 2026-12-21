import * as T from 'three'
import { cabinCamera, cabinAngles, frameParkingShift } from './driverCamera.js'
import { tabletFocus } from './sightlines.js'

// Drive and Free Drive share a seated camera. Gear changes only switch the
// display feed. Zoom in if the user explicitly taps the physical screen.
export function freeCockpit(camera, car, dt) {
  camera.near = 0.024
  camera.far = 600
  const { lerp, smoothstep } = T.MathUtils
  let a = car.look?.azimuth ?? cabinAngles[0]
  let e = car.look?.elevation ?? cabinAngles[1]
  let zoom = car.zoom ?? 1
  const focus = Number(!!car.monitor && (car.reverse || !!car.navigation))
  car.focus = lerp(car.focus ?? focus, focus, car.reduced ? 1 : 1 - Math.exp(-dt * 9))
  if (Math.abs(car.focus - focus) < 0.00001) car.focus = focus
  if (car.focus) {
    const display = tabletFocus(camera.aspect)
    a = lerp(a, display.azimuth, car.focus)
    e = lerp(e, display.elevation, car.focus)
    zoom = lerp(zoom, display.zoom, car.focus)
  }
  cabinCamera(camera, a, e, zoom, true)
  if (car.parking) {
    const { elapsed, duration } = car.parking
    frameParkingShift(camera, smoothstep(elapsed, 0, T.MathUtils.clamp(duration, 0.38, 2.4)))
  }
}

// Keep the orbit independent of steering. Hold a deliberate glance until
// the player lets go and moves off, then return by the shorter arc.
function chaseOrbit(car, dt, portrait) {
  const { clamp, smoothstep } = T.MathUtils
  const { look, yaw } = car
  const speed = Math.abs(car.speed)
  if (look && !car.reduced) {
    if (car.looking) look.idle = 0
    else if (speed > 0.8 && (look.azimuth || look.elevation)) {
      // Ease in and out after a brief hold. Use the ratio of successive
      // samples of (1 + t) exp(-t) so a slow frame never jumps ahead.
      const start = (look.idle ?? 0) - 0.42
      look.idle = (look.idle ?? 0) + dt
      const t = Math.max(0, start) * 6.4
      const next = Math.max(0, start + dt) * 6.4
      const decay = next > 18 ? 0 : ((1 + next) / (1 + t)) * Math.exp(t - next)
      look.azimuth *= decay
      look.elevation *= decay
    }
  }

  // Dampen changes relative to the vehicle heading. A small look into the
  // bend keeps the upcoming lane visible when the rear axle starts turning.
  const pace = car.reduced ? 0 : smoothstep(speed, 1, 17)
  // Only at the starting line, include the test bay on narrow screens.
  const starting = car.gear === 'P' && !car.parking && !car.distance && !speed && !car.x && !car.z
  const preview = starting ? Math.sqrt(portrait) * 0.27 : 0
  if (!car.follow || car.follow.look !== look) {
    car.follow = { look, yaw, lead: preview, pace }
  }
  const follow = car.follow
  const turn = yaw - follow.yaw
  follow.yaw = yaw
  const steer = clamp((car.yawRate ?? 0) * 0.45, -0.31, 0.31) * smoothstep(car.speed, 1, 6)
  follow.pace += (pace - follow.pace) * (1 - Math.exp(-dt * 3.4))
  const tracking = 1 - Math.exp(-dt * 7)
  follow.lead += (preview + steer - follow.lead) * tracking
  // Integral of a constant turn over this frame, including heading wraps.
  if (dt > 0) follow.lead -= (Math.atan2(Math.sin(turn), Math.cos(turn)) * tracking) / (7 * dt)
  if (car.reduced) {
    follow.lead = 0
    follow.pace = 0
  }
  car.chase = yaw + follow.lead
  return follow
}

// Aim above the vehicle for a clear view of the next stretch of road.
// Keep the wheels above the speedometer and widen the orbit for a side view.
export function followPearl(camera, car, bikes, roof, dt, trailer = false) {
  const { smoothstep, clamp, degToRad } = T.MathUtils
  const portrait = 1 - smoothstep(camera.aspect, 0.42, 1.24)
  const { pace, lead } = chaseOrbit(car, dt, portrait)
  const pan = car.look?.azimuth ?? 0
  const tilt = car.look?.elevation ?? 0
  // Close in from the player's current chase angle as the car settles
  // at the lab threshold. Stay behind the car and below the lintel.
  const arrival =
    car.parking?.lab && !car.reduced
      ? smoothstep(car.parking.elapsed, 0, car.parking.duration + car.parking.hold)
      : 0
  const angle = car.chase + pan - 0.115 * arrival
  const pixels = camera.userData.viewportHeight ?? 800
  const short = 1 - smoothstep(pixels, 550, 740)
  const h = Math.max(
    0.08,
    0.39 + 0.118 * portrait - 0.023 * pace - 0.038 * short + tilt - 0.158 * arrival,
  )
  // Reserve the turn angle so steering alone cannot pump the zoom on phones.
  const side = Math.max(0.26, Math.abs(Math.sin(lead + pan)))
  // Centre the tow combination near the hitch. Allow the trailer corners
  // to swing through a turn without chasing the articulation with the lens.
  const halfLength = trailer ? 4.5 : 2.32 + 0.4 * bikes
  const aim = trailer ? 2 : 0.26 + 0.43 * bikes
  const x = aim * Math.cos(car.yaw)
  const z = -aim * Math.sin(car.yaw)
  const y = 0.65 + 0.1 * roof
  const span = trailer
    ? Math.max(10.2 + 0.64 * pace + 3.4 * smoothstep(h, 0.49, 1.06), 10.8 / camera.aspect)
    : Math.max(
        8.4 + 0.64 * pace + 0.94 * bikes + 0.25 * roof,
        (4.37 + 0.5 * bikes + (2.27 + 0.51 * bikes) * side) / camera.aspect,
      )
  camera.fov = 40 + 20 * portrait
  camera.zoom = 1
  camera.near = 0.045
  camera.far = 160
  const halfFov = Math.tan(degToRad(camera.fov / 2))
  const zoom = clamp(car.zoom ?? 1, 0.64, 2.05)
  const normal = span / (2 * halfFov)
  const radius = Math.max(trailer ? 6 : 4.2, normal * ((1 - arrival) / zoom + 0.71 * arrival))
  const distance = radius * Math.cos(h)
  const height = radius * Math.sin(h)
  camera.position.set(x + distance * Math.cos(angle), y + height, z - distance * Math.sin(angle))
  camera.lookAt(x, y, z)
  const hud = pixels <= 480 ? 65 : 120
  const bottom = clamp(1 - hud / pixels, 0.73, 0.865)
  const rear = Math.atan2(height + y - (trailer ? 0 : 0.18), distance - halfLength) - h
  const offset = (0.31 + pace * 0.04) * (1 - smoothstep(Math.abs(pan) + Math.abs(tilt), 0, 1.25))
  const clearance = Math.atan((2 * bottom - 1) * halfFov) - rear
  camera.rotateX((1 - 0.78 * arrival) * Math.min(Math.atan(offset * halfFov), clearance))
  camera.updateProjectionMatrix()
}

// Two soft tracks fade behind the rear tires. Store a bounded ribbon in
// metres, independent of frame rate, and clear it on a reset or a shift.
export function makeTracks() {
  const capacity = 240
  const positions = new T.BufferAttribute(new Float32Array(capacity * 6 * 3), 3)
  const colors = new T.BufferAttribute(new Float32Array(capacity * 6 * 4), 4)
  const triangles = []
  for (let i = 0; i < capacity - 1; i++)
    for (const k of [0, 1, 3, 4]) {
      const a = 6 * i + k
      triangles.push(a, a + 1, a + 6, a + 1, a + 7, a + 6)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', positions)
  g.setAttribute('color', colors)
  g.setIndex(triangles)
  const mesh = new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      side: T.DoubleSide,
    }),
  )
  mesh.name = 'Tire tracks'
  mesh.frustumCulled = false
  mesh.layers.set(1)
  mesh.renderOrder = -0.5
  const samples = []
  let previous, reverse
  function update(car) {
    if (previous !== car || reverse !== car?.reverse) samples.length = 0
    previous = car
    reverse = car?.reverse
    if (!car) {
      mesh.visible = false
      return
    }
    const { x, z, yaw, elapsed, distance } = car
    const last = samples.at(-1)
    if (!last || Math.abs(last.distance - distance) > 0.17) {
      samples.push({
        x,
        z,
        sin: Math.sin(yaw),
        cos: Math.cos(yaw),
        elapsed,
        distance,
        slip: car.slip ?? 0,
      })
    }
    while (samples.length > capacity || (samples.length && elapsed - samples[0].elapsed > 5.5))
      samples.shift()
    mesh.visible = samples.length > 1
    if (!mesh.visible) return
    let n = 0
    for (const p of samples) {
      const alpha =
        (0.1 + 0.64 * p.slip) *
        (1 - T.MathUtils.smoothstep(elapsed - p.elapsed, 1, 5.5)) *
        (1 - T.MathUtils.smoothstep(Math.abs(p.distance - distance), 15, 35))
      for (const center of [-0.805, 0.805])
        for (const edge of [-0.127, 0, 0.127]) {
          const lateral = center + edge
          positions.setXYZ(
            n,
            p.x - x + 1.345 * p.cos + lateral * p.sin,
            0.001,
            p.z - z - 1.345 * p.sin + lateral * p.cos,
          )
          colors.setXYZW(n++, 0.045, 0.06, 0.08, edge === 0 ? alpha : 0)
        }
    }
    g.setDrawRange(0, (samples.length - 1) * 24)
    positions.needsUpdate = colors.needsUpdate = true
  }
  return { mesh, update }
}
