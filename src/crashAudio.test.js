import test from 'node:test'
import assert from 'node:assert/strict'
import { makeCrashAudio } from './crashAudio.js'
import { createCrashTest, advanceCrashTest, contactTime, seekCrashTest } from './crashTest.js'
import { sideProfile } from './sideMotion.js'
import { ruptureAt } from './rupture.js'
import { structuralTests } from './structuralTests.js'
import { restraintTest } from './restraintTest.js'
import { nightTest } from './nightTest.js'
import { preventionTests } from './preventionTests.js'
import { effectLength } from './labEffects.js'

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
          this.next = node
          connected++
          return node
        },
        disconnect() {
          connected--
        },
      }
    },
    createStereoPanner() {
      return { ...this.createGain(), pan: input(0) }
    },
    createBufferSource() {
      return {
        playbackRate: input(),
        connect(node) {
          this.bus = node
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
  function tick(
    elapsed,
    phase,
    count = 0,
    speed = 0,
    impactTime = -1,
    run = 1,
    side = 0,
    paused = false,
  ) {
    ctx.currentTime = Math.max(ctx.currentTime, elapsed)
    audio.update({ run, phase, count, speed, elapsed, impactTime, side, paused, mph: 50 })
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
  return { events, tick, finish, ctx, update: audio.update }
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
  tick(6.97, 'launch', 0, 22.352)
  assert.ok(tow.playbackRate.value > initial)
  tick(7, 'impact', 0, 22.352, 0.001)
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
  tick(14.4, 'result')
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

test('side runs approach the struck door, share one scrub mix and reset for frontal runs', () => {
  const { events, tick, finish } = setup()
  let sideMix
  for (const side of [1, -1]) {
    const run = side === 1 ? 1 : 2
    tick(0, 'ready', 3, 0, -1, run, side)
    assert.equal(events.length, (run - 1) * 2)
    tick(3.4, 'launch', 0, 1, -3, run, side)
    const tow = events.at(-1)
    const pan = tow.bus.next.pan
    const far = pan.value * -side
    tick(6.97, 'launch', 0, 50 * 0.44704, -0.03, run, side)
    const near = pan.value * -side
    assert.ok(far > near && near > 0.45)
    tick(7, 'impact', 0, 22.352, 0, run, side)
    const hit = events.at(-1)
    assert.ok(tow.until <= 7.021)
    assert.ok(hit.bus.next.pan.value * -side > 0)
    assert.equal(hit.offset, 0)
    sideMix ??= hit.buffer
    assert.equal(hit.buffer, sideMix)
    tick(7, 'ready', 3, 0, -1, run)
    assert.ok(hit.until <= 7.021)
  }
  tick(7, 'impact', 0, 22.352, 0, 3)
  const front = events.at(-1)
  assert.equal(front.bus.next.pan, undefined)
  function slideEnergy(samples) {
    return samples.slice(4 * sideMix.rate, 5 * sideMix.rate).reduce((sum, x) => sum + x * x, 0)
  }
  for (const [i, samples] of sideMix.tracks.entries()) {
    assert.ok(samples.every((x) => Math.abs(x) < 0.83))
    assert.ok(slideEnergy(samples) > slideEnergy(front.buffer.tracks[i]))
  }
  finish()
})

test('mid-slide audio seeks the correct side without restarting the strike', () => {
  const { events, tick, finish } = setup()
  tick(11.4, 'impact', 0, 3, 0.38, 1, -1)
  assert.equal(events.length, 1)
  assert.ok(Math.abs(events[0].offset - 4.4) < 1e-5)
  assert.ok(events[0].bus.next.pan.value > 0)
  finish()
})

test('pause consumes crossed countdown and launch cues without repeating them on resume', () => {
  const { events, tick, finish } = setup()
  tick(0, 'countdown', 3)
  tick(0.04, 'countdown', 3, 0, -1, 1, 0, true)
  assert.equal(events[0].until, 0.04)
  tick(0.06, 'countdown', 3)
  tick(1.02, 'countdown', 2, 0, -1, 1, 0, true)
  tick(1.03, 'countdown', 2)
  assert.equal(events.length, 1)
  tick(2, 'countdown', 1)
  tick(3, 'launch')
  assert.equal(events.length, 4)
  tick(3.05, 'launch', 0, 1, -1, 1, 0, true)
  assert.equal(events[2].until, 3.05)
  assert.equal(events[3].until, 3.05)
  tick(3.05, 'launch', 0, 1)
  assert.equal(events.length, 5)
  assert.ok(events[4].loop && events[4].offset > 0)
  finish()
})

test('all 50 mph runs mute tails while stepping and seek to the exact impact frame on resume', () => {
  for (const side of [0, 1, -1]) {
    const { events, tick, finish, ctx } = setup()
    tick(4.4, 'launch', 0, 25 * 0.44704, -1.4, 1, side)
    assert.ok(Math.abs(events[0].playbackRate.value - 0.85) < 1e-6)
    tick(5.8, 'launch', 0, 50 * 0.44704, -0.03, 1, side)
    assert.ok(Math.abs(events[0].playbackRate.value - 1.32) < 1e-6)
    tick(5.84, 'impact', 0, 22, 0, 1, side)
    tick(5.85, 'impact', 0, 22, 0.0005, 1, side, true)
    assert.ok(events.every((voice) => voice.until === 5.85 && voice.bus.gain.value === 0))
    ctx.currentTime += 30
    tick(5.86, 'impact', 0, 22, 0.001, 1, side, true)
    tick(10.24, 'impact', 0, 2, 0.38, 1, side, true)
    assert.equal(events.length, 2)
    tick(10.24, 'impact', 0, 2, 0.38, 1, side)
    assert.equal(events.length, 3)
    assert.ok(Math.abs(events[2].offset - 4.4) < 1e-6)
    tick(12.84, 'impact', 0, 0, 1.78, 1, side, true)
    tick(12.84, 'impact', 0, 0, 1.78, 1, side)
    assert.equal(events.length, 4)
    assert.ok(Math.abs(events[3].offset - 7) < 1e-6)
    finish()
  }
})

function rms(buffer, start, end) {
  const a = Math.round(start * buffer.rate)
  const b = Math.round(end * buffer.rate)
  let power = 0
  for (const track of buffer.tracks) {
    for (let i = a; i < b; i++) power += track[i] ** 2
  }
  return Math.sqrt(power / ((b - a) * buffer.tracks.length))
}

test('tow pitch, air and strike energy follow selected speed with a gentle parking bump', () => {
  for (const side of [0, 1]) {
    const { events, update, finish } = setup()
    let previous = { pitch: 0, rush: 0, force: 0 }
    for (const mph of [5, 50, 150]) {
      const run = createCrashTest(mph, side, mph)
      advanceCrashTest(run, contactTime - 0.01)
      update(run)
      const tow = events.at(-1)
      const pitch = tow.playbackRate.value
      const rush = tow.bus.gain.value
      advanceCrashTest(run, 0.02)
      update(run)
      const { buffer } = events.at(-1)
      const force = rms(buffer, 0, 0.26)
      assert.ok(pitch > previous.pitch && rush > previous.rush && force > previous.force)
      for (const track of buffer.tracks) assert.ok(track.every((x) => Math.abs(x) < 0.92))
      if (mph === 5) {
        assert.ok(force > 0.01 && force < 0.09)
        assert.ok(rms(buffer, 3, 6) < 0.00001)
      }
      previous = { pitch, rush, force }
    }
    finish()
  }
})

test('the seam tear scales with severity and stays in the impact track through seeks and replay', () => {
  for (const side of [0, 1, -1]) {
    const { events, update, finish } = setup()
    let previous = 0
    for (const mph of [130, 140, 150]) {
      const run = createCrashTest(mph, side, mph)
      advanceCrashTest(run, contactTime)
      update(run)
      const { buffer } = events.at(-1)
      // Compare the intact vehicle in the same window as the 150 mph split.
      const start = 20 * ruptureAt({ side, mph: mph === 130 ? 150 : mph })
      const energy = rms(buffer, start, start + 0.42)
      assert.ok(energy > previous * 1.2)
      previous = energy
      if (mph !== 150) continue
      assert.ok(energy > 1.6 * rms(buffer, start - 0.14, start))
      seekCrashTest(run, contactTime + start + 0.24)
      update(run)
      assert.equal(events.length, 3)
      run.paused = false
      update(run)
      assert.equal(events.length, 4)
      assert.equal(events[3].buffer, buffer)
      assert.ok(Math.abs(events[3].offset - start - 0.24) < 1e-6)
      const replay = createCrashTest(151, side, mph)
      advanceCrashTest(replay, contactTime)
      update(replay)
      assert.equal(events.at(-1).buffer, buffer)
      assert.equal(events.at(-1).offset, 0)
    }
    finish()
  }
})

test('150 mph tire scrub remains audible on a late seek until both cars stop', () => {
  const { events, update, finish } = setup()
  const run = createCrashTest(1, -1, 150)
  const { stopTime, strikerStop } = sideProfile(run.mph)
  const offset = 6 + (strikerStop + stopTime) / 2 - 0.78
  assert.ok(offset > 7.4)
  seekCrashTest(run, contactTime + offset)
  update(run)
  assert.equal(events.length, 0)
  run.paused = false
  update(run)
  assert.equal(events.length, 1)
  const hit = events[0]
  assert.ok(Math.abs(hit.offset - offset) < 1e-6)
  assert.ok(hit.buffer.duration > 6 + stopTime - 0.78)
  assert.ok(rms(hit.buffer, offset, offset + 0.12) > 0.003)
  advanceCrashTest(run, 2)
  update(run)
  assert.equal(run.phase, 'result')
  assert.ok(hit.until <= 0.021)
  finish()
})

test('safety trials follow their own sensors and test rigs without the barrier strike', () => {
  const { events, ctx, update, finish } = setup()
  let run = 0
  function trial(make, program, variant, mph) {
    const spec = { program, variant, mph, run: ++run }
    const { duration, eventTime, sample } = make(spec)
    const cues = []
    for (let i = 0; i / 60 < duration; i++) {
      const t = i / 60
      const motion = sample(t)
      ctx.currentTime += 1 / 60
      const n = events.length
      update({ ...spec, motion, elapsed: 3 + t, phase: t < eventTime ? 'launch' : 'impact' })
      for (const voice of events.slice(n)) {
        assert.ok(voice.buffer.duration <= 1)
        if (!voice.loop) cues.push({ motion, t, length: voice.buffer.duration })
      }
    }
    update({ ...spec, phase: 'result' })
    return cues
  }
  const roof = trial(structuralTests, 'roof', 'press', 0)
  assert.ok(roof.length >= 4 && roof.every((c) => c.motion.crush > 0))
  const skid = trial(structuralTests, 'rollover', 'fishhook', 50)
  assert.ok(skid.some((c) => c.motion.braking))
  const sled = trial(restraintTest, 'restraint', 'normal', 10)
  const contact = sled.find((c) => c.length === effectLength.pad)
  assert.ok(contact.motion.compression > 0)
  const car = trial(preventionTests, 'front', 'vehicle', 43)
  assert.ok(car.find((c) => c.length === effectLength.pad).motion.hit)
  const pedestrian = trial(preventionTests, 'front', 'pedestrian', 25)
  assert.ok(!pedestrian.some((c) => c.length === effectLength.pad))
  const radar = trial(preventionTests, 'rear', 'obstacle', 4).filter(
    (c) => c.length === effectLength.alert,
  )
  assert.ok(radar.length >= 3 && radar.every((c) => c.motion.warning))
  assert.ok(radar[1].t - radar[0].t > radar.at(-1).t - radar.at(-2).t)
  const night = trial(nightTest, 'night', 'low', 40)
  const alerts = night.filter((c) => c.length === effectLength.alert)
  assert.deepEqual([...new Set(alerts.map((c) => c.motion.alert))], ['lane', 'blind', 'forward'])
  for (const buffer of new Set(events.map((e) => e.buffer))) {
    assert.ok(rms(buffer, 0, buffer.duration) > 0.002)
    for (const track of buffer.tracks) assert.ok(track.every((x) => Math.abs(x) < 0.82))
  }
  finish()
})

test('seeking through automatic braking suppresses old alarms, actuators and target hits', () => {
  const { events, update, finish } = setup()
  const test = {
    run: 1,
    program: 'front',
    variant: 'vehicle',
    mph: 43,
    phase: 'impact',
    elapsed: 8,
  }
  test.motion = { speed: 17, warning: true }
  update(test)
  assert.equal(events.length, 2)
  test.paused = true
  update(test)
  assert.ok(events.every((v) => v.until === 0 && v.bus.gain.value === 0))
  test.elapsed += 2
  test.motion = { speed: 2, braking: true, hit: true }
  update(test)
  assert.equal(events.length, 2)
  test.paused = false
  update(test)
  assert.ok(events.length > 2 && events.slice(2).every((v) => v.loop))
  finish()
})
