import { frontalProfile, labSpeed } from './crashTest.js'
import { sideProfile, peakTime } from './sideMotion.js'
import { ruptureAt } from './rupture.js'
import { labEffects, effectLength, renderEffect, looped } from './labEffects.js'

// The lab's sound is on its own bus. All timings are in display seconds,
// so crushing metal remains audible during the high-speed camera shot.
const duration = { count: 0.4, go: 0.66, tow: 1, collision: 7.4, side: 7.4 }
const cache = new WeakMap()
function render(ctx, cue, mph = 50) {
  const slide = cue === 'side' ? sideProfile(mph) : null
  const seconds = slide
    ? Math.max(duration.side, impactOffset(slide.stopTime) + 0.1)
    : (duration[cue] ?? effectLength[cue])
  const loop = looped(cue)
  const rate = Math.min(24000, ctx.sampleRate)
  const length = Math.round(seconds * rate)
  const buffer = ctx.createBuffer(2, length, rate)
  const l = buffer.getChannelData(0),
    r = buffer.getChannelData(1)
  const cycle = (2 * Math.PI) / rate
  let seed = 8675309
  function random() {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return (seed >>> 0) / 4294967296
  }

  // Damped resonances for small impacts. A noise band between two
  // one-pole filters supplies air, rough surfaces and broad metal transients.
  function ring(t, hz, decay, level, pan = 0) {
    const start = Math.round(t * rate)
    const stop = Math.min(length, start + Math.ceil(6 * decay * rate))
    const a = cycle * Math.min(rate * 0.44, hz)
    const d = Math.exp(-1 / (decay * rate))
    const k = 2 * d * Math.cos(a)
    const left = Math.sqrt(1 - pan),
      right = Math.sqrt(1 + pan)
    let x = level * Math.sin(a),
      last = 0
    for (let i = start; i < stop; i++) {
      l[i] += x * left
      r[i] += x * right
      const next = k * x - d * d * last
      last = x
      x = next
    }
  }
  function band(t, seconds, low, high, level, pan = 0) {
    const start = Math.round(t * rate),
      n = Math.round(seconds * rate)
    const a = 1 - Math.exp(-cycle * low),
      b = 1 - Math.exp(-cycle * high)
    let slow = 0,
      fast = 0
    for (let i = 0; i < n && i + start < length; i++) {
      const x = random() * 2 - 1
      slow += a * (x - slow)
      fast += b * (x - fast)
      const envelope = loop ? 1 : Math.min(1, i / (0.002 * rate)) * (1 - i / n) ** 2
      const y = level * (fast - slow) * envelope
      l[i + start] += y * (1 - pan)
      r[i + start] += y * (1 + pan)
    }
  }

  if (effectLength[cue]) {
    renderEffect(cue, { l, r, cycle, rate, ring, band, random })
  } else if (cue === 'count' || cue === 'go') {
    const go = cue === 'go'
    const hz = go ? 1050 : 700
    const end = Math.round(rate * (go ? 0.27 : 0.11))
    for (let i = 0; i < end; i++) {
      const t = i * cycle * hz
      const gain = Math.min(1, i / (0.006 * rate), (end - i) / (0.024 * rate))
      l[i] = r[i] = gain * (0.104 * Math.sin(t) + 0.017 * Math.sin(2 * t))
    }
    // Release of the cable latch.
    band(0, go ? 0.18 : 0.05, 350, 3100, go ? 0.23 : 0.09)
    ring(0.008, go ? 143 : 375, 0.031, go ? 0.16 : 0.048)
    if (go) ring(0.042, 419, 0.034, 0.084, 0.31)
  } else if (cue === 'tow') {
    // Integer cycles at the loop seam. Pitch and gain follow tow speed.
    band(0, 1, 52, 384, 0.67)
    band(0, 1, 285, 2120, 0.14, -0.63)
    band(0, 1, 220, 2580, 0.14, 0.63)
    for (let i = 0; i < length; i++) {
      const phase = i * cycle
      const whine = 0.044 * Math.sin(171 * phase + 0.6 * Math.sin(11 * phase))
      const tone = whine + 0.053 * Math.sin(85 * phase) + 0.018 * Math.sin(509 * phase)
      l[i] += tone
      r[i] += tone
    }
  } else {
    // Fade in damage layers separately. At parking speeds only the
    // bumper/door thud and its short resonance remain.
    const metal = Math.max(0, Math.min(1.25, (mph - 8) / 42))
    // Match the release of the outer lamp lens or the struck door pane.
    const threshold = slide ? 24 : 18
    const fragments = mph < threshold ? 0 : Math.min(1.5, (mph - threshold + 4) / (54 - threshold))
    const breakTime = impactOffset(
      slide ? (0.038 * slide.peakTime) / peakTime : 0.26 * frontalProfile(mph).pulse,
    )
    ring(0.011, 46, 0.34, 0.21 * metal)
    ring(0.025, 229, 0.087, 0.14 * metal)
    band(0.056, 0.16, 460, 3480, 0.43 * metal)
    if (cue === 'side') {
      // Outer door skin buckles first, then the intrusion beam takes load.
      band(0, 0.32, 135, 4200, 0.16 + 0.4 * metal)
      band(0, 1.05, 35, 330, 1.25)
      ring(0.004, 72, 0.32, 0.32)
      ring(0.014, 172, 0.21, 0.23)
      ring(0.04, 376, 0.12, 0.12)
      band(0.67, 0.76, 52, 600, 0.87 * metal)
      ring(0.67, 93, 0.2, 0.18 * metal)
      // Window burst and latch chatter as the door and sill flex.
      band(breakTime, 0.95, 1150, 6100, 0.31 * fragments)
      for (let i = 0; i < 14; i++) {
        const t = 0.11 + 0.058 * i + 0.006 * i * i
        const g = 0.12 * (1 - i / 16) * metal
        ring(t, 385 + 90 * random(), 0.047, g)
        ring(t + 0.019, 1110 + 180 * random(), 0.021, g * 0.65)
      }
      // Two sets of sliding tires. Drive a moving resonance with noise
      // so the squeal breaks up as the cars regain grip at different times.
      function scrub(start, end, hz, pan) {
        const n = Math.round((end - start) * rate)
        let low = 0,
          mid = 0,
          flutter = 0
        for (let i = 0, j = Math.round(start * rate); i < n; i++, j++) {
          const u = i / n
          const gain = Math.min(1, 5 * u, 3 * (1 - u))
          flutter += 0.003 * (random() - 0.5 - flutter)
          const freq = hz * (0.6 + 0.53 * gain + 2.3 * flutter)
          const f = cycle * freq
          low += f * mid
          mid += f * (2 * random() - 1 - low - 0.18 * mid)
          const y = gain * metal * (0.088 * mid + 0.031 * low)
          l[j] += y * (1 - pan)
          r[j] += y * (1 + pan)
        }
      }
      // Use the same stop times as the vehicles, including long slides.
      scrub(1.19, impactOffset(slide.stopTime), 552, -0.32)
      scrub(1.88, impactOffset(slide.strikerStop), 831, 0.32)
    } else {
      // Initial barrier strike and suspension recoil. Keep the low end
      // centered, with higher metal transients still clear on phone speakers.
      band(0, 0.24, 195, 5600, 0.15 + 0.5 * metal)
      band(0, 1.35, 29, 280, 1.61)
      ring(0.004, 59, 0.43, 0.37)
      ring(0.008, 115, 0.18, 0.19)
      ring(0.019, 286, 0.1, 0.105)
      band(0.49, 0.54, 320, 2980, 0.31 * metal, 0.46)
      band(1.58, 0.96, 47, 413, 0.76 * metal)
      ring(1.58, 78, 0.23, 0.16 * metal)
    }
    // Successive folds under load, followed by the metal settling.
    for (let t = 0.02; metal && t < 3.66; t += 0.014 + random() * (0.061 + 0.045 * t)) {
      const p = random() * 1.3 - 0.65
      const g = metal * (0.57 + 0.48 * random()) * (1 - t / 4.53)
      const hz = 96 + random() * 216
      band(t, 0.13 + random() * 0.15, 93, 1790, 0.58 * g, p)
      ring(t, hz, 0.074, 0.134 * g, p)
      ring(t + 0.009, hz * 2.45, 0.033, 0.062 * g, p)
      ring(t + 0.031, hz * 4.19, 0.017, 0.036 * g, p)
    }
    // Glass and plastic spray broadens across the lab as the shot speeds up.
    for (let i = 0; i < 236 * fragments; i++) {
      const t = breakTime + (6.14 - breakTime) * random()
      const p = (2 * random() - 1) * Math.min(0.88, 0.21 + t * 0.18)
      const g = (0.22 + 0.78 * random() ** 2) * (1 - 0.089 * t)
      const hz = 672 + random() * 2350
      ring(t, hz, 0.016 + random() * 0.035, 0.061 * g, p)
      ring(t + 0.001, hz * 2.36, 0.009, 0.032 * g, p)
      band(t, 0.066, 1000, 6900, 0.14 * g, p)
    }
    for (const [start, pan, hz] of [
      [3.89, -0.55, 173],
      [4.34, 0.47, 244],
      [4.82, -0.29, 389],
      [5.38, 0.62, 321],
      [5.95, -0.73, 664],
      [6.66, 0.41, 517],
    ]) {
      let t = start
      for (let i = 0; i < 4; i++) {
        const level = fragments * (1 - start / 8) * 0.59 ** i
        band(t, 0.175, 280, 3690, 0.42 * level, pan)
        ring(t, hz, 0.043, 0.26 * level, pan)
        ring(t + 0.018, hz * 2.54, 0.031, 0.12 * level, pan)
        t += 0.29 * 0.52 ** i
      }
    }
    // Bake the separation into the impact track so a seek or replay follows
    // the same slow-motion clock, without retriggering a second voice.
    const rupture = ruptureAt({ mph, side: slide ? 1 : 0 })
    if (Number.isFinite(rupture)) {
      const start = impactOffset(rupture)
      const load = (mph - 130) / 20
      band(start, 0.36, 110, 4900, 0.86 * load)
      ring(start, 71, 0.24, 0.33 * load)
      ring(start + 0.008, 204, 0.085, 0.18 * load)
      // Spot welds unzip faster as the gap opens. The two sheet edges
      // ring lower as their unsupported length increases.
      for (let i = 0; i < 26; i++) {
        const u = (i + random() * 0.55) / 26
        const t = start + 0.8 * u * (1.53 - 0.53 * u)
        const pan = slide ? u - 0.5 : (i % 2 ? 1 : -1) * u * 0.62
        const g = load * (0.85 + 0.3 * random()) * (1 - 0.7 * u)
        const hz = 728 - 430 * u + 60 * random()
        band(t, 0.115, 440, 5700, 0.38 * g, pan)
        ring(t, hz, 0.045, 0.126 * g, pan)
        ring(t, hz * 2.71, 0.018, 0.068 * g, pan)
      }
      band(start + 0.78, 0.66, 68, 730, 0.71 * load)
      ring(start + 0.79, 112, 0.18, 0.17 * load)
    }
  }

  // Two early wall reflections and a soft peak limit. No DC step at loop or seek.
  const near = Math.round(rate * 0.039),
    far = Math.round(rate * 0.061)
  const taper = loop ? 0.004 : 0.022
  // Use 50 mph as the reference mix, compressing faster strikes before
  // the limiter. The countdown and launch buffers always use unity gain.
  const drive = (mph / 50) ** (mph > 50 ? 0.24 : 0.68)
  for (let i = 0; i < length; i++) {
    const gain = Math.min(1, i / (0.003 * rate), (length - i - 1) / (taper * rate))
    const a = drive * l[i] + (i >= near ? 0.21 * r[i - near] : 0)
    const b = drive * r[i] + (i >= far ? 0.25 * l[i - far] : 0)
    l[i] = (gain * a) / (1 + Math.abs(a))
    r[i] = (gain * b) / (1 + Math.abs(b))
  }
  return buffer
}

