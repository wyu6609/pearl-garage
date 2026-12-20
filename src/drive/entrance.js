import { ease } from '../rack.js'
import { advance } from './trip.js'

// Seconds on the visible animation clock. All scene changes and audio cues
// follow it, including when a slow frame crosses a contact or the tab hides.
export const seatedAt = 5.14
export const startAt = 5.96
export const highwayAt = 8.12
const openAt = 3.24,
  closeAt = 5.18
const steps = [0.2, 0.58, 0.96, 1.34, 1.72, 3.73, 4.14]
const greetingAt = 2.04
export const roadMix = (t) => ease(t, 6.98, highwayAt)
export const greeting = (intro) => !!intro && intro.time >= greetingAt && intro.time < 2.97

export function createEntrance(camera, positions) {
  return { time: 0, camera: { ...camera }, initial: { ...positions } }
}

export function panelPose(intro) {
  const t = intro.time
  const opened = {}
  if (t < 0.8) {
    for (const [key, amount] of Object.entries(intro.initial))
      opened[key] = amount * (1 - ease(t, 0, key === 'hatch' ? 0.8 : 0.58))
  } else {
    opened.frontLeft = ease(t, openAt, 3.98) - ease(t, closeAt, 5.8)
  }
  return opened
}

export function tickDrive(drive, dt, sound) {
  if (drive.paused || dt <= 0) return
  const intro = drive.intro
  if (!intro) return advance(drive, dt)
  const previous = intro.time
  const t = (intro.time += dt)
  if (sound) {
    const crossed = (at) => previous < at && t >= at
    if (previous === 0) {
      for (const [key, amount] of Object.entries(intro.initial))
        if (amount > 0.02) sound.panel(key, false, key === 'hatch' ? 0.8 : 0.58)
    }
    steps.forEach((at, index) => {
      if (crossed(at)) sound.step(index)
    })
    if (crossed(greetingAt)) sound.hello()
    if (crossed(openAt)) sound.panel('frontLeft', true, 3.98 - openAt)
    if (crossed(closeAt)) sound.panel('frontLeft', false, 5.8 - closeAt)
    if (crossed(startAt)) sound.depart()
  }
  // Start the actual drive while the camera is still in the studio.
  // Acceleration, wheel speed and the road all use the same distance.
  if (t > startAt) advance(drive, t - Math.max(startAt, previous))
  if (t >= highwayAt) drive.intro = null
}
