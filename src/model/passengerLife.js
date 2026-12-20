import { ease } from '../rack.js'
import { highwayRate, startAt } from '../drive/entrance.js'

const { sin } = Math
const band = (t, a, b, c, d) => ease(t, a, b) * (1 - ease(t, c, d))

// Each glance has a distinct turn, hold and return, in real seconds.
// Turn toward the dashboard lens, side window, driver or lap. A positive
// pitch lowers the chin. The eyes find the target before the shoulders move.
const glances = [
  // start, turn, hold, return, yaw, pitch, tilt
  [0.22, 0.48, 0.45, 0.5, -0.29, -0.043, 0.053],
  [1.86, 0.53, 1.18, 0.67, 0.604, 0.061, -0.052],
  [6.03, 0.81, 1.96, 0.78, -0.67, -0.058, 0.05],
  [12.55, 0.65, 1.17, 0.77, 1.03, 0.012, -0.044],
  [16.35, 0.54, 0.96, 0.64, 0.29, 0.242, 0.043],
  [20.14, 0.42, 0.82, 0.59, 0.594, 0.079, 0.045],
  [22.48, 0.58, 0.61, 0.48, 0.95, -0.035, -0.065],
  [25.54, 0.82, 2.22, 0.84, -0.63, -0.032, -0.023],
  [31.34, 0.61, 0.92, 0.72, 0.87, 0.019, -0.054],
  [37.74, 0.49, 1.36, 0.75, 0.605, 0.056, -0.038],
  [40.75, 0.46, 0.54, 0.58, 0.96, -0.018, 0.028],
  [43.15, 0.56, 1.12, 0.67, -0.45, -0.086, 0.012],
  [49.34, 0.52, 0.91, 0.74, 0.37, 0.198, -0.032],
  [54.06, 0.57, 1.14, 0.69, 0.78, 0.046, 0.039],
  [58.58, 0.74, 2.16, 0.86, -0.59, 0.02, 0.048],
  [64.32, 0.5, 0.86, 0.69, 0.6, 0.085, 0.057],
]
const blinks = [
  1.65, 4.27, 6.21, 8.67, 11.44, 11.79, 15.66, 19.88, 22.71, 25.56, 29.24, 32.85, 35.74, 38.16,
]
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
  comb: 0,
  play: 0,
  curl: 0,
  cheek: 0,
  leanForward: 0,
  chuckle: 0,
  sway: 0,
  breathe: 0,
  settle: 0,
  smile: 0,
}

// The dash lens is closer to the passenger in portrait. The side glance
// aims farther across, at the driver looking over from the seated eye.
const gazes = {
  dash: [0.565, 0.026, 0.13],
  phone: [0.68, 0.107, 0.26],
  side: [1.16, -0.056, 0.95],
}
export function noticeCamera(drive, lens) {
  if (drive.paused || drive.intro) return
  const at = drive.elapsed / highwayRate
  // Repeated taps and small drags shouldn't keep restarting the gesture.
  if (drive.passengerLook && at - drive.passengerLook.at < 8) return
  drive.passengerLook = { at, lens }
}

