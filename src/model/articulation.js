import { panels, doors, isHeadlamp } from '../inspection'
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

// Adapt framing to the available width AND height. Use a wider lens from the
// gap between the front seats so the driver and passenger sides are visible.
export function frameCamera(camera, view, a, e, zoom, opened) {
  const aspect = camera.aspect
  const verticalAngle = (span, distance) => (Math.atan(span / (2 * distance)) * 360) / Math.PI
  let radius,
    x = 0,
    y = 0.806,
    z = 0
  camera.zoom = 1
  if (view === 'cabin') {
    // A small head movement gives the mirrors parallax as you look around.
    const lean = 0.044 * Math.sin(a)
    // Pull the eye forward as it turns back, so the front seatbacks
    // don't fill the lens. Stay at the center when looking up or down.
    const rear = Math.max(0, Math.min(1, (0.48 - Math.cos(a)) / 1.4))
    const forward = rear * rear * (3 - 2 * rear) * Math.cos(e) ** 2
    const eyeX = 0.115 - 0.716 * forward
    const eyeY = 1.258 - 0.113 * forward
    camera.position.set(eyeX, eyeY, lean)
    camera.fov = verticalAngle(Math.max(1.38 + 0.24 * forward, (2.23 + 0.51 * forward) / aspect), 1)
    camera.zoom = zoom
    camera.lookAt(
      eyeX - Math.cos(a) * Math.cos(e),
      eyeY + Math.sin(e),
      lean + Math.sin(a) * Math.cos(e),
    )
    camera.updateProjectionMatrix()
    return
  }
  if (view === 'exterior') {
    const broadside = Math.abs(Math.sin(a))
    const sides = Math.max(...doors.map((key) => opened[key] || 0))
    const tall = Math.max(opened.hood || 0, opened.hatch || 0)
    const extraWidth = Math.max((opened.hatch || 0) * 0.69, sides * (1.06 - 0.42 * broadside))
    x = (opened.hatch || 0) * 0.2
    y += 0.195 * tall
    const span = Math.max(
      (4.28 + 1.21 * (1 - (1 - broadside) ** 2) + extraWidth) / aspect,
      2.63 + 0.56 * tall + Math.max(0, Math.sin(e) - 0.105) * (3.94 + sides * 0.7),
    )
    camera.fov = 17.7
    radius = span / (2 * Math.tan((camera.fov * Math.PI) / 360) * zoom)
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
