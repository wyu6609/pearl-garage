import test from 'node:test'
import assert from 'node:assert/strict'
import { illuminance, laneWidth, nightTest, probeDistance } from './nightTest.js'

const low = nightTest({ mph: 40, variant: 'low' })
const high = nightTest({ mph: 40, variant: 'high' })

test('Low and high beam results follow the edge and glare detector readings', () => {
  for (const run of [low, high]) {
    const { reach, speed, report } = run.sample(0)
    let peak = 0
    for (let d = 5; d <= probeDistance; d += 0.25) {
      const { glare, edge } = run.sample((probeDistance - d) / speed)
      peak = Math.max(peak, glare)
      if (d >= 10) assert.equal(edge >= 5, d <= reach)
    }
    assert.equal(report.rows[1][1], peak.toFixed(2) + ' lx')
    assert.equal(report.rows[0][1], Math.round(reach) + ' m')
  }
  assert.ok(high.sample(0).reach > low.sample(0).reach)
  assert.ok(high.sample(6).glare > low.sample(6).glare)
  assert.ok(
    illuminance(80, -laneWidth / 2, 0.25, false) > illuminance(80, laneWidth / 2, 0.25, false),
  )
})

test('Lane correction and blind spot steering use opposite steering inputs and clear both hazards', () => {
  const drift = low.sample(10.2)
  assert.equal(drift.alert, 'lane')
  assert.ok(drift.lateral < -0.7 && drift.steer > 0)
  assert.ok(Math.abs(low.sample(11.8).lateral) < 0.001)
  const merge = low.sample(13.5)
  assert.equal(merge.indicator, 'left')
  assert.equal(merge.alert, 'blind')
  assert.ok(merge.passingX > 0 && merge.passingX < 3)
  assert.ok(merge.lateral > 0.5 && merge.steer < 0)
  assert.ok(Math.abs(low.sample(15).lateral) < 0.001)
})

test('FCW precedes driver braking and playback is reversible down to the final stop', () => {
  const warning = high.sample(high.eventTime)
  assert.equal(warning.alert, 'forward')
  assert.equal(warning.braking, false)
  assert.ok(Math.abs(warning.gap / warning.speed - 2.3) < 0.001)
  const stopped = high.sample(high.duration)
  assert.ok(stopped.braking && stopped.gap > 4 && stopped.gap < 5)
  assert.equal(stopped.speed, 0)
  let previous = -Infinity
  for (let t = 0; t <= high.duration; t += 0.05) {
    const s = high.sample(t)
    assert.ok(s.distance >= previous && s.speed >= 0)
    assert.ok(laneWidth / 2 - Math.abs(s.lateral) > 0.93)
    assert.equal(s.warning, Boolean(s.alert))
    previous = s.distance
  }
  assert.deepEqual(high.sample(high.eventTime), warning)
})
