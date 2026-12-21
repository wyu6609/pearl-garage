import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { ease } from '../rack.js'

const { lerp, degToRad } = MathUtils
const garage = new PerspectiveCamera()
const chaseAim = new Vector3()
const parkAim = new Vector3()
const up = new Vector3(0, 1, 0)
const ray = new Vector3()

// Pick the point on each sightline closest to the body centre. This retains
// both off-centre compositions without duplicating their accessory offsets.
function focus(camera, aim) {
  camera.getWorldDirection(ray)
  const radius = aim.set(0, 0.806, 0).sub(camera.position).dot(ray)
  aim.copy(camera.position).addScaledVector(ray, radius)
  return radius
}

// Called after followPearl, which continues to settle even after a hard turn.
export function parkingCamera(camera, free, scale, options) {
  if (scale <= 0) return
  const { parking, yaw } = free
  const { camera: saved, frame } = parking
  const { frameCamera, opened = {}, rackTime = 0, roofTime = 0 } = options
  const height = camera.userData.viewportHeight
  const restore = frame && Math.abs(camera.aspect * height - frame.width) < 1
  garage.aspect = restore ? frame.width / frame.height : camera.aspect
  frameCamera(
    garage,
    'exterior',
    saved.azimuth,
    saved.elevation,
    saved.zoom,
    opened,
    false,
    ease(rackTime, 0, 1.4),
    options.rackCloseUp,
    options.rackTilt,
    ease(roofTime, 2.61, 4.08),
    options.roofCloseUp,
    options.tentDeploy,
    null,
    0,
    options.trail,
    options.rideHeight,
  )
  const endRadius = focus(garage, parkAim)
  parkAim.applyAxisAngle(up, yaw)
  const startRadius = focus(camera, chaseAim)
  const pitch = lerp(Math.asin(-ray.y), saved.elevation, scale)
  // Unwrap against the preceding frame. Re-selecting the shortest arc on
  // every tick can reverse the orbit when Chase settles across the antipode.
  const previous = parking.orbitOffset ?? 0
  const delta = Math.atan2(-ray.z, ray.x) - yaw - saved.azimuth - previous
  parking.orbitOffset = previous + Math.atan2(Math.sin(delta), Math.cos(delta))
  const angle = yaw + saved.azimuth + parking.orbitOffset * (1 - scale)

  // Blend the visible span, so narrowing the lens doesn't briefly crop Pearl.
  const span = lerp(
    startRadius * Math.tan(degToRad(camera.fov / 2)),
    endRadius * Math.tan(degToRad(garage.fov / 2)),
    scale,
  )
  camera.fov = lerp(camera.fov, garage.fov, scale)
  const radius = span / Math.tan(degToRad(camera.fov / 2))
  const ground = radius * Math.cos(pitch)
  const aim = chaseAim.lerp(parkAim, scale)
  camera.position.set(
    aim.x - ground * Math.cos(angle),
    aim.y + radius * Math.sin(pitch),
    aim.z + ground * Math.sin(angle),
  )
  camera.lookAt(aim)
  camera.far = Math.max(camera.far, radius + 28)
  // Match the saved canvas within the full-screen driving viewport before
  // the garage title and controls return. Ignore stale frames after rotation.
  if (restore) camera.zoom = lerp(1, frame.height / height, scale)
  camera.updateProjectionMatrix()
  if (restore) {
    camera.projectionMatrix.elements[9] = ((2 * frame.top + frame.height) / height - 1) * scale
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }
}
