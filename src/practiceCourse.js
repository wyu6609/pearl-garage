// World metres, looking down -X from the grid origin. The same dimensions
// drive the visible parking bays, car bodies, slalom and collision checks.
export const roadZ = -5.5
export const curbZ = -11.75
export const road = { xMin: -66, xMax: 2, z: roadZ, curbZ }
export const parkedCars = [
  { x: -15, model: 0, length: 4.92, width: 1.84, height: 1.445 },
  { x: -27.2, model: 2, length: 4.695, width: 1.866, height: 1.685 },
  { x: -38.6, model: 1, length: 4.97, width: 1.86, height: 1.45 },
  { x: -49.4, model: 3, length: 4.39, width: 1.825, height: 1.47 },
].map((car) => ({ ...car, z: -10.5, yaw: 0 }))

export const loops = [
  { x: -26, z: 21 },
  { x: -42, z: 21 },
]
const cone = (x, z) => ({ x, z, radius: 0.206 })
export const slalom = [
  ...[-7.5, -78.5].flatMap((x) => [cone(x, 4 - 2.38), cone(x, 4 + 2.38)]),
  ...Array.from({ length: 7 }, (_, i) => cone(-13 - i * 10, 4)),
]
export const cones = [
  ...slalom,
  ...loops.flatMap(({ x, z }) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (i * Math.PI) / 3
      return cone(x + Math.cos(a) * 2.5, z + Math.sin(a) * 2.5)
    }),
  ),
]

// The parked cars are parallel to X. Treat the mirrors separately to keep
// the full width of each space available when backing in at an angle.
const boxes = parkedCars.flatMap(({ x, z, length, width }, id) => [
  { id, x, z, halfX: length / 2, halfZ: width / 2 },
  { id, x: x - 0.83, z, halfX: 0.13, halfZ: width / 2 + 0.12 },
])
const bumper = 2.34
const halfWidth = 0.955
const rack = 3.125
// Include the furthest bike corner and the cone base in the broad phase.
const reach = Math.hypot(rack, halfWidth) + Math.max(...cones.map((c) => c.radius))
const xs = cones.map((c) => c.x)
const zs = cones.map((c) => c.z)
const minX = Math.min(...xs) - reach,
  maxX = Math.max(...xs) + reach
const minZ = Math.min(...zs) - reach,
  maxZ = Math.max(...zs) + reach

// Test the two world axes and the two axes of the moving rectangle.
// offset is positive toward the hatch, so only the rear extends with bikes.
function overlaps(box, x, z, c, s, offset, length, width, margin) {
  const dx = x + c * offset - box.x
  const dz = z - s * offset - box.z
  const a = Math.abs(c),
    b = Math.abs(s)
  const hx = box.halfX + margin,
    hz = box.halfZ + margin
  return (
    Math.abs(dx) < hx + a * length + b * width &&
    Math.abs(dz) < hz + b * length + a * width &&
    Math.abs(c * dx - s * dz) < length + a * hx + b * hz &&
    Math.abs(s * dx + c * dz) < width + b * hx + a * hz
  )
}

function contact(x, z, yaw, bikes, margin = 0) {
  if (Math.abs(z - parkedCars[0].z) > 5 || x > road.xMax || x < road.xMin) return -1
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const extra = bikes ? (rack - bumper) / 2 : 0
  for (const box of boxes) {
    if (Math.abs(x - box.x) > 6) continue
    if (
      overlaps(box, x, z, c, s, extra, bumper + extra, halfWidth, margin) ||
      overlaps(box, x, z, c, s, -0.68, 0.17, 1.12, margin)
    )
      return box.id
  }
  return -1
}

function touchCones(car, speed) {
  if (car.z < minZ || car.z > maxZ || car.x < minX || car.x > maxX) return
  const c = Math.cos(car.yaw),
    s = Math.sin(car.yaw)
  for (let id = 0; id < cones.length; id++) {
    const { x, z, radius } = cones[id]
    const dx = x - car.x,
      dz = z - car.z
    if (Math.abs(dx) > reach || Math.abs(dz) > reach || car.knockedCones.has(id)) continue
    const along = dx * c - dz * s
    const end = along > 0 && car.bikes ? rack : bumper
    const a = Math.max(0, Math.abs(along) - end)
    const b = Math.max(0, Math.abs(dx * s + dz * c) - halfWidth)
    if (a * a + b * b >= radius * radius) continue
    const yaw = car.yaw + (speed < 0 ? Math.PI : 0)
    car.impact = { kind: 'cone', id, time: car.courseTime, speed: Math.abs(speed), yaw }
    car.knockedCones.add(id)
    car.coneHits.set(id, car.impact)
  }
}

// At 120 Hz even top speed moves the centre by only 16 cm per step.
// Refine a blocked step to the last clear pose, including the rear swing.
// Stop forward progress without trapping the car against the obstacle.
export function moveOnCourse(car, dx, dz, turn, travel, dt) {
  car.courseTime += dt
  if (!travel) return false
  const id = contact(car.x + dx, car.z + dz, car.yaw + turn, car.bikes)
  let fraction = 1
  if (id !== -1) {
    fraction = 0
    let hi = 1
    for (let i = 0; i < 11; i++) {
      const t = (fraction + hi) / 2
      if (contact(car.x + dx * t, car.z + dz * t, car.yaw + turn * t, car.bikes) < 0) fraction = t
      else hi = t
    }
    // Re-arm only after backing clear, even if held input keeps pushing.
    if (car.contact !== id)
      car.impact = { kind: 'car', id, time: car.courseTime, speed: Math.abs(travel / dt) }
    car.contact = id
  } else if (
    car.contact !== -1 &&
    contact(car.x + dx, car.z + dz, car.yaw + turn, car.bikes, 0.08) < 0
  ) {
    car.contact = -1
  }
  car.x += dx * fraction
  car.z += dz * fraction
  car.yaw += turn * fraction
  car.distance += travel * fraction
  if (id < 0) touchCones(car, travel / dt)
  return id !== -1
}
