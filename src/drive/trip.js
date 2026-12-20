// Integrate the exact area under a smooth acceleration curve. Wheels, road
// furniture and traffic share one clock, independent of render frequency.
const ramp = 7.5
const cruise = 50
const mps = cruise * 0.44704

export function advance(drive, dt) {
  if (drive.paused) return
  drive.elapsed += dt
  const t = Math.min(1, drive.elapsed / ramp)
  drive.mph = cruise * t * t * (3 - 2 * t)
  drive.distance = mps * (ramp * t * t * t * (1 - 0.5 * t) + Math.max(0, drive.elapsed - ramp))
}

export const presets = {
  chase: [Math.PI - 0.2, 0.178],
  front: [-0.428, 0.154],
  cabin: [0, -0.125],
}
