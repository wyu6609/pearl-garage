import test from 'node:test'
import assert from 'node:assert/strict'
import { createCatAudio, meowDuration, meowMouth } from './catAudio.js'

test('four different calls track jaw opening and return to rest in calm and fast driving', () => {
  for (const panic of [0, 0.3, 0.5, 1]) {
    const shapes = new Set()
    for (let index = 0; index < 4; index++) {
      const duration = meowDuration(index, panic)
      assert.ok(duration > 0.5 && duration < 2)
      const values = Array.from({ length: 121 }, (_, i) =>
        meowMouth(index, panic, (i / 120) * duration),
      )
      assert.ok(values.every((n) => n >= 0 && n <= 1))
      assert.equal(values[0], 0)
      assert.ok(values.at(-1) < 1e-6)
      assert.ok(Math.max(...values) > 0.65)
      shapes.add(values.join(','))
    }
    assert.equal(shapes.size, 4)
  }
})

test('cancelled meows stay silent after loading and a failed fetch retries safely', async (t) => {
  let calls = 0
  let decode
  t.mock.method(globalThis, 'fetch', async () => {
    if (++calls === 1) throw new Error('offline')
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) }
  })
  let starts = 0
  const context = {
    currentTime: 0,
    state: 'running',
    decodeAudioData: () =>
      new Promise((resolve) => {
        decode = resolve
      }),
    createBufferSource() {
      starts++
    },
  }
  const audio = createCatAudio()
  await audio.prepare(context)
  const ready = audio.prepare(context)
  assert.equal(audio.prepare(context), ready)
  assert.equal(audio.play(context, 1, 1, true), meowDuration(1, 1))
  audio.stop()
  await new Promise((resolve) => setImmediate(resolve))
  decode({})
  await ready
  audio.dispose()
  audio.play(context, 0, 0)
  assert.equal(calls, 2)
  assert.equal(starts, 0)
})
