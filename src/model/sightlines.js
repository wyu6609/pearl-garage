import { Euler, Vector3 } from 'three'
import { panels } from '../inspection.js'
import { hub } from './steering.js'

export const seatedEye = new Vector3(-0.071, 1.36, hub.z)
export const tabletCenter = [-0.621, 1.177, 0]
export const mirrorSpan = 0.59
export const rearMirrorRotation = new Euler(0, -0.115, -0.059, 'YZX')
export const drivingSpan = (aspect) => Math.max(0.825, 0.635 / aspect)

export function mirrorCenter(side) {
  return side ? new Vector3(-0.578, 1.207, side * 0.982) : new Vector3(-0.506, 1.44, 0)
}

// Magnify from the seated eye, keeping the full glass in frame in portrait
// as well as landscape. No camera translation through the door or dashboard.
export function mirrorFocus(side, aspect, opening = 0) {
  const direction = mirrorCenter(side)
  if (side && opening) {
    const hinge = side === 1 ? panels.frontLeft : panels.frontRight
    const pivot = new Vector3(...hinge.pivot)
    direction.sub(pivot).applyEuler(new Euler(0, opening * hinge.angle, 0)).add(pivot)
  }
  direction.sub(seatedEye)
  const distance = direction.length()
  const scale = Math.min(0.43 / (side ? 0.15 : 0.079), (0.62 * aspect) / 0.24)
  return {
    azimuth: Math.atan2(direction.z, -direction.x),
    elevation: Math.asin(direction.y / distance),
    zoom: 2 * drivingSpan(aspect) * distance * scale,
  }
}

// Keep the infotainment unit in its real position. The closer view only
// turns and magnifies the lens, just like looking into a mirror.
export function tabletFocus(aspect) {
  const direction = new Vector3(...tabletCenter).sub(seatedEye)
  const distance = direction.length()
  const scale = Math.min(0.48 / 0.12, (0.63 * aspect) / 0.175)
  return {
    azimuth: Math.atan2(direction.z, -direction.x),
    elevation: Math.asin(direction.y / distance),
    zoom: 2 * drivingSpan(aspect) * distance * scale,
  }
}

// The normal bisects the ray to the driver's eye and the sightline to
// the lane behind the housing. The passenger mirror needs more toe-in.
export function mirrorNormal(side) {
  const toEye = seatedEye.clone().sub(mirrorCenter(side)).normalize()
  const target = new Vector3(1, side ? -0.063 : 0.014, side * 0.265).normalize()
  const normal = toEye.add(target)
  return normal.divideScalar(normal.x)
}
