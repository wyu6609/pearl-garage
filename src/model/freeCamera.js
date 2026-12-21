import * as T from 'three'
import { cabinCamera, cabinAngles, frameParkingShift, pedalCamera } from './driverCamera.js'
import { tabletFocus } from './sightlines.js'

// Drive and Free Drive share a seated camera. Gear changes only switch the
// display feed. Zoom in if the user explicitly taps the physical screen.
export function freeCockpit(camera, car, pedalAngles, dt) {
  camera.near = 0.024
  camera.far = 600
  if (car.preset === 'pedals') {
    const { azimuth, elevation } = car.look ?? {}
    pedalCamera(camera, azimuth ?? pedalAngles[0], elevation ?? pedalAngles[1], 1)
    return
  }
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

// Keep the body close to the world origin. The repeating studio floor moves
// under it, so neither camera precision nor travel is limited by the map.
export function followPearl(camera, car, bikes, roof, dt) {
  const rolling = T.MathUtils.smoothstep(Math.abs(car.speed), 0, 8)
  const target = car.yaw - 0.55 * (1 - rolling)
  const delta = target - car.chase
  const damping = car.reduced ? 1 : 1 - Math.exp(-dt * 3.2)
  car.chase += Math.atan2(Math.sin(delta), Math.cos(delta)) * damping
  const angle = car.chase + (car.look?.azimuth ?? 0)
  const h = 0.35 + 0.038 * rolling + (car.look?.elevation ?? 0)
  const forward = -0.49 + 0.27 * rolling - 0.49 * bikes
  const x = -forward * Math.cos(car.yaw)
  const z = forward * Math.sin(car.yaw)
  const span = Math.max(
    5.45 + 0.5 * rolling + 0.68 * bikes + 0.29 * roof,
    (4.64 + 0.86 * bikes + 0.59 * (1 - rolling)) / camera.aspect,
  )
  camera.fov = 36
  camera.zoom = 1
  camera.near = 0.045
  camera.far = 145
  // Leave room around the car on both axes without changing the lens or chase angle.
  const radius = (1.28 * span) / (2 * Math.tan((Math.PI * camera.fov) / 360))
  const y = 0.64 + 0.12 * roof
  camera.position.set(
    x + radius * Math.cos(angle) * Math.cos(h),
    y + radius * Math.sin(h),
    z - radius * Math.sin(angle) * Math.cos(h),
  )
  camera.lookAt(x, y, z)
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
      samples.push({ x, z, sin: Math.sin(yaw), cos: Math.cos(yaw), elapsed, distance })
    }
    while (samples.length > capacity || (samples.length && elapsed - samples[0].elapsed > 5.5))
      samples.shift()
    mesh.visible = samples.length > 1
    if (!mesh.visible) return
    let n = 0
    for (const p of samples) {
      const alpha =
        0.16 *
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
