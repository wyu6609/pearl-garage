import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { programs, programSettings } from './labPrograms.js'
import { createCrashTest, createLabPreview, advanceCrashTest, seekCrashTest } from './crashTest.js'
import { frameCrashCamera, inside } from './model/labCamera.js'

test('the six lab programs validate presets independently of the impact speed', () => {
  assert.equal(programs.length, 6)
  assert.equal(programSettings('invalid'), null)
  assert.throws(() => createCrashTest(1, 'invalid'), RangeError)
  for (const { id, variants } of programs)
    for (const v of variants) {
      const test = createCrashTest(1, id, 150, v.id)
      assert.equal(test.mph, v.defaultMph)
      assert.equal(test.variant, v.id)
      test.impactMph = 94
      const chooser = createLabPreview(2, test.mph, test)
      assert.equal(chooser.lastProgram, id)
      assert.equal(chooser.lastVariant, v.id)
      assert.equal(chooser.mph, v.defaultMph)
      assert.equal(chooser.impactMph, 94)
      assert.equal(chooser.phase, 'ready')
      assert.equal(chooser.program, undefined)
    }
})

for (const { id, variants } of programs) {
  test(id + ' stays deterministic through countdown, seek, inspection and replay', () => {
    for (const v of variants)
      for (const mph of v.speeds) {
        const run = createCrashTest(1, id, mph, v.id)
        assert.equal(run.count, 3)
        assert.equal(run.speed, 0)
        assert.equal(run.mph, mph)
        assert.ok(run.eventTime >= 3 && run.eventTime < run.finish)
        assert.equal({ ...run }.sample, undefined)
        advanceCrashTest(run, run.eventTime)
        const event = structuredClone(run.motion)
        assert.equal(run.count, 0)
        assert.ok(event.status && event.reading && run.report.note && run.report.rows.length >= 3)
        seekCrashTest(run, run.finish + 2)
        assert.equal(run.phase, 'result')
        for (const time of [run.finish, 0, run.eventTime - 0.01, run.eventTime]) {
          seekCrashTest(run, time)
          advanceCrashTest(run, 5)
          assert.equal(run.elapsed, time)
          for (const aspect of [390 / 844, 1.65]) {
            const camera = new PerspectiveCamera(60, aspect)
            for (const shot of ['auto', 'manual', 'dummy', 'rear']) {
              run.shot = shot
              if (shot === 'rear') inside(camera, run, true)
              else frameCrashCamera(camera, run, shot === 'manual')
              assert.ok(camera.fov > 0 && camera.fov < 180)
              assert.ok(
                [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements].every(
                  Number.isFinite,
                ),
              )
            }
          }
        }
        assert.deepEqual(run.motion, event)
        const replay = createCrashTest(2, id, mph, v.id)
        seekCrashTest(replay, replay.eventTime)
        assert.deepEqual(replay.motion, event)
      }
  })
}
