import { advanceDynamics } from './vehicleDynamics.js'

const clamp = (t) => Math.min(1, Math.max(0, t))
const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t))
const mix = (a, b, f) => a + (b - a) * f

// Educational load case, not measured vehicle data. Use the track of the
// rendered wheels, with a higher CG for the ballasted stability test.
const track = 1.61
const cg = 0.685
const ssf = track / (2 * cg)
const liftCriterion = 0.0508

// NHTSA-inspired fishhook. Run the existing tire solver on a fixed clock
// and model the body as a damped roll mode excited by lateral acceleration.
// The first roll-rate zero crossing triggers the steering reversal. Recovery
// and braking are shortened to stay inside the simulation hall.
function fishhook(mph) {
  const entry = mph * 0.44704
  const runup = 3.4
  const entryX = (runup * entry) / 2
  const brakeAt = 2.3
  const rate = 1 / 3
  const dt = 1 / 240
  const steerLimit = 0.065 // rad at road wheels, reduced for the indoor course
  const slew = (720 * Math.PI) / (180 * 15) // handwheel deg/s, assumed 15:1 rack
  const frequency = 5.8 // rad/s
  const car = { speed: entry, yawRate: 0, lateralSpeed: 0, slip: 0 }
  const frames = []
  const stroke = (elapsed, amount) => Math.min(amount * steerLimit, Math.max(0, elapsed * slew))
  let turnBack = Infinity,
    velocity = 0,
    transfer = 0
  let distance = entryX,
    lateral = 0,
    yaw = 0,
    peak = 0,
    peakG = 0
  const gates = [
    [entryX - 9, 0],
    [entryX, 0],
  ]
  for (let i = 0; ; i++) {
    const t = i * dt
    // Unload the inside suspension before either tire leaves the ground.
    // Above static balance the extra rotation is about the outside wheels.
    const lift = Math.max(0, Math.abs(transfer) - ssf) * 0.89
    const lean = Math.min(Math.abs(transfer), ssf) * 0.092 + Math.asin(lift / track)
    const roll = -Math.sign(transfer) * lean
    car.steer =
      stroke(t, 1) -
      stroke(t - turnBack, 2) +
      stroke(t - turnBack - 1, 1.32) -
      stroke(t - turnBack - 1.55, 0.32)
    frames.push({
      distance,
      lateral,
      speed: car.speed,
      yaw,
      steer: car.steer,
      slip: car.slip,
      roll,
      lift,
      lateralG: car.lateralG ?? 0,
    })
    if (lean > Math.abs(frames[peak].roll)) peak = i
    if (distance >= gates.at(-1)[0] + 6) gates.push([distance, lateral])
    if (!car.speed) break
    const v = car.speed
    car.speed = Math.max(0, v - dt * (t < brakeAt ? 0.8 : 8.3))
    const step = advanceDynamics(car, v, dt)
    const mid = yaw + step.turn / 2
    const forward = (dt * (v + car.speed)) / 2
    distance += forward * Math.cos(mid) - step.lateral * Math.sin(mid)
    lateral += forward * Math.sin(mid) + step.lateral * Math.cos(mid)
    yaw += step.turn
    const damping = t < brakeAt ? 0.17 : 0.55
    velocity += dt * frequency * (frequency * (car.lateralG - transfer) - 2 * damping * velocity)
    transfer += velocity * dt
    if (velocity < 0 && turnBack === Infinity) turnBack = t + dt
    peakG = Math.max(peakG, Math.abs(car.lateralG))
  }
  const max = frames[peak]
  const report = {
    title:
      max.lift >= liftCriterion
        ? 'Two-wheel tip-up'
        : max.lift
          ? 'Partial lift'
          : 'Wheels grounded',
    rows: [
      ['Entry speed', mph + ' mph'],
      ['Static stability factor', ssf.toFixed(2)],
      ['Peak lateral load', peakG.toFixed(2) + ' g'],
      ['Peak roll', ((Math.abs(max.roll) * 180) / Math.PI).toFixed(1) + '°'],
      ['Two-wheel lift', Math.round(max.lift * 1000) + ' mm'],
    ],
    note: 'Ballasted model with a 1.61 m track and 0.685 m center of gravity. Tip-up requires both inside wheels to rise 50.8 mm.',
  }
  const braking = runup + brakeAt / rate
  const stop = braking + (frames.length - 1) * dt - brakeAt
  function phase(t, time, lift) {
    if (t >= stop) return 'Stopped'
    if (t >= braking) return 'Braking'
    if (lift >= liftCriterion) return 'Two-wheel tip-up'
    if (lift > 0) return 'Wheel lift'
    if (time < turnBack) return 'Turn in'
    if (time < turnBack + 1) return 'Steering reversal'
    return 'Recovery'
  }
  function sample(t) {
    if (t < runup) {
      const u = clamp(t / runup)
      return {
        distance: entryX * u * u,
        speed: entry * u,
        lateral: 0,
        yaw: 0,
        lift: 0,
        roll: 0,
        slip: 0,
        steer: 0,
        lateralG: 0,
        gates,
        report,
        status: 'Approach',
        reading: 'SSF ' + ssf.toFixed(2),
      }
    }
    const time = t < braking ? (t - runup) * rate : brakeAt + t - braking
    const index = Math.min(time / dt, frames.length - 1)
    const i = Math.floor(index)
    const a = frames[i],
      b = frames[i + 1] ?? a
    const motion = {}
    for (const key of Object.keys(a)) motion[key] = mix(a[key], b[key], index - i)
    const { roll, lift } = motion
    return {
      ...motion,
      gates,
      report,
      status: phase(t, time, lift),
      rate: t < braking ? rate : 1,
      braking: t >= braking && t < stop,
      heave: 0.5 * lift,
      pitch: 0.033 * smooth((t - braking) / 0.3) * smooth((stop - t) / 0.26),
      reading:
        lift > 0
          ? Math.round(lift * 1000) + ' mm lift'
          : ((Math.abs(roll) * 180) / Math.PI).toFixed(1) + '° roll',
    }
  }
  return { eventTime: runup + (peak * dt) / rate, duration: stop + 0.6, sample }
}

