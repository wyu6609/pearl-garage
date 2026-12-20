import { crowdKit } from './crowdKit.js'
import { drawWalker } from './walkers.js'
import { drawDog, drawCyclist } from './companions.js'
import { jerseyPaths } from './jerseyPaths.js'
import { coneyAt, jerseyAt, walkAt, turnAt } from './route.js'
import { heading, tourZ, avenueZ } from './tour.js'

function boardwalk() {
  const paths = [
    { kind: 'walk', start: 4, end: 796, z: -12.25, y: 0.118, gap: 5.3, direction: 1 },
    { kind: 'walk', start: 4, end: 796, z: -13.95, y: 0.118, gap: 6.2, direction: -1 },
    { kind: 'walk', start: 4, end: 796, z: 22.7, y: 0.222, gap: 9, direction: 1, single: true },
    { kind: 'walk', start: 4, end: 796, z: 23.98, y: 0.222, gap: 11, direction: -1, single: true },
    { kind: 'bike', start: 5, end: 795, z: -9.49, y: 0.065, gap: 49, direction: 1 },
    { kind: 'jog', start: 4, end: 796, z: -50.9, y: 0.117, gap: 28, direction: -1, single: true },
  ]
  // Friends meeting at the rides and customers facing the snack counters.
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 6; j++) {
      const s = 200 * i + 14 + j * 34
      paths.push({
        kind: 'stand',
        start: s - 3.4,
        end: s + 3.4,
        z: -15.56,
        y: 0.12,
        gap: 2.05,
        direction: 1,
        single: true,
      })
    }
  }
  return paths
}
// Short sidewalks, particularly around the signals, are visible for an
// entire light cycle. Round both ends so people can walk back on the
// opposite side of the same path without jumping across the block.
const radius = 0.39
const speed = { walk: 1.34, jog: 2.48, bike: 4.24, stand: 0 }
function streams(paths, seed) {
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  return paths.map((path) => {
    const length = path.end - path.start
    const loop = path.kind === 'walk' && length < 450
    const straight = length - 2 * radius
    const leg = loop ? straight + Math.PI * radius : length
    const count = Math.max(1, Math.round(length / path.gap))
    const pace = speed[path.kind] * (0.9 + random() * 0.21)
    const groups = Array.from({ length: count }, (_, i) => {
      const id = 1 + Math.floor(random() * 987654)
      const dog = path.kind === 'walk' && !path.noDogs && !loop && id % 13 === 0
      const pair = !path.single && !loop && !dog && path.kind === 'walk' && random() < 0.39
      return {
        id,
        dog,
        pair,
        offset: (leg * (loop ? 2 : 1) * (i + 0.26 + random() * 0.48)) / count,
        phase: random() * 6.28,
        drift: random() * 0.18 - 0.09,
      }
    })
    return { ...path, loop, straight, leg, pace, groups }
  })
}

// Local +X follows the travel direction. The lane bends with the actual
// sidewalk where the car turns off the waterfront towards the suburbs.
function point(path, u, curved) {
  if (path.at) return path.at(u)
  if (!curved) return { x: -u, y: path.y, z: path.z, yaw: Math.PI }
  const a = heading(turnAt + u)
  return {
    x: -u + path.z * Math.sin(a),
    y: path.y,
    z: tourZ(turnAt + u) - avenueZ + path.z * Math.cos(a),
    yaw: Math.PI + a,
  }
}

export function makeStreetLife() {
  const kit = crowdKit()
  const areas = [
    [coneyAt, streams(boardwalk(), 477), false],
    [jerseyAt, streams(jerseyPaths('tunnel'), 578), true],
    [walkAt, streams(jerseyPaths('waterfront'), 899), true],
    [turnAt, streams(jerseyPaths('turns'), 275), true],
  ]
  function update(lap, station, drive) {
    const t = drive.reduced ? 0 : drive.elapsed
    const wet = drive.conditions.rain > 0.36
    kit.begin()
    for (const [origin, paths, avenue] of areas) {
      const s = (avenue ? station : lap) - origin
      if (s < -150 || s > 1310 || (avenue && !drive.tour)) continue
      const lateral = (avenue ? avenueZ : 0) - drive.offset
      for (const path of paths) {
        if (s < path.start - 150 || s > path.end + 150) continue
        const travel = path.pace * t
        for (const p of path.groups) {
          const step = (p.offset + travel) / path.leg
          const direction = path.loop && Math.floor(step) % 2 ? -path.direction : path.direction
          const at = (step % 1) * path.leg
          const turn = path.loop ? Math.max(0, at - path.straight) / radius : 0
          const along = path.loop
            ? radius + Math.min(at, path.straight) + radius * Math.sin(turn)
            : at
          const u = direction > 0 ? path.start + along : path.end - along
          if (Math.abs(s - u) > 150) continue
          const pos = point(path, u, origin === turnAt)
          const x = pos.x + s,
            z = pos.z + lateral
          const distance = Math.hypot(x, z)
          if (distance > 106) continue
          const detail = distance < 38
          const yaw = pos.yaw + (direction < 0 ? Math.PI : 0)
          const angle =
            path.kind === 'stand'
              ? (pos.z < 0 ? Math.PI / 2 : -Math.PI / 2) + 0.32 * Math.sin(0.59 * t + p.phase)
              : yaw + turn
          const stride = path.kind === 'jog' ? 1.02 : 0.7
          const phase = (travel * Math.PI) / stride + p.phase
          const style = p.dog ? 'dog' : path.kind
          for (let k = 0; k <= (p.pair ? 1 : 0); k++) {
            const across = path.loop
              ? radius * Math.cos(turn)
              : p.pair
                ? k
                  ? -0.41
                  : 0.41
                : p.drift
            const back = k ? -0.3 + 0.25 * Math.sin(p.phase + t * 0.51) : 0
            const height =
              style === 'dog' || style === 'bike' ? 1 : 0.93 + ((p.id + k * 17) % 15) / 100
            kit.place(
              x + across * Math.sin(yaw) + back * Math.cos(yaw),
              pos.y,
              z + across * Math.cos(yaw) - back * Math.sin(yaw),
              angle,
              height,
            )
            const id = p.id + k * 177
            if (style === 'bike') drawCyclist(kit, id, travel, detail)
            else {
              drawWalker(kit, id, phase + 1.81 * k, style, wet, detail)
              if (p.dog) drawDog(kit, id, travel, detail)
            }
          }
        }
      }
    }
    kit.finish()
  }
  return { group: kit.group, update }
}
