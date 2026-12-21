import test from 'node:test'
import assert from 'node:assert/strict'
import { createCatTrip } from './catTrip.js'

function fixture(random = 0.25) {
  const calls = []
  const cats = createCatTrip(
    (index, panic) => calls.push({ index, panic }),
    () => random,
  )
  function run(seconds, options = {}) {
    let pose
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      pose = cats.step(1 / 60, { mph: 0, ...options })
    }
    return pose
  }
  return { cats, calls, run }
}

const trunk = { hatch: true, inspecting: true }
const highway = { travelling: true, mph: 37 }

test('the closed garage stays quiet and cats take turns greeting an open hatch', () => {
  const { calls, run } = fixture()
  run(60)
  assert.equal(calls.length, 0)
  const { mouths } = run(1, trunk)
  assert.deepEqual(calls, [{ index: 1, panic: 0 }])
  assert.ok(mouths[1] > 0)
  assert.equal(mouths.filter(Boolean).length, 1)
  run(1, trunk)
  assert.deepEqual(calls[1], { index: 2, panic: 0 })
  assert.deepEqual(run(1, trunk).mouths, [0, 0, 0, 0])
  run(40)
  assert.equal(calls.length, 2)
})

test('tapping a carrier focuses the chosen cat and leaving the trunk clears focus and pending replies', () => {
  const { cats, calls, run } = fixture()
  run(0.1, trunk)
  cats.select(3)
  const focused = run(0.5, trunk)
  assert.equal(focused.index, 3)
  assert.equal(focused.focus, 1)
  assert.deepEqual(calls, [{ index: 3, panic: 0 }])
  cats.select(null)
  const partial = run(0.2, trunk)
  assert.ok(partial.focus > 0 && partial.focus < 1)
  cats.select(0)
  assert.equal(run(0.5).focus, 0)
  assert.equal(cats.selected, null)
  assert.equal(calls.length, 1)
})

test('fast driving provokes a staggered chorus, with no repeated burst at the same threshold', () => {
  const { calls, run } = fixture(0.85)
  run(0.5, highway)
  assert.equal(calls.length, 1)
  assert.ok(calls[0].panic > 0.6)
  run(2.2, highway)
  assert.equal(new Set(calls.map((c) => c.index)).size, 4)
  for (const mph of [31, 32, 30, 34]) run(1, { travelling: true, mph })
  assert.equal(calls.length, 4)
  assert.ok(run(2, { travelling: true, mph: 12 }).panic < 0.01)
  run(0.5, highway)
  assert.equal(calls.length, 5)
  run(1, { travelling: true, mph: 15 })
  assert.equal(calls.length, 5)
  run(14, { travelling: true, mph: 15 })
  assert.equal(calls.at(-1).panic, 0)
})

test('dialogue suppresses replies and reduced motion keeps the mouths still', () => {
  const { calls, run } = fixture()
  run(1, highway)
  const before = calls.length
  run(22, { ...highway, quiet: true })
  run(0.5, highway)
  assert.equal(calls.length, before)
  run(0.1)
  const pose = run(1, { ...trunk, reduced: true })
  assert.deepEqual(pose.mouths, [0, 0, 0, 0])
  assert.equal(calls.length, before + 1)
})
