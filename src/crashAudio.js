// The lab's sound is on its own bus. All timings are in display seconds,
// so crushing metal remains audible during the high-speed camera shot.
const duration = { count: 0.4, go: 0.66, tow: 1, collision: 6.72 }
const cache = new WeakMap()
function render(ctx, cue) {
  const rate = Math.min(24000, ctx.sampleRate)
  const length = Math.round(duration[cue] * rate)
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
      const envelope = cue === 'tow' ? 1 : Math.min(1, i / (0.002 * rate)) * (1 - i / n) ** 2
      const y = level * (fast - slow) * envelope
      l[i + start] += y * (1 - pan)
      r[i + start] += y * (1 + pan)
    }
  }

  if (cue === 'count' || cue === 'go') {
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
    // Initial barrier strike and suspension recoil. Keep the low end
    // centered, with higher metal transients still clear on phone speakers.
    band(0, 0.24, 195, 5600, 0.65)
    band(0, 1.35, 29, 280, 1.61)
    ring(0.004, 59, 0.43, 0.37)
    ring(0.008, 115, 0.18, 0.19)
    ring(0.019, 286, 0.1, 0.105)
    band(0.49, 0.54, 320, 2980, 0.31, 0.46)
    band(1.58, 0.96, 47, 413, 0.76)
    ring(1.58, 78, 0.23, 0.16)
    // Successive folds under load, followed by the metal settling.
    for (let t = 0.02; t < 3.66; t += 0.014 + random() * (0.061 + 0.045 * t)) {
      const p = random() * 1.3 - 0.65
      const g = (0.57 + 0.48 * random()) * (1 - t / 4.53)
      const hz = 96 + random() * 216
      band(t, 0.13 + random() * 0.15, 93, 1790, 0.58 * g, p)
      ring(t, hz, 0.074, 0.134 * g, p)
      ring(t + 0.009, hz * 2.45, 0.033, 0.062 * g, p)
      ring(t + 0.031, hz * 4.19, 0.017, 0.036 * g, p)
    }
    // Glass and plastic spray broadens across the lab as the shot speeds up.
    for (let i = 0; i < 236; i++) {
      const t = 0.26 + 5.88 * random()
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
    ]) {
      let t = start
      for (let i = 0; i < 4; i++) {
        const level = (1 - start / 8) * 0.59 ** i
        band(t, 0.175, 280, 3690, 0.42 * level, pan)
        ring(t, hz, 0.043, 0.26 * level, pan)
        ring(t + 0.018, hz * 2.54, 0.031, 0.12 * level, pan)
        t += 0.29 * 0.52 ** i
      }
    }
  }

  // Two early wall reflections and a soft peak limit. No DC step at loop or seek.
  const near = Math.round(rate * 0.039),
    far = Math.round(rate * 0.061)
  const taper = cue === 'tow' ? 0.004 : 0.022
  for (let i = 0; i < length; i++) {
    const gain = Math.min(1, i / (0.003 * rate), (length - i - 1) / (taper * rate))
    const a = l[i] + (i >= near ? 0.21 * r[i - near] : 0)
    const b = r[i] + (i >= far ? 0.25 * l[i - far] : 0)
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
  let disposed = false,
    run,
    phase,
    count,
    tow,
    collision

  function buffer(name) {
    if (!buffers.has(name)) buffers.set(name, render(ctx, name))
    return buffers.get(name)
  }
  function play(name, offset = 0) {
    const source = ctx.createBufferSource()
    const bus = ctx.createGain()
    source.buffer = buffer(name)
    source.loop = name === 'tow'
    const now = ctx.currentTime
    const voice = { source, bus, start: now - offset }
    bus.gain.setValueAtTime(0, now)
    if (!source.loop) bus.gain.linearRampToValueAtTime(1, now + 0.007)
    source.connect(bus).connect(mix)
    voices.add(voice)
    source.onended = () => {
      source.disconnect()
      bus.disconnect()
      voices.delete(voice)
      if (disposed && !voices.size) mix.disconnect()
    }
    source.start(now, offset)
    return voice
  }
  function release(voice) {
    if (!voice || voice.stopping || !voices.has(voice)) return
    voice.stopping = true
    const now = ctx.currentTime
    const gain = voice.bus.gain
    const value = gain.value
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(value, now)
    gain.linearRampToValueAtTime(0, now + 0.019)
    voice.source.stop(now + 0.02)
  }
  function reset() {
    for (const voice of voices) release(voice)
    phase = count = tow = collision = null
  }
  function update(test) {
    if (disposed || ctx.state !== 'running') return
    if (!test || test.phase === 'result') return reset()
    if (test.run !== run) {
      reset()
      run = test.run
    }
    if (test.phase === 'countdown') {
      if (test.count !== count && test.count && test.elapsed - (3 - test.count) < 0.23)
        play('count')
      count = test.count
      // Render the longer sounds on separate countdown frames so the
      // release and contact shots both start immediately.
      if (test.elapsed > 0.35 && !buffers.has('collision')) buffer('collision')
      else if (test.elapsed > 1.35 && !buffers.has('tow')) buffer('tow')
      else if (test.elapsed > 2.35 && !buffers.has('go')) buffer('go')
    } else if (test.phase === 'launch') {
      if (!tow) {
        if (test.elapsed - 3 < 0.23) play('go')
        tow = play('tow')
      }
      const pace = Math.min(1, Math.abs(test.speed) / 15.6464)
      tow.source.playbackRate.setTargetAtTime(0.38 + 0.94 * pace, ctx.currentTime, 0.044)
      tow.bus.gain.setTargetAtTime(0.065 + 0.75 * pace, ctx.currentTime, 0.044)
    } else if (test.phase === 'impact') {
      release(tow)
      // Keep the attack intact when a frame straddles first contact. An
      // unmute mid-shot instead seeks directly into the debris tail.
      const offset = phase === 'launch' ? 0 : impactOffset(test.impactTime)
      if (
        offset < duration.collision &&
        (!collision || Math.abs(ctx.currentTime - collision.start - offset) > 0.22)
      ) {
        release(collision)
        collision = play('collision', offset)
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
