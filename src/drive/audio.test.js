import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as tick } from 'node:timers/promises'
import { createDriveAudio } from './audio.js'

function setup(
  t,
  load = () => Promise.resolve({ ok: true, arrayBuffer: async () => ({ duration: 7.69 }) }),
) {
  const sources = []
  let requests = 0
  t.mock.method(globalThis, 'fetch', (url) => {
    if (!url.endsWith('audio/reverse.wav')) return new Promise(() => {})
    return load(++requests)
  })
  const param = () => ({
    setTargetAtTime(value, time, decay) {
      assert.ok(Number.isFinite(value) && decay > 0)
      this.value = value
    },
    cancelScheduledValues() {},
    setValueAtTime() {},
    linearRampToValueAtTime(value) {
      this.value = value
    },
  })
  const node = () => ({
    frequency: param(),
    gain: param(),
    Q: param(),
    pan: param(),
    connect(to) {
      this.output = to
    },
    disconnect() {},
    start(time, offset) {
      this.offset = offset
      if (this.loopStart) sources.push(this)
    },
    stop() {
      this.stopped = true
    },
  })
  const context = {
    currentTime: 0,
    sampleRate: 44100,
    createGain: node,
    createBufferSource: node,
    createBiquadFilter: node,
    createStereoPanner: node,
    createBuffer: () => ({ duration: 4, getChannelData: () => new Float32Array(0) }),
    async resume() {},
    async suspend() {},
    async decodeAudioData(data) {
      return data
    },
  }
  const audio = createDriveAudio([], assert.fail, context)
  const car = {
    free: true,
    elapsed: 0,
    mph: 0,
    distance: 0,
    conditions: { rain: 0 },
    preset: 'chase',
  }
  const shift = (gear) => audio.update({ ...car, gear }, {}, 1)
  audio.setActive(true)
  return { audio, car, shift, sources, requests: () => requests }
}

test('Free Drive sustains one loop only in R, including at rest and through cabin changes', async (t) => {
  const { audio, car, shift, sources, requests } = setup(t)
  car.free = false
  shift('R')
  assert.equal(requests(), 0)
  car.free = true
  car.forward = -1
  shift('D') // Braking before the direction change.
  await tick()
  assert.equal(sources.length, 1)
  const [source] = sources
  assert.ok(source.loop)
  assert.equal(source.offset, source.loopStart)
  assert.equal(source.loopStart, 0.125)
  assert.equal(source.loopEnd, source.buffer.duration - 0.125)
  const speaker = source.output
  assert.equal(speaker.gain.value, 0)
  shift('R')
  const exterior = speaker.gain.value
  assert.ok(exterior > 0)
  car.elapsed = 1
  car.mph = 6
  car.preset = 'cabin'
  shift('R')
  assert.ok(speaker.gain.value > 0 && speaker.gain.value < exterior)
  car.mph = car.forward = 0
  car.preset = 'pedals'
  shift('R')
  assert.ok(speaker.gain.value > 0)
  shift('D')
  assert.equal(speaker.gain.value, 0)
  shift('R')
  car.elapsed = 0
  shift('P')
  assert.equal(speaker.gain.value, 0)
  shift('R')
  assert.equal(requests(), 1)
  audio.setActive(false)
  assert.equal(speaker.output.output.output.gain.value, 0)
  audio.close()
  assert.ok(source.stopped)
})

test('a delayed reverse recording obeys the latest gear and cannot start after close', async (t) => {
  for (const close of [false, true]) {
    const { audio, shift, sources } = setup(t)
    shift('R')
    if (close) audio.close()
    else shift('P')
    await tick()
    if (close) assert.equal(sources.length, 0)
    else {
      assert.equal(sources[0].output.gain.value, 0)
      audio.close()
    }
    t.mock.restoreAll()
  }
})

test('failed reverse preload retries only on the next shift into R', async (t) => {
  const { audio, shift, requests, sources } = setup(t, async (attempt) => ({
    ok: attempt > 1,
    arrayBuffer: async () => ({ duration: 7.69 }),
  }))
  shift('R')
  await tick()
  shift('R')
  shift('D')
  assert.equal(requests(), 1)
  shift('R')
  await tick()
  assert.equal(requests(), 2)
  assert.ok(sources[0].output.gain.value > 0)
  audio.close()
})
