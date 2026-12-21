import test from 'node:test'
import assert from 'node:assert/strict'
import { programs } from './labPrograms.js'
import { preventionTests } from './preventionTests.js'

const near = (a, b, tolerance = 1e-7) => assert.ok(Math.abs(a - b) < tolerance, a + ' vs ' + b)

for (const { id: program, variants } of programs.filter(
  ({ id }) => id === 'front' || id === 'rear',
)) {
  for (const { id: variant, speeds } of variants) {
    for (const mph of speeds) {
      test(variant + ' at ' + mph + ' mph warns, brakes and stops on a reproducible path', () => {
        const { sample, eventTime, duration } = preventionTests({ program, variant, mph })
        const initial = sample(0)
        const onset = sample(eventTime)
        const result = sample(duration)
        const sign = program === 'rear' ? -1 : 1
        assert.equal(initial.distance, 0)
        assert.equal(initial.speed, 0)
        assert.equal(initial.warning, false)
        assert.equal(sample(eventTime - 0.1).warning, true)
        assert.equal(sample(eventTime - 0.1).braking, false)
        assert.equal(onset.braking, true)
        assert.equal(onset.rate, 0.5)
        near(onset.speed, sign * mph * 0.44704)
        assert.equal(result.speed, 0)
        assert.equal(result.warning, false)
        assert.equal(result.hit, mph === 43)
        const readings = Object.fromEntries(result.report.rows)
        near(parseFloat(readings['AEB onset']), onset.gap, 0.0051)
        near(
          parseFloat(readings['Braking distance']),
          sign * (result.distance - onset.distance),
          0.0051,
        )
        let prev = initial
        for (let t = 0.01; t < duration; t += 0.01) {
          const frame = sample(t)
          assert.ok(frame.gap >= 0 && Math.abs(frame.pitch) < 0.05)
          assert.ok(sign * frame.speed >= 0)
          if (prev.braking) assert.ok(Math.abs(frame.speed) <= Math.abs(prev.speed))
          // Physical seconds must drive speed and distance through both time scales.
          near(
            frame.distance - prev.distance,
            ((frame.speed + prev.speed) * (frame.time - prev.time)) / 2,
            0.0001,
          )
          if (!frame.hit) near(frame.targetX - frame.distance, initial.targetX)
          prev = frame
        }
        assert.deepEqual(sample(eventTime), onset)
        assert.deepEqual(sample(0), initial)
      })
    }
  }
}

test('the soft car starts rolling at contact speed without crossing the front bumper', () => {
  const { duration, sample, eventTime } = preventionTests({
    program: 'front',
    variant: 'vehicle',
    mph: 43,
  })
  let t = eventTime
  while (t < duration && !sample(t).hit) t += 0.001
  const contact = sample(t)
  assert.equal(contact.hit, true)
  near(contact.gap, 0, 0.00001)
  const after = sample(t + 0.001)
  near(
    (after.targetTravel - contact.targetTravel) / (after.time - contact.time),
    contact.speed,
    0.01,
  )
  const final = sample(duration)
  assert.ok(final.targetTravel > 0 && final.gap > 0)
  near(final.targetX, -2.31 - 2.32 - final.gap)
})

test('the crossing targets move through the unbraked conflict point and clear the lane', () => {
  for (const [program, variant, mph, depth] of [
    ['rear', 'crossing', 4, 1.064],
    ['front', 'pedestrian', 25, 0.26],
  ]) {
    const { duration, sample, eventTime } = preventionTests({ program, variant, mph })
    const onset = sample(eventTime)
    assert.ok(onset.targetZ < 0)
    let t = eventTime
    while (t < duration && sample(t).targetZ < 0) t += 0.001
    const crossing = sample(t)
    near((crossing.time - onset.time) * Math.abs(onset.speed), onset.gap + depth, 0.01)
    assert.ok(crossing.gap > 0.8 && !crossing.hit)
    assert.ok(sample(duration).targetZ > 4)
  }
})
