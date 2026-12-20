// Short sounds are driven by the same gestures as the visible parts. A
// single noise buffer supplies independent samples of tread, latches and air.
export function createGarageAudio() {
  let ctx,
    noise,
    master,
    disposed = false
  const active = new Map()
  let greeting, loading, speaking
  function unlock() {
    if (disposed) return null
    try {
      if (!ctx || ctx.state === 'closed') {
        const Audio = window.AudioContext || window.webkitAudioContext
        if (!Audio) return null
        ctx = new Audio({ latencyHint: 'interactive' })
        master = ctx.createDynamicsCompressor()
        master.threshold.value = -14
        master.knee.value = 8
        master.ratio.value = 6
        master.attack.value = 0.002
        master.release.value = 0.11
        master.connect(ctx.destination)
        noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
        const samples = noise.getChannelData(0)
        for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {})
      return ctx
    } catch {
      ctx?.close().catch(() => {})
      ctx = null
      return null
    }
  }
  function cancel(key) {
    const voice = active.get(key)
    if (!voice) return
    active.delete(key)
    const now = ctx.currentTime
    const gain = voice.bus.gain
    gain.setValueAtTime(gain.value, now)
    gain.linearRampToValueAtTime(0, now + 0.009)
    for (const source of voice.sources) source.stop(now + 0.01)
  }
  function stop() {
    for (const key of active.keys()) cancel(key)
    // Only stop our own local fallback when it is the sole active utterance.
    if (speaking) {
      const synth = window.speechSynthesis
      if (synth?.speaking && !synth.pending) synth.cancel()
      speaking = null
    }
  }

  // Start decoding on the Drive gesture. Never delay the camera for audio.
  function prepareGreeting() {
    const context = unlock()
    if (!context || greeting || loading) return context
    loading = new AbortController()
    fetch(import.meta.env.BASE_URL + 'audio/hello.mp3?mix=2', { signal: loading.signal })
      .then((response) => {
        if (!response.ok) throw Error('Greeting unavailable')
        return response.arrayBuffer()
      })
      .then((data) => context.decodeAudioData(data))
      .then((buffer) => {
        if (!disposed) greeting = buffer
      })
      .catch(() => {}) // Try an on-device voice at the wave and retry on the next drive.
      .finally(() => {
        loading = null
      })
    return context
  }

  function hello() {
    if (disposed) return
    if (greeting && ctx && ctx.state !== 'closed') {
      const source = ctx.createBufferSource()
      const bus = ctx.createGain()
      source.buffer = greeting
      bus.gain.value = 0.42
      source.connect(bus).connect(master)
      cancel('hello')
      active.set('hello', { bus, sources: [source] })
      source.onended = () => {
        source.disconnect()
        bus.disconnect()
        if (active.get('hello')?.bus === bus) active.delete('hello')
      }
      source.start()
      return
    }
    // If the clip missed its cue, avoid a late or duplicate greeting.
    try {
      const synth = window.speechSynthesis
      if (!synth || synth.pending || synth.speaking || synth.paused) return
      const voice = synth.getVoices().find((v) => v.localService && /^en\b/i.test(v.lang))
      if (!voice) return
      const line = new SpeechSynthesisUtterance('Hello!')
      line.voice = voice
      line.lang = voice.lang
      line.pitch = 1.13
      line.volume = 0.54
      line.onstart = () => {
        speaking = line
      }
      line.onend = line.onerror = () => {
        if (speaking === line) speaking = null
      }
      synth.speak(line)
    } catch {
      // Some browsers expose the API without any usable local voice.
    }
  }

  function effect(key, direction, volume, play) {
    if (disposed || !ctx || ctx.state === 'closed') return
    cancel(key)
    const now = ctx.currentTime
    const bus = ctx.createGain()
    bus.gain.value = volume
    const pan = ctx.createStereoPanner?.()
    if (pan) {
      pan.pan.value = direction
      bus.connect(pan).connect(master)
    } else bus.connect(master)
    const sources = new Set()
    active.set(key, { bus, sources })

    // Resonance bursts decay quickly. Longer sounds follow the travel
    // envelope of the moving part before releasing smoothly.
    function layer(source, filter, t, length, hz, end, strength, attack, hold) {
      const pitch = (filter || source).frequency
      const gain = ctx.createGain()
      const start = now + t
      pitch.setValueAtTime(hz, start)
      pitch.exponentialRampToValueAtTime(end, start + length)
      const level = gain.gain
      level.setValueAtTime(0, start)
      level.linearRampToValueAtTime(strength, start + length * attack)
      if (hold) {
        level.linearRampToValueAtTime(strength * 0.84, start + length * hold)
        level.linearRampToValueAtTime(0, start + length)
      } else {
        level.exponentialRampToValueAtTime(0.00001, start + length)
      }
      if (filter) {
        source.connect(filter).connect(gain)
      } else source.connect(gain)
      gain.connect(bus)
      sources.add(source)
      source.onended = () => {
        source.disconnect()
        filter?.disconnect()
        gain.disconnect()
        sources.delete(source)
        if (sources.size === 0) {
          if (active.get(key)?.bus === bus) active.delete(key)
          bus.disconnect()
          pan?.disconnect()
        }
      }
      if (filter) source.start(start, Math.random() * noise.duration)
      else source.start(start)
      source.stop(start + length + 0.003)
    }
    function tone(t, length, hz, end, strength, attack = 0.016, hold = 0) {
      const source = ctx.createOscillator()
      layer(source, null, t, length, hz, end, strength, attack, hold)
    }
    function band(t, length, hz, end, q, strength, attack = 0.03, hold = 0) {
      const source = ctx.createBufferSource()
      source.buffer = noise
      source.loop = true
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = q
      layer(source, filter, t, length, hz, end, strength, attack, hold)
    }
    play(tone, band)
  }

  function step(index = 0) {
    const side = index % 2 ? 1 : -1
    const pitch = 1 + side * 0.036 + (Math.random() - 0.5) * 0.075
    effect('shoe' + side, side * 0.12, 0.77 + Math.random() * 0.14, (tone, band) => {
      // Rubber heel, ball of the foot, then a light grit scuff.
      band(0, 0.12, 920 * pitch, 460, 1.4, 0.46)
      band(0, 0.07, 3350, 2000, 1.2, 0.14)
      tone(0.002, 0.145, 149 * pitch, 89 * pitch, 0.088, 0.04)
      const toe = 0.053 + Math.random() * 0.019
      band(toe, 0.13, 340 * pitch, 180, 0.84, 0.46)
      band(toe, 0.117, 1830, 1230, 1.1, 0.18)
      band(toe + 0.014, 0.114, 4020, 1770, 1.4, 0.043, 0.23, 0.43)
    })
  }

  function panel(key, open, duration) {
    const hatch = key === 'hatch'
    const pitch = hatch ? 0.83 : key === 'hood' ? 1.15 : key.startsWith('rear') ? 1.09 : 1
    const side = key.endsWith('Left') ? -0.23 : key.endsWith('Right') ? 0.23 : 0
    const travel = Math.max(0, duration)
    const volume = active.size > 0 ? 0.64 : 0.94
    effect(key, side, volume, (tone, band) => {
      if (hatch && travel > 0.08) {
        // A pair of gas struts, with the hiss strongest mid-stroke.
        band(0, travel, open ? 1550 : 1120, open ? 1040 : 1650, 1.9, 0.078, 0.27, 0.71)
        band(0, travel, open ? 570 : 360, open ? 360 : 570, 2.6, 0.12, 0.22, 0.66)
      }
      if (open) {
        band(0, 0.045, 3750, 2590, 2.2, 0.32)
        band(0.018, 0.109, 1070 * pitch, 700, 1.45, 0.69)
        tone(0.022, 0.154, 318 * pitch, 255 * pitch, 0.081)
        band(0.064, 0.09, 2090, 1390, 1.92, 0.33)
        tone(0.068, 0.197, 135 * pitch, 95 * pitch, 0.075)
        if (travel > 0.19) band(travel * 0.88, 0.108, 440, 280, 1.2, 0.23)
      } else {
        // Door seal compresses just before the latch catches. The cabin
        // resonates below it with a short, muffled two-mode decay.
        const hit = Math.max(0, travel - 0.038)
        if (hit > 0.05) band(0, hit, 230, 660, 1, 0.076, 0.69, 0.9)
        band(hit, 0.135, 310 * pitch, 150, 0.81, 1.1)
        band(hit + 0.006, 0.097, 1340, 650, 1.15, 0.49)
        tone(hit + 0.004, 0.302, 107 * pitch, 71 * pitch, 0.18, 0.019)
        tone(hit + 0.006, 0.183, 189 * pitch, 163 * pitch, 0.085)
        band(hit + 0.021, 0.051, 2790, 1670, 1.9, 0.25)
        band(hit + 0.053, 0.139, 530, 340, 2.7, 0.23)
      }
    })
  }
  function depart() {
    effect('departure', -0.09, 1, (tone, band) => {
      // Subtle inverter harmonics behind the tire wash.
      tone(0, 1.31, 249, 547, 0.011, 0.32, 0.57)
      tone(0, 1.26, 501, 1098, 0.003, 0.36, 0.52)
      band(0.01, 1.31, 138, 238, 1.05, 0.32, 0.39, 0.58)
      band(0.03, 1.32, 560, 1130, 0.78, 0.116, 0.44, 0.67)
    })
  }
  function dispose() {
    disposed = true
    stop()
    loading?.abort()
    greeting = null
    const previous = ctx
    ctx = null
    noise = master = null
    if (previous && previous.state !== 'closed')
      setTimeout(() => previous.close().catch(() => {}), 20)
  }
  return {
    unlock,
    prepareGreeting,
    hello,
    step,
    panel,
    depart,
    stop,
    dispose,
    get context() {
      return ctx ?? null
    },
  }
}
