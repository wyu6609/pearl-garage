import { Vector3 } from 'three'

// Project the rotated part onto the ground and the contacted face. Keep
// the pivot independent of the box center (e.g. an asymmetric mirror).
export function dropTrim(group, hit, center, bounds) {
  const size = bounds.getSize(new Vector3())
  const across = size.z > size.x && Math.abs(center.x) > 1.5
  const c = Math.cos(hit.yaw),
    s = Math.sin(hit.yaw)
  // Each lens exits towards its own fender. Send the centre badge the
  // other way from the broad chin trim, keeping their slide paths apart.
  const lens = group.name.startsWith('lampCover')
  const badge = group.name === 'frontBumperEmblem'
  const garnish = group.name === 'frontBumperGarnish'
  const side = lens
    ? Math.sign(center.z)
    : (badge ? -1 : 1) * Math.sign(hit.localZ || center.z || 1)
  const end = Math.sign(hit.localX || center.x || 1)
  const face = hit.side ?? (Math.abs(hit.localX) < 2.25 && Math.abs(hit.localZ) > 0.8)
  const nx = hit.normalX ?? (face ? -side * s : -end * c)
  const nz = hit.normalZ ?? (face ? -side * c : end * s)
  const startX = hit.x + c * center.x + s * center.z
  const startZ = hit.z - s * center.x + c * center.z
  const tx = c * nz + s * nx,
    tz = s * nz - c * nx
  const limit = -tz * (hit.localX - center.x) + tx * (hit.localZ - center.z)
  const strength = Math.min(1, hit.speed / 16)
  const direction = Math.sign(Math.abs(tz) > Math.abs(tx) ? tz * side : tx * (center.x || end)) || 1
  const throwDistance = lens
    ? 2.45
    : badge
      ? 1.05
      : across
        ? 0.96 + size.z / 2
        : 0.87 + 0.52 * size.x
  const distance = direction * (throwDistance + 0.61 * strength)
  const spin =
    (across ? end : -side) * (size.y > (across ? size.x : size.z) ? Math.PI / 2 : Math.PI)
  const axis = new Vector3()
  const inverse = group.quaternion.clone()
  const min = bounds.min.clone().sub(center)
  const max = bounds.max.clone().sub(center)
  function clearance(x, y, z) {
    // Inverse rotate a unit plane normal into the trim box's local basis.
    axis.set(x, y, z).applyQuaternion(inverse)
    return (
      0.003 -
      axis.x * (axis.x > 0 ? min.x : max.x) -
      axis.y * (axis.y > 0 ? min.y : max.y) -
      axis.z * (axis.z > 0 ? min.z : max.z)
    )
  }
  function pose(roll, travel) {
    const yaw = hit.yaw + direction * (0.12 + 0.24 * strength) * travel
    group.rotation.set(across ? 0 : roll, yaw, across ? roll : 0, 'YXZ')
    inverse.copy(group.quaternion).invert()
  }

  // Solve flight and two successively smaller rebounds analytically.
  pose(spin, 1)
  const kick = 0.23 + 0.69 * strength + (lens ? 0.84 : badge ? 0.38 : 0)
  const gravity = 9.81
  const down = Math.sqrt(kick * kick + 2 * gravity * Math.max(0, center.y - clearance(0, 1, 0)))
  const landing = (kick + down) / gravity
  const bounce = (2 * down * 0.28) / gravity
  const slide = 0.51 + 0.37 * strength
  function update(car) {
    const t = car.reduced ? landing + slide : Math.max(0, car.courseTime - hit.time)
    // Constant tangential velocity in flight, then dry sliding friction.
    const dt = Math.min(slide, Math.max(0, t - landing))
    const progress = (Math.min(t, landing) + dt * (1 - dt / (2 * slide))) / (landing + slide / 2)
    let roll = spin * Math.min(1, t / landing)
    let lift = 0
    if (t >= landing) {
      const first = dt < bounce
      const u = first ? dt : dt - bounce
      const duration = first ? bounce : bounce * 0.28
      lift = (gravity / 2) * u * Math.max(0, duration - u)
      roll += Math.sign(spin) * lift * (first ? 3 : -3)
    }
    pose(roll, progress)
    const floor = clearance(0, 1, 0)
    const y =
      t < landing ? Math.max(floor, center.y + t * (kick - (gravity / 2) * t)) : floor + lift
    const along = distance * progress
    // The narrow garnish skids further from the wall once it is clear of
    // the bumper, so it does not settle inside the wider chin spoiler.
    const drift = garnish ? 0.57 * Math.max(0, 2 * progress - 1) : 0
    const away = Math.max(0.04 * progress + drift, limit + clearance(nx, 0, nz))
    group.position.set(
      startX + nz * along + nx * away - car.x,
      y,
      startZ - nx * along + nz * away - car.z,
    )
  }
  update.landAfter = landing
  update.reboundAfter = landing + bounce
  update({ x: hit.x, z: hit.z, courseTime: hit.time })
  return update
}
