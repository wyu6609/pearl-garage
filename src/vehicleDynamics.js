// Single-track model. Body speed is forward, lateral speed is left (+Z)
// and a positive yaw rate turns left. SI units throughout. Parameters are
// estimates for a front-heavy crossover, not measured Toyota tire data.
export const wheelbase = 2.69
const front = 1.2
const rear = wheelbase - front
const centerOffset = wheelbase / 2 - front
const gravity = 9.81
// Approximate dry-surface friction ellipse. Straight-line braking and
// sustained cornering peak at different accelerations.
const lateralGrip = 0.8 * gravity
const longitudinalGrip = 0.96 * gravity
export const maxBraking = 0.93 * gravity
// The 36.1 ft turning circle is measured at the OUTSIDE front wheel.
// The single-track steering input uses the centre of the rear axle.
const outsideRadius = (36.1 * 0.3048) / 2
const halfTrack = 0.805
const lock = Math.atan(wheelbase / (Math.sqrt(outsideRadius ** 2 - wheelbase ** 2) - halfTrack))
const height = 0.59
const yawInertiaPerMass = 1.35 // radius of gyration squared, m²
const smooth = (x, lo, hi) => {
  const t = Math.max(0, Math.min(1, (x - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}

export function steeringAngle(speed, input) {
  // Preserve lock in tight parking spaces, easing off centre at speed
  // while leaving enough wheel angle to reach the front tire limit.
  const limit = Math.min(
    lock,
    Math.atan((lateralGrip * wheelbase) / Math.max(speed * speed, 1)) + 0.07 * smooth(speed, 5, 9),
  )
  const progress = 0.04 * smooth(speed, 4, 16)
  return -input * (1 - progress * (1 - input * input)) * limit
}

export function stopDynamics(car) {
  car.yawRate = car.lateralSpeed = car.slip = 0
  car.lateralG = car.longitudinalG = 0
}

// Allocate the longitudinal force first, then use the remaining friction
// ellipse for cornering. Forces and inertia are both divided by vehicle mass.
function available(load, drive) {
  return lateralGrip * Math.sqrt(Math.max(0, load * load - (drive / longitudinalGrip) ** 2))
}

export function advanceDynamics(car, v, dt) {
  const u = (v + car.speed) / 2
  const ax = (car.speed - v) / dt
  // Keep the low-speed steering constraint inside the same traction budget
  // as the dynamic solver, including a hard stop in reverse.
  const curvature = Math.tan(car.steer) / wheelbase
  const maxCurvature = available(1, ax) / Math.max(0.01, u * u)
  const rolling = Math.max(-maxCurvature, Math.min(maxCurvature, curvature))
  const kinematic = u * rolling
  const blend = smooth(u, 4.5, 7.5)
  car.longitudinalG = ax / gravity
  if (!blend) {
    // No slip-angle division at walking speed. Reversing uses the same
    // rear axle pivot and Ackermann geometry as the parking controls.
    car.yawRate = car.speed * rolling
    car.lateralSpeed = rear * car.yawRate
    car.lateralG = (u * kinematic) / gravity
    car.slip = 0
    return { turn: kinematic * dt, lateral: wheelbase * 0.5 * kinematic * dt }
  }

  const rate = car.yawRate,
    lateral = car.lateralSpeed
  const alphaF = car.steer - Math.atan2(lateral + front * rate, u)
  const alphaR = -Math.atan2(lateral - rear * rate, u)
  const frontWeight = rear / wheelbase - (height * ax) / (wheelbase * gravity)
  // Distribute braking with the moving axle loads to avoid locking up
  // the lighter rear axle. The motor split under power stays front-biased.
  const demandF = ax * (ax < 0 ? frontWeight : 0.6)
  const capF = available(frontWeight, demandF)
  const capR = available(1 - frontWeight, ax - demandF)
  const frontUse = Math.tanh((72 * alphaF) / Math.max(0.001, capF))
  const rearUse = Math.tanh((85 * alphaR) / Math.max(0.001, capR))
  const fyF = capF * frontUse * Math.cos(car.steer)
  const fyR = capR * rearUse
  const ay = fyF + fyR
  const moment = front * fyF - rear * fyR
  // Limit yaw to a sustainable lateral acceleration during abrupt braking
  // or a steering reversal. Only constrain the excessive yaw component.
  const maxRate = (capF + capR) / u
  const dynamicRate = Math.max(
    -maxRate,
    Math.min(maxRate, rate + (dt * moment) / yawInertiaPerMass),
  )
  const dynamicLateral = lateral + dt * (ay - u * (rate + dynamicRate) * 0.5)
  // Relax toward the rolling constraint as speed falls. A time-based
  // weight avoids a frame-rate-dependent jump through the transition.
  const free = Math.exp((-dt * 14 * (1 - blend)) / blend)
  car.yawRate = free * dynamicRate + (1 - free) * kinematic
  car.lateralSpeed = free * dynamicLateral + (1 - free) * kinematic * rear
  car.lateralG = ((1 - blend) * u * kinematic + blend * ay) / gravity
  const scrub = blend * smooth(Math.max(Math.abs(frontUse), Math.abs(rearUse)), 0.62, 0.99)
  car.slip += (scrub - car.slip) * (1 - Math.exp(-dt * 16))
  const turn = (rate + car.yawRate) * 0.5 * dt
  // Contacts and render transforms use the midpoint between axles.
  return { turn, lateral: (lateral + car.lateralSpeed) * 0.5 * dt - centerOffset * turn }
}

export function slideDynamics(car, nx, nz, damping) {
  const c = Math.cos(car.yaw),
    s = Math.sin(car.yaw)
  const forward = -nx * c + nz * s,
    left = nx * s + nz * c
  const lateral = car.lateralSpeed - centerOffset * car.yawRate
  const inward = Math.min(0, car.speed * forward + lateral * left)
  // Project onto the wall tangent so another integration pass can't
  // restore the component of velocity lost in the impact.
  car.speed = (car.speed - inward * forward) * damping
  car.lateralSpeed = (lateral - inward * left) * damping
  car.yawRate = 0
}