// Offset into the recorded high-speed shot, including the return to 1x.
function impactOffset(seconds) {
  if (seconds < 0.18) return Math.max(0, 20 * seconds)
  if (seconds < 0.78) return 3.6 + 4 * (seconds - 0.18)
  return 6 + seconds - 0.78
}

export function makeCrashAudio(ctx) {
  const mix = ctx.createGain()
  mix.gain.value = 0.76
  mix.connect(ctx.destination)
  if (!cache.has(ctx)) cache.set(ctx, new Map())
  const buffers = cache.get(ctx)
  const voices = new Set()
  const effects = labEffects(ctx, play, release)
  let disposed = false,
    run,
    phase,
    count,
    tow,
    collision

  function buffer(name, mph = 50) {
    // Retain at most one mix of each type, even after many speed changes.
    if (buffers.get(name)?.mph !== mph) {
      buffers.set(name, { mph, audio: render(ctx, name, mph) })
    }
    return buffers.get(name).audio
  }
  function play(name, offset = 0, side = 0, mph = 50, level = 1) {
    const source = ctx.createBufferSource()
    const bus = ctx.createGain()
    source.buffer = buffer(name, mph)
    source.loop = looped(name)
    const now = ctx.currentTime
    const voice = { source, bus, start: now - offset }
    bus.gain.setValueAtTime(0, now)
    // Stereo panning sums some of the correlated bass into the near ear.
    if (!source.loop) bus.gain.linearRampToValueAtTime(level * (side ? 0.82 : 1), now + 0.007)
    source.connect(bus)
    if (side) {
      // Driver side is +Z in the lab and left in the listener's stereo field.
      // Ease toward center as the vehicles move together after contact.
      const panner = ctx.createStereoPanner()
      voice.panner = panner
      if (!source.loop) {
        const drift = Math.max(0, 5 - offset)
        panner.pan.setValueAtTime(-side * (0.22 + 0.064 * drift), now)
        if (drift) panner.pan.linearRampToValueAtTime(-side * 0.22, now + drift)
      }
      bus.connect(panner).connect(mix)
    } else bus.connect(mix)
    voices.add(voice)
    source.onended = () => {
      source.disconnect()
      bus.disconnect()
      voice.panner?.disconnect()
      voices.delete(voice)
      if (disposed && !voices.size) mix.disconnect()
    }
    source.start(now, offset)
    return voice
  }
  function release(voice, immediate = false) {
    if (!voice || !voices.has(voice)) return
    const now = ctx.currentTime
    const end = immediate ? now : now + 0.02
    if (voice.stopAt <= end) return
    voice.stopAt = end
    const gain = voice.bus.gain
    const value = gain.value
    gain.cancelScheduledValues(now)
    if (immediate) {
      // A frame step must be silent even during a crossfade.
      gain.setValueAtTime(0, now)
      voice.source.stop(now)
      return
    }
    gain.setValueAtTime(value, now)
    gain.linearRampToValueAtTime(0, now + 0.019)
    voice.source.stop(end)
  }
  function reset() {
    for (const voice of voices) release(voice)
    effects.reset()
    phase = count = tow = collision = null
  }
  function update(test) {
    if (disposed) return
    if (!test) return reset()
    if (test.run !== run) {
      reset()
      run = test.run
    }
    if (test.paused) {
      for (const voice of voices) release(voice, true)
      effects.reset(test)
      tow = collision = null
      // Mark cues crossed while stepping as consumed. Continuous sounds
      // are reconstructed at the new playhead on the first live frame.
      count = test.count
      phase = test.phase
      return
    }
    if (test.phase === 'result' || test.phase === 'ready') return reset()
    if (ctx.state !== 'running') return
    const hit = test.side ? 'side' : 'collision'
    const mph = labSpeed(test.mph)
    if (test.phase === 'countdown') {
      if (test.count !== count && test.count && test.elapsed - (3 - test.count) < 0.23)
        play('count')
      count = test.count
      // Render the longer sounds on separate countdown frames so the
      // release and contact shots both start immediately.
      if (!test.program && test.elapsed > 0.35 && buffers.get(hit)?.mph !== mph) buffer(hit, mph)
      else if (test.elapsed > 1.35 && !buffers.has('tow')) buffer('tow')
      else if (test.elapsed > 2.35 && !buffers.has('go')) buffer('go')
    } else if (test.program) {
      if (phase === 'countdown' && test.elapsed < 3.23) play('go')
      effects.update(test)
    } else if (test.phase === 'launch') {
      const pace = Math.min(1, Math.abs(test.speed) / (mph * 0.44704))
      // Distance still controls stereo placement. Speed controls the
      // maximum tow pitch and the rush of air at the end of the run.
      const pitch = 0.38 + 0.94 * Math.sqrt(mph / 50) * pace
      const rush = (mph / 50) ** (mph > 50 ? 0.16 : 0.58)
      const pan = -test.side * (0.86 - 0.32 * pace)
      if (!tow) {
        const travel = Math.max(0, test.elapsed - 3)
        if (phase !== 'launch' && travel < 0.23) play('go')
        // Integrate the linear pitch rise to seek the tow loop on resume.
        const offset = (travel * (0.38 + pitch) * 0.5) % duration.tow
        tow = play('tow', offset, test.side)
        tow.source.playbackRate.setValueAtTime(pitch, ctx.currentTime)
        tow.panner?.pan.setValueAtTime(pan, ctx.currentTime)
      }
      tow.panner?.pan.setTargetAtTime(pan, ctx.currentTime, 0.044)
      tow.source.playbackRate.setTargetAtTime(pitch, ctx.currentTime, 0.044)
      const level = 0.065 + (test.side ? 0.62 : 0.75) * pace * rush
      tow.bus.gain.setTargetAtTime(level, ctx.currentTime, 0.044)
    } else if (test.phase === 'impact') {
      release(tow)
      // Keep the attack intact when a frame straddles first contact. An
      // unmute mid-shot instead seeks directly into the debris tail.
      const offset = phase === 'launch' ? 0 : impactOffset(test.impactTime)
      if (
        (!collision || Math.abs(ctx.currentTime - collision.start - offset) > 0.22) &&
        offset < buffer(hit, mph).duration
      ) {
        release(collision)
        collision = play(hit, offset, test.side, mph)
      }
    }
    phase = test.phase
  }
  function dispose() {
    if (disposed) return
    disposed = true
    reset()
    if (!voices.size) mix.disconnect()
  }
  return { update, dispose }
}
