import { garageBase } from './routes.js'
// Two field recordings per carrier, in the same order as the cats. Times
// are seconds in meows.mp3. The 0-9 samples trace each call's loudness,
// smoothed for the jaw. Both animation and sound use the same timing.
const voices = [
  [
    [0.05, 1.25, '28999766556672'],
    [1.4, 1.62, '25555789776652'],
  ],
  [
    [3.12, 0.78, '25789998986420'],
    [4, 0.99, '26897666666641'],
  ],
  [
    [5.09, 0.71, '24678896666420'],
    [5.9, 1.02, '26888888988641'],
  ],
  [
    [7.02, 0.75, '25689878877531'],
    [7.87, 1.02, '28998887444431'],
  ],
]
const take = (index, panic) => voices[index][Number(panic >= 0.5)]
const rate = (panic) => 1 + panic * 0.07

export function meowDuration(index, panic = 0) {
  return take(index, panic)[1] / rate(panic)
}

export function meowMouth(index, panic, elapsed) {
  const [, length, shape] = take(index, panic)
  const t = (elapsed * rate(panic)) / length
  if (!(t > 0 && t < 1)) return 0
  const pos = t * (shape.length + 1)
  const i = Math.floor(pos)
  const a = Number(shape[i - 1] ?? 0)
  const b = Number(shape[i] ?? 0)
  const f = pos - i
  return ((a + (b - a) * f * f * (3 - 2 * f)) / 9) * (0.72 + panic * 0.28)
}

export function createCatAudio() {
  const requests = new AbortController()
  const active = new Set()
  let loading, buffer
  let generation = 0

  // Use the garage's unlocked context, never another audio session. A
  // failed download can be retried and never prevents a silent animation.
  function prepare(context) {
    if (requests.signal.aborted || !context || context.state === 'closed') return
    if (!loading) {
      loading = fetch(garageBase + 'audio/meows.mp3', {
        signal: requests.signal,
      })
        .then((response) => {
          if (!response.ok) throw Error('Meows unavailable')
          return response.arrayBuffer()
        })
        .then((bytes) => context.decodeAudioData(bytes))
        .then((decoded) => {
          if (!requests.signal.aborted) buffer = decoded
        })
        .catch(() => {
          loading = null
        })
    }
    return loading
  }

  function play(context, index, panic = 0, cabin = false) {
    const duration = meowDuration(index, panic)
    const ready = prepare(context)
    if (!ready) return duration
    const token = generation
    const start = context.currentTime
    function begin() {
      if (!buffer || generation !== token || context.state !== 'running') return
      const now = context.currentTime
      const elapsed = now - start
      if (elapsed >= duration - 0.12) return
      const [offset, length] = take(index, panic)
      const voice = context.createBufferSource()
      voice.buffer = buffer
      // A slight opposing pitch glide keeps repeated calls varied while
      // preserving the average playback speed and total gesture duration.
      const variation = (Math.random() - 0.5) * 0.044
      const end = start + duration
      voice.playbackRate.setValueAtTime(rate(panic) + variation, now)
      voice.playbackRate.linearRampToValueAtTime(rate(panic) - variation, end)

      const filter = context.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = cabin ? 7200 : 4600
      filter.Q.value = 0.48
      const pan = context.createStereoPanner()
      pan.pan.value = (index % 2 === 0 ? -1 : 1) * (cabin ? 0.21 : 0.13)
      const level = context.createGain()
      const gain = level.gain
      gain.setValueAtTime(0, now)
      const volume = 0.7 * ((cabin ? 0.21 : 0.17) + 0.085 * panic)
      gain.linearRampToValueAtTime(volume, now + 0.018)
      gain.setValueAtTime(volume, end - 0.04)
      gain.linearRampToValueAtTime(0, end)
      voice.connect(filter).connect(pan).connect(level).connect(context.destination)
      const call = { voice, gain }
      active.add(call)
      voice.onended = () => {
        active.delete(call)
        for (const node of [voice, filter, pan, level]) node.disconnect()
      }
      // Join the visible jaw at the right syllable on a cold load.
      const skip = elapsed * rate(panic)
      voice.start(now, offset + skip, length - skip)
    }
    if (buffer) begin()
    else ready.then(begin)
    return duration
  }

  function stop() {
    generation++
    for (const { voice, gain } of active) {
      const now = voice.context.currentTime
      const value = gain.value
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(value, now)
      gain.linearRampToValueAtTime(0, now + 0.015)
      voice.stop(now + 0.02)
    }
    active.clear()
  }
  function dispose() {
    stop()
    requests.abort()
    loading = buffer = null
  }
  return { prepare, play, stop, dispose }
}
