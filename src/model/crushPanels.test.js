import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { maxCrush, nose, frontalProfile, frontalBody, crushAtContact } from '../crashTest.js'
import { cowlX, fold, frontalOffsets } from './crushPanels.js'

function displacement(part, x, y, z, stage = 1) {
  return fold(new Vector3(), x, y, z, part, stage)
}

test('front pack compresses before the hood buckles and the cowl stays put', () => {
  const beam = displacement('frontBumperGrille', -2.24, 0.73, 0, 0.5)
  const half = displacement('hood', -1.69, 1.13, 0, 0.5)
  const full = displacement('hood', -1.69, 1.13, 0)
  assert.ok(beam.x > 0.25 && half.x < 0.09)
  assert.ok(half.y > 0 && full.y > 2 * half.y && full.y > 0.29)
  for (const stage of [0.5, 1]) {
    for (const x of [cowlX, -1, 0, 1]) {
      assert.deepEqual(displacement('body', x, 1, 0.79, stage), new Vector3())
    }
  }
})

test('barrier clearance survives pitch at both keyframes and the hood never inverts', () => {
  for (const stage of [0.5, 1]) {
    const wall = -nose + maxCrush * stage
    const pitch = 0.03 * stage
    for (const z of [-0.63, -0.3, 0, 0.3, 0.63]) {
      let prev = wall
      for (let i = 0; i <= 52; i++) {
        const x = -2.15 + 0.02 * i
        const y = 1.045 + (0.14 * i) / 52
        const d = displacement('hood', x, y, z, stage)
        const current = (x + d.x) * Math.cos(pitch) - (y + d.y) * Math.sin(pitch)
        assert.ok(current > prev, 'bonnet retains longitudinal panel order')
        prev = current
      }
    }
    for (const part of ['nose', 'frontBumperGrille', 'frontBumperValance', 'frontBumperCover']) {
      for (const y of [0.27, 0.5, 0.81, 1.04]) {
        for (const z of [-0.8, 0, 0.8]) {
          const x = part === 'nose' ? -nose : -2.29
          const d = displacement(part, x, y, z, stage)
          assert.ok((x + d.x) * Math.cos(pitch) - (y + d.y) * Math.sin(pitch) >= wall)
          assert.ok(y + d.y > 0.08)
        }
      }
    }
  }
})

test('folding separates the panel seam, flares the wings and clears the grille opening', () => {
  const edge = displacement('hood', -1.69, 1.15, 0.635)
  const wing = displacement('body', -1.69, 1.15, 0.635)
  assert.ok(edge.z - wing.z > 0.03)
  const left = displacement('body', -1.83, 0.8, 0.91)
  const right = displacement('body', -1.83, 0.8, -0.91)
  assert.ok(left.z > 0.1 && right.z < -0.1 && Math.abs(left.z + right.z) > 0.03)
  const grille = displacement('frontBumperGrille', -2.22, 0.8, 0.05)
  const backing = displacement('inspectionBacking', -2.22, 0.8, 0.05)
  assert.ok(backing.x - grille.x > 0.2 && grille.y < -0.06)
})

test('rail bottoming loads the cabin and buckles the tail without crushing the rear as far as the front', () => {
  const stroke = frontalProfile(150).peakCrush
  const at = (x, y, z) => displacement('body', x, y, z, 1.5)
  const seat = frontalOffsets(stroke)
  assert.ok(Math.abs(seat.buckle - 1) < 1e-6)
  assert.ok(at(-0.5, 1.04, 0.39).x > seat.seatX)
  assert.ok(at(2.2, 0.8, 0.5).x < seat.rearX)
  assert.ok(Math.abs(at(2.2, 0.8, 0.5).x) < 0.4)
  assert.ok(at(0.29, 1.65, 0).y - at(0.01, 1.65, 0).y > 0.12)
  assert.ok(at(-0.54, 0.65, 0.83).z > 0.12)
  assert.equal(frontalOffsets(maxCrush).buckle, 0)
})

test('the pleated bonnet clears the barrier through the compression pulse and rear axle lift', () => {
  for (const mph of [75, 100, 125, 150]) {
    const { pulse } = frontalProfile(mph)
    for (const t of [pulse * 0.6, pulse * 0.83, pulse, 0.1, 0.15, 0.22, 0.29, 0.35, 0.4]) {
      const crush = crushAtContact(t, mph)
      if (crush <= maxCrush) continue
      const { pitch } = frontalBody({ mph, impactTime: t })
      const { buckle } = frontalOffsets(crush)
      for (const z of [-0.68, -0.19, 0, 0.26, 0.68])
        for (let i = 0; i <= 50; i++) {
          const x = -2.16 + i * 0.02,
            y = 1.045 + 0.14 * (i / 50)
          const d = displacement('hood', x, y, z, 1).lerp(
            displacement('hood', x, y, z, 1.5),
            buckle,
          )
          const tip = (x + d.x) * Math.cos(pitch) - (y + d.y - 0.46) * Math.sin(pitch)
          assert.ok(tip > crush - nose)
        }
    }
  }
})
