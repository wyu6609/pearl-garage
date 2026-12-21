// Render once per direction. Playback, including partial travel, only needs one source.
// All timings below are in seconds. Rattle, mounts and the actuator share the same stroke.
export function makeExplodedBuffer(ctx, opening) {
  // The highest tool overtone is below 9 kHz. Web Audio resamples to the output.
  const rate = Math.min(ctx.sampleRate, 24000)
  const length = Math.round(1.92 * rate)
  const buffer = ctx.createBuffer(2, length, rate)
  const left = buffer.getChannelData(0)
  const right = buffer.getChannelData(1)
  const radians = (2 * Math.PI) / rate
  let seed = opening ? 0x6c43f8a1 : 0x745f2939
  function random() {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return (seed >>> 0) / 4294967296
  }

  // Impulse response of a damped resonator. A two-sample recurrence avoids
  // evaluating trigonometric functions for every sample of every small impact.
  function ring(time, pan, hz, decay, level) {
    const start = Math.round(time * rate)
    const stop = Math.min(length, start + Math.round(5 * decay * rate))
    const angle = radians * Math.min(rate * 0.43, hz)
    const damping = Math.exp(-1 / (decay * rate))
    const a = 2 * damping * Math.cos(angle)
    const b = damping * damping
    const l = Math.sqrt(1 - pan)
    const r = Math.sqrt(1 + pan)
    let last = 0
    let value = level * Math.sin(angle)
    for (let i = start; i < stop; i++) {
      left[i] += value * l
      right[i] += value * r
      const next = a * value - b * last
      last = value
      value = next
    }
  }

  // A thousand fasteners release in short spatial clusters. Pitch and
  // stereo width follow the parts outward or converge toward the chassis.
  for (let bank = 0; bank < 40; bank++) {
    const travel = bank / 39
    const spread = opening ? travel : 1 - travel
    const side = bank % 2 ? 1 : -1
    const pan = side * (0.14 + spread * 0.61)
    const onset = 0.104 + travel * 1.49 + random() * 0.031
    const pitch = 940 + random() * 1150 + spread * 880
    for (let n = 0; n < 25; n++) {
      const t = onset + random() ** 2 * 0.125
      const level = 0.009 + 0.051 * random() ** 3
      const hz = pitch * (0.63 + 0.87 * random())
      ring(t, pan, hz, 0.0018 + random() * 0.003, level)
      ring(t, pan, hz * 1.81, 0.0013, level * 0.39)
      if (n % 5 === 0) ring(t + 0.003, pan, hz * 0.33, 0.007, level * 1.5)
    }
  }

  // Ratchet teeth pass the pawl with changing spacing and a short rebound.
  for (const [start, pan] of [
    [0.11, -0.54],
    [0.48, 0.65],
    [0.96, -0.68],
    [1.38, 0.46],
  ]) {
    const pitch = 750 + random() * 380
    let t = start
    for (let n = 0; n < 14; n++) {
      const load = (opening ? 13 - n : n) / 13
      const level = (0.08 + 0.06 * load) * (0.75 + 0.25 * random())
      ring(t, pan, pitch, 0.004, level)
      ring(t, pan, pitch * 2.57, 0.003, level * 0.67)
      ring(t + 0.004, pan, pitch * 1.38, 0.002, level * 0.52)
      t += 0.01 + 0.022 * load ** 2 + random() * 0.001
    }
  }

  // Frame resonance, a hard metal edge, then the catch seating. Assemble
  // finishes on a heavier double lock, with no backwards cymbal-like tails.
  function mount(t, pan, pitch, level) {
    ring(t, pan, pitch, 0.033, 0.32 * level)
    ring(t, pan, pitch * 2.72, 0.015, 0.21 * level)
    ring(t, pan, pitch * 8.3, 0.006, 0.23 * level)
    ring(t, pan, 3210, 0.002, 0.15 * level)
    ring(t + 0.012, pan, 690, 0.012, 0.13 * level)
    ring(t + 0.016, pan, 1760, 0.029, 0.045 * level)
  }
  mount(0.012, 0, opening ? 116 : 189, opening ? 1 : 0.57)
  mount(0.079, -0.19, 204, 0.55)
  for (const [n, t] of [0.3, 0.56, 0.86, 1.05, 1.37, 1.58].entries()) {
    mount(opening ? t : 1.89 - t, n % 2 ? -0.38 : 0.38, 121 + n * 14, 0.52 + random() * 0.19)
  }
  mount(1.729, 0.17, 210, 0.55)
  mount(1.795, 0, opening ? 146 : 98, opening ? 0.66 : 1)

  // Variable-speed servo and air rushing through a valve. Two low-pass
  // filters form a band of air noise, with a short, wider hiss at release.
  const low = 1 - Math.exp(-radians * 230)
  const high = 1 - Math.exp(-radians * 2400)
  let phase = 0,
    slow = 0,
    fast = 0
  for (let i = 0; i < length; i++) {
    const u = i / (length - 1)
    const spread = opening ? u : 1 - u
    const speed = 4 * u * (1 - u)
    const noise = random() * 2 - 1
    fast += (noise - fast) * high
    slow += (noise - slow) * low
    phase += radians * (44 + 39 * spread + 37 * speed + 1.2 * slow)
    const servo = 0.071 * Math.sin(phase) + 0.023 * Math.sin(phase * 3.06)
    const valve = Math.max(0, 1 - Math.abs(spread - 0.09) * 8)
    const air = (fast - slow) * (0.18 * speed + 0.21 * valve)
    left[i] += speed * servo + air + slow * 0.16 * speed
    right[i] += speed * servo + air - slow * 0.16 * speed
  }
  // Short cross-channel reflections. Reserve headroom for other garage sounds.
  const near = Math.round(rate * 0.013)
  const far = Math.round(rate * 0.019)
  let peak = 0
  for (let i = 0; i < length; i++) {
    const fade = Math.min(1, i / (rate * 0.005), (length - 1 - i) / (rate * 0.037))
    left[i] = fade * (left[i] + (i >= near ? 0.15 * right[i - near] : 0))
    right[i] = fade * (right[i] + (i >= far ? 0.14 * left[i - far] : 0))
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
  }
  const gain = 0.7 / peak
  for (let i = 0; i < length; i++) {
    left[i] *= gain
    right[i] *= gain
  }
  return buffer
}
