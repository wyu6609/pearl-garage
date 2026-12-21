import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3 } from 'three'
import {
  pulse,
  maxCrush,
  nose,
  contactTime,
  createCrashTest,
  advanceCrashTest,
} from '../crashTest.js'
import { makeCrashStructure } from './crashStructure.js'

test('the reinforcement folds behind the barrier and the released lamp lead stays tethered on replay', () => {
  const structure = makeCrashStructure()
  const [pack, lead] = structure.root.children
  function sample(seconds) {
    const run = createCrashTest(1)
    advanceCrashTest(run, contactTime + seconds)
    structure.update(run)
    return run
  }
  sample(-0.1)
  assert.equal(structure.root.visible, false)
  const peak = pulse * 20
  let previous = -Infinity
  for (const seconds of [0, 0.4, 0.9, 1.2, peak, 2.7, 4.5, 6.7]) {
    const run = sample(seconds)
    const bounds = new Box3().setFromObject(pack, true)
    if (seconds <= peak) {
      assert.ok(bounds.min.x > previous)
      previous = bounds.min.x
    }
    if (seconds === peak)
      assert.ok(bounds.min.x > maxCrush - nose && bounds.min.x < maxCrush - nose + 0.22)
    // Reserve room for nose dive during the crush pulse.
    assert.ok(bounds.min.x + run.x > 0.04 && bounds.min.y > 0.2)
    assert.equal(lead.visible, run.impactTime >= 0.93 * pulse)
    if (lead.visible) {
      const cable = new Box3().setFromObject(lead, true)
      assert.ok(cable.intersectsBox(bounds))
      assert.ok(cable.min.x + run.x > 0.04 && cable.min.y > 0.25)
    }
  }
  const rest = new Box3().setFromObject(lead, true)
  sample(-2)
  assert.equal(lead.visible, false)
  assert.equal(pack.morphTargetInfluences[0], 0)
  sample(6.7)
  assert.deepEqual(new Box3().setFromObject(lead, true), rest)
  structure.dispose()
})

test('a low speed impact keeps the harness attached and higher speeds release at carrier break', () => {
  for (const mph of [5, 25, 50, 150]) {
    const structure = makeCrashStructure(mph)
    const [pack, lead] = structure.root.children
    const test = createCrashTest(1, 0, mph)
    advanceCrashTest(test, contactTime + 20 * test.pulse)
    structure.update(test)
    assert.equal(lead.visible, mph >= 50)
    assert.ok(new Box3().setFromObject(pack, true).min.x > -test.x)
    if (lead.visible) assert.ok(new Box3().setFromObject(lead, true).min.x > -test.x)
    structure.dispose()
  }
})
