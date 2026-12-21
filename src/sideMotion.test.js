import test from 'node:test'
import assert from 'node:assert/strict'
import { sideMotion, peakTime, sideVelocity, gap } from './sideMotion.js'
import { makeSideTracks } from './model/sideTracks.js'
import { Group } from 'three'

test('Striker and Pearl exchange momentum at 50 mph, crumple, separate, scrub to a stop', () => {
  let last = 0
  for (let i = 0; i <= 420; i++) {
    const t = i / 200
    const a = sideMotion(t, 1),
      b = sideMotion(t, -1)
    assert.ok(a.shift >= last && a.lateralSpeed >= 0 && a.speed >= 0)
    assert.equal(a.shift, b.shift)
    assert.equal(a.strikerZ, -b.strikerZ)
    assert.equal(a.roll, -b.roll)
    assert.equal(a.yaw, -b.yaw)
    if (t <= peakTime) {
      assert.ok(Math.abs(1900 * (sideVelocity - a.speed) - 1810 * a.lateralSpeed) < 1e-8)
      assert.ok(Math.abs(a.strikerZ + a.noseCrush + a.intrusion - gap) < 0.009)
    }
    last = a.shift
  }
  const peak = sideMotion(peakTime, 1)
  assert.ok(Math.abs(peak.noseCrush - 0.54) < 1e-8)
  assert.ok(Math.abs(peak.intrusion - 0.29) < 1e-8)
  const final = sideMotion(2, 1)
  assert.ok(final.intrusion < peak.intrusion && final.intrusion > 0.25)
  assert.ok(final.strikerZ > gap)
  assert.equal(final.speed, 0)
  assert.equal(final.lateralSpeed, 0)
  assert.ok(final.shift > 8 && final.shift < 12)
})

test('Four wheel tracks rewind with the same playhead', () => {
  const wheels = new Group()
  for (const x of [-1.345, 1.345])
    for (const z of [-0.805, 0.805]) {
      const hub = new Group()
      hub.position.set(x, 0.364, z)
      wheels.add(hub)
    }
  const tracks = makeSideTracks(wheels, -1)
  const update = (t) => tracks.update({ ...sideMotion(t, -1), impactTime: t })
  update(0.34)
  const count = tracks.root.geometry.drawRange.count
  assert.ok(count > 0)
  update(2)
  assert.ok(tracks.root.geometry.drawRange.count > count)
  update(0.34)
  assert.equal(tracks.root.geometry.drawRange.count, count)
  update(-0.01)
  assert.equal(tracks.root.geometry.drawRange.count, 0)
  tracks.dispose()
})
