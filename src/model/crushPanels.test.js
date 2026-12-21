import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { maxCrush, nose } from '../crashTest.js'
import { cowlX, fold } from './crushPanels.js'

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
