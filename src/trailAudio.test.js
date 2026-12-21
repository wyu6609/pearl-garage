import test from 'node:test'
import assert from 'node:assert/strict'
import { createGarageAudio } from './garageAudio.js'

function garage(t) {
  const sources = []
  let connections = 0
  const param = () => ({
    setValueAtTime() {},
    setValueCurveAtTime() {},
    exponentialRampToValueAtTime() {},
    linearRampToValueAtTime() {},
  })
  const node = () => ({
    connect(target) {
      connections++
      return target
    },
    disconnect() {
      connections--
    },
    gain: param(),
    frequency: param(),
    Q: param(),
    start(at) {
      this.at = at
      sources.push(this)
    },
    stop(end) {
      this.end = end
    },
  })
  const ctx = {
    sampleRate: 48000,
    state: 'running',
    currentTime: 0,
    createBuffer: () => ({ duration: 2, getChannelData: () => new Float32Array(1) }),
    createDynamicsCompressor: () => ({
      ...node(),
      threshold: param(),
      knee: param(),
      ratio: param(),
      attack: param(),
      release: param(),
    }),
    createGain: node,
    createOscillator: node,
    createBufferSource: node,
    createBiquadFilter: node,
    async close() {},
  }
  const previous = globalThis.window
  globalThis.window = {
    AudioContext: function () {
      return ctx
    },
  }
  t.after(() => {
    if (previous === undefined) delete globalThis.window
    else globalThis.window = previous
  })
  return { audio: createGarageAudio(), ctx, sources, connections: () => connections }
}

test('garage tools make bounded one-shots and stop on mute, interruption and disposal', (t) => {
  const { audio, ctx, sources, connections } = garage(t)
  audio.trail('lift')
  audio.unlock()
  ctx.state = 'suspended'
  audio.trail('lift')
  assert.equal(sources.length, 0)
  ctx.state = 'running'
  for (const cue of ['lift', 'loosen', 'tighten', 'fit', 'lock', 'power']) {
    audio.trail(cue)
    assert.ok(sources.length > 0)
    for (const s of sources.splice(0)) {
      assert.ok(s.at >= 0 && s.at < s.end && s.end < 0.7)
      s.onended()
    }
    assert.equal(connections(), 1) // Only the garage compressor remains.
  }
  for (const stop of [() => audio.trail('tighten'), audio.stop, audio.dispose]) {
    audio.trail('loosen')
    const current = sources.slice()
    stop()
    assert.ok(current.every((s) => s.end <= 0.011))
    for (const s of sources.splice(0)) s.onended()
    assert.equal(connections(), 1)
  }
  audio.trail('fit')
  assert.equal(sources.length, 0)
})

test('trailer hardware and cargo door sounds respect unlock, mute and disposal', (t) => {
  const { audio, ctx, sources, connections } = garage(t)
  audio.trailer('slide')
  audio.unlock()
  ctx.state = 'suspended'
  audio.trailer('roll')
  assert.equal(sources.length, 0)
  ctx.state = 'running'
  for (const cue of [
    'slide', 'pin', 'clip', 'wheels', 'couple', 'chains', 'plug', 'unplug', 'release',
    'unlatch', 'roll', 'stop', 'latch',
  ]) {
    audio.trailer(cue)
    assert.ok(sources.length > 0 && sources.length <= 26, cue)
    for (const s of sources.splice(0)) {
      assert.ok(s.at >= 0 && s.at < s.end && s.end <= 2.01, cue)
      s.onended()
    }
    assert.equal(connections(), 1, cue)
  }
  for (const cancel of [() => audio.trailer('stop'), () => audio.trailer('latch'), audio.stop, audio.dispose]) {
    audio.trailer('roll', 0.46)
    const rolling = sources.slice()
    assert.ok(rolling.some((s) => Math.abs(s.end - 0.463) < 0.001))
    cancel()
    assert.ok(rolling.every((s) => s.end <= 0.011))
    for (const s of sources.splice(0)) s.onended()
    assert.equal(connections(), 1)
  }
  audio.trailer('couple')
  assert.equal(sources.length, 0)
})
