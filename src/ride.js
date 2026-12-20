import { bikeSequence, ease, rackDuration } from './rack.js'

// All cues run on the visible garage clock. Load the trunk while the hitch
// is empty: the RidgeBack and its two bikes sit in the liftgate's sweep.
export const helloAt = 5.94
export const hello = { key: 'ride-hi', duration: 0.69, cues: [[0, 'Hi, babe!']], passenger: true }
export const rackAt = 9.66
export const aboardAt = rackAt + 0.86
export const steps = [
  0.58, 0.88, 1.18, 1.48, 1.78, 2.08, 2.39, 2.67, 3.96, 4.24, 4.51, 4.78, 5.05, 5.32, 5.62, 5.86,
  7.06, 7.59, 8.07,
]
const hinges = [
  ['hatch', 0.33, 1.98, 4.53, 6.08],
  ['frontRight', 7.18, 7.93, 9.2, 9.95],
]
export function ridePanels(t) {
  const opened = {}
  for (const [key, a, b, c, d] of hinges) opened[key] = ease(t, a, b) - ease(t, c, d)
  return opened
}
function playCues(sound, previous, t) {
  const crossed = (at) => previous < at && at <= t
  for (const [key, a, b, c, d] of hinges) {
    if (crossed(a)) sound.panel(key, true, b - a)
    if (crossed(c)) sound.panel(key, false, d - c)
  }
  for (let i = 0; i < steps.length; i++) if (crossed(steps[i])) sound.step(i < 4 ? i : 3 + (i % 2))
  if (crossed(3.12)) sound.helmets()
  if (crossed(helloAt)) sound.say(hello, t - helloAt)
}
function caption(t) {
  if (t < 2.64) return 'Two helmets for the ride'
  if (t < 4.14) return 'Stowing the helmets'
  if (t < 5.77) return 'Heading to the passenger side'
  if (t < 6.98) return '“Hi, babe!”'
  if (t < 9.2) return 'Getting in'
  return 'Buckling up'
}

// The passenger can be skipped to her seat without leaving a partial
// panel animation in the garage or a second person in the driver's path.
export function bikeOuting(camera) {
  const rack = bikeSequence(camera)
  let time = 0,
    active = false,
    following = false
  function cancelLook() {
    following = false
    rack.cancelLook()
  }
  function clear() {
    active = following = false
    time = 0
    rack.clear()
  }
  function finish(reduced = false) {
    if (!active) return clear()
    if (!rack.active) rack.toggle(reduced)
    time = aboardAt
    following = false
    rack.finish()
  }
  function toggle(reduced) {
    if (active && !rack.active) return clear()
    active = !active
    if (active && !time) {
      following = true
      if (reduced) finish(true)
    } else {
      following = false
      time = aboardAt
      rack.toggle(reduced)
      if (reduced && !active) clear()
    }
  }
  function step(dt, blocked, reduced, audio) {
    if (reduced && !blocked) {
      finish(true)
      return false
    }
    if (!active && time === 0) return rack.step(dt, blocked, false)
    if (active && time < aboardAt) {
      if (blocked) return true
      const previous = time
      time = Math.min(aboardAt, time + dt)
      if (audio) playCues(audio, previous, time)
      if (time < rackAt) return true
      if (!rack.active) {
        if (following) Object.assign(camera, { azimuth: -1.94, elevation: 0.16, zoom: 1 })
        rack.toggle(false)
        if (!following) rack.cancelLook()
        dt = time - rackAt
      }
    }
    const moving = rack.step(dt, blocked, false)
    if (!active && rack.time === 0) time = 0
    return moving || (active && time < aboardAt)
  }
  return {
    toggle,
    step,
    clear,
    finish,
    cancelLook,
    get active() {
      return active
    },
    get time() {
      return rack.time
    },
    get closeUp() {
      return rack.closeUp
    },
    get passenger() {
      return time
    },
    get boarding() {
      return active && time < aboardAt
    },
    get following() {
      return following && this.boarding
    },
    get caption() {
      if (this.boarding) return caption(time)
      if (active && rack.time === rackDuration) return '2 bikes · 2 helmets · Ready to ride'
      return rack.caption
    },
  }
}