export function passengerLife(drive) {
  if (!drive) return still
  const { intro } = drive
  const seconds = drive.elapsed / highwayRate
  const parking = intro?.parking
  // A stopped trip clock must not freeze a hand at the temple during Park.
  const road = parking ? 1 - ease(intro.clock, 0, 1.35) : 1
  // Keep the passenger alive during a reduced-motion drive. Use slower
  // hand movements and smaller head turns without moving the camera.
  const tempo = drive.reduced ? 0.76 : 1
  const range = drive.reduced ? 0.64 : 1
  const t = (seconds * tempo) % 69.5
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
  // Alternate a short tuck behind the ear with smoothing a longer
  // section of hair over her shoulder. The loose lock follows the fingers.
  let raise = 0,
    sweep = 0,
    tuck = 0,
    comb = 0
  for (const [start, long] of [
    [4.12, true],
    [9.61],
    [23.97, true],
    [34.02],
    [46.02],
    [56.1, true],
  ]) {
    const u = t - start
    if (u < 0 || u > 4.5) continue
    raise = band(u, 0, 0.76, long ? 1.87 : 1.53, long ? 2.82 : 2.5) * road
    sweep = ease(u, 0.76, 1.44)
    comb = long ? ease(u, 1.02, 1.97) : 0
    tuck = band(u, 0.83, 1.49, 2.13, 4.5) * road
  }
  // Follow a passenger-side voice or turn to share a laugh with the driver.
  // The reaction ends before the caption clears, even on a short line.
  let chuckle = 0
  const line = drive.remark
  if (line) {
    const u = (drive.elapsed - line.start) / highwayRate
    const length = (line.until - line.start) / highwayRate
    const listen = band(u, 0.22, 0.92, length - 1, length - 0.12) * road
    const look = line.pan ? -Math.sign(line.pan) * 0.72 : 1.02
    const reaction = listen * (1 - raise * 0.72)
    yaw += (look - yaw) * reaction
    eyes += (look - eyes) * reaction
    if (!line.pan) {
      chuckle = band(u, length - 1.72, length - 1.26, length - 0.56, length - 0.14) * road
      smile += (1 - smile) * chuckle
      pitch += 0.056 * sin(u * 13) * chuckle
    }
  }
  // Occasionally rest her cheek in her right hand or roll a loose lock
  // of hair between the fingers of her left. Keep each arm's motion distinct.
  const cheek =
    (band(t, 14.87, 15.74, 18.05, 18.98) +
      band(t, 42.62, 43.58, 44.98, 45.9) +
      band(t, 59.3, 60.14, 62.49, 63.4)) *
    road
  let play = Math.max(
    band(t, 0.56, 1.35, 2.93, 3.9),
    band(t, 19.53, 20.32, 22.23, 23.19),
    band(t, 28.9, 29.86, 31.25, 32.47),
    band(t, 38.11, 39.03, 40.52, 41.5),
    band(t, 51.15, 52.06, 53.95, 55.06),
    band(t, 64.4, 65.38, 67.58, 68.61),
  )
  let blink = sample(blinkAt) * active
  const action = drive.passengerLook
  if (action) {
    const u = (seconds - action.at) * tempo
    // A short natural action is visible even when the view opens in a gap.
    play = Math.max(play, band(u, 0.58, 1.49, 2.46, 3.24) * (1 - cheek))
    if (u >= 0 && u < 3.25) {
      const [target, chin, gaze] = gazes[action.lens]
      const turn = band(u, 0.31, 1.03, 2.19, 3.16) * road
      const nod = band(u, 1.23, 1.53, 1.61, 1.96)
      // Eyes lead the head. Blend from the current pose, including if
      // she was already looking out of the window when the view changed.
      eyes += (gaze - eyes) * band(u, 0.13, 0.37, 2.02, 2.55) * road
      yaw += (target - yaw) * turn
      pitch += (chin + 0.084 * nod - pitch) * turn
      tilt += (-0.095 + 0.034 * nod - tilt) * turn
      smile += (0.98 - smile) * band(u, 0.63, 1.23, 2.28, 3.25) * road
      blink = Math.max(blink, band(u, 0.24, 0.328, 0.396, 0.545) * road)
    }
  }
  play *= road * (1 - raise)
  const curl = (0.5 + 0.36 * sin(6.5 * t) + 0.14 * sin(10.1 * t)) * play
  // Shift her weight between the seat back and the armrest. Separate
  // these slower movements from eye movements and the breathing rhythm.
  const stretch =
    band(t, 6, 7.26, 8.52, 9.58) +
    band(t, 25.5, 26.9, 28.12, 29.51) +
    band(t, 47.85, 49.33, 50.23, 51.75)
  const leanForward = range * (0.104 * stretch * road + 0.094 * cheek + 0.027 * play)
  const settle = active * sample((c) => 0.5 * sin(0.68 * c) + 0.5 * sin(1.33 * c))
  // Small searches along the horizon, with a little body movement
  // under braking and in bends. All use simulation time so Pause holds.
  const scan = active * sample((c) => 0.083 * sin(1.86 * c) + 0.041 * sin(3.14 * c + 0.85))
  const turn = Math.max(-0.12, Math.min(0.12, drive.yaw || 0)) * road
  const braking = (drive.brake || 0) * road
  const shift = scan * (1 - Math.min(0.9, Math.abs(yaw) * 1.38))
  // Small changes in posture continue between looks. Let the shoulders
  // follow the head without pulling the lap belt off the seat.
  return {
    yaw: range * (yaw * 0.76 + 0.042 * raise + shift + 0.041 * settle + 0.34 * turn),
    twist: range * (yaw * 0.24 + 0.043 * settle),
    tilt:
      range * (tilt - 0.066 * raise + 0.046 * settle - 0.18 * shift - 0.1 * cheek + 0.064 * play),
    pitch: range * (pitch + 0.096 * raise + 0.041 * settle + 0.03 * braking) - 0.62 * leanForward,
    lean: range * (0.032 * raise + 0.036 * settle - 0.24 * turn - 0.016 * cheek + 0.032 * play),
    leanForward,
    cheek,
    play,
    curl,
    chuckle,
    eyes: Math.max(-1, Math.min(1, eyes + 0.17 * sample((c) => sin(2.13 * c)) * active)),
    blink,
    raise,
    sweep,
    tuck,
    comb,
    breathe,
    settle,
    smile,
    sway: range * (-0.33 * yaw - 0.62 * shift + 0.19 * raise + 0.09 * breathe),
  }
}

// Quick close, slower release. A mild time variation breaks up the rhythm
// without introducing random changes across paused frames or camera cuts.
function blinkAt(clock) {
  const t = (clock + 0.21 * sin(0.9 * clock)) % 40.3
  for (const at of blinks) {
    const dt = t - at
    if (dt > -0.099 && dt < 0.191) return band(dt, -0.099, -0.014, 0.047, 0.191)
  }
  return 0
}
