import {
  gap,
  impactMph,
  sideMotion,
  sideVelocity,
  sideProfile,
  severeImpact,
} from './sideMotion.js'
import { programSettings } from './labPrograms.js'
import { structuralTests } from './structuralTests.js'
import { restraintTest } from './restraintTest.js'
import { preventionTests } from './preventionTests.js'
import { nightTest } from './nightTest.js'

export { severeImpact }

// Metres, seconds and m/s. The lab is a separate run, never a continuation
// of crash damage or velocity on the practice course.
export const labEntry = { x: -25, z: 12 }
export const labApproach = { x: labEntry.x + 11, z: labEntry.z }
export const garageWalls = [
  ...[-3.6, 3.6].map((offset) => ({
    x: labEntry.x - 4,
    z: labEntry.z + offset,
    length: 8,
    width: 0.8,
    yaw: 0,
  })),
  { x: labEntry.x - 7.75, z: labEntry.z, length: 0.5, width: 6.4, yaw: 0 },
]

export function enteringLab(car) {
  const dx = car.x - labEntry.x
  return (
    !car.parking &&
    car.speed > 0 &&
    Math.cos(car.yaw) > 0.4 &&
    dx <= 3.4 &&
    dx > -4 &&
    Math.abs(car.z - labEntry.z) <= 2.7
  )
}

export const towStart = 34
export const nose = 2.31
export const velocity = sideVelocity
const launchTime = (2 * (towStart - nose)) / velocity
export const contactTime = 3 + launchTime
// End of the engine-bay stroke at the default speed, before cabin folding.
export const maxCrush = 0.77
export const extraStroke = 0.86
export const pulse = (2 * maxCrush) / velocity
export const finish = contactTime + 7.4

export const minMph = 5
export const maxMph = 150
export function labSpeed(value) {
  return Number.isFinite(value) ? Math.max(minMph, Math.min(maxMph, Math.round(value))) : impactMph
}

export function frontalProfile(mph = impactMph) {
  const velocity = mph * 0.44704
  const peakCrush = maxCrush * Math.min(1, mph / impactMph) + extraStroke * severeImpact(mph)
  return { velocity, peakCrush, pulse: (2 * peakCrush) / velocity }
}

export function crushAtContact(time, mph = impactMph) {
  const { pulse, velocity } = frontalProfile(mph)
  const t = Math.max(0, Math.min(time, pulse))
  return velocity * 0.5 * (t + (pulse * Math.sin((Math.PI * t) / pulse)) / Math.PI)
}

// The rear axle lifts about the displaced front tires, then lands with
// one smaller bounce. Keep this transform shared with the cabin cameras.
export function frontalBody({ impactTime, mph = impactMph }) {
  const t = Math.max(0, impactTime)
  const load = severeImpact(mph)
  const dive = Math.min(1.35, mph / impactMph) * 0.057 * Math.sin(17 * t) * Math.exp(-5 * t)
  const hop = (start, span) => {
    const u = (t - start) / span
    return u > 0 && u < 1 ? 4 * u * (1 - u) : 0
  }
  const lift = load * (0.21 * hop(0.056, 0.49) + 0.036 * hop(0.546, 0.18))
  const pitch = dive + lift
  return {
    pitch,
    x: 0.46 * Math.sin(pitch),
    y: -0.28 * dive + (1.095 - 0.88 * load) * Math.sin(lift),
    lift,
  }
}

const protocols = {
  rollover: structuralTests,
  roof: structuralTests,
  restraint: restraintTest,
  front: preventionTests,
  rear: preventionTests,
  night: nightTest,
}

export function createCrashTest(run, side = 0, speed, variant) {
  if (typeof side === 'string') {
    const settings = programSettings(side, variant, speed)
    if (!settings) throw new RangeError('Unknown lab test')
    const test = { ...settings, run, side: 0, elapsed: 0, shot: 'auto', paused: false, crush: 0 }
    const { duration, eventTime, sample } = protocols[side](test)
    test.finish = 3 + duration
    test.eventTime = 3 + eventTime
    // Keep the sampler (including any precomputed physics frames) off the HUD.
    Object.defineProperty(test, 'sample', { value: sample })
    advanceCrashTest(test, 0)
    return test
  }
  const mph = labSpeed(speed)
  const profile = frontalProfile(mph)
  // Move the release point along the rail to preserve the countdown and
  // first-contact timestamp. Give fast side impacts time to slide to rest.
  const extra = side ? Math.max(0, sideProfile(mph).stopTime - 1.8) : 0
  const test = {
    run,
    side,
    elapsed: 0,
    shot: 'auto',
    mph,
    paused: false,
    ...profile,
    towStart: nose + 0.5 * profile.velocity * launchTime,
    finish: finish + extra,
  }

  advanceCrashTest(test, 0)
  return test
}

