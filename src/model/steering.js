import { Vector3 } from 'three'

export const hub = new Vector3(-0.5, 1.045, 0.394)
export const columnTilt = 0.305
export const axis = new Vector3(Math.cos(columnTilt), Math.sin(columnTilt), 0)

// The derivative of the lane-change heading gives curvature. Steer into
// the lane, unwind at the midpoint and countersteer to settle straight.
export function steeringAngle(drive) {
  if (!drive) return 0
  if (drive.free) return Math.max(-.94, Math.min(.94, drive.steer * 5))
  const { pass, speed, elapsed, yaw, distance } = drive
  const trim = drive.reduced
    ? 0
    : Math.min(1, speed / 10) *
      (0.018 * Math.sin(distance * 0.091) + 0.008 * Math.sin(distance * 0.19))
  if (drive.tour && drive.curvature) {
    return trim + 15 * Math.atan(2.69 * drive.curvature) * Math.min(1, speed / 4)
  }
  if (!pass || !yaw) return trim
  const t = (elapsed - pass.started - pass.warning) / pass.duration
  if (t <= 0 || t >= 1) return trim
  const lateral =
    ((pass.returning ? -1 : 1) * 3.66 * 60 * t * (1 - t) * (1 - 2 * t)) / pass.duration ** 2
  const curvature = (lateral * Math.cos(yaw) ** 3) / Math.max(1, speed ** 2)
  return trim + 15 * Math.atan(2.69 * curvature)
}
