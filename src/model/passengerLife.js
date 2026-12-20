import { ease } from '../rack.js'
import { highwayRate, startAt } from '../drive/entrance.js'

const { sin } = Math
const band = (t, a, b, c, d) => ease(t, a, b) * (1 - ease(t, c, d))

// Each glance has a distinct turn, hold and return, in real seconds.
// Turn toward the dashboard lens, side window, driver or lap. A positive
// pitch lowers the chin. The eyes find the target before the shoulders move.
const glances = [
  // start, turn, hold, return, yaw, pitch, tilt
  [1.96, 0.47, 1.14, 0.62, 0.604, 0.061, -0.052],
  [5.95, 0.81, 1.96, 0.78, -0.55, -0.058, 0.033],
  [12.55, 0.65, 0.78, 0.68, 0.86, 0.024, -0.024],
  [16.35, 0.54, 0.96, 0.64, 0.29, 0.242, 0.043],
  [20.14, 0.42, 0.82, 0.59, 0.594, 0.079, 0.045],
  [25.54, 0.82, 2.22, 0.84, -0.63, -0.032, -0.023],
  [31.34, 0.61, 0.92, 0.72, 0.87, 0.019, -0.054],
  [37.74, 0.49, 1.36, 0.75, 0.605, 0.056, -0.038],
  [43.15, 0.56, 1.12, 0.67, -0.45, -0.086, 0.012],
  [49.34, 0.52, 0.91, 0.74, 0.37, 0.198, -0.032],
  [54.06, 0.57, 1.14, 0.69, 0.78, 0.046, 0.039],
  [58.58, 0.74, 2.16, 0.86, -0.59, 0.02, 0.048],
  [64.32, 0.5, 0.86, 0.69, 0.6, 0.085, 0.057],
]
const blinks = [1.65, 4.27, 8.67, 11.44, 11.75, 16.23, 19.88, 25.56, 29.24, 32.85, 38.16]
const still = {
  yaw: 0,
  tilt: 0,
  pitch: 0,
  twist: 0,
  lean: 0,
  eyes: 0,
  blink: 0,
  raise: 0,
  sweep: 0,
  tuck: 0,
  sway: 0,
  breathe: 0,
  settle: 0,
  smile: 0,
}

export function passengerLife(drive) {
  if (!drive || drive.reduced) return still
  const { intro } = drive
  const seconds = drive.elapsed / highwayRate
  const parking = intro?.parking
  // A stopped trip clock must not freeze a hand at the temple during Park.
  const road = parking ? 1 - ease(intro.clock, 0, 1.35) : 1
  const t = seconds % 69.5
  // Ease the idle motion between the dialogue and drive clocks. The latter
  // stops while the driver speaks, and both freeze when paused.
  const dialogue = !intro ? 0 : parking ? 1 - road : 1 - ease(intro.time, startAt, startAt + 1.5)
  const sample = (fn) =>
    dialogue ? (1 - dialogue) * fn(seconds) + dialogue * fn(intro.clock) : fn(seconds)
  const active = intro ? ease(intro.time, 0, 1.4) : ease(seconds, 0, 0.53)
  const greeting = intro ? band(intro.time, 1.96, 4.8, 5.96, startAt) : 0
  const watch = parking ? greeting * (1 - road) : greeting
  const breathe = active * sample((c) => sin(c * 1.54 + 0.32 * sin(c * 0.82)))
  let yaw = 0.53 * watch,
    pitch = 0,
    tilt = 0,
    smile = 0.55 * watch,
    eyes = 0.48 * watch
  for (const [start, turn, hold, back, y, p, r] of glances) {
    if (t < start - 0.16 || t > start + turn + hold + back) continue
    const dt = t - start,
      end = turn + hold
    const look = band(dt, 0, turn, end, end + back) * road
    yaw += y * look
    tilt += r * look
    pitch += p * look
    const focus = band(dt, -0.16, 0.08, end - 0.11, end + 0.14) * road
    eyes += y * (focus * 1.5 - look * 0.67)
    // Let a little smile follow eye contact, with a soft tilt on the return.
    if (y > 0.5) {
      const warm = band(dt, 0.16, turn + 0.25, end + 0.09, end + back) * road
      smile += (y > 0.7 ? 0.83 : 0.66) * warm
      tilt += Math.sign(r) * 0.042 * warm
      pitch += 0.042 * band(dt, end - 0.16, end + 0.14, end + 0.19, end + back) * road
    }
  }
  // Start moving the lock as the fingertips arrive, then let it settle
  // behind the ear while the hand returns to the lap.
  let raise = 0,
    sweep = 0,
    tuck = 0
  for (const start of [9.61, 34.02, 46.02]) {
    const u = t - start
    if (u < 0 || u > 4.5) continue
    raise = band(u, 0, 0.76, 1.49, 2.41) * road
    sweep = ease(u, 0.76, 1.44)
    tuck = band(u, 0.83, 1.49, 2.09, 4.5) * road
  }
  const settle = active * sample((c) => 0.5 * sin(0.68 * c) + 0.5 * sin(1.33 * c))
  // Small changes in posture continue between looks. Let the shoulders
  // follow the head without pulling the lap belt off the seat.
  return {
    yaw: yaw * 0.86 + 0.056 * raise + 0.044 * settle,
    twist: yaw * 0.14 + 0.024 * settle,
    tilt: tilt - 0.055 * raise + 0.022 * settle,
    pitch: pitch + 0.114 * raise + 0.017 * settle,
    lean: 0.028 * raise + 0.014 * settle,
    eyes: Math.max(-1, Math.min(1, eyes + 0.094 * sample((c) => sin(2.13 * c)) * active)),
    blink: sample(blinkAt) * active,
    raise,
    sweep,
    tuck,
    breathe,
    settle,
    smile,
    sway: -0.27 * yaw + 0.16 * raise + 0.07 * breathe,
  }
}

// Quick close, slower release. A mild time variation breaks up the rhythm
// without introducing random changes across paused frames or camera cuts.
function blinkAt(clock) {
  const t = (clock + 0.21 * sin(0.9 * clock)) % 40.3
  for (const at of blinks) {
    const dt = t - at
    if (dt > -0.084 && dt < 0.148) return band(dt, -0.084, -0.009, 0.02, 0.148)
  }
  return 0
}
