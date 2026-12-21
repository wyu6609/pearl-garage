import { garageWalls } from './crashTest.js'
import { slideDynamics } from './vehicleDynamics.js'
import { circuitBarriers, circuitCones, lotCars } from './circuit.js'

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
  ...circuitCones,
]

const bumper = 2.34
const halfWidth = 0.955
const rack = 3.125
const reach = Math.hypot(rack, halfWidth) + Math.max(...cones.map((c) => c.radius))
const xs = cones.map((c) => c.x)
const zs = cones.map((c) => c.z)
const minX = Math.min(...xs) - reach,
  maxX = Math.max(...xs) + reach
const minZ = Math.min(...zs) - reach,
  maxZ = Math.max(...zs) + reach

// Local +X is aft. For a THREE rotation about Y, the axes of a vehicle
// are (cos,-sin) and (sin,cos). Keep the mirrors distinct so the entire
// parking space is usable and only the bike rack extends in reverse.
const vehicles = [...parkedCars, ...lotCars]
// Adjacent barrier modules have a 5 cm visual seam. A bumper sliding
// along that wall should not snag a new end face at each joint.
function continuousWalls() {
  const runs = []
  for (const block of circuitBarriers) {
    const wall = runs.at(-1)
    if (wall && wall.yaw === block.yaw && wall.width === block.width) {
      const c = Math.cos(wall.yaw),
        s = Math.sin(wall.yaw)
      const dx = block.x - wall.x,
        dz = block.z - wall.z
      const gap = dx * c - dz * s - (wall.length + block.length) / 2
      if (Math.abs(dx * s + dz * c) < 1e-6 && Math.abs(gap) < 0.06) {
        const extension = block.length + gap
        wall.x += (c * extension) / 2
        wall.z -= (s * extension) / 2
        wall.length += extension
        continue
      }
    }
    runs.push({ ...block })
  }
  return runs
}

const solids = [...vehicles, ...continuousWalls(), ...garageWalls].flatMap(({ x, z, yaw, length, width }, id) => {
  const barrier = id >= vehicles.length
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  function box(offset, hx, hz) {
    return {
      id,
      barrier,
      c,
      s,
      hx,
      hz,
      x: x + c * offset,
      z: z - s * offset,
      rangeX: Math.abs(c) * hx + Math.abs(s) * hz + reach,
      rangeZ: Math.abs(s) * hx + Math.abs(c) * hz + reach,
    }
  }
  const body = box(0, length / 2, width / 2)
  return barrier ? [body] : [body, box(-0.83, 0.13, width / 2 + 0.12)]
})

// Swept separating axes. Each axis supplies the time interval in which
// the projections overlap. Their intersection starts at the first hit,
// even if the car has already cleared the obstacle at the end of a step.
// Include both poses' axes and cap angular motion to bound corner sag.
function sweep(b, start, end, offset, hx, hz, margin) {
  const x = start.x + start.c * offset - b.x
  const z = start.z - start.s * offset - b.z
  const x1 = end.x + end.c * offset - b.x
  const z1 = end.z - end.s * offset - b.z
  let enter = -Infinity,
    exit = 1,
    nx = 0,
    nz = 0,
    shallowest = -Infinity,
    recovery = null
  const radius = (o, u, v, a, d) =>
    Math.abs(o.c * u - o.s * v) * a + Math.abs(o.s * u + o.c * v) * d
  function overlap(u, v) {
    const fixed = radius(b, u, v, b.hx, b.hz) + margin
    const r = fixed + radius(start, u, v, hx, hz)
    const r1 = fixed + radius(end, u, v, hx, hz)
    const a = u * x + v * z,
      d = u * x1 + v * z1
    for (const side of [-1, 1]) {
      const gap = side * a - r,
        next = side * d - r1
      if (gap >= 0 && next >= 0) return false
      if (gap > shallowest && gap < 0) {
        shallowest = gap
        recovery =
          next < gap - 1e-9 ? { b, nx: u * side, nz: v * side, t: 0, offset, hx, hz } : null
      }
      if (gap > next) {
        const t = gap / (gap - next)
        if (t > enter) {
          enter = t
          nx = u * side
          nz = v * side
        }
      } else if (next >= 0) {
        exit = Math.min(exit, gap / (gap - next))
      }
    }
    return enter < exit
  }
  if (
    !overlap(b.c, -b.s) ||
    !overlap(b.s, b.c) ||
    !overlap(start.c, -start.s) ||
    !overlap(start.s, start.c)
  )
    return null
  if (
    end !== start &&
    (end.c !== start.c || end.s !== start.s) &&
    (!overlap(end.c, -end.s) || !overlap(end.s, end.c))
  )
    return null
  // Never pin a car inside an obstacle if it was reset directly on an edge.
  if (enter < 0 && !margin) return recovery
  return { b, t: Math.max(0, enter), nx, nz, offset, hx, hz }
}

function pose(car, dx = 0, dz = 0, angle = 0) {
  return {
    x: car.x + dx,
    z: car.z + dz,
    c: Math.cos(car.yaw + angle),
    s: Math.sin(car.yaw + angle),
  }
}

