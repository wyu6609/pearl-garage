import { selectorPose, selectorTravel, shiftDuration, shiftEnd } from '../model/selector.js'
import { ease } from '../rack.js'
import { advance, coastToStop } from './trip.js'
import { jokes, farewells } from './lines.js'

// Pose markers are shared by the approach and the return. The visible
// clock keeps ticking during the dialogue so each clip gets its own timing.
export const seatedAt = 5.14
export const closeAt = 5.65
export const latchedAt = 6.51
export const startAt = 7.14
export const highwayAt = startAt + 2.16
const openAt = 3.24
const steps = [0.2, 0.58, 0.96, 1.34, 1.72, 3.73, 4.14]
const waveAt = 2.16
const finalBeat = 0.26
const brakingSeconds = 2.75
const gridAt = startAt + 0.28
const revealAt = startAt + 1.02
export const highwayRate = 1.38
export const parkedAt = brakingSeconds + shiftDuration
const farewellAt = parkedAt + startAt - waveAt
export const returnPan = 1.26
export const roadMix = (t, parking = false) =>
  parking ? ease(t, gridAt, highwayAt) : ease(t, revealAt, highwayAt)

// Integrate the road's smoothstep reveal so a frame spanning either end of
// the fade travels the same distance as several shorter frames. Only the
// simulation clock accelerates. Camera, voice and panel cues use real time.
function departureTime(t) {
  const duration = highwayAt - revealAt
  const u = Math.max(0, Math.min(1, (t - revealAt) / duration))
  const extra = duration * u ** 3 * (1 - 0.5 * u) + Math.max(0, t - highwayAt)
  return Math.max(0, t - startAt) + (highwayRate - 1) * extra
}

// Shuffle each scene independently, avoiding a repeat across refills.
function shuffled(lines) {
  let available = [],
    last
  return () => {
    if (!available.length) available = [...lines]
    const pool = available.filter((line) => line !== last)
    last = pool[Math.floor(Math.random() * pool.length)]
    available.splice(available.indexOf(last), 1)
    return last
  }
}
export const nextJoke = shuffled(jokes)
export const nextFarewell = shuffled(farewells)

function cueIndex(line, time) {
  let i = 0
  while (i + 1 < line.cues.length && line.cues[i + 1][0] <= time) i++
  return i
}

export function greeting(intro) {
  if (!intro?.speech) return ''
  const { line, speech } = intro
  if (speech.time > line.duration + finalBeat) return ''
  return line.cues[speech.index ?? cueIndex(line, speech.time)][1]
}

export function createEntrance(camera, positions, line = nextJoke()) {
  return { clock: 0, time: 0, line, camera: { ...camera }, initial: { ...positions } }
}

export function createParking(drive, camera, positions) {
  return {
    ...createEntrance(camera, positions, nextFarewell()),
    parking: true,
    time: highwayAt,
    speed: drive.speed,
    // The symmetric braking curve averages half the initial speed.
    stopDistance: drive.distance + 0.5 * drive.speed * brakingSeconds * highwayRate,
  }
}

// On departure the hatch latches first. On returning to an open trunk,
// tilt the rack out of the way before restoring the garage pose.
const parkTiltEnd = returnPan * 0.43
export function introRackTilt(intro) {
  if (!intro?.rackTilt) return 0
  return (
    intro.rackTilt *
    (intro.parking ? ease(-intro.time, 0, parkTiltEnd) : 1 - ease(intro.time, 0.8, 1.65))
  )
}

export function panelPose(intro, roadDoors) {
  const t = intro.time
  // Let open doors finish swinging shut during braking. The driver exit
  // then takes over, followed by restoration of the parked garage pose.
  if (intro.parking && t >= startAt && roadDoors) return roadDoors
  const opened = {}
  if (intro.parking && t <= 0) {
    for (const [key, amount] of Object.entries(intro.initial))
      opened[key] =
        amount * ease(-t, key === 'hatch' && intro.rackTilt ? parkTiltEnd : 0, returnPan)
  } else if (!intro.parking && t < 0.8) {
    for (const [key, amount] of Object.entries(intro.initial))
      opened[key] = amount * (1 - ease(t, 0, key === 'hatch' ? 0.8 : 0.58))
  } else {
    opened.frontLeft = ease(t, openAt, 3.98) - ease(t, closeAt, latchedAt)
  }
  return opened
}

