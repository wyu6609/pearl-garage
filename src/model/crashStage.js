import { makeCrashStructure } from './crashStructure.js'
import { makeCrashDummy } from './crashDummy.js'
import { makeCrashFacility } from './crashFacility.js'
import { makeCrashDeformation } from './crashDeformation.js'
import { contactTime, maxCrush, towStart } from '../crashTest.js'

function smooth(time, start, duration) {
  const u = Math.min(1, Math.max(0, (time - start) / duration))
  return u * u * (3 - 2 * u)
}

const clamp = (v, low, high) => Math.max(low, Math.min(high, v))

export function frameCrashCamera(camera, test, reduced) {
  // Track the belted dummy through the driver's window, then dolly out
  // before release. Settle perpendicular to the rail for the pulse.
  const t = test.impactTime
  const wide =
    test.shot === 'dummy'
      ? 0
      : reduced || test.shot === 'side'
        ? 1
        : smooth(test.elapsed, 1.42, 1.55)
  const auto = !reduced && test.shot === 'auto'
  const approach = auto ? 1 - smooth(t, -3.2, 3) : 0
  // The last move runs on playback time. Changing the slow-motion rate
  // while parts are landing must not accelerate the inspection camera.
  const afterContact = test.elapsed - contactTime
  const inspect = test.phase === 'result' && test.inspect
  const finish = inspect ? 1 : auto ? smooth(afterContact, 4.82, 1.84) : 0
  const detail = auto ? smooth(t, 0.032, 0.083) * (1 - smooth(t, 0.25, 0.55)) : 0
  const mix = (a, b) => a + (b - a) * wide
  const settle = (a, b) => a + (b - a) * finish
  // Orbit the whole vehicle. Focus closer to the damaged front end
  // when zooming in, keeping the lens clear of the roof and loose parts.
  const yaw = -0.94 + (inspect?.yaw ?? 0)
  const pitch = 0.3 + clamp(inspect?.pitch ?? 0, -0.26, 0.95)
  const zoom = clamp(inspect?.zoom ?? 1, 0.72, 2.6)
  const focus = smooth(zoom, 1, 1.3)
  const reach = Math.cos(pitch)
  const dx = reach * Math.sin(yaw)
  const dz = reach * Math.cos(yaw)
  const x = settle(mix(-0.24, -0.54 - 0.73 * detail), 0.6 * dx - 0.96 * focus)
  const y = settle(mix(1.27, 0.87), 0.61 + 0.18 * focus)
  const z = settle(mix(0.43, 0), 0.6 * dz)
  const radius = 7.3
  camera.position.set(
    settle(mix(0.06, -0.63 - 4.54 * approach), x + radius * dx),
    settle(mix(1.35, 1.33 + 0.53 * approach + 0.68 * detail), y + radius * Math.sin(pitch)),
    settle(mix(2.46, 8 - 1.55 * approach), z + radius * dz),
  )
  const distance = Math.hypot(camera.position.x - x, camera.position.y - y, camera.position.z - z)
  const track = mix(
    Math.max(0.8, 1.08 / camera.aspect),
    Math.max(3.55, 7.15 / camera.aspect) * (1 - 0.42 * detail),
  )
  // Looking down from above projects the vehicle length onto the short
  // axis of the screen. Allow room for both ends as the player pans.
  const overhead = smooth(pitch, 0.26, 0.95)
  const required = Math.max(3.48 + 2.54 * overhead, (5.5 + 0.22 * overhead) / camera.aspect)
  const span = settle(track, required / zoom)
  camera.fov = (Math.atan(span / (2 * distance)) * 360) / Math.PI
  camera.zoom = 1
  camera.near = 0.024
  camera.far = 95
  camera.up.set(0, 1, 0)
  camera.lookAt(x, y, z)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()

  // Keep the barrier in shot through the rebound and reveal the nose
  // before the dolly crosses behind it. Fixed camera shots retain it.
  return inspect ? 0 : auto ? 1 - smooth(afterContact, 4.5, 1.02) : 1
}

function opacityControl(group) {
  const materials = new Set()
  group.traverse((part) => {
    if (part.material) materials.add(part.material)
  })
  let previous = 1
  return (opacity) => {
    if (opacity === previous) return
    previous = opacity
    group.visible = opacity > 0
    for (const material of materials) {
      const fade = opacity < 1
      if (material.transparent !== fade) {
        material.transparent = fade
        material.depthWrite = !fade
        material.needsUpdate = true
      }
      material.opacity = opacity
    }
  }
}

export function makeCrashStage(scene, body, wheels, parts) {
  const hall = makeCrashFacility()
  const setBarrier = opacityControl(hall.barrier)
  const setInstruments = opacityControl(hall.instruments)
  const dummy = makeCrashDummy()
  const structure = makeCrashStructure()
  const deformation = makeCrashDeformation(parts)
  scene.add(hall.root, deformation.root)
  body.add(dummy.root, structure.root)
  const front = wheels.children
    .filter((hub) => hub.position.x < 0)
    .map((hub) => [hub, hub.position.x])
  function update(camera, test, reduced) {
    hall.root.position.x = -test.x
    hall.update(test)
    const t = Math.max(test.impactTime, 0)
    const pitch = 0.057 * Math.sin(17 * t) * Math.exp(-5 * t)
    body.rotation.set(0, 0, pitch)
    body.position.set(0.46 * Math.sin(pitch), -0.28 * pitch, 0)
    wheels.userData.roll(towStart - test.x)
    for (const [hub, x] of front) hub.position.x = x + (0.17 * test.crush) / maxCrush
    dummy.update(test)
    structure.update(test)
    deformation.update(test)
    setBarrier(frameCrashCamera(camera, test, reduced))
    setInstruments(smooth(camera.position.z, -2.5, 2.5))
  }

  function dispose() {
    for (const [hub, x] of front) hub.position.x = x
    body.rotation.set(0, 0, 0)
    body.position.set(0, 0, 0)
    deformation.dispose()
    dummy.root.removeFromParent()
    dummy.dispose()
    structure.dispose()
    hall.root.removeFromParent()
    hall.dispose()
  }
  return { update, dispose }
}
