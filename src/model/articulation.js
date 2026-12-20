import { rideCamera } from './rideCamera.js'
import { panels, doors, isHeadlamp } from '../inspection'
import { cabinCamera } from './driverCamera'
import { addStruts } from '../pearlRear'

export function rig(body) {
  const updateStruts = addStruts(body)
  const bay = body.getObjectByName('engine-bay')
  const hinges = body.children.filter((item) => item.userData.panel)
  for (const hinge of hinges) {
    const spec = panels[hinge.name]
    hinge.position.set(...spec.pivot)
    hinge.children[0].position.copy(hinge.position).negate()
  }
  return (positions) => {
    bay.visible = (positions.hood || 0) > 0
    for (const hinge of hinges) {
      const { axis, angle } = panels[hinge.name]
      hinge.rotation[axis] = (positions[hinge.name] || 0) * angle
    }
    updateStruts((positions.hatch || 0) * panels.hatch.angle)
  }
}

// Adapt the framing to both the available width and height.
export function frameCamera(
  camera,
  view,
  a,
  e,
  zoom,
  opened,
  consoleView,
  rack = 0,
  closeUp = 0,
  follow = 0,
) {
  const aspect = camera.aspect
  const verticalAngle = (span, distance) => (Math.atan(span / (2 * distance)) * 360) / Math.PI
  let radius,
    x = 0,
    y = 0.806,
    z = 0
  camera.zoom = 1
  if (view === 'cabin') {
    if (!consoleView) return cabinCamera(camera, a, e, zoom, false)
    // Keep the shifter inspection centered on the console.
    camera.position.set(0.115, 1.258, 0)
    camera.fov = verticalAngle(Math.max(1.38, 2.23 / aspect), 1)
    camera.zoom = zoom
    camera.lookAt(0.115 - Math.cos(a) * Math.cos(e), 1.258 + Math.sin(e), Math.sin(a) * Math.cos(e))
    camera.updateProjectionMatrix()
    return
  }
  if (view === 'exterior') {
    const broadside = Math.abs(Math.sin(a))
    const sides = Math.max(...doors.map((key) => opened[key] || 0))
    const tall = Math.max(opened.hood || 0, opened.hatch || 0)
    const extraWidth = Math.max((opened.hatch || 0) * 0.69, sides * (1.06 - 0.42 * broadside))
    x = (opened.hatch || 0) * 0.2 + rack * 0.43
    x += (2.46 - x) * closeUp
    y += 0.195 * tall + 0.088 * closeUp
    const span = Math.max(
      (4.28 + 1.21 * (1 - (1 - broadside) ** 2) + extraWidth + rack * 1.05 * broadside) / aspect,
      2.63 + 0.56 * tall + Math.max(0, Math.sin(e) - 0.105) * (3.94 + sides * 0.7 + rack),
    )
    camera.fov = 17.7
    let framing = (span + (Math.max(2.07, 2.98 / aspect) - span) * closeUp) / zoom
    if (follow) {
      const shot = rideCamera(follow, aspect)
      const blend = (v, target) => v + (target - v) * shot.weight
      x = blend(x, shot.x)
      y = blend(y, shot.y)
      z = blend(z, shot.z)
      e = blend(e, shot.e)
      a += Math.atan2(Math.sin(shot.a - a), Math.cos(shot.a - a)) * shot.weight
      framing = blend(framing, shot.span)
      // A longer lens keeps the passenger and roof at a comparable scale.
      camera.fov = blend(camera.fov, Math.max(4, verticalAngle(framing, 48)))
    }
    radius = framing / (2 * Math.tan((camera.fov * Math.PI) / 360))
    // A narrow portrait viewport can back the camera almost 60 m away.
    // Leave space beyond the car for the passenger's walk out of frame.
    camera.far = Math.max(camera.far, radius + 28)
    // Preserve depth precision on trim and ribbons in the long-lens shot.
    if (follow) camera.near = Math.max(0.024, radius - 12)
  } else {
    let width, height
    if (isHeadlamp(view)) {
      // Follow the wraparound amber marker as the camera moves to the side.
      const wrap = Math.max(0, (Math.abs(Math.sin(a)) - 0.55) / 0.45)
      ;[x, y, z, radius, width, height] = [
        -2.034 + 0.105 * wrap,
        0.94,
        view === 'lampLeft' ? 0.689 : -0.689,
        1.26,
        0.76,
        0.308,
      ]
    } else if (view === 'hood') {
      ;[x, y, z, radius, width, height] = [-1.596, 0.972, 0, 2.61, 1.65, 1.09]
    } else if (view === 'hatch') {
      ;[x, y, z, radius, width, height] = [1.812, 1.095, 0, 1.97, 1.98, 1.148]
    } else {
      const front = view.startsWith('front')
      ;[x, y, z, radius, width, height] = [
        front ? -0.29 : 0.719,
        0.987,
        view.endsWith('Left') ? 0.48 : -0.48,
        1.83,
        1.74,
        1.456,
      ]
    }
    camera.fov = verticalAngle(Math.max(height, width / aspect), radius)
    camera.zoom = zoom
  }
  const ground = radius * Math.cos(e)
  camera.position.set(x - ground * Math.cos(a), y + radius * Math.sin(e), z + ground * Math.sin(a))
  camera.lookAt(x, y, z)
  camera.updateProjectionMatrix()
}
