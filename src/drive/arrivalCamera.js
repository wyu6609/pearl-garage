import { MathUtils } from 'three'
import { ease } from '../rack.js'
import { returnPan, panelPose, closeAt, seatedAt, startAt, highwayAt } from './entrance.js'

const { lerp, degToRad } = MathUtils

// Orbit in polar coordinates to stay outside the body. Frame each beat by
// both its width and height so a portrait screen still shows the waving hand.
export function arrivalCamera(camera, drive, rack, chaseAngle, chasePitch, chaseRadius) {
  const { time: t, camera: start, parking } = drive.intro
  const aspect = camera.aspect
  // Cut over the driver's left shoulder while seated. Track the pull as
  // it swings so the door skin never hides the hand on the inside latch.
  if (t >= seatedAt && t < startAt) {
    const open = panelPose(drive.intro).frontLeft
    const reach = ease(t, seatedAt, closeAt)
    camera.position.set(0.084, 1.474, 0.689)
    camera.fov = Math.max(45, MathUtils.radToDeg(2 * Math.atan(0.46 / aspect)))
    camera.zoom = 1
    camera.lookAt(-0.51, 1.008, 0.618 + open * lerp(0.141, 0.35, reach))
    return 0
  }
  // Stay beside the driver until he walks out. Then orbit to the saved view.
  const pan = parking ? ease(t, -returnPan, 0) : ease(t, 0, 1.48)
  const wave = ease(t, 1.12, 2.07)
  const door = ease(t, 2.69, 3.64)
  // Move closer as he ducks under the door frame, then cut back wide.
  const seated = t < seatedAt ? ease(t, 4.44, seatedAt) : 0
  const leaving = t >= startAt
  const follow = ease(t, startAt + 0.16, highwayAt)
  const arc = ease(t, startAt - 0.32, highwayAt - 0.15)
  const delta = start.azimuth - 1.47
  const toRoad = chaseAngle - 2.06
  const angle =
    1.47 +
    Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - pan) +
    0.59 * ease(t, 2.74, 4.65) +
    Math.atan2(Math.sin(toRoad), Math.cos(toRoad)) * arc
  const pitch =
    lerp(start.elevation, 0.07, pan) - 0.043 * wave + 0.095 * door + (chasePitch - 0.122) * arc
  const center = rack ? 0.42 : 0
  const exitCenter = parking ? Math.min(0.32, 2.84 - aspect * 1.09) : 0.81
  const x = lerp(
    lerp(lerp(lerp(center, exitCenter, pan), 0.33, wave), -0.13, door),
    center,
    leaving,
  )
  const y =
    lerp(lerp(lerp(lerp(0.806, 0.97, pan), 1.405, wave), 0.975, door), 0.965, follow) +
    0.145 * seated
  const z = lerp(lerp(lerp(0, 1.32, pan), 1.05, door), 0, leaving)
  const frame = (width, height) => Math.max(width / aspect, height)
  // Drive fills the space occupied by the title and controls in the garage.
  // Match the saved canvas framing before those controls reappear.
  const saved = drive.intro.frame
  const height = camera.userData.viewportHeight
  const restore = saved && parking && t <= 0 && Math.abs(aspect * height - saved.width) < 1
  const parkedAspect = restore ? saved.width / saved.height : aspect
  const broadside = Math.abs(Math.sin(start.azimuth))
  const wide =
    Math.max(
      (4.28 + 1.21 * (1 - (1 - broadside) ** 2) + (rack ? 1.05 * broadside : 0)) / parkedAspect,
      2.63 + Math.max(0, Math.sin(start.elevation) - 0.105) * (rack ? 4.94 : 3.94),
    ) / start.zoom
  let span = lerp(wide, frame(2.84, 2.42), pan)
  span = lerp(span, frame(1.68, 1.32), wave)
  span = lerp(span, frame(3.2, 2.4), door)
  span = lerp(span, frame(2.48, 1.78), seated)
  if (leaving) span = frame(rack ? 6.25 : 5.48, 2.72)
  if (parking) camera.zoom = lerp(1, camera.zoom, follow)
  // Let Pearl pull ahead of the lens before we pick her up in Chase.
  const fov = 17.7 + 10 * pan
  const radius = lerp(span / (2 * Math.tan(degToRad(fov / 2))), chaseRadius, follow)
  const distance = radius * Math.cos(pitch)
  camera.fov = lerp(fov, camera.fov, follow)
  camera.position.set(
    x - distance * Math.cos(angle) + (parking ? 0 : drive.distance * (1 - follow)),
    y + radius * Math.sin(pitch) + 0.035 * follow,
    z + distance * Math.sin(angle),
  )
  camera.lookAt(x, y, z)
  if (restore) {
    camera.zoom = lerp(saved.height / height, 1, pan)
    return ((2 * saved.top + saved.height) / height - 1) * (1 - pan)
  }
  return 0
}
