import test from 'node:test'
import assert from 'node:assert/strict'
import { makeCrashAudio } from './crashAudio.js'

function setup() {
  const events = []
  let connected = 0
  function input(value = 1) {
    return {
      value,
      setValueAtTime(v) {
        this.value = v
      },
      linearRampToValueAtTime(v) {
        this.value = v
      },
      setTargetAtTime(v) {
        this.value = v
      },
      cancelScheduledValues() {},
    }
  }
  const ctx = {
    sampleRate: 48000,
    state: 'running',
    currentTime: 0,
    destination: {},
    createBuffer(channels, frames, rate) {
      const tracks = Array.from({ length: channels }, () => new Float32Array(frames))
      return { duration: frames / rate, rate, tracks, getChannelData: (i) => tracks[i] }
    },
    createGain() {
      return {
        gain: input(),
        connect(node) {
          connected++
          return node
        },
        disconnect() {
          connected--
        },
      }
    },
    createBufferSource() {
      return {
        playbackRate: input(),
        connect(node) {
          connected++
          return node
        },
        disconnect() {
          connected--
        },
        start(t, offset) {
          this.offset = offset
          events.push(this)
        },
        stop(t) {
          this.until = t
        },
      }
    },
  }
  const audio = makeCrashAudio(ctx)
  function tick(elapsed, phase, count = 0, speed = 0, impactTime = -1, run = 1) {
    ctx.currentTime = Math.max(ctx.currentTime, elapsed)
    audio.update({ run, phase, count, speed, elapsed, impactTime })
  }
  function finish() {
    audio.dispose()
    for (const e of events) {
      assert.ok(e.until <= ctx.currentTime + 0.021)
      e.onended()
    }
    assert.equal(connected, 0)
    assert.equal(ctx.state, 'running')
  }
  return { events, tick, finish }
}

test('the lab ticks once per number, accelerates one tow loop and releases it at contact', () => {
  const { events, tick, finish } = setup()
  for (let i = 0; i < 3; i++) {
    tick(i, 'countdown', 3 - i)
    tick(i + 0.45, 'countdown', 3 - i)
  }
  assert.equal(events.length, 3)
  tick(3, 'launch')
  const tow = events.at(-1)
  assert.equal(events.length, 5)
  assert.ok(tow.loop)
  const initial = tow.playbackRate.value
  tick(6.97, 'launch', 0, 15.64)
  assert.ok(tow.playbackRate.value > initial)
  tick(7, 'impact', 0, 15.64, 0.001)
  assert.ok(tow.until <= 7.021)
  assert.equal(events.at(-1).offset, 0)
  tick(10.6, 'impact', 0, 0, 0.18)
  tick(13, 'impact', 0, 0, 0.78)
  assert.equal(events.length, 6)
  for (const event of events) {
    const [left, right] = event.buffer.tracks
    let peak = 0
    for (const samples of [left, right]) {
      assert.equal(Math.abs(samples[0]), 0)
      assert.equal(Math.abs(samples.at(-1)), 0)
      for (const x of samples) peak = Math.max(peak, Math.abs(x))
    }
    assert.ok(peak > 0.05 && peak < 0.83)
    assert.ok(left.some((x, i) => Math.abs(x - right[i]) > 0.01))
  }
  const { tracks, rate } = events.at(-1).buffer
  function rms(t) {
    const samples = tracks[0].slice(t * rate, (t + 0.3) * rate)
    return Math.sqrt(samples.reduce((a, x) => a + x * x, 0) / samples.length)
  }
  assert.ok(rms(0) > rms(1) && rms(1) > rms(4.3) && rms(4.3) > 0.003)
  tick(13.72, 'result')
  tick(0, 'countdown', 3, 0, -1, 2)
  assert.equal(events.length, 7)
  tick(14, 'result')
  finish()
})

test('enabling sound mid-run plays only the remaining motion, including the slow-motion tail', () => {
  const { events, tick, finish } = setup()
  tick(1.8, 'countdown', 2)
  assert.equal(events.length, 0)
  tick(4.7, 'launch', 0, 10)
  assert.equal(events.length, 1)
  assert.ok(events[0].loop)
  finish()
  for (const [physical, display] of [
    [0.09, 1.8],
    [0.38, 4.4],
    [1.08, 6.3],
  ]) {
    const resumed = setup()
    resumed.tick(7 + display, 'impact', 0, 0, physical)
    assert.equal(resumed.events.length, 1)
    assert.ok(Math.abs(resumed.events[0].offset - display) < 1e-5)
    resumed.finish()
    resumed.tick(0, 'countdown', 3)
    assert.equal(resumed.events.length, 1)
  }
})