function firstHit(car, dx, dz, angle, margin = 0) {
  const extra = car.bikes ? (rack - bumper) / 2 : 0
  const start = pose(car),
    end = margin ? start : pose(car, dx, dz, angle)
  let first = null
  for (const b of solids) {
    if (
      Math.abs(car.x - b.x) > b.rangeX + Math.abs(dx) ||
      Math.abs(car.z - b.z) > b.rangeZ + Math.abs(dz)
    )
      continue
    const body = sweep(b, start, end, extra, bumper + extra, halfWidth, margin)
    const mirror = sweep(b, start, end, -0.68, 0.17, 1.12, margin)
    const hit = body && (!mirror || body.t <= mirror.t) ? body : mirror
    if (hit && (!first || hit.t < first.t)) first = hit
  }
  return first
}

// At a corner the normal picks a unique contact vertex. For two flush
// faces put the dent at the middle of their shared edge, not the bumper tip.
function contactPoint(car, { b, nx, nz, offset, hx, hz }) {
  const { x, z, c, s } = pose(car)
  function coordinate(u, v, mid, r) {
    const n = u * nx + v * nz
    if (Math.abs(n) > 1e-5) return mid - Math.sign(n) * r
    let center = (b.x - x) * u + (b.z - z) * v,
      span = 0
    function support(a, d, h) {
      const component = nx * a + nz * d,
        extent = (u * a + v * d) * h
      if (Math.abs(component) < 1e-5) span += Math.abs(extent)
      else center += Math.sign(component) * extent
    }
    support(b.c, -b.s, b.hx)
    support(b.s, b.c, b.hz)
    const lo = Math.max(mid - r, center - span),
      hi = Math.min(mid + r, center + span)
    return Math.max(mid - r, Math.min(mid + r, (lo + hi) / 2))
  }
  const localX = coordinate(c, -s, offset, hx),
    localZ = coordinate(s, c, 0, hz)
  return { localX, localZ, rx: c * localX + s * localZ, rz: c * localZ - s * localX }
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

function advance(car, dx, dz, turn, travel, fraction) {
  car.x += dx * fraction
  car.z += dz * fraction
  car.yaw += turn * fraction
  car.distance += travel * fraction
}

function collide(car, hit, dx, dz, turn, travel, dt) {
  const { b, nx, nz, t } = hit
  // Stop a fraction of a millimetre short so roundoff cannot place the
  // next integration step inside the surface.
  const normal = dx * nx + dz * nz
  const f = Math.max(0, t - 0.00008 / Math.max(0.00008, Math.abs(normal)))
  advance(car, dx, dz, turn, travel, f)
  const { localX, localZ, rx, rz } = contactPoint(car, hit)
  const vx = (dx + turn * rz) / dt,
    vz = (dz - turn * rx) / dt
  const speed = Math.max(0, -(vx * nx + vz * nz))
  const tangentialSpeed = Math.abs(vx * nz - vz * nx)
  const side = Math.abs(Math.cos(car.yaw) * nx - Math.sin(car.yaw) * nz) < Math.SQRT1_2
  const repeated = car.contact === b.id
  if (!repeated) {
    const { x, z, yaw, courseTime: time } = car
    const contact = {
      x,
      z,
      yaw,
      time,
      speed,
      tangentialSpeed,
      localX,
      localZ,
      normalX: nx,
      normalZ: nz,
      side,
    }
    car.impact = { kind: 'car', id: b.id, barrier: b.barrier, ...contact }
    if (speed >= 2) {
      if (car.hits.length === 32) car.hits.shift()
      car.hits.push(contact)
    }
  }
  car.contact = b.id

  // Square hits stop. A shallow hit sheds the normal velocity and slides
  // along the obstacle. Recheck the tangent so a second wall still stops us.
  const incidence = (speed * dt) / Math.abs(travel)
  if (car.parking || incidence >= (b.barrier ? 0.69 : 0.5)) return true
  const damping = (repeated ? 1 : 1 - 0.44 * incidence) * Math.exp(-dt * (0.75 + 2.4 * incidence))
  const glide = (1 - f) * damping
  const tx = (dx - normal * nx) * glide,
    tz = (dz - normal * nz) * glide
  const second = firstHit(car, tx, tz, 0)
  const distance = Math.sign(travel) * Math.hypot(tx, tz)
  advance(car, tx, tz, 0, distance, second ? Math.max(0, second.t - 0.0001) : 1)
  if (second) return true
  slideDynamics(car, nx, nz, damping)
  return false
}

export function moveOnCourse(car, dx, dz, turn, travel, dt) {
  car.courseTime += dt
  if (!travel) return false
  // Bound yaw change and sample cone bases even on a long frame.
  const n = Math.max(1, Math.ceil(Math.abs(turn) / 0.01), Math.ceil(Math.hypot(dx, dz) / 0.18))
  dx /= n
  dz /= n
  turn /= n
  travel /= n
  dt /= n
  for (let i = 0; i < n; i++) {
    const hit = firstHit(car, dx, dz, turn)
    if (hit) {
      if (collide(car, hit, dx, dz, turn, travel, dt)) return true
    } else {
      advance(car, dx, dz, turn, travel, 1)
      if (car.contact !== -1 && !firstHit(car, 0, 0, 0, 0.08)) {
        car.contact = -1
      }
      touchCones(car, travel / dt)
    }
  }
  return false
}
