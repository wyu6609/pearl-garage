import { test } from 'node:test'
import assert from 'node:assert/strict'
import { restraintTest } from './restraintTest.js'

test('sled reaches 16 km/h in 91 ms, coasts, then stops within its rails', () => {
  const { sample, eventTime, duration } = restraintTest({ variant: 'normal' })
  const at = (seconds) => sample(eventTime + seconds / 0.05)
  assert.equal(sample(0).speed, 0)
  assert.equal(at(0).distance, 0)
  const peak = (at(0.0275).speed - at(0.0265).speed) / 0.001 / 9.81
  assert.ok(peak > 9.5 && peak < 10.5)
  assert.ok(Math.abs(at(0.091).speed * 3.6 - 16) < 0.001)
  assert.equal(at(0.091).speed, at(0.24).speed)
  assert.ok(sample(duration - 1).braking)
  const end = sample(duration)
  assert.equal(end.speed, 0)
  assert.ok(end.distance > 3.5 && end.distance < 4)
  assert.ok(Math.abs(end.head) < 0.001 && Math.abs(end.torso) < 0.001)
})

test('wider backset increases contact delay and peak lag for the same sled pulse', () => {
  const results = ['normal', 'wide'].map((variant) => {
    const { sample, eventTime, duration } = restraintTest({ variant })
    const frames = Array.from({ length: 601 }, (_, i) => sample(eventTime + i / 100))
    const first = frames.find((frame) => frame.compression > 1e-6)
    const peak = Math.max(...frames.map(({ head, torso }) => head - torso))
    const last = sample(duration)
    assert.ok(Math.abs(first.time - last.contactTime) < 0.00051)
    assert.ok(first.head > first.torso && first.flex > 0)
    assert.ok(frames.some((frame) => frame.head < 0 && !frame.compression))
    assert.equal(new Map(last.report.rows).get('Peak head lag'), Math.round(peak * 1000) + ' mm')
    assert.deepEqual(sample(eventTime + 0.8), frames[80])
    return { peak, contactTime: last.contactTime, distance: last.distance }
  })
  const [normal, wide] = results
  assert.equal(normal.distance, wide.distance)
  assert.ok(wide.contactTime > normal.contactTime + 0.01)
  assert.ok(wide.peak > normal.peak + 0.025)
})
