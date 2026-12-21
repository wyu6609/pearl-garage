import test from 'node:test'
import assert from 'node:assert/strict'
import { makeExplodedBuffer } from './explodedSound.js'

function render(opening, sampleRate) {
  const ctx = {
    sampleRate,
    createBuffer(channels, length, rate) {
      assert.equal(channels, 2)
      assert.equal(length / rate, 1.92)
      const data = Array.from({ length: channels }, () => new Float32Array(length))
      return { getChannelData: (i) => data[i] }
    },
  }
  const buffer = makeExplodedBuffer(ctx, opening)
  return [buffer.getChannelData(0), buffer.getChannelData(1)]
}

test('explosion and assembly each render one peak-safe stereo stroke with quiet boundaries', () => {
  for (const opening of [true, false]) {
    const [l, r] = render(opening, 48000)
    for (const samples of [l, r]) {
      assert.equal(Math.abs(samples[0]), 0)
      assert.equal(Math.abs(samples.at(-1)), 0)
      let peak = 0
      for (const value of samples) peak = Math.max(peak, Math.abs(value))
      assert.ok(peak <= 0.701 && peak >= 0.3)
      // The middle of the mechanism must still be audible on a partial move.
      for (let i = 0; i < samples.length; i += samples.length / 8) {
        const slice = samples.subarray(i, i + samples.length / 8)
        const rms = Math.sqrt(slice.reduce((sum, v) => sum + v * v, 0) / slice.length)
        assert.ok(rms > 0.02 && rms < 0.18)
      }
    }
    assert.ok(l.some((v, i) => Math.abs(v - r[i]) > 0.12))
  }
})

test('the release and lock have distinct attacks and repeat predictably', () => {
  const [release] = render(true, 44100)
  const [lock] = render(false, 44100)
  assert.notDeepEqual(release.slice(0, 960), lock.slice(0, 960))
  assert.deepEqual(render(true, 44100)[0], release)
})
