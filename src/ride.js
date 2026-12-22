import { bikeSequence, ease, rackDuration, panDuration } from './rack.js'

// The same clock drives the panels, hand contacts, sound and camera. The
// seated pose stays at aboardAt during Drive. Removal advances past that pose.
export const approachTime = panDuration + 4.2
export const aboardAt = approachTime + 5.9
// The exit finishes only once she has shut the rear door and walked
// clear with both helmets, even if a manual orbit temporarily hides her.
const audibleUntil = 11.65
const exitRate = 1.1
export const awayAt = 24
export const steps = [
  -4.06, -3.6, -3.14, -2.68, -2.22, -1.76, -1.3, -0.84, -0.38, 0.08, 0.49, 0.92, 1.96, 2.31, 2.67,
  3.01, 3.48, 3.94,
]
export const exitSteps = [
  2.41,
  2.96,
  3.39,
  3.89,
  4.54,
  4.95,
  5.34,
  5.74,
  6.12,
  6.52,
  7.54,
  7.98,
  8.41,
  8.81,
  9.22,
  ...Array.from({ length: 34 }, (_, i) => 9.69 + 0.47 * i),
]
const hinges = [
  ['rearRight', 0.08, 0.72, 2.05, 2.79],
  ['frontRight', 2.97, 3.65, 4.88, 5.56],
]
export const passengerDoors = hinges.map(([key]) => key)
const exitDoor = [
  ['frontRight', 0.99, 1.78, 3.72, 4.45],
  ['rearRight', 5.14, 6.02, 8.71, 9.43],
]
export function ridePanels(t) {
  const opened = {}
  const leaving = t > aboardAt
  const clock = leaving ? t - aboardAt : t - approachTime
  for (const [key, a, b, c, d] of leaving ? exitDoor : hinges)
    opened[key] = ease(clock, a, b) - ease(clock, c, d)
  return opened
}
function playCues(sound, previous, t, leaving) {
  const rate = leaving ? exitRate : 1
  const crossed = (at) => {
    const cue = leaving ? at : approachTime + at
    return previous < cue && cue <= t
  }
  for (const [key, a, b, c, d] of leaving ? exitDoor : hinges) {
    if (crossed(a)) sound.panel(key, true, (b - a) / rate)
    if (crossed(c)) sound.panel(key, false, (d - c) / rate)
  }
  const beats = leaving ? exitSteps : steps
  beats.forEach((at, i) => {
    if (!crossed(at) || (leaving && at > audibleUntil)) return
    sound.step(
      leaving
        ? Math.max(0, 4 - Math.floor(Math.max(0, i - 13) / 2))
        : Math.min(4, Math.floor(i / 2)),
    )
  })
  if (crossed(leaving ? 6.8 : 1.53)) sound.helmets()
}

export function bikeOuting(camera, exitMark = () => 10.7) {
  const rack = bikeSequence(camera)
  let elapsed = 0,
    time = 0,
    active = false,
    instant = false,
    leaving = false
  function clear() {
    active = leaving = false
    elapsed = time = 0
    rack.clear()
  }
  function finish(reduced = false) {
    if (!active) return clear()
    if (!rack.active) rack.toggle(reduced)
    elapsed = time = aboardAt
    leaving = false
    rack.finish()
  }
  function leave() {
    leaving = true
    elapsed = 0
    if (rack.active) rack.toggle(false, instant, exitMark())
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
      rack.toggle(false, instant, aboardAt)
    } else if (!active && time === aboardAt) leave()
  }
  function step(dt, blocked, reduced, audio, inFrame) {
    if (reduced && !blocked) {
      finish(true)
      return false
    }
    if (!time && !active) return false
    if (blocked && (leaving || time < aboardAt)) return true
    if (leaving) {
      const previous = elapsed
      elapsed += dt * exitRate
      const exit = Math.min(awayAt, elapsed)
      time = aboardAt + exit
      if (audio) playCues(audio, previous, exit, true)
      const moving = rack.step(dt, false, false, elapsed)
      if (moving || exit < audibleUntil || (exit < awayAt && inFrame?.() !== false)) return true
      const restart = active
      clear()
      if (restart) toggle(false, instant)
      return restart
    }
    elapsed += dt
    if (time < aboardAt) {
      const previous = time
      time = Math.min(aboardAt, elapsed)
      if (audio) playCues(audio, previous, time, false)
    }
    // Continue the camera pullback after the passenger and straps settle.
    const moving = rack.step(dt, false, false, elapsed)
    if (!active && time === aboardAt) leave()
    return moving || time < aboardAt || leaving
  }
  return {
    toggle,
    step,
    get rackState() {
      if (leaving) return rack.time ? 'moving' : 'empty'
      if (time === aboardAt) return 'loaded'
      return time || active ? 'moving' : 'empty'
    },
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
    get passenger() {
      // Start her beyond the frame once the pan has cleared the foreground.
      return time > panDuration ? time : 0
    },
    get boarding() {
      return leaving || ((active || time > 0) && time < aboardAt)
    },
    controlsDoor(key) {
      return this.boarding && passengerDoors.includes(key)
    },
    get caption() {
      if (active && time === aboardAt && rack.time === rackDuration)
        return '2 bikes · 2 helmets · Ready to ride'
      return rack.caption
    },
  }
}
