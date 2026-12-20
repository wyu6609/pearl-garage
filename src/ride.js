import { bikeSequence, ease, rackDuration, rackAngle } from './rack.js'

// The same clock drives the panels, hand contacts, sound and camera. The
// seated pose stays at aboardAt during Drive. Removal advances past that pose.
export const aboardAt = 5.9
const audibleUntil = 6.98
// Wide screens and low zoom need a longer walk. Stop earlier once off screen.
export const awayAt = 20
export const steps = [0.08, 0.49, 0.92, 1.96, 2.31, 2.67, 3.01, 3.48, 3.94]
export const exitSteps = [
  2.41,
  2.96,
  3.39,
  3.89,
  4.54,
  ...Array.from({ length: 35 }, (_, i) => 5.01 + 0.47 * i),
]
const hinges = [
  ['rearRight', 0.08, 0.72, 2.05, 2.79],
  ['frontRight', 2.97, 3.65, 4.88, 5.56],
]
const exitDoor = [['frontRight', 0.99, 1.78, 3.72, 4.45]]
export function ridePanels(t) {
  const opened = {}
  const leaving = t > aboardAt
  const clock = leaving ? t - aboardAt : t
  for (const [key, a, b, c, d] of leaving ? exitDoor : hinges)
    opened[key] = ease(clock, a, b) - ease(clock, c, d)
  return opened
}
function playCues(sound, previous, t, leaving) {
  const crossed = (at) => previous < at && at <= t
  for (const [key, a, b, c, d] of leaving ? exitDoor : hinges) {
    if (crossed(a)) sound.panel(key, true, b - a)
    if (crossed(c)) sound.panel(key, false, d - c)
  }
  const beats = leaving ? exitSteps : steps
  beats.forEach((at, i) => {
    if (!crossed(at) || (leaving && at > audibleUntil)) return
    sound.step(leaving ? Math.max(0, 4 - Math.floor(Math.max(0, i - 4) / 2)) : Math.min(4, i))
  })
  if (!leaving && crossed(1.53)) sound.helmets()
}

// Leave along the widest clear stretch of the screen. Pick once so a
// manual camera turn never redirects a planted foot mid-stride.
function exitRoute(angle) {
  const side = Math.sin(angle)
  const rear = -Math.cos(angle)
  if (Math.abs(side) < 0.65 || (side < 0 && rear > 0.65)) return 'across'
  return side > 0 && rear > 0.4 ? 'around' : 'forward'
}

export function bikeOuting(camera) {
  const rack = bikeSequence(camera)
  let time = 0,
    active = false,
    instant = false,
    leaving = false,
    route = 'forward'
  function clear() {
    active = leaving = false
    time = 0
    rack.clear()
  }
  function finish(reduced = false) {
    if (!active) return clear()
    if (!rack.active) rack.toggle(reduced)
    time = aboardAt
    leaving = false
    rack.finish()
  }
  function leave() {
    // The hitch owns the camera. Pick the walk for its final view so the
    // passenger clears the edge naturally while the rack comes off.
    route = exitRoute(rack.time ? rackAngle(camera.azimuth) : camera.azimuth)
    leaving = true
    if (rack.active) rack.toggle(false, instant)
  }
  function toggle(reduced, instantFocus = false) {
    active = !active
    if (reduced) return finish(true)
    instant = instantFocus
    // A second tap while boarding queues the exit. Keep a single passenger
    // and finish her current movement before responding to a reversal.
    if (leaving) return
    if (!time) {
      if (!active) return clear()
      rack.toggle(false, instant)
    } else if (!active && time === aboardAt) leave()
  }
  function openHatch() {
    if (!leaving) return clear()
    // Inspecting the cargo must not cut off a walk already in progress.
    active = false
    rack.clear()
  }
  function step(dt, blocked, reduced, audio, inFrame) {
    if (reduced && !blocked) {
      finish(true)
      return false
    }
    if (!time && !active) return false
    if (blocked && (leaving || time < aboardAt)) return true
    if (leaving) {
      const previous = time - aboardAt
      const exit = Math.min(awayAt, previous + dt)
      time = aboardAt + exit
      if (audio) playCues(audio, previous, exit, true)
      // The hitch and passenger share the same start, with independent end times.
      const moving = rack.step(dt, false, false)
      if (moving || exit < audibleUntil || (exit < awayAt && inFrame?.() !== false)) return true
      const restart = active
      clear()
      if (restart) toggle(false, instant)
      return restart
    }
    if (time < aboardAt) {
      const previous = time
      time = Math.min(aboardAt, time + dt)
      if (audio) playCues(audio, previous, time, false)
    }
    // Both animations start on the same tick. The hitch camera never
    // waits for the rear door, the helmet drop or the passenger's seat belt.
    const moving = rack.step(dt, blocked, false)
    if (!active && time === aboardAt) leave()
    return moving || time < aboardAt || leaving
  }
  return {
    toggle,
    step,
    openHatch,
    clear,
    finish,
    cancelLook: rack.cancelLook,
    get active() {
      return active
    },
    get time() {
      return rack.time
    },
    get closeUp() {
      return rack.closeUp
    },
    get leaving() {
      return leaving
    },
    get route() {
      return route
    },
    get passenger() {
      return time
    },
    get boarding() {
      return leaving || ((active || time > 0) && time < aboardAt)
    },
    get caption() {
      if (active && time === aboardAt && rack.time === rackDuration)
        return '2 bikes · 2 helmets · Ready to ride'
      return rack.caption
    },
  }
}
