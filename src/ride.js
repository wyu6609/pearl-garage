import { bikeSequence, ease, rackDuration } from './rack.js'

// The same clock drives the panels, hand contacts, sound and camera. The
// seated pose stays at aboardAt during Drive. Removal advances past that pose.
export const helloAt = 6.74
export const hello = { key: 'ride-hi', duration: 0.475, cues: [[0, 'Hi!']], passenger: true }
export const rackAt = 10.46
export const aboardAt = rackAt + 0.86
export const unloadAt = 6.98
export const awayAt = 11.4
export const steps = [
  0.04, 0.49, 0.94, 1.39, 1.84, 2.27, 2.64, 4.04, 4.47, 4.9, 5.33, 5.76, 6.19, 6.61, 7.86, 8.39,
  8.87,
]
export const exitSteps = [
  2.41,
  2.96,
  3.39,
  3.89,
  4.54,
  ...Array.from({ length: 16 }, (_, i) => 5.01 + 0.47 * i),
]
const hinges = [
  ['hatch', 0.33, 1.98, 4.91, 6.46],
  ['frontRight', 7.98, 8.73, 10, 10.75],
]
const exitDoor = [['frontRight', 0.99, 1.78, 3.72, 4.45]]
export function ridePanels(t) {
  const opened = { hatch: 0, frontRight: 0 }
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
    if (!crossed(at) || (leaving && at > unloadAt)) return
    sound.step(leaving ? Math.max(0, 4 - Math.floor(Math.max(0, i - 4) / 2)) : Math.min(4, i))
  })
  if (leaving) return
  if (crossed(3.12)) sound.helmets()
  if (crossed(helloAt)) sound.say(hello, t - helloAt)
}
function caption(t) {
  if (t < 2.64) return 'Two helmets for the ride'
  if (t < 4.14) return 'Stowing the helmets'
  if (t < 6.57) return 'Heading to the passenger side'
  if (t < 7.78) return '“' + hello.cues[0][1] + '”'
  if (t < 10) return 'Getting in'
  return 'Buckling up'
}

export function bikeOuting(camera) {
  const rack = bikeSequence(camera)
  let time = 0,
    active = false,
    following = false,
    leaving = false
  function cancelLook() {
    following = false
    rack.cancelLook()
  }
  function clear() {
    active = following = leaving = false
    time = 0
    rack.clear()
  }
  function finish(reduced = false) {
    if (!active) return clear()
    if (!rack.active) rack.toggle(reduced)
    time = aboardAt
    leaving = following = false
    rack.finish()
  }
  function leave() {
    rack.cancelLook()
    leaving = following = true
  }
  function toggle(reduced) {
    active = !active
    if (reduced) return finish(true)
    // A second tap while boarding queues the exit. Keep a single passenger
    // and finish her current movement before responding to a reversal.
    if (leaving) return
    if (!time) following = active
    else if (!active && time === aboardAt) leave()
  }
  function step(dt, blocked, reduced, audio) {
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
      // Hold the passenger-side shot as she leaves. The rack gets its
      // close-up only after the last step past the front of the car.
      if (exit < unloadAt) return true
      if (previous < unloadAt) {
        if (following) Object.assign(camera, { azimuth: -1.75, elevation: 0.15, zoom: 1 })
        if (rack.active) rack.toggle(false, -1)
        if (!following) rack.cancelLook()
        dt = exit - unloadAt
      }
      const moving = rack.step(dt, false, false)
      if (exit < awayAt || moving) return true
      const restart = active
      clear()
      if (restart) toggle(false)
      return restart
    }
    if (time < aboardAt) {
      const previous = time
      time = Math.min(aboardAt, time + dt)
      if (audio) playCues(audio, previous, time, false)
      if (time < rackAt) return true
      if (!active) {
        if (time === aboardAt) leave()
        return true
      }
      if (!rack.active) {
        if (following) Object.assign(camera, { azimuth: -1.94, elevation: 0.16, zoom: 1 })
        rack.toggle(false)
        if (!following) rack.cancelLook()
        dt = time - rackAt
      }
    }
    return rack.step(dt, blocked, false) || time < aboardAt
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
      return leaving || ((active || time > 0) && time < aboardAt)
    },
    get following() {
      return following && this.boarding
    },
    get caption() {
      if (leaving) {
        const t = time - aboardAt
        if (t < 0.92) return 'Unbuckling'
        if (t < 3.72) return 'Getting out'
        if (t < 4.46) return 'Closing the door'
        return t < unloadAt ? 'Walking away' : rack.caption
      }
      if (this.boarding) return caption(time)
      if (active && rack.time === rackDuration) return '2 bikes · 2 helmets · Ready to ride'
      return rack.caption
    },
  }
}
