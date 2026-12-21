// One mono sample per new contact. The individual knocks in a crush or a
// bouncing loose piece don't need their own Web Audio nodes or frame timers.
const clamp = (x) => Math.min(1, Math.max(0, x))

export function impactSound(ctx, kind, speed, cabin, hit = {}, random = Math.random) {
  const rate = Math.min(24000, ctx.sampleRate)
  const angle = 2 * Math.PI / rate
  const force = clamp(speed / 16)
  const power = Math.sqrt(force)
  const jitter = () => 0.92 + random() * 0.16
  const cone = kind === 'cone'
  const trim = kind === 'trim'
  const along = hit.tangentialSpeed ?? 0
  const scrape = Math.sqrt(clamp(along / 14)) * clamp((along - speed * 0.72) / (along + 1))
  const grindTime = 0.11 + 0.53 * scrape
  // The cone's first bounce occurs 72% of the way through its fall.
  // Trim times already include the actual release height, kick and gravity.
  const fall = 0.42 + 0.28 * clamp(speed / 15)
  const land = cone ? 0.72 * fall : Math.max(0, (hit.landAfter ?? 0.3) - (hit.age ?? 0))
  const rebound = cone ? fall : Math.max(0, (hit.reboundAfter ?? 0.46) - (hit.age ?? 0))
  const length = trim || cone ? rebound + 0.18 : Math.max(0.42 + force * 0.16, grindTime + 0.14)
  const buffer = ctx.createBuffer(1, Math.ceil(rate * length), rate)
  const data = buffer.getChannelData(0)

  // Ring a damped mode of the struck material. A recurrence keeps even a
  // cluster of short buckling sounds inexpensive on a phone.
  function ring(t, hz, decay, gain) {
    const a = angle * hz * jitter()
    const d = Math.exp(-1 / (rate * decay))
    const k = 2 * d * Math.cos(a)
    const start = Math.round(t * rate)
    const stop = Math.min(start + Math.ceil(6 * decay * rate), data.length)
    let x = gain * Math.sin(a), last = 0
    for (let i = start; i < stop; i++) {
      data[i] += x
      const next = k * x - d * d * last
      last = x
      x = next
    }
  }
  // Filtered noise between two corners with a short attack and soft end.
  function burst(t, duration, lo, hi, level) {
    const slow = 1 - Math.exp(-angle * lo)
    const fast = 1 - Math.exp(-angle * hi)
    const n = Math.ceil(duration * rate)
    const start = Math.round(t * rate)
    let a = 0, b = 0
    for (let j = 0; j < n && j + start < data.length; j++) {
      const value = 2 * random() - 1
      a += (value - a) * slow
      b += (value - b) * fast
      const env = Math.min(1, j / (0.001 * rate)) * (1 - j / n) ** 2
      data[j + start] += level * env * (b - a)
    }
  }

  if (cone) {
    const level = 0.32 + 0.68 * power
    // Flexible plastic first, followed by the heavy rubber base.
    burst(0, 0.061, 720, 4600, 0.28 * level)
    ring(0.001, 325, 0.034, 0.13 * level)
    ring(0, 538, 0.019, 0.09 * level)
    for (const [at, gain] of [[land, level], [rebound, level * 0.39]]) {
      burst(at, 0.092, 85, 1020, 0.38 * gain)
      ring(at, 127, 0.024, 0.105 * gain)
      ring(at + 0.009, 402, 0.011, 0.044 * gain)
    }
  } else if (trim) {
    const pitch = /Reflector|Insert/.test(hit.part) ? 715 : /Chin|Valance/.test(hit.part) ? 183 : 350
    const level = (0.42 + 0.58 * power) * Math.sqrt(245 / pitch)
    // Clips popping out, then edge and face contacts at both landings.
    burst(0, 0.037, 1350, 7300, level * 0.24)
    ring(0.005, 1180, 0.012, level * 0.074)
    for (const [at, gain] of [[land, level], [rebound, level * 0.43]]) {
      burst(at, 0.054, 660, 5900, gain * 0.24)
      ring(at, pitch, 0.023, gain * 0.134)
      ring(at + 0.004, pitch * 2.76, 0.012, gain * 0.073)
      burst(at + 0.019, 0.079, 320, 3300, gain * 0.18)
      ring(at + 0.032, pitch * 1.49, 0.016, gain * 0.082)
    }
  } else {
    // Only speed normal to the obstacle loads the body. Sliding rapidly
    // along a wall can make a long scrape with very little initial thump.
    const load = Math.sqrt(clamp(speed / 12))
    const crush = clamp((speed - 2) / 11)
    burst(0, 0.095, 390, hit.barrier ? 6500 : 3900, 0.62 * load)
    burst(0.003, 0.31, 46, 560, 1.14 * load)
    ring(0.002, hit.side ? 114 : 76, 0.071, 0.31 * load)
    ring(0.006, hit.barrier ? 263 : 159, 0.038, 0.16 * load)
    if (crush > 0) {
      // Irregularly spaced folds and short sheet-metal resonances.
      for (let t = 0.012; t < 0.06 + 0.2 * crush; t += 0.008 + random() * 0.025) {
        const g = crush * (1 - 2.4 * t) * jitter()
        burst(t, 0.047 * jitter(), 270, 4500, g * 0.49)
        ring(t, 224 + random() * 640, 0.014, g * 0.117)
        ring(t + 0.005, 1080 + random() * 1700, 0.007, g * 0.068)
      }
    }
    if (scrape > 0.04) {
      // Friction catches and releases in uneven, overlapping grains.
      for (let t = 0.006; t < grindTime; t += 0.009 + random() * 0.024) {
        const g = scrape * (1 - t / grindTime) * (0.45 + random())
        burst(t, 0.09, 680, 5700, 0.27 * g)
        ring(t, 1220 - 710 * t / grindTime, 0.025, 0.049 * g)
      }
    }
  }

  // The closed cabin attenuates high frequencies more than body vibration.
  const cutoff = cabin ? 1 - Math.exp(-angle * 1240) : 1
  let filtered = 0
  for (let i = 0; i < data.length; i++) {
    filtered += cutoff * (data[i] - filtered)
    const fade = Math.min(1, i / (0.0007 * rate), (data.length - 1 - i) / (0.012 * rate))
    const x = filtered * (cabin ? 0.72 : 0.95)
    data[i] = fade * x / (1 + Math.abs(x))
  }
  // Vehicle +Z is the driver's side. Web Audio's negative pan is left.
  const pan = Math.max(-1, Math.min(1, -(hit.localZ ?? 0))) * (cabin ? 0.43 : 0.68)
  return { buffer, pan }
}