// Legacy IIHS-style press. Stroke is normal to the platen. The two local
// force drops represent yield at different stages, not measured crash data.
export const roofStroke = 0.127
export const approachGap = 0.32
const loadCurve = [
  [0, 0],
  [8, 3],
  [20, 20],
  [35, 36],
  [48, 31],
  [75, 58],
  [101, 82],
  [120, 78],
  [127, 80],
]
const weight = (1750 * 9.81) / 1000 // illustrative curb weight in kN

function roofPress() {
  const eventTime = 2
  const loaded = eventTime + roofStroke / 0.005 / 5 // 5x playback of a 5 mm/s stroke
  const release = loaded + 0.6
  const peak = loadCurve.reduce((a, b) => (b[1] > a[1] ? b : a))
  const report = {
    title: 'Roof load profile',
    rows: [
      ['Peak force', peak[1] + ' kN'],
      ['Stroke at peak', peak[0] + ' mm'],
      ['Strength / weight', (peak[1] / weight).toFixed(2) + '×'],
      ['Total stroke', '127 mm'],
    ],
    note: 'Legacy press simulation with 25° roll and 5° pitch. Illustrative load curve and 1,750 kg curb mass.',
  }
  function phase(t, retreat) {
    if (t < eventTime) return 'Positioning platen'
    if (t < loaded) return 'Compressing roof · 5×'
    if (t < release) return 'Holding load'
    return retreat < 1 ? 'Retracting platen' : 'Residual crush'
  }
  function sample(t) {
    const retracting = t >= release
    const depth = clamp((t - eventTime) / (loaded - eventTime))
    const retreat = smooth((t - release) / 1.5)
    const advance = approachGap * smooth(t / eventTime) + roofStroke * depth
    const press = (advance / (approachGap + roofStroke)) * (1 - retreat)
    const mm = depth * 127
    const i = Math.max(
      1,
      loadCurve.findIndex(([x]) => x >= mm),
    )
    const [x0, f0] = loadCurve[i - 1],
      [x1, f1] = loadCurve[i]
    // Release elastic deflection as the hydraulics unload, retaining the crease.
    const rebound = Math.min(0.012, retreat * (approachGap + roofStroke))
    const crush = depth - rebound / roofStroke
    const force = mix(f0, f1, (mm - x0) / (x1 - x0)) * (1 - rebound / 0.012)
    return {
      distance: 0,
      speed: 0,
      press,
      crush,
      force,
      retracting,
      report,
      status: phase(t, retreat),
      rate: t >= eventTime && t < loaded ? 5 : 1,
      reading: Math.round(crush * 127) + ' mm · ' + force.toFixed(1) + ' kN',
    }
  }
  return { duration: release + 2.2, eventTime, sample }
}

export function structuralTests(test) {
  return test.program === 'roof' ? roofPress() : fishhook(test.mph)
}
