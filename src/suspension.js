// Sprung-mass response in the car's local frame. Pitch, roll and heave
// are independent damped modes. Units are radians, metres and seconds.
// The vehicle integrator substeps at 120 Hz even on a slow display.
const clamp = (v, limit) => Math.max(-limit, Math.min(limit, v))
export function stepSuspension(car, dt) {
  const s = (car.suspension ??= { pitchRate: 0, rollRate: 0, heave: 0, vertical: 0 })
  const hit = car.hits?.at(-1)
  if (hit && hit !== s.last) {
    s.last = hit
    const c = Math.cos(hit.yaw),
      sn = Math.sin(hit.yaw)
    const strength = Math.min(1, hit.speed / 14)
    // Transfer only the component along each body axis. These impulses
    // represent the limited travel at the bump stops, not a change in speed.
    s.pitchRate += strength * 0.59 * (hit.normalX * c - hit.normalZ * sn)
    s.rollRate -= strength * 0.48 * (hit.normalX * sn + hit.normalZ * c)
    s.vertical -= strength * 0.16
  }
  const pitchTarget = -0.038 * clamp(car.longitudinalG ?? 0, 0.97)
  const rollTarget = -0.063 * clamp(car.lateralG ?? 0, 0.85)
  // Softer roll than pitch. A rapid reversal loads the opposite side
  // gradually and the springs settle with a small overshoot.
  s.pitchRate += dt * (112 * (pitchTarget - car.pitch) - 12.8 * s.pitchRate)
  s.rollRate += dt * (92 * (rollTarget - car.roll) - 10.8 * s.rollRate)
  s.vertical -= dt * (139 * s.heave + 12 * s.vertical)
  car.pitch = clamp(car.pitch + dt * s.pitchRate, 0.046)
  car.roll = clamp(car.roll + dt * s.rollRate, 0.057)
  s.heave = clamp(s.heave + dt * s.vertical, 0.014)
}
