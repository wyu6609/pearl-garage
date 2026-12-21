import { makeSelector, selectorTravel, shiftDuration } from './model/selector.js'
import { moveOnCourse } from './practiceCourse.js'
import { advanceDynamics, maxBraking, steeringAngle, stopDynamics } from './vehicleDynamics.js'
import { stepSuspension } from './suspension.js'
export { wheelbase } from './vehicleDynamics.js'

const maxForward = 43 * 0.44704
const maxReverse = 12 * 0.44704
const searchRate = 8
export const gpsErrorFrame = 12
const clamp = (v) => Math.max(-1, Math.min(1, v))
const approach = (from, to, dt, rate) => from + (to - from) * (1 - Math.exp(-rate * dt))
const move = (from, to, step) => from + Math.max(-step, Math.min(step, to - from))

export function createFreeDrive() {
  return {
    free: true,
    elapsed: 0,
    gear: 'P',
    select: makeSelector(),
    courseTime: 0,
    contact: -1,
    hits: [],
    impact: null,
    knockedCones: new Set(),
    coneHits: new Map(),
    navigation: true,
    monitor: false,
    gpsTime: 0,
    x: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    yawRate: 0,
    lateralSpeed: 0,
    slip: 0,
    lateralG: 0,
    longitudinalG: 0,
    distance: 0,
    steer: 0,
    brake: false,
    brakeOnly: false,
    brakePressure: 0,
    brakeDemand: 0,
    transfer: 0,
    foot: 0,
    reverse: false,
    throttle: 0,
    pitch: 0,
    roll: 0,
    shiftDelay: 0,
  }
}

// The studio grid has no map coordinates. Only run the simulated search
// while the screen is visible, then leave the last frame on the display.
export function freeMapFrame(car) {
  if (car.parking || car.reverse || !car.navigation || (car.preset !== 'cabin' && !car.monitor))
    return null
  return car.reduced ? gpsErrorFrame : Math.min(gpsErrorFrame, Math.floor(car.gpsTime * searchRate))
}

export function beginFreePark(car) {
  if (car.parking) return car.parking
  car.monitor = false
  car.forward = car.right = car.shiftDelay = 0
  car.brakeOnly = false
  const speed = Math.abs(car.speed)
  car.parking = {
    elapsed: 0,
    initialSpeed: car.speed,
    initialSteer: car.steer,
    duration: speed ? Math.min(2.5, 0.5 + (2 * speed) / maxForward) : 0,
    stopped: !speed,
    rest: 0,
  }
  // Include one slow frame so the return to the garage never cuts through
  // the hand's release. A car already parked needs no second shift.
  car.parking.hold = car.gear !== 'P' || car.shift?.reach ? shiftDuration + 0.16 : 0.18
  if (!speed && !car.shift) car.reverse = false
  return car.parking
}

// Keep the brake-light signal immediate. The shoe has to release its current
// pad and cross the gap before it can put pressure on the other one.
function pedals(car, dt, pedal, demand) {
  if (car.brake) car.throttle = move(car.throttle, 0, dt * 24)
  else car.brakePressure = move(car.brakePressure, 0, dt * 16)
  if (!car.brakePressure && !car.throttle) {
    const t = move(car.transfer, Number(car.brake), dt / 0.14)
    car.transfer = t
    car.foot = t * t * (3 - 2 * t)
  }
  if (car.brake && car.foot === 1) car.brakePressure = move(car.brakePressure, pedal, dt * 12)
  if (!car.brake && !car.foot)
    car.throttle = demand ? approach(car.throttle, demand, dt, 9) : move(car.throttle, 0, dt * 12)
}

// A smooth stop with zero acceleration at both ends. The derivative drives
// pedal pressure, with a short hold after shifting to P.
function park(car, dt) {
  const p = car.parking
  p.elapsed += dt
  const t = p.elapsed >= p.duration - 1e-10 ? 1 : p.elapsed / p.duration
  const turn = Math.min(1, p.elapsed / 0.48)
  car.steer = p.initialSteer * (1 - turn) ** 2 * (1 + 2 * turn)
  car.speed = t === 1 ? 0 : p.initialSpeed * (1 - t) ** 2 * (1 + 2 * t)
  if (t === 1) {
    car.reverse = false
    p.stopped = true
    p.rest = Math.max(0, p.elapsed - p.duration)
  }
  const decel = p.stopped ? 0 : (6 * Math.abs(p.initialSpeed) * t * (1 - t)) / p.duration
  car.brake = car.shift ? car.gear !== 'P' : p.rest < 0.15 && (p.initialSpeed !== 0 || car.brake)
  pedals(car, dt, Math.min(1, 0.2 + decel / 14), 0)
}

