import test from 'node:test'
import assert from 'node:assert/strict'
import { structuralTests } from './structuralTests.js'

test('Fishhook reverses after roll builds, measures simultaneous lift, then stops in the hall', () => {
  let previousRoll = 0
  for (const mph of [35, 40, 45, 50]) {
    const { duration, sample, eventTime } = structuralTests({ program: 'rollover', mph })
    const peak = sample(eventTime)
    const fresh = structuralTests({ program: 'rollover', mph })
    let maxSpeed = 0,
      positive = false,
      reversal = false,
      brake = false
    let last = sample(0)
    for (let t = 0; t < duration; t += 1 / 120) {
      const m = sample(t)
      assert.ok(m.distance >= last.distance && m.distance <= 120)
      assert.ok(Math.abs(m.lateral) < 5 && Math.abs(m.roll) <= Math.abs(peak.roll) + 1e-8)
      maxSpeed = Math.max(maxSpeed, m.speed)
      if (m.steer > 0.05 && m.roll < -0.04) positive = true
      if (positive && m.steer < -0.05 && m.roll > 0.04) reversal = true
      if (reversal && m.braking && m.speed < last.speed) brake = true
      last = m
    }
    assert.ok(brake && Math.abs(maxSpeed / 0.44704 - mph) < 0.01)
    assert.ok(peak.roll > previousRoll)
    previousRoll = peak.roll
    assert.equal(peak.lift > 0, mph > 40)
    assert.equal(peak.lift >= 0.0508, mph === 50)
    const metrics = Object.fromEntries(peak.report.rows)
    assert.equal(metrics['Two-wheel lift'], Math.round(peak.lift * 1000) + ' mm')
    assert.equal(metrics['Static stability factor'], (1.61 / (2 * 0.685)).toFixed(2))
    assert.equal(sample(duration).speed, 0)
    assert.deepEqual(sample(eventTime), fresh.sample(eventTime))
  }
})

test('Press loads from first contact at 5 mm/s and reports true peak, retaining plastic deformation', () => {
  const { duration, eventTime, sample } = structuralTests({ program: 'roof' })
  assert.equal(sample(0).press, 0)
  assert.equal(sample(eventTime).crush, 0)
  const initial = sample(eventTime)
  const firstSecond = sample(eventTime + 1 / initial.rate)
  assert.ok(Math.abs(firstSecond.crush * 127 - 5) < 1e-8)
  let peak = 0,
    at = 0
  for (let mm = 0; mm <= 127; mm++) {
    const frame = sample(eventTime + mm / (5 * initial.rate))
    assert.ok(Math.abs(frame.crush * 127 - mm) < 1e-7 && frame.press <= 1)
    if (frame.force > peak) {
      peak = frame.force
      at = mm
    }
  }
  const end = sample(duration)
  const metrics = Object.fromEntries(end.report.rows)
  assert.equal(metrics['Peak force'], Math.round(peak) + ' kN')
  assert.equal(metrics['Stroke at peak'], at + ' mm')
  assert.equal(metrics['Strength / weight'], (peak / ((1750 * 9.81) / 1000)).toFixed(2) + '×')
  assert.equal(end.force, 0)
  assert.equal(end.press, 0)
  assert.ok(end.crush > 0.85 && end.crush < 1)
  assert.deepEqual(sample(eventTime), initial)
})
