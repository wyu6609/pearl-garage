// Short, shared buffers on the crash lab's existing audio bus. The press and
// tire loops change continuously with load, even across slow motion.
export const effectLength = { pump: 1, scrub: 1, flex: 0.45, pad: 0.37, alert: 0.15 }
export const looped = (name) => name === 'tow' || name === 'pump' || name === 'scrub'

export function renderEffect(cue, { l, r, cycle, rate, ring, band, random }) {
  if (cue === 'pad') {
    band(0, 0.2, 55, 650, 0.93)
    ring(0.004, 88, 0.058, 0.24)
    ring(0.015, 152, 0.043, 0.095, -0.3)
  } else if (cue === 'flex') {
    // A panel buckling or a rail pawl catching, with a short metallic tail.
    band(0, 0.16, 80, 3200, 0.4)
    ring(0.007, 172, 0.083, 0.2)
    ring(0.023, 420, 0.057, 0.086, 0.35)
    ring(0.051, 937, 0.029, 0.046, -0.24)
  } else if (cue === 'alert') {
    for (let i = 0; i < l.length; i++) {
      const time = i / rate
      const gain = Math.max(0, Math.min(1, time / 0.006, (0.079 - time) / 0.017))
      const t = i * cycle * 870
      l[i] = r[i] = gain * (0.088 * Math.sin(t) + 0.018 * Math.sin(2 * t))
    }
  } else if (cue === 'pump') {
    band(0, 1, 85, 540, 0.39)
    band(0, 1, 920, 4800, 0.063)
    for (let i = 0; i < l.length; i++) {
      const t = i * cycle
      const rotor = 0.083 * Math.sin(97 * t) + 0.042 * Math.sin(194 * t)
      const whine = 0.046 * Math.sin(679 * t + 0.38 * Math.sin(6 * t))
      const y = rotor + whine * (1 + 0.28 * Math.sin(19 * t))
      l[i] += y
      r[i] += y
    }
  } else if (cue === 'scrub') {
    band(0, 1, 320, 4600, 0.13)
    // Noise-driven tire resonances. Vary the contact patch on each side.
    for (const channel of [l, r]) {
      let low = 0,
        mid = 0,
        drift = 0
      for (let i = 0; i < channel.length; i++) {
        drift += 0.004 * (random() - 0.5 - drift)
        const f = cycle * (channel === l ? 680 : 806) * (1 + 2.5 * drift)
        low += f * mid
        mid += f * (2 * random() - 1 - low - 0.2 * mid)
        channel[i] += 0.095 * mid
      }
    }
  }
}

export function labEffects(ctx, play, release) {
  const loops = new Map()
  let previous, lastAlert
  function reset(test) {
    // The parent bus has already stopped all voices. Forget edges so seeking
    // past an event never fires the dropped latch or a target thump on resume.
    loops.clear()
    previous = test?.motion
    lastAlert = test?.elapsed ?? -Infinity
  }
  function strike(cue, level, pitch, side = 0) {
    const voice = play(cue, 0, side, 50, level)
    voice.source.playbackRate.setValueAtTime(pitch, ctx.currentTime)
  }
  function loop(name, elapsed, level, pitch) {
    let voice = loops.get(name)
    if (level < 0.003) {
      release(voice)
      loops.delete(name)
      return
    }
    const now = ctx.currentTime
    if (!voice) {
      voice = play(name, (elapsed * pitch) % 1)
      loops.set(name, voice)
      voice.source.playbackRate.setValueAtTime(pitch, now)
    } else voice.source.playbackRate.setTargetAtTime(pitch, now, 0.052)
    voice.bus.gain.setTargetAtTime(level, now, 0.035)
  }
  function update({ program, variant, elapsed, motion: m }) {
    const prev = previous
    previous = m
    if (program === 'roof') {
      const load = m.force / 80
      const moving = m.press > 0 && m.press < 1
      loop(
        'pump',
        elapsed,
        moving ? 0.48 + 0.24 * load : 0.11,
        m.retracting ? 1.13 : 1 - 0.23 * load,
      )
      if (!prev) return
      if (m.retracting && !prev.retracting) strike('flex', 0.47, 1.2)
      for (const threshold of [0.01, 0.14, 0.28, 0.48, 0.68, 0.81, 0.93]) {
        if (prev.crush < threshold && m.crush >= threshold) {
          const buckle = threshold === 0.28 || threshold === 0.81
          strike('flex', buckle ? 0.89 : 0.44, 1.06 - 0.42 * threshold, 1)
        }
      }
      return
    }

    const speed = Math.abs(m.speed)
    const pace = Math.min(1, speed / 22.35)
    const pitch = 0.64 + 0.63 * pace
    if (program === 'restraint') {
      loop('tow', elapsed, 0.36 * Math.min(1, speed / 4.47), 0.83 + pace)
      if (prev && prev.time < 0 && m.time >= 0) strike('flex', 0.89, 0.74)
      if (prev && prev.time < m.contactTime && m.time >= m.contactTime)
        strike('pad', 0.43, variant === 'wide' ? 0.86 : 1.07)
    } else {
      loop('tow', elapsed, 0.39 * Math.sqrt(pace), pitch)
      const slip = m.slip ?? (m.braking ? 0.43 : 0)
      loop('scrub', elapsed, 0.63 * slip * Math.min(1, speed / 5), pitch * (0.8 + 0.25 * slip))
      if (prev?.lift > 0 && m.lift === 0) strike('pad', 0.47, 0.93)
      if (prev && m.hit && !prev.hit) strike('pad', 0.84, 1.2)
    }
    if (prev && m.braking && !prev.braking) strike('flex', 0.34, 1.24)
    if (m.warning) {
      // A closing parking gap shortens the silence between fixed-pitch pings.
      const sonar = variant === 'obstacle'
      const interval = sonar ? 0.074 + 0.22 * m.gap : m.alert === 'lane' ? 0.48 : 0.2
      if (!prev?.warning || elapsed - lastAlert >= interval) {
        const tone = m.alert === 'lane' ? 0.73 : m.alert === 'blind' ? 1.19 : 1
        const pitch = sonar ? 1.37 : variant === 'crossing' ? 0.88 : tone
        strike('alert', 0.83, pitch, m.alert === 'blind' ? 1 : 0)
        lastAlert = elapsed
      }
    }
  }
  return { reset, update }
}
