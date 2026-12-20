import * as T from 'three'
import { hardware } from './interchange.js'
import { turns } from './tour.js'

// Work in the approach lane's own frame. Cars face -X, a left turn
// leaves along +Z and both turn arrows face back along the approach.
function junction(corner) {
  const group = new T.Group()
  const { at, direction, z } = corner
  group.rotation.y = (-direction * Math.PI) / 4
  group.position.set(-at, 0, z)
  const pavement = hardware()
  const { box } = pavement
  const stripe = 0xfbf8ed
  // The through street beyond the intersection and both cross-street arms.
  box(-41, -0.04, 0, 100, 0.05, 11, 0x505359)
  box(0, -0.043, -direction * 15, 11, 0.05, 152, 0x505359)
  for (const side of [-1, 1]) {
    box(-50, 0.004, side * 5.24, 79, 0.006, 0.13, stripe)
    box(-50, 0.004, side * 0.11, 79, 0.006, 0.09, 0xefbc33)
    box(side * 5.24, 0.004, -direction * 50, 0.13, 0.006, 79, stripe)
    box(side * 0.11, 0.004, -direction * 50, 0.09, 0.006, 79, 0xefbc33)
    for (let i = -5; i <= 5; i++) {
      box(8.1 * side, 0.014, i * 0.95, 2.65, 0.008, 0.46, stripe)
      box(i * 0.95, 0.014, 8.1 * side, 0.46, 0.008, 2.65, stripe)
    }
    // Continue the sidewalks to the rounded corners, keeping the inside
    // of the turning arc paved for the rear wheels.
    for (const end of [-1, 1]) {
      const inside = end === 1 && side === direction
      const start = inside ? 10 : 5.5
      const finish = end === 1 ? 58 : 91
      const center = (end * (finish + start)) / 2
      box(center, 0.032, side * 7.02, finish - start, 0.09, 3.04, 0xb3b1a9)
      const through = side === direction ? 58 : 91
      box(end * 7.02, 0.031, (side * (through + start)) / 2, 3.04, 0.09, through - start, 0xb3b1a9)
      if (inside) {
        box(9.8, -0.031, side * 7.75, 9, 0.032, 4.75, 0x505359)
        box(7.75, -0.033, side * 9.8, 4.75, 0.032, 9, 0x505359)
      }
    }
  }
  box(18.05, 0.012, 0, 0.55, 0.008, 10.6, stripe)
  // Bent white lane arrow before the stop bar.
  box(27, 0.014, 0, 3.65, 0.008, 0.22, stripe)
  box(25.3, 0.014, 0.46 * direction, 0.25, 0.008, 1.15, stripe)
  pavement.quad(
    [24.55, 0.019, direction],
    [25.3, 0.019, 1.8 * direction],
    [26, 0.019, direction],
    [25.3, 0.019, direction],
    stripe,
  )

  const gold = 0xe3aa34
  box(-7.9, 3.36, -7.8, 0.21, 6.72, 0.21, 0x80888e)
  box(-7.9, 0.45, -7.8, 0.53, 0.9, 0.53, 0x646973)
  box(-7.9, 6.52, -2.6, 0.19, 0.19, 10.75, 0x858d91)
  for (const center of [-2.25, 2.25]) {
    box(-7.85, 5.67, center, 0.36, 1.77, 0.78, gold)
    box(-7.63, 5.67, center, 0.1, 1.65, 0.64, 0x111922)
    for (const y of [5.15, 5.67, 6.19]) {
      box(-7.49, y + 0.235, center, 0.33, 0.04, 0.53, 0x14191a)
      box(-7.56, y, center, 0.04, 0.43, 0.49, 0x242a2d)
    }
  }
  const base = pavement.build()
  group.add(base)
  function arrows(y, color) {
    const signs = hardware()
    for (const center of [-2.25, 2.25]) {
      signs.box(-7.506, y, center - direction * 0.028, 0.025, 0.093, 0.39, color)
      for (const side of [-1, 1]) {
        const point = (v, h) => [-7.484, y + v * side, center + h * direction]
        signs.quad(
          point(0, 0.26),
          point(0.195, 0.045),
          point(0.195, -0.096),
          point(0, 0.107),
          color,
        )
      }
    }
    const light = signs.build()
    group.add(light)
    return light
  }
  const red = arrows(6.19, 0xff1924)
  const green = arrows(5.15, 0x38ff93)
  return {
    group,
    update(u, drive) {
      group.visible = Math.abs(u - at) < 195
      const go = u > at + 20 || (drive.turnLight?.at === at && drive.turnLight.green)
      green.visible = go
      red.visible = !go
      base.material.color.setScalar(1 - 0.75 * drive.conditions.night)
    },
  }
}

export function makeTurnSignals() {
  const group = new T.Group()
  const signals = turns.map(junction)
  group.add(...signals.map((s) => s.group))
  return {
    group,
    update(u, drive) {
      for (const item of signals) item.update(u, drive)
    },
  }
}
