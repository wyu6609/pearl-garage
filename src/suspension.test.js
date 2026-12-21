import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stepSuspension } from './suspension.js'

function run(car, steps, hz = 120) {
  for (let i = 0; i < steps; i++) stepSuspension(car, 1 / hz)
  return car
}
test('body leans outward under lateral load, dives under braking and rebounds on release', () => {
  const car = run({ pitch: 0, roll: 0, longitudinalG: -0.7, lateralG: 0.6 }, 120)
  assert.ok(car.pitch > 0.022 && car.roll < -0.032)
  car.lateralG = car.longitudinalG = 0
  run(car, 48)
  assert.ok(car.pitch < 0 && car.roll > 0)
  run(car, 150)
  assert.ok(Math.abs(car.pitch) + Math.abs(car.roll) < 0.0001)
})
test('a single off-axis impact compresses the sprung mass once and dissipates', () => {
  for (const rate of [120, 240]) {
    const car = run(
      { pitch: 0, roll: 0, hits: [{ normalX: 1, normalZ: 0, yaw: Math.PI / 2, speed: 20 }] },
      rate / 10,
      rate,
    )
    assert.ok(car.suspension.heave < -0.004 && car.roll < -0.019)
    assert.ok(Math.abs(car.pitch) < 1e-8)
    run(car, rate * 2, rate)
    assert.ok(Math.abs(car.suspension.heave) + Math.abs(car.roll) < 0.0001)
  }
})