function manual(car, dt, forward, right) {
  const v = car.speed
  const speed = Math.abs(v)
  const direction = Math.sign(forward)
  const pedal = car.brakeOnly ? 1 : Math.abs(forward)
  const opposing = direction * v < 0
  const wantsReverse = direction < 0
  const changing = direction !== 0 && wantsReverse !== car.reverse
  car.shiftDelay = Math.max(0, car.shiftDelay - dt)
  car.brake =
    car.brakeOnly || opposing || (changing && (car.shiftDelay > 0 || !!car.shift)) || car.holdForShift === true
  const limit = wantsReverse ? maxReverse : maxForward
  const target = pedal * limit
  pedals(car, dt, car.holdForShift ? 0.32 : pedal, speed <= target ? pedal : 0)
  // The control is the driver's brake command. Don't add the character's
  // foot animation time on top of the player's own reaction time.
  car.brakeDemand = opposing ? approach(car.brakeDemand, pedal, dt, 28) : 0
  if (car.brake || !direction) {
    // Brake to a complete stop before shifting. Releasing either control coasts.
    const coast = 1.55 + 0.065 * speed
    const decel = coast + (maxBraking - coast) * car.brakeDemand
    car.speed = speed <= dt * decel ? 0 : Math.sign(v) * (speed - dt * decel)
    if (opposing && !car.speed) car.shiftDelay = 0.18
  } else {
    car.reverse = wantsReverse
    const accel = car.reverse ? 3.1 : 4.6 - (1.8 * speed) / limit
    const change = speed < target ? accel * car.throttle : -2.5
    const next =
      speed < target ? Math.min(target, speed + dt * change) : Math.max(target, speed + dt * change)
    car.speed = direction * next
  }

  const steer = steeringAngle(speed, right)
  const unwind = Math.abs(steer) < Math.abs(car.steer) || car.steer * steer < 0
  car.steer = approach(car.steer, steer, dt, unwind ? 22 : 14)
  if (Math.abs(car.steer) < 1e-6) car.steer = 0
}

function integrate(car, dt, forward, right) {
  const v = car.speed
  if (car.parking) park(car, dt)
  else manual(car, dt, forward, right)
  const { turn, lateral } = advanceDynamics(car, v, dt)
  const travel = ((v + car.speed) * dt) / 2
  const halfTurn = turn / 2
  const mid = car.yaw + halfTurn
  const c = Math.cos(mid),
    s = Math.sin(mid)
  const arc = halfTurn ? Math.sin(halfTurn) / halfTurn : 1
  const blocked = moveOnCourse(
    car,
    arc * (-travel * c + lateral * s),
    arc * (travel * s + lateral * c),
    turn,
    travel,
    dt,
  )
  if (blocked) {
    car.speed = 0
    stopDynamics(car)
    if (car.parking) {
      car.parking.duration = car.parking.elapsed
      car.parking.stopped = true
      car.reverse = false
    }
  }
  stepSuspension(car, dt)
}

export function stepFreeDrive(car, dt, forward = 0, right = 0) {
  if (!(dt > 0 && Number.isFinite(dt))) return car
  const reverse = car.reverse
  const steps = Math.ceil(dt * 120)
  for (let i = 0; i < steps; i++) integrate(car, dt / steps, clamp(forward), clamp(right))
  if (reverse !== car.reverse) car.monitor = false
  if (freeMapFrame(car) !== null)
    car.gpsTime = Math.min(gpsErrorFrame / searchRate, car.gpsTime + dt)
  return car
}

// Sample the driver's inputs once per animation frame. The lower-level
// vehicle integrator handles braking and steering at 120 Hz. No wheel torque
// is applied until the physical selector reaches the requested position.
export function advanceFreeDrive(car, dt, forward = 0, right = 0) {
  // Space or two opposing keys apply the service brake, including at
  // rest. The lever never requests the opposite gear under this input.
  if (car.brakeOnly) forward = -Math.sign(car.speed)
  if (!car.speed) {
    if (car.parking) car.requestedGear = 'P'
    else if (forward) car.requestedGear = forward > 0 ? 'D' : 'R'
  }
  const target = car.requestedGear ?? car.gear
  car.shift = car.select(car)
  car.holdForShift = car.shift.travel !== selectorTravel(target)
  if (!car.holdForShift) car.gear = target
  const reverse = car.gear === 'R'
  if (reverse !== car.reverse) car.monitor = false
  car.reverse = reverse
  stepFreeDrive(car, dt, forward, right)
  // The deceleration can finish between display frames. Keep the reverse
  // feed alive through that stop until the lever actually leaves R.
  car.reverse = reverse
  car.elapsed += dt
  return car
}
