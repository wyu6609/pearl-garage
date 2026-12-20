import { MathUtils } from 'three'
import { hub } from './steering.js'

// A small eye relief keeps both hands visible in a flat viewport. Lean
// toward the aisle when looking over a shoulder, clear of the headrest.
export function cabinCamera(camera, a, e, zoom, driving, portrait = false) {
  const { aspect } = camera
  const back = portrait ? 0 : MathUtils.smoothstep(-Math.cos(a), -0.25, 0.84)
  const lean = Math.max(
    MathUtils.smoothstep(-e, 0.44, 0.96),
    MathUtils.smoothstep(1 - Math.cos(a), 0.1, 0.85),
  )
  const x = portrait ? -0.607 : -0.071 - 0.127 * lean - 0.073 * back
  const y = portrait ? 1.358 : 1.36 - 0.072 * back
  const z = portrait ? 0.176 : (hub.z - (driving ? 0 : 0.066)) * (1 - back)
  camera.position.set(x, y, z)
  camera.lookAt(x - Math.cos(a) * Math.cos(e), y + Math.sin(e), z + Math.sin(a) * Math.cos(e))
  const span = portrait
    ? Math.max(0.663, 0.49 / aspect)
    : driving
      ? Math.max(0.715, 0.617 / aspect)
      : Math.max(0.86, 0.72 / aspect)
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
