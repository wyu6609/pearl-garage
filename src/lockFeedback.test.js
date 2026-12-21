import test from 'node:test'
import assert from 'node:assert/strict'
import { createLockFeedback } from './lockFeedback.js'

for (const hz of [8, 30, 60, 120])
  test('lock confirms only after final latch at ' + hz + ' fps', () => {
    let beeps = 0,
      pulses = 0,
      last = false
    const signal = createLockFeedback(() => beeps++)
    const panels = { targets: {}, positions: { hatch: 1 } }
    function run() {
      for (let i = 0; i < hz * 2; i++) {
        const lit = signal.step(1 / hz, panels)
        if (lit && !last) pulses++
        last = lit
      }
    }
    signal.request(false, true)
    run()
    assert.deepEqual([beeps, pulses], [0, 0])
    panels.positions.hatch = 0
    run()
    assert.deepEqual([beeps, pulses, last], [1, 2, false])
    signal.request(true, true)
    panels.targets.frontLeft = true
    run()
    assert.deepEqual([beeps, pulses, last], [2, 3, false])
    signal.request(false)
    panels.targets.frontLeft = false
    signal.step(0.04, panels)
    signal.request(true)
    run()
    assert.deepEqual([beeps, pulses], [2, 3])
  })
