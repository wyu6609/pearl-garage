import assert from 'node:assert/strict'
import test from 'node:test'
import { hybridAngle, speedAngle } from './instrumentCluster.js'

test('US speedometer covers 0 to 140 MPH and uses road speed in reverse', () => {
  assert.equal(speedAngle(0), 150)
  assert.equal(speedAngle(70), 270)
  assert.equal(speedAngle(140), 390)
  assert.equal(speedAngle(-8), speedAngle(8))
  assert.equal(speedAngle(150), speedAngle(140))
})

test('Hybrid meter separates rest, regeneration, cruising and hard acceleration', () => {
  const rest = hybridAngle(null)
  const coast = hybridAngle({ mph: 32, free: true, throttle: 0 })
  const regen = hybridAngle({ mph: 32, braking: true, brake: 0.9 })
  const cruise = hybridAngle({ mph: 32, throttle: 0.24 })
  const power = hybridAngle({ mph: 32, throttle: 1 })
  assert.equal(rest, 180)
  assert.ok(regen >= 160 && regen < coast && coast < rest)
  assert.ok(cruise > rest && cruise < 270)
  assert.ok(power > 270 && power <= 324)
  assert.equal(hybridAngle({ mph: 0, braking: true, brake: 1 }), rest)
  assert.equal(hybridAngle({ mph: -8, braking: true, brake: 0.9 }), regen)
  assert.ok(hybridAngle({ mph: 1, braking: true, brake: 0.9 }) > regen)
})
