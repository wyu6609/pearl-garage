import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3 } from 'three'
import { contactTime, createCrashTest, advanceCrashTest } from '../crashTest.js'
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
  let previous = -Infinity
  for (const seconds of [0, 0.4, 0.9, 1.2, 1.6, 2.7, 4.5, 6.7]) {
    const run = sample(seconds)
    const bounds = new Box3().setFromObject(pack, true)
    if (seconds <= 1.6) {
      assert.ok(bounds.min.x > previous)
      previous = bounds.min.x
    }
    if (seconds === 1.6) assert.ok(bounds.min.x >= -1.62 && bounds.min.x < -1.48)
    // Reserve room for nose dive during the crush pulse.
    assert.ok(bounds.min.x + run.x > 0.04 && bounds.min.y > 0.2)
    assert.equal(lead.visible, run.impactTime >= 0.07)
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
