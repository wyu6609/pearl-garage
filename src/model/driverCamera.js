import { MathUtils } from 'three'
import { drivingSpan, seatedEye } from './sightlines.js'

// Both mirror checks rotate about the same seated eye. Only the parked
// console inspection leans in toward the dash.
export function cabinCamera(camera, a, e, zoom, driving, portrait = false) {
  const { aspect } = camera
  const lean = driving ? 0 : MathUtils.smoothstep(-e, 0.44, 0.96)
  const x = portrait ? -0.607 : seatedEye.x - 0.127 * lean
  const y = portrait ? 1.358 : seatedEye.y
  const z = portrait ? 0.176 : seatedEye.z - (driving ? 0 : 0.066)
  let span = portrait ? Math.max(0.663, 0.49 / aspect) : Math.max(0.86, 1.015 / aspect)
  if (driving && !portrait) {
    // Give the mirror its right margin in portrait and room below the
    // controls in short landscape windows. Keep side checks at 1:1 aim.
    const forward = 1 - MathUtils.smoothstep(Math.abs(a), 0, 0.7)
    const narrow = 1 - MathUtils.smoothstep(aspect, 1.1, 1.96)
    const short = 1 - MathUtils.smoothstep(camera.userData.viewportHeight ?? Infinity, 180, 645)
    a -= 0.232 * narrow * forward
    e += 0.096 * short * forward
    span = MathUtils.lerp(drivingSpan(aspect), Math.max(0.845 + 0.32 * short, 1 / aspect), forward)
  }
  camera.position.set(x, y, z)
  camera.lookAt(x - Math.cos(a) * Math.cos(e), y + Math.sin(e), z + Math.sin(a) * Math.cos(e))
  camera.fov = MathUtils.radToDeg(2 * Math.atan(span))
  camera.zoom = zoom
  camera.updateProjectionMatrix()
}

// Offset the lens above the left foot, clear of the moving right knee.
export function pedalCamera(camera, a, e, zoom) {
  const x = -0.569,
    y = 0.659,
    z = 0.511
  camera.near = 0.012
  camera.position.set(x, y, z)
  camera.lookAt(x - Math.cos(a) * Math.cos(e), y + Math.sin(e), z + Math.sin(a) * Math.cos(e))
  camera.fov = MathUtils.radToDeg(2 * Math.atan(Math.max(0.765, 0.89 / camera.aspect)))
  camera.zoom = zoom
  camera.updateProjectionMatrix()
}