function parkFrame(drive, dt) {
  const intro = drive.intro
  const { clock, speed } = intro
  const remaining = brakingSeconds - (clock - dt)
  if (remaining > 0) {
    // Keep the highway's approach rate, then brake to rest over the original
    // camera move. Changing rates on the first frame would jerk the scenery.
    const step = Math.min(dt, remaining) * highwayRate
    coastToStop(drive, step, Math.min(1, clock / brakingSeconds), speed)
    if (clock >= brakingSeconds) {
      intro.stopDistance = drive.distance
      drive.braking = false
      drive.pitch = 0
    }
  }
  if (clock < brakingSeconds) return highwayAt + ((startAt - highwayAt) * clock) / brakingSeconds
  // Leave the car stopped while the door, exit and walk play out.
  if (clock < parkedAt) return startAt
  if (clock < farewellAt) return startAt - (clock - parkedAt)
  return waveAt - Math.max(0, clock - farewellAt - intro.line.duration - finalBeat)
}

export function tickDrive(drive, dt, sound) {
  if (drive.paused || dt <= 0) return
  const intro = drive.intro
  if (!intro) return advance(drive, dt * highwayRate)
  const { time: previous, clock: before, line, parking } = intro
  if (intro.finished) return
  const cue = parking ? farewellAt : waveAt
  // Land exactly on the first syllable even if a slow frame spans the cue.
  // On slower phones the animation step is capped, but a playing voice
  // keeps advancing. Follow its clock for the captions, face and next movement.
  const played = intro.speech ? sound?.speechTime?.() : null
  const clock =
    played != null
      ? Math.max(before, cue + Math.min(line.duration, played))
      : before < cue
        ? Math.min(cue, before + dt)
        : before + dt
  intro.clock = clock
  const elapsed = clock - cue
  const t = parking
    ? parkFrame(drive, clock - before)
    : Math.min(clock, waveAt) + Math.max(0, elapsed - line.duration - finalBeat)
  intro.time = t
  // The driving clock freezes at zero speed. Use the boarding clock to
  // pull into D as the door latches and push into P after the car stops.
  const shiftTime = parking ? clock - brakingSeconds : t - startAt + shiftEnd
  const from = parking ? 'D' : 'P'
  const to = parking ? 'P' : 'D'
  const previousGear = intro.shift?.gear ?? from
  intro.shift = selectorPose(shiftTime, selectorTravel(from), selectorTravel(to), intro.shift)
  intro.shift.gear = shiftTime >= shiftEnd ? to : from
  if (previousGear !== intro.shift.gear) sound?.shift?.(to, drive.preset === 'cabin')
  intro.speech = null
  if (elapsed >= 0 && (parking ? t >= waveAt - 0.001 : t < 2.98)) {
    const index = cueIndex(line, elapsed)
    intro.speech = {
      time: elapsed,
      duration: line.duration,
      index,
      beat: elapsed - line.cues[index][0],
      split: line.cues.at(-1)[0],
      mouth: Number(line.mouth[Math.floor(elapsed * 25)] || 0) / 9,
    }
  }
  if (sound) {
    const crossed = parking ? (at) => previous > at && t <= at : (at) => previous < at && t >= at
    if (!parking && previous === 0) {
      for (const [key, amount] of Object.entries(intro.initial))
        if (amount > 0.02) sound.panel(key, false, key === 'hatch' ? 0.8 : 0.58)
    }
    steps.forEach((at, index) => {
      if (crossed(at)) sound.step(index)
    })
    if (before < cue && clock >= cue) sound.say(line, elapsed)
    if (parking) {
      if (crossed(latchedAt)) sound.panel('frontLeft', true, latchedAt - closeAt)
      if (crossed(3.98)) sound.panel('frontLeft', false, 3.98 - openAt)
    } else {
      if (crossed(openAt)) sound.panel('frontLeft', true, 3.98 - openAt)
      if (crossed(closeAt)) sound.panel('frontLeft', false, latchedAt - closeAt)
    }
  }
  if (parking) {
    if (previous > gridAt && t <= gridAt) drive.audio?.silenceRoad()
    if (t <= -returnPan) intro.finished = true
    return
  }
  if (t > startAt) advance(drive, departureTime(t) - departureTime(previous))
  if (t >= highwayAt) drive.intro = null
}