export function createLabPreview(run, mph, previous) {
  const test = createCrashTest(run, 0, previous?.program ? previous.impactMph : mph)
  test.impactMph = test.mph
  if (previous?.program) {
    test.lastProgram = previous.program
    test.lastVariant = previous.variant
    test.mph = previous.mph
  }
  test.phase = 'ready'
  test.arrival = 0
  return test
}

// Evaluate the full motion from one playhead. Playback slows on first
// contact and never advances the dummy or fragments on a different clock.
export function advanceCrashTest(test, dt) {
  if (test.paused) return
  if (test.phase === 'ready') {
    test.observerTime += dt
    test.arrival = Math.min(1, test.arrival + dt / 1.16)
    return
  }
  if (test.phase === 'result') {
    test.observerTime += dt
    return
  }
  evaluate(test, test.elapsed + dt)
}

// One frame is 1/60 s of playback, including the high-speed shot near
// first contact. Seeking evaluates every subsystem at the same instant.
export function seekCrashTest(test, elapsed) {
  if (test.phase === 'ready' || !Number.isFinite(elapsed)) return
  test.paused = true
  evaluate(test, elapsed)
}

function evaluate(test, elapsed) {
  const { mph, velocity, towStart, finish } = test
  test.elapsed = Math.min(finish, Math.max(0, elapsed))
  test.observerTime = test.elapsed
  const t = test.elapsed - (test.eventTime ?? contactTime)
  test.count = Math.max(0, 3 - Math.floor(test.elapsed))
  test.phase = test.count
    ? 'countdown'
    : t < 0
      ? 'launch'
      : test.elapsed < finish
        ? 'impact'
        : 'result'
  if (test.program) {
    const motion = test.sample(Math.max(0, test.elapsed - 3))
    test.motion = motion
    test.speed = test.count ? 0 : motion.speed
    test.rate = test.count ? 1 : (motion.rate ?? 1)
    test.impactTime = t
    test.report = motion.report
    test.roll = motion.roll ?? 0
    test.yaw = motion.yaw ?? 0
    // Moving station coordinates in the hall. Keep the maneuver within
    // the long axis and clear of the barrier and the observation deck.
    const station = test.program === 'rollover' ? 45 : test.program === 'front' ? 62 : 5.7
    test.x = station - motion.distance
    return
  }
  test.rate = t < 0 ? 1 : t < 3.6 ? 0.05 : t < 6 ? 0.25 : 1
  test.impactTime = t < 0 ? t : t < 3.6 ? t / 20 : t < 6 ? 0.18 + (t - 3.6) / 4 : 0.78 + (t - 6)
  if (test.side) {
    Object.assign(test, sideMotion(test.impactTime, test.side, mph))
    const duration = Math.max(0, Math.min(launchTime, test.elapsed - 3))
    const runup = 0.5 * velocity * launchTime
    test.travel = runup * (duration / launchTime) ** 2 + test.advance
    if (t < 0) {
      test.speed = (velocity * duration) / launchTime
      test.strikerZ = test.side * (gap + runup - test.travel)
    }
    return
  }
  if (t < 0) {
    const travel = Math.max(0, test.elapsed - 3)
    test.speed = (velocity * travel) / launchTime
    test.x = towStart - 0.5 * test.speed * travel
    test.crush = 0
    return
  }
  Object.assign(test, frontalMotion(test.impactTime, test))
}

// Sample the same compression and rebound for the renderer and the four
// seat traces. Here time is physical time since contact, independent of FPS.
export function frontalMotion(time, { mph, pulse, velocity, peakCrush }) {
  if (time < pulse) {
    const angle = (Math.PI * time) / pulse
    const speed = velocity * 0.5 * (1 + Math.cos(angle))
    const crush = crushAtContact(time, mph)
    return { speed, crush, x: nose - crush }
  }
  const u = Math.min(1, (time - pulse) / 0.68)
  // Additional body collapse is plastic. Only the initial stroke unloads.
  const elasticStroke = Math.min(maxCrush, peakCrush)
  const rebound = (0.35 * elasticStroke) / maxCrush
  const x = nose - peakCrush + rebound * u * u * (3 - 2 * u)
  const crush = Math.max(
    nose - x,
    peakCrush - elasticStroke * (0.048 / maxCrush) * (1 - Math.exp(-24 * u)),
  )
  const speed = u === 1 ? 0 : (-rebound * 6 * u * (1 - u)) / 0.68
  return { speed, crush, x }
}
