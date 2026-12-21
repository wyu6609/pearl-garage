import { makeCrashDummy } from './crashDummy.js'
import { makeCrashFacility } from './crashFacility.js'
import { makeCrashDeformation } from './crashDeformation.js'
import { maxCrush, towStart } from '../crashTest.js'

function smooth(time, start, duration) {
  const u = Math.min(1, Math.max(0, (time - start) / duration))
  return u * u * (3 - 2 * u)
}

function frame(camera, test, reduced) {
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
  // Hold the whole car through first contact. Follow the broken trim
  // outward, then pull back once it has landed.
  const finish = auto ? smooth(t, 0.16, 0.84) : 0
  const detail = auto ? smooth(t, 0.032, 0.083) * (1 - smooth(t, 0.25, 0.55)) : 0
  const mix = (a, b) => a + (b - a) * wide
  const x = mix(-0.24, -0.54 - 0.73 * detail)
  const y = mix(1.27, 0.87)
  const z = mix(0.43, 0)
  camera.position.set(
    mix(0.06, -0.63 - 4.54 * approach - 2.67 * finish),
    mix(1.35, 1.33 + 0.53 * approach + 1.19 * finish + 0.68 * detail),
    mix(2.46, 8 - 1.55 * approach - 0.6 * finish),
  )
  const distance = Math.hypot(camera.position.x - x, camera.position.y - y, camera.position.z - z)
  const span = mix(
    Math.max(0.8, 1.08 / camera.aspect),
    Math.max(3.55, 7.15 / camera.aspect) * (1 - 0.42 * detail),
  )
  camera.fov = (Math.atan(span / (2 * distance)) * 360) / Math.PI
  camera.zoom = 1
  camera.near = 0.024
  camera.far = 95
  camera.up.set(0, 1, 0)
  camera.lookAt(x, y, z)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}

export function makeCrashStage(scene, body, wheels, parts) {
  const hall = makeCrashFacility()
  const dummy = makeCrashDummy()
  const deformation = makeCrashDeformation(parts)
  scene.add(hall.root, deformation.root)
  body.add(dummy.root)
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
    deformation.update(test)
    frame(camera, test, reduced)
  }

  function dispose() {
    for (const [hub, x] of front) hub.position.x = x
    body.rotation.set(0, 0, 0)
    body.position.set(0, 0, 0)
    deformation.dispose()
    dummy.root.removeFromParent()
    dummy.dispose()
    hall.root.removeFromParent()
    hall.dispose()
  }
  return { update, dispose }
}
