import { impactSound } from './impactSound.js'
import { makeExplodedBuffer } from './explodedSound.js'
import { trailerSound } from './trailerSound.js'
import { garageBase } from './routes.js'
// Short sounds are driven by the same gestures as the visible parts. A
// single noise buffer supplies independent samples of tread, latches and air.
export function createGarageAudio() {
  let ctx,
    noise,
    master,
    disposed = false
  const active = new Map()
  let prepared, deferred, speaking, comment
  const tracks = new Map()
  const requests = new AbortController()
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
  function cancel(key, fade = 0.009) {
    const voice = active.get(key)
    if (!voice) return
    active.delete(key)
    const now = ctx.currentTime
    const gain = voice.bus.gain
    const level = gain.value
    if (key === 'inspection' || key === 'tires') gain.cancelScheduledValues(now)
    gain.setValueAtTime(level, now)
    gain.linearRampToValueAtTime(0, now + fade)
    for (const source of voice.sources) source.stop(now + fade + 0.001)
  }
  const strokes = new Map()
  const stopInspection = () => cancel('inspection')
  function inspection(from, to, duration) {
    if (disposed || !ctx || ctx.state !== 'running' || from === to) return
    const scrub = duration === 0
    const opening = to > from
    const prev = active.get('inspection')
    const endpoint = to === 0 || to === 1
    // One short grain at a time, even with high-frequency pointer events.
    if (scrub && !endpoint && prev?.scrub && prev.opening === opening && ctx.currentTime - prev.at < 0.068)
      return
    stopInspection()
    try {
      if (!strokes.has(opening)) strokes.set(opening, makeExplodedBuffer(ctx, opening))
      const buffer = strokes.get(opening)
      // Keep the end latch in sync on interrupted and partial strokes.
      const length = Math.min(buffer.duration, scrub ? (endpoint ? 0.18 : 0.095) : duration)
      const offset = !scrub || endpoint
        ? buffer.duration - length
        : 0.24 + (opening ? to : 1 - to) * (buffer.duration - 0.54)
      const source = ctx.createBufferSource()
      const bus = ctx.createGain()
      const at = ctx.currentTime
      const volume = scrub && !endpoint ? 0.29 : 0.5
      source.buffer = buffer
      source.connect(bus).connect(master)
      bus.gain.setValueAtTime(0, at)
      bus.gain.linearRampToValueAtTime(volume, at + 0.005)
      bus.gain.setValueAtTime(volume, at + length - 0.017)
      bus.gain.linearRampToValueAtTime(0, at + length)
      const voice = { bus, sources: [source], scrub, opening, at }
      source.onended = () => {
        source.disconnect()
        bus.disconnect()
        if (active.get('inspection') === voice) active.delete('inspection')
      }
      source.start(at, offset, length)
      active.set('inspection', voice)
    } catch {
      // A suspended or unavailable audio device never blocks inspection.
    }
  }
  function endRemark() {
    cancel('horn')
    cancel('remark')
    const fallback = comment?.fallback
    comment = null
    if (fallback) window.speechSynthesis?.cancel()
  }
  function stop() {
    endRemark()
    deferred = null
    for (const key of active.keys()) cancel(key)
    // Only stop our own local fallback when it is the sole active utterance.
    if (speaking) {
      const synth = window.speechSynthesis
      if (synth?.speaking && !synth.pending) synth.cancel()
      speaking = null
    }
  }

  // A decoded monologue occupies several MB on a phone. Keep only the
  // current clip for resume and let the browser cache the compressed audio.
  function prepareGreeting({ key, passenger }) {
    const context = unlock()
    if (!context || prepared?.key === key) return context
    prepared?.request.abort()
    deferred = null
    const request = new AbortController()
    const clip = { key, request, loading: true }
    prepared = clip
    const mix = passenger ? 3 : 2
    fetch(garageBase + 'audio/' + key + '.mp3?mix=' + mix, { signal: request.signal })
      .then((response) => {
        if (!response.ok) throw Error('Greeting unavailable')
        return response.arrayBuffer()
      })
      .then((data) => context.decodeAudioData(data))
      .then((buffer) => {
        clip.buffer = buffer
      })
      .catch(() => {}) // Fall back to a local voice when available.
      .finally(() => {
        if (prepared !== clip || disposed) return
        clip.loading = false
        // When sound is enabled mid-story, join at the current syllable.
        if (deferred) {
          const { line, start } = deferred
          deferred = null
          say(line, context.currentTime - start)
        }
      })
    return context
  }

  function speechTime() {
    const voice = active.get('speech')
    if (voice && ctx?.state === 'running') return ctx.currentTime - voice.start
  }

  function say(clip, offset = 0) {
    if (disposed || offset >= clip.duration || active.has('speech') || speaking) return
    if (prepared?.key === clip.key && prepared.loading) {
      deferred = { line: clip, start: ctx.currentTime - offset }
      return
    }
    const greeting = prepared?.key === clip.key && prepared.buffer
    if (greeting && ctx && ctx.state !== 'closed') {
      const source = ctx.createBufferSource()
      const bus = ctx.createGain()
      source.buffer = greeting
      bus.gain.value = 0.42
      source.connect(bus).connect(master)
      active.set('speech', { bus, sources: [source], start: ctx.currentTime - offset })
      source.onended = () => {
        source.disconnect()
        bus.disconnect()
        if (active.get('speech')?.bus === bus) active.delete('speech')
      }
      source.start(0, offset)
      return
    }
    // If the clip missed its cue, avoid a late or duplicate greeting.
    try {
      const synth = window.speechSynthesis
      if (!synth || synth.pending || synth.speaking || synth.paused) return
      const voices = synth.getVoices().filter((v) => v.localService && /^en\b/i.test(v.lang))
      const voice = clip.passenger
        ? (voices.find((v) => /Samantha|Ava|Zira|Serena|Karen/i.test(v.name)) ?? voices[0])
        : (voices.find((v) => /^en-GB$/i.test(v.lang)) ?? voices[0])
      if (!voice) return
      if (offset > 0.18) return
      const line = new SpeechSynthesisUtterance(clip.cues.map(([, text]) => text).join(' '))
      line.voice = voice
      line.lang = voice.lang
      line.pitch = clip.passenger ? 1.08 : 0.84
      line.rate = 0.97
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
      if (Array.isArray(hz)) pitch.setValueCurveAtTime(hz, start, length)
      else {
        pitch.setValueAtTime(hz, start)
        pitch.exponentialRampToValueAtTime(end, start + length)
      }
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
    // A near-instant reversal can cancel a pending latch with no new cue.
    if (!sources.size) {
      active.delete(key)
      bus.disconnect()
      pan?.disconnect()
    }
  }

  // The short plastic gate click is followed by the sprung detent
  // seating in its stop. Both are inside the cabin, by the right hand.
  function shift(gear, cabin) {
    effect('selector', 0.2, cabin ? 0.69 : 0.38, (tone, band) => {
      const stop = gear === 'P' ? 0.067 : 0.043
      band(0, 0.081, 1720, 920, 1.2, 0.23, 0.06)
      band(0.008, stop, 560, 290, 2.2, 0.12, 0.1, 0.6)
      tone(stop, 0.128, 192, 105, 0.088, 0.025)
      band(stop, 0.125, 820, 440, 1.45, 0.45)
      band(stop + 0.009, 0.029, 2990, 2140, 1.6, 0.1, 0.08)
    })
  }

  // Reuse the tread noise for the whole slide. A broad rubber hiss focuses
  // into a narrow squeal as lateral grip runs out. Never retrigger per frame.
  function tireScrub(slip, pace, cabin) {
    if (!slip || !pace) return cancel('tires', 0.085)
    if (disposed || ctx?.state !== 'running') return
    const now = ctx.currentTime
    let voice = active.get('tires')
    if (!voice) {
      const source = ctx.createBufferSource()
      const band = ctx.createBiquadFilter()
      const bus = ctx.createGain()
      source.buffer = noise
      source.loop = true
      band.type = 'bandpass'
      band.frequency.value = 560
      band.Q.value = 2
      bus.gain.value = 0
      source.connect(band).connect(bus).connect(master)
      voice = { bus, band, sources: [source] }
      active.set('tires', voice)
      source.onended = () => {
        source.disconnect()
        band.disconnect()
        bus.disconnect()
        if (active.get('tires') === voice) active.delete('tires')
      }
      source.start(now, Math.random() * noise.duration)
    }
    const pitch = (490 + 340 * slip + 230 * pace) * (cabin ? 0.78 : 1)
    const level = slip * Math.sqrt(pace) * (cabin ? 0.19 : 0.35)
    if (voice.level === level && voice.pitch === pitch) return
    voice.level = level
    voice.pitch = pitch
    voice.band.frequency.setTargetAtTime(pitch, now, 0.045)
    voice.band.Q.setTargetAtTime(2 + 10 * slip, now, 0.04)
    voice.bus.gain.setTargetAtTime(level, now, 0.032)
  }

  // Allow neighboring cones and detached trim to finish bouncing. Keep the
  // polyphony bounded even if several trim pieces break free in one frame.
  const nextVoice = { car: 0, cone: 0, trim: 0 }
  function impact(kind, speed, cabin, hit) {
    if (disposed || ctx?.state !== 'running') return
    const { buffer, pan } = impactSound(ctx, kind, speed, cabin, hit)
    const key = kind + nextVoice[kind]
    nextVoice[kind] = (nextVoice[kind] + 1) % (kind === 'trim' ? 4 : 3)
    cancel(key)
    const source = ctx.createBufferSource()
    const bus = ctx.createGain()
    const panner = ctx.createStereoPanner?.()
    source.buffer = buffer
    source.connect(bus)
    if (panner) {
      panner.pan.value = pan
      bus.connect(panner).connect(master)
    } else bus.connect(master)
    const voice = { bus, sources: [source] }
    source.onended = () => {
      source.disconnect()
      bus.disconnect()
      panner?.disconnect()
      if (active.get(key) === voice) active.delete(key)
    }
    active.set(key, voice)
    source.start()
  }

  // One exterior answer-back pulse. The piezo settles almost instantly,
  // with a faint overtone and a short reflection off the garage walls.
  function chirp() {
    effect('chirp', 0, 0.58, (tone, band) => {
      const pitch = [2870, 2932, 2930, 2929, 2928, 2928, 2927, 2926, 2922]
      tone(0, 0.113, pitch, null, 0.096, 0.034, 0.895)
      tone(
        0,
        0.106,
        pitch.map((hz) => 2 * hz),
        null,
        0.009,
        0.041,
        0.84,
      )
      band(0, 0.026, 3440, 2420, 3.8, 0.035)
      tone(0.036, 0.125, pitch, null, 0.011, 0.083, 0.57)
    })
  }

  function step(index = 0) {
    const side = index % 2 ? 1 : -1
    const pitch = 1 + side * 0.032 + (Math.random() - 0.5) * 0.115
    // The same marks run backwards on Park. Fade the distant strides and
    // give the two short steps beside the sill less weight.
    const level = [0.34, 0.41, 0.48, 0.54, 0.56, 0.39, 0.32][index] ?? 0.48
    const weight = level * (0.93 + Math.random() * 0.14)
    effect('shoe' + side, side * 0.06, weight, (tone, band) => {
      // A cushioned heel compresses first. Let its low floor resonance
      // overlap the softer forefoot roll, without a hard click or grit.
      const toe = 0.036 + Math.random() * 0.026
      band(0, 0.192, 315 * pitch, 177, 1.11, 0.38, 0.064)
      band(0.003, 0.138, 805 * pitch, 510, 1.35, 0.103, 0.071)
      tone(0.005, 0.184, 117 * pitch, 82 * pitch, 0.043, 0.073)
      band(toe, 0.172, 245 * pitch, 144, 1.05, 0.293, 0.088)
      band(toe + 0.008, 0.113, 989 * pitch, 628, 1.31, 0.029, 0.16, 0.29)
    })
  }

  function liftgate(tone, band, open, travel, latched) {
    if (latched) {
      // Electric release, then a low pop as the weather strip springs free.
      tone(0, 0.093, 475, 730, 0.029, 0.24, 0.76)
      band(0.051, 0.088, 1740, 870, 1.4, 0.34)
      tone(0.059, 0.18, 146, 85, 0.096)
    }
    if (travel > 0.09) {
      const start = latched ? Math.min(0.074, travel * 0.2) : 0
      const run = (travel - start) * 0.97
      // Model the spindle motor under load. The paired reduction gears run
      // at slightly different speeds and coast down near the end stops.
      const motorHz = open
        ? [84, 145, 169, 173, 170, 172, 169, 165, 147, 94]
        : [101, 178, 197, 194, 196, 194, 188, 169, 127, 76]
      for (const [ratio, gain] of [
        [1, 0.018],
        [2.015, 0.011],
        [3.98, 0.006],
        [6.06, 0.0025],
      ]) {
        tone(
          start,
          run,
          motorHz.map((hz) => hz * ratio),
          null,
          gain,
          0.105,
          0.82,
        )
      }
      band(start, run, open ? 490 : 810, open ? 685 : 460, 2.4, 0.155, 0.15, 0.8)
      band(start, run, 1420, 1050, 1.65, 0.059, 0.16, 0.72)
    }
    if (open) {
      // Cushioned stop at full extension.
      const stop = Math.max(0.08, travel - 0.027)
      band(stop, 0.084, 398, 235, 1.6, 0.31)
      tone(stop, 0.138, 118, 83, 0.054)
    } else {
      // Rubber contact at the striker, powered cinch, final pawl click.
      const hit = Math.max(0, travel - 0.042)
      band(hit, 0.14, 386, 159, 0.84, 1.01)
      tone(hit, 0.27, 101, 66, 0.165)
      band(hit + 0.021, 0.065, 1760, 880, 1.4, 0.39)
      tone(hit + 0.067, 0.206, [242, 370, 355, 326, 196], null, 0.024, 0.15, 0.76)
      band(hit + 0.075, 0.19, 758, 445, 1.9, 0.19, 0.18, 0.71)
      band(hit + 0.25, 0.06, 2170, 860, 1.3, 0.42)
      tone(hit + 0.25, 0.102, 223, 139, 0.068)
    }
  }

  function hood(tone, band, open, travel, latched) {
    if (open) {
      if (latched) {
        // Spring-loaded release and separate metal safety catch.
        band(0, 0.063, 3250, 1670, 2, 0.49)
        tone(0.003, 0.185, 192, 113, 0.115)
        tone(0.01, 0.223, 609, 487, 0.032)
        band(0.096, 0.105, 1500, 950, 3, 0.65)
        tone(0.101, 0.173, 920, 755, 0.02)
      }
      if (travel > 0.13) {
        band(0.07, travel - 0.07, 635, 1190, 3.7, 0.123, 0.3, 0.74)
        band(travel - 0.025, 0.093, 680, 426, 2, 0.3)
      }
    } else {
      // A broad, thin metal panel landing on its stops. Let the sheet
      // ring above the initial impact, then catch the latch underneath.
      const hit = Math.max(0, travel - 0.025)
      if (hit > 0.08) band(0, hit, 210, 570, 1, 0.17, 0.84, 0.92)
      band(hit, 0.13, 550, 255, 0.85, 1.13)
      tone(hit, 0.28, 142, 88, 0.147)
      tone(hit + 0.003, 0.31, 269, 231, 0.076)
      tone(hit + 0.004, 0.32, 511, 476, 0.04)
      band(hit + 0.019, 0.079, 2800, 1480, 1.86, 0.57)
      band(hit + 0.067, 0.08, 1320, 795, 2.32, 0.33)
    }
  }

  function helmets() {
    effect('helmets', 0, 0.46, (tone, band) => {
      for (const at of [0, 0.155]) {
        band(at, 0.125, 585, 219, 1.12, 0.62)
        tone(at, 0.083, 226, 146, 0.044)
        band(at + 0.068, 0.074, 2944, 1879, 1.71, 0.24)
      }
    })
  }
  // The wheel-change timeline calls once per lug. The wrench speeds up
  // as a nut releases and stalls against the hub as it tightens.
  function trail(cue, duration) {
    if (ctx?.state !== 'running') return
    effect('trail', 0, 0.59, (tone, band) => {
      if (cue === 'loosen' || cue === 'tighten') {
        const loosening = cue === 'loosen'
        const pitch = 0.965 + Math.random() * 0.07
        const start = (loosening ? 310 : 915) * pitch
        const end = (loosening ? 970 : 295) * pitch
        band(0, 0.196, start * 2.5, end * 2.5, 1.6, 0.19, 0.09, 0.76)
        tone(0, 0.19, start, end, 0.016, 0.1, 0.71)
        for (const t of loosening ? [0, 0.039, 0.068] : [0.093, 0.125, 0.167]) {
          band(t, 0.046, 3100 * pitch, 940, 1.25, 0.52)
          tone(t, 0.078, 448 * pitch, 348 * pitch, 0.078)
        }
      } else if (cue === 'clip') {
        // A light plastic snap as the spring tabs clear the grille lip.
        band(0, 0.041, 3200, 1200, 1.5, 0.31)
        tone(0.015, 0.064, 670, 410, 0.053)
      } else if (cue === 'spray') {
        // A trigger click followed by the short, widening fan of air.
        band(0, 0.038, 2350, 830, 1.7, 0.32)
        band(0, duration, [3900, 5100, 4600, 5200, 3800], null, 0.86, 0.19, 0.07, 0.88)
        band(0, duration, 1280, 1830, 1.1, 0.099, 0.11, 0.84)
        band(duration, 0.039, 1750, 790, 1.5, 0.19)
      } else if (cue === 'lift') {
        band(0, 0.59, 465, 940, 1.2, 0.175, 0.15, 0.76)
        tone(0, 0.58, [84, 167, 164, 158, 162, 156, 91], null, 0.04, 0.12, 0.83)
        band(0.56, 0.096, 1350, 410, 1.6, 0.36)
      } else if (cue === 'fit') {
        // Rubber contact, then the wheel face seats against the rotor.
        band(0, 0.16, 390, 178, 1.1, 0.72)
        tone(0.007, 0.235, 119, 68, 0.15)
        band(0.03, 0.073, 1630, 710, 1.8, 0.29)
      } else if (cue === 'lock') {
        band(0, 0.087, 1940, 701, 1.5, 0.37)
        band(0.056, 0.076, 2660, 1300, 1.6, 0.46)
        tone(0.056, 0.128, 221, 144, 0.11)
      } else if (cue === 'power') {
        band(0, 0.044, 3090, 1250, 1.4, 0.23)
        band(0.019, 0.06, 1350, 680, 2, 0.26)
      }
    })
  }
  function trailer(cue, duration) {
    if (ctx?.state === 'running') trailerSound(effect, cue, duration)
  }
  function panel(key, open, duration, from = open ? 0 : 1) {
    if (from === Number(open)) return cancel(key)
    const latched = open && from < 0.02
    const rear = key.startsWith('rear')
    const pitch = rear ? 1.12 : 1
    const side = key.endsWith('Left') ? -0.23 : key.endsWith('Right') ? 0.23 : 0
    const travel = Math.max(0, duration)
    const volume = active.size > Number(active.has(key)) ? 0.64 : 0.94
    effect(key, side, volume, (tone, band) => {
      if (key === 'hatch') return liftgate(tone, band, open, travel, latched)
      if (key === 'hood') return hood(tone, band, open, travel, latched)
      if (open) {
        if (travel > 0.19) {
          // Door check strap passing its detent, then settling at the stop.
          const check = travel * (rear ? 0.54 : 0.62)
          band(0.025, travel - 0.025, 480, 315, 1.43, 0.1, 0.33, 0.7)
          tone(check, 0.095, 184 * pitch, 121, 0.047)
          band(check, 0.055, 950, 610, 1.43, 0.225)
          band(travel * 0.91, 0.108, 440, 280, 1.2, 0.23)
        }
        if (!latched) return
        band(0, 0.045, 3750, 2590, 2.2, 0.32)
        band(0.018, 0.109, 1070 * pitch, 700, 1.45, 0.69)
        tone(0.022, 0.154, 318 * pitch, 255 * pitch, 0.081)
        band(0.064, 0.09, 2090, 1390, 1.92, 0.33)
        tone(0.068, 0.197, 135 * pitch, 95 * pitch, 0.075)
      } else {
        // Door seal compresses just before the latch catches. The cabin
        // resonates below it with a short, muffled two-mode decay.
        const hit = Math.max(0, travel - 0.038)
        if (hit > 0.05) band(0, hit, 230, 660, 1, 0.076, 0.69, 0.9)
        band(hit, 0.135, 310 * pitch, 150, 0.81, 1.1)
        band(hit + 0.006, 0.097, 1340, 650, 1.15, 0.49)
        tone(hit + 0.004, rear ? 0.24 : 0.302, 107 * pitch, 71 * pitch, rear ? 0.142 : 0.18, 0.019)
        tone(hit + 0.006, 0.183, 189 * pitch, 163 * pitch, 0.085)
        band(hit + 0.021, 0.051, 2790, 1670, 1.9, 0.25)
        band(hit + 0.053, 0.139, 530, 340, 2.7, 0.23)
      }
    })
  }
  // Keep the short tracks compressed between cues. A long trip should
  // only retain one decoded track at a time, even on high-rate devices.
  function loadTrack(id) {
    if (tracks.has(id)) return tracks.get(id)
    const url = garageBase + 'audio/remarks-' + id + '.mp3'
    const pending = fetch(url, { signal: requests.signal })
      .then((response) => {
        if (!response.ok) throw Error('Missing remark track')
        return response.arrayBuffer()
      })
      .catch(() => {
        tracks.delete(id)
        return null
      })
    tracks.set(id, pending)
    return pending
  }
  function prepareRemarks(ids) {
    if (disposed || !ctx) return
    for (const id of ids) loadTrack(id)
  }
  async function remark(line, offset = 0) {
    if (
      disposed ||
      !ctx ||
      ctx.state === 'closed' ||
      active.has('speech') ||
      speaking ||
      comment ||
      offset >= line.duration
    )
      return
    const cue = {}
    comment = cue
    const context = ctx
    if (line.honk && !offset) {
      effect('horn', line.pan, 0.8, (tone) => {
        for (const hz of [407, 503]) {
          tone(0, 0.163, hz, hz * 0.992, 0.032, 0.09, 0.69)
          tone(0, 0.159, hz * 2, hz * 1.985, 0.011, 0.08, 0.65)
          tone(0, 0.142, hz * 3, hz * 2.98, 0.004, 0.11, 0.6)
        }
      })
    }
    try {
      const data = await loadTrack(line.track)
      if (comment !== cue || !data) throw Error('Remark unavailable')
      // decodeAudioData transfers its argument. Retain the compressed original.
      const buffer = await context.decodeAudioData(data.slice(0))
      if (comment !== cue || context !== ctx) return
      const source = context.createBufferSource()
      const bus = context.createGain()
      source.buffer = buffer
      bus.gain.value = line.pan ? 0.55 : 0.62
      source.connect(bus)
      const pan = line.pan && context.createStereoPanner?.()
      if (pan) {
        pan.pan.value = line.pan
        bus.connect(pan).connect(master)
      } else bus.connect(master)
      source.onended = () => {
        source.disconnect()
        bus.disconnect()
        if (pan) pan.disconnect()
        if (active.get('remark')?.bus === bus) active.delete('remark')
      }
      source.start(0, line.offset + offset, line.duration - offset)
      active.set('remark', { bus, sources: [source] })
      // Keep the cue booked until its caption ends to avoid replay on resume.
      return
    } catch {
      // Only try installed speech when a track can't be fetched or decoded.
      if (comment !== cue || context !== ctx || offset > 0.18) return
    }
    try {
      const synth = window.speechSynthesis
      if (!synth || synth.speaking || synth.pending || synth.paused) return
      const voices = synth.getVoices().filter((v) => v.localService && /^en[-_]/i.test(v.lang))
      const lang = line.pan ? 'en-US' : 'en-GB'
      const matching = voices.filter((v) => v.lang.replace('_', '-') === lang)
      const voice = line.pan
        ? matching[Math.floor(Math.random() * matching.length)] || voices.at(-1)
        : matching.find((v) => /Daniel|Oliver|Arthur|George|Ryan/i.test(v.name)) ||
          matching[0] ||
          voices[0]
      if (!voice) return
      const utterance = new SpeechSynthesisUtterance(line.text)
      utterance.lang = voice.lang
      utterance.voice = voice
      utterance.rate = line.pan ? 1.08 : 1.01
      utterance.pitch = line.pan ? 0.96 + Math.random() * 0.19 : 0.86
      utterance.volume = line.pan ? 0.52 : 0.65
      utterance.onend = utterance.onerror = () => {
        cue.fallback = false
      }
      cue.fallback = true
      synth.speak(utterance)
    } catch {
      cue.fallback = false // Captions still work if no voice is installed.
    }
  }

  function dispose() {
    disposed = true
    requests.abort()
    tracks.clear()
    strokes.clear()
    stop()
    prepared?.request.abort()
    prepared = null
    const previous = ctx
    ctx = null
    noise = master = null
    if (previous && previous.state !== 'closed')
      setTimeout(() => previous.close().catch(() => {}), 20)
  }
  return {
    unlock,
    inspection,
    stopInspection,
    prepareGreeting,
    prepareRemarks,
    say,
    speechTime,
    chirp,
    shift,
    tireScrub,
    impact,
    step,
    helmets,
    trail,
    trailer,
    panel,
    remark,
    endRemark,
    stop,
    dispose,
    get context() {
      return ctx ?? null
    },
  }
}
