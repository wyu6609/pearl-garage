import { panels, doors, isHeadlamp } from '../inspection'
import { cabinCamera } from './driverCamera'
import { addStruts } from '../pearlRear'
import { ease } from '../rack.js'
import { trailerFrame } from './trailerFrame.js'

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
  rackTilt = 0,
  roof = 0,
  roofCloseUp = 0,
  tentDeploy = 0,
  kennel = null,
  boxLid = 0,
  trail = null,
  rideHeight = 0,
  doorFocus = 0,
  sideFocus = 0,
) {
  const aspect = camera.aspect
  if (trail?.carrier) rack = 0.46 * ease(trail.carrier, 0, 0.24)
  if (trail?.roof) roof = ease(trail.roof, 0, 0.47)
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
    let sides = 0
    for (const key of doors) sides = Math.max(sides, opened[key] || 0)
    const tall = Math.max(opened.hood || 0, opened.hatch || 0)
    // The open gate and the tilted bikes occupy the same rear overhang.
    const hatch = opened.hatch || 0
    const extraWidth = Math.max(
      hatch * 0.69,
      rackTilt * 0.82 * broadside,
      sides * (1.06 - 0.42 * broadside),
    )
    x = Math.max(hatch * 0.2, rackTilt * 0.36) + rack * 0.43
    // Hold one shot across the hitch and both passenger doors. The nearer
    // bike fills more of a wide view, so aim a little farther aft there.
    const rackCenter = 0.75 + 0.13 * Math.min(aspect, 2.25)
    x += (rackCenter - x) * closeUp
    y += 0.195 * tall * (1 - closeUp) - 0.116 * closeUp
    // From the front, the aft shift brings the near tire closer to the
    // lower edge. Aim down slightly rather than shrinking the whole car.
    y -= (0.07 * rack + 0.1 * rackTilt) * Math.max(0, Math.cos(a)) * (1 - closeUp)
    const loadedRoof = roof * (1 - closeUp)
    // The low platform needs less headroom than a box or tent.
    y += (trail?.roof ? 0.097 : 0.216) * loadedRoof * (1 - tall)
    // Rise with the wedge shell, leaving room on the driver's side for the ladder.
    const camp = ease(tentDeploy, 0.025, 0.61) * (1 - closeUp)
    y += (1.63 - y) * camp
    x += 0.14 * camp
    z += 0.16 * camp
    x += (0.51 - x) * roofCloseUp
    const lift = ease(boxLid, 0.12, 1)
    y += 0.28 * lift * (1 - closeUp)
    y += (1.96 + 0.245 * lift - y) * roofCloseUp
    const span = Math.max(
      (4.28 + 1.21 * (1 - (1 - broadside) ** 2) + extraWidth + rack * 1.05 * broadside) / aspect,
      2.63 +
        0.22 * loadedRoof +
        0.56 * lift +
        1.38 * camp +
        0.56 * tall * (1 - camp) +
        Math.max(0, Math.sin(e) - 0.105) * (3.94 + sides * 0.7 + rack),
    )
    camera.fov = 17.7
    const rackSpan = Math.max(2.68, 5.72 / aspect)
    const carSpan = span + (rackSpan - span) * closeUp
    const roofSpan = Math.max(1.78, 2.84 / aspect)
    let framing = (carSpan + (roofSpan - carSpan) * roofCloseUp) / zoom
    const shot = trail?.shot
    // Frame the midpoint between the roof and ground. Accessory close-ups
    // follow the body, while the wheel change and air drop use a fixed camera.
    const drop = Math.min(rideHeight, 0)
    y += drop * (0.5 + 0.5 * roofCloseUp)
    if (trail?.trailer) {
      const rig = trailerFrame(a, e, aspect)
      const blend = ease(trail.trailer, 0, 0.34) * (1 - roofCloseUp) * (1 - camp)
      x += (rig.x - x) * blend
      y += (rig.y - y) * blend
      framing += (rig.span / zoom - framing) * blend
      if (doorFocus || sideFocus) {
        // Blend both shots against the same wide framing so crossing from
        // the bed to the galley never jumps out to the whole rig.
        const mix = (wide, rear, side) => wide + (rear - wide) * doorFocus + (side - wide) * sideFocus
        x = mix(x, trail.camper ? 5.72 : 6.04, 4.38)
        y = mix(y, trail.camper ? 1.085 : 1.21, 0.94)
        z = mix(z, z, 0.225 * Math.sign(Math.sin(a)))
        framing = mix(framing, Math.max(2.28, 2.03 / aspect) / zoom, Math.max(1.9, 2.94 / aspect) / zoom)
      }
    }
    if (shot) {
      x += (shot.x - x) * shot.weight
      const offset = trail.wheelJob || trail.trailerJob ? 0 : rideHeight
      y += (shot.y + offset - y) * shot.weight
      z += (shot.z - z) * shot.weight
      framing += (Math.max(shot.height, shot.width / aspect) - framing) * shot.weight
    }
    radius = framing / (2 * Math.tan((camera.fov * Math.PI) / 360))
    // Preserve depth precision for the vinyl, door seams and plates when
    // the long rig makes the camera back away on portrait screens.
    if (trail?.trailer) camera.near = Math.max(0.024, (radius - 8) * 0.12)
    // A narrow portrait viewport can back the camera almost 60 m away.
    // Leave space beyond the car for the passenger's walk out of frame.
    camera.far = Math.max(camera.far, radius + 28)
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
      if (rack) {
        // Keep the rack hinge and cargo sill separate in the shot, with
        // room for the wheels to swing back and the gate to rise.
        ;[x, y, z, radius, width, height] = [2.5 + 0.17 * rackTilt, 1.02, 0, 5.45, 3.04, 2.58]
        // Swing back to the centerline over the lowered bikes for a close-up.
        const wide = 1 - (kennel?.amount ?? 0)
        a += (trail?.carrier ? -0.53 : 0.72) * wide
        e += 0.13 * wide
      } else {
        // Let the hatch clear the lens, then frame the two tiers of carriers.
        const reveal = ease(opened.hatch ?? 0, 0.48, 1)
        ;[x, y, z, radius, width, height] = [
          1.812,
          1.095 - 0.024 * reveal,
          0,
          trail?.trailer ? 1.59 : 1.97,
          1.98 - 0.68 * reveal,
          1.148 - 0.25 * reveal,
        ]
      }
      if (kennel) {
        const { center, amount } = kennel
        x += (center.x - x) * amount
        y += (center.y - y) * amount
        z += (center.z - z) * amount
        radius += (0.88 - radius) * amount
        // Keep the opening in frame on narrow screens, just above eye level.
        e -= 0.058 * amount
        width += (0.405 - width) * amount
        height += (0.322 - height) * amount
      }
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
