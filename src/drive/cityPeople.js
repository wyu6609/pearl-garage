import * as T from 'three'

import { crowdKit } from './crowdKit.js'
import { drawWalker } from './walkers.js'
const radius = 0.78
const turn = Math.PI * radius

// Two streams of walkers turn back around the corners of each block.
// Distances are measured from the start of the avenue, even in the mirrors.
export function makePeople() {
  const walkers = []
  let seed = 1729
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function person() {
    return { height: 0.95 + random() * 0.1, id: Math.floor(random() * 100000) + 1 }
  }
  for (const side of [-1, 1]) {
    for (const [a, b] of [
      [0, 43],
      [57, 143],
      [157, 240],
      [260, 343],
      [357, 400],
    ]) {
      const length = b - a - 5
      const loop = 2 * (length + turn)
      const count = Math.round(loop / 13)
      const speed = 1.17 + random() * 0.25
      for (let i = 0; i < count; i++) {
        walkers.push({
          right: -a - 2.5,
          z: (side < 0 ? -5.5 : 12.8) + 2.45 * side,
          start: ((i + random() * 0.76) * loop) / count,
          length,
          loop,
          speed,
          ...person(),
        })
      }
    }
  }

  const waiting = []
  const crossings = []
  for (const side of [-1, 1]) {
    const edge = side < 0 ? -5.5 : 12.8
    for (const station of [20, 68, 69, 120, 167, 206, 207, 226, 267, 298, 326, 381]) {
      const x = -station + 0.65 * side
      waiting.push({
        ...person(),
        x,
        z: edge + 4.15 * side,
        yaw: (side * Math.PI) / 2 + random() - 0.5,
      })
    }
    // Keep the two directions separated and stagger the starts. The lead
    // walker clears the far curb first and leaves room for the next one.
    for (const station of [241.5, 258.5]) {
      const delay = random() * 0.015
      for (let i = 0; i < 2; i++) {
        crossings.push({
          ...person(),
          x: -station + side * (0.74 + i * 0.12),
          side,
          z: edge + side * (0.54 + i * 1.05),
          delay: delay + i * 0.015,
        })
      }
    }
  }

  const kit = crowdKit()
  function update(s, { rain = 0 }, elapsed, signal) {
    kit.begin()
    for (const p of walkers) {
      const travel = p.start + p.speed * elapsed
      const u = travel % p.loop
      const back = u >= p.length + turn
      const d = back ? u - p.length - turn : u
      const theta = Math.max(0, d - p.length) / radius
      const x = Math.min(p.length, d) + radius * Math.sin(theta)
      const px = p.right - (back ? x : p.length - x)
      if (Math.abs(px + s) > 96) continue
      kit.place(
        px,
        0.15,
        p.z + (back ? radius : -radius) * Math.cos(theta),
        -(back ? Math.PI + theta : theta),
        p.height,
      )
      drawWalker(
        kit,
        p.id,
        (travel * Math.PI) / (0.69 * p.height),
        'walk',
        rain > 0.32,
        Math.abs(px + s) < 38,
      )
    }
    for (const p of waiting) {
      if (Math.abs(p.x + s) > 96) continue
      kit.place(p.x, 0.15, p.z, p.yaw + 0.1 * Math.sin(p.x + elapsed), p.height)
      drawWalker(kit, p.id, elapsed + p.x, 'stand', rain > 0.32, Math.abs(p.x + s) < 38)
    }
    const walk = signal?.walk ?? 0
    for (const p of crossings) {
      if (Math.abs(p.x + s) > 96) continue
      const t = signal?.active
        ? T.MathUtils.clamp((walk - p.delay) / 0.965, 0, 1)
        : Number(walk >= 1)
      const travel = 20.43 * t
      const z = p.z - p.side * travel
      const curb = T.MathUtils.smoothstep(Math.max(-5.5 - z, z - 12.8), -0.15, 0.24)
      const stride = T.MathUtils.smoothstep(Math.min(t, 1 - t), 0, 0.025)
      kit.place(p.x, 0.025 + 0.125 * curb, z, (p.side * Math.PI) / 2, p.height)
      drawWalker(
        kit,
        p.id,
        (travel * Math.PI) / (0.75 * p.height),
        stride ? 'walk' : 'stand',
        rain > 0.32,
        Math.abs(p.x + s) < 38,
      )
    }
    kit.finish()
  }
  return { group: kit.group, update }
}
