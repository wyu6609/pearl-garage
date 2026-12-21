const wheelbase = 2.69
const maxForward = 43 * 0.44704
const maxReverse = 12 * 0.44704
const clamp = (v) => Math.max(-1, Math.min(1, v))
const approach = (from, to, dt, rate) => from + (to - from) * (1 - Math.exp(-rate * dt))

export function createFreeDrive() {
  return {
    x: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    distance: 0,
    steer: 0,
    brake: false,
    reverse: false,
    throttle: 0,
    pitch: 0,
    roll: 0,
    shiftDelay: 0,
  }
}

function integrate(car, dt, forward, right) {
  const v = car.speed
  const speed = Math.abs(v)
  const direction = Math.sign(forward)
  const pedal = Math.abs(forward)
  const opposing = direction * v < 0
  const wantsReverse = direction < 0
  const changing = direction !== 0 && wantsReverse !== car.reverse
  car.shiftDelay = Math.max(0, car.shiftDelay - dt)
  car.brake = opposing || (changing && car.shiftDelay > 0)
  if (car.brake || !direction) {
    // Brake to a complete stop before shifting. Releasing either control coasts.
    const decel = car.brake ? 2.8 + 4.8 * pedal : 1.55 + 0.065 * speed
    car.throttle = 0
    car.speed = speed <= dt * decel ? 0 : Math.sign(v) * (speed - dt * decel)
    if (opposing && !car.speed) car.shiftDelay = 0.18
  } else {
    car.reverse = wantsReverse
    const limit = car.reverse ? maxReverse : maxForward
    const target = pedal * limit
    const demand = speed <= target ? pedal : 0
    car.throttle = approach(car.throttle, demand, dt, 9)
    const accel = car.reverse ? 3.1 : 4.6 - (1.8 * speed) / limit
    const change = speed < target ? accel * car.throttle : -2.5
    const next =
      speed < target ? Math.min(target, speed + dt * change) : Math.max(target, speed + dt * change)
    car.speed = direction * next
  }

  // Limit cornering acceleration at speed, keeping full lock for parking.
  const curvatureLimit = Math.min(1 / 4.75, 5.8 / Math.max(1, speed * speed))
  const steer = -right * Math.atan(wheelbase * curvatureLimit)
  car.steer = approach(car.steer, steer, dt, right ? 6.8 : 10)
  if (Math.abs(car.steer) < 1e-6) car.steer = 0
  const curvature = Math.tan(car.steer) / wheelbase
  const travel = ((v + car.speed) * dt) / 2
  const halfTurn = (travel * curvature) / 2
  const mid = car.yaw + halfTurn
  const c = Math.cos(mid),
    s = Math.sin(mid)
  // Trace the rear axle's arc, then rotate the 1.345 m offset to body centre.
  const arc = halfTurn ? (travel * Math.sin(halfTurn)) / halfTurn : travel
  const swing = wheelbase * Math.sin(halfTurn)
  car.x += -arc * c + swing * s
  car.z += arc * s + swing * c
  car.yaw += 2 * halfTurn
  car.distance += travel
  car.pitch = approach(car.pitch, (-0.0036 * (car.speed - v)) / dt, dt, 8)
  car.roll = approach(car.roll, -0.006 * speed * speed * curvature, dt, 7)
}

export function stepFreeDrive(car, dt, forward = 0, right = 0) {
  if (!(dt > 0 && Number.isFinite(dt))) return car
  const steps = Math.ceil(dt * 120)
  for (let i = 0; i < steps; i++) integrate(car, dt / steps, clamp(forward), clamp(right))
  return car
}
