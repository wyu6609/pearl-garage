import { garageBase } from './routes.js'
// Created only from a direct tap or key press. All recordings are local,
// with their provenance and edits recorded in public/audio/CREDITS.txt.
const clips = ['ready', 'start', 'idle', 'stop', 'off']
// These two clips share the same 220 ms of settled engine sound.
const overlap = 0.22
export function hybridAudio() {
  const Context = window.AudioContext || window.webkitAudioContext
  const ctx = new Context()
  const output = ctx.createGain()
  // A quiet cabin mix. Keep the recorded and synthesized layers together
  // so the starter, idle and automatic restarts share the same headroom.
  const volume = 0.14
  output.gain.value = volume
  output.connect(ctx.destination)
  const controller = new AbortController()
  const sources = new Set()
  let buffers = {},
    shuttingDown,
    disposed = false
  const loaded = Promise.all([
    ctx.resume(),
    ...clips.map(async (name) => {
      const file = await fetch(garageBase + 'audio/' + name + '.mp3?mix=2', {
        signal: controller.signal,
      })
      if (!file.ok) throw Error('Audio file unavailable')
      const decoded = await ctx.decodeAudioData(await file.arrayBuffer())
      if (!disposed) buffers[name] = decoded
    }),
  ])

  function play(name, t = ctx.currentTime, fade = 0, release = 0) {
    const buffer = buffers[name]
    if (!buffer || disposed) return
    const sample = ctx.createBufferSource()
    const level = ctx.createGain()
    const volume = name === 'ready' || name === 'off' ? 0.44 : 1
    const gain = level.gain
    sample.buffer = buffer
    sample.loop = name === 'idle'
    if (fade > 0) {
      gain.setValueAtTime(0, t)
      gain.linearRampToValueAtTime(volume, t + fade)
    } else gain.setValueAtTime(volume, t)
    if (release > 0) {
      gain.setValueAtTime(volume, t + buffer.duration - release)
      gain.linearRampToValueAtTime(0, t + buffer.duration)
    }
    sample.connect(level).connect(output)
    const item = { sample, level, t }
    sources.add(item)
    sample.onended = () => {
      sources.delete(item)
      sample.disconnect()
      level.disconnect()
    }
    sample.start(t)
  }
  function fadeOut(duration) {
    const now = ctx.currentTime
    for (const { sample, level, t } of sources) {
      const gain = level.gain
      const current = t > now ? 0 : gain.value
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(current, now)
      gain.linearRampToValueAtTime(0, now + duration)
      sample.stop(now + duration + 0.01)
    }
  }
  function cue(event) {
    if (disposed) return
    if (event === 'start') {
      fadeOut(0.06)
      // Use one audio clock instant so the matching pulses stay in phase.
      const begin = ctx.currentTime + 0.015
      play('start', begin, 0.075, overlap)
      play('idle', begin + buffers.start.duration - overlap, overlap)
    } else if (event === 'stop') {
      fadeOut(0.16)
      play('stop', ctx.currentTime, 0.08)
    } else if (event === 'off') {
      fadeOut(0.12)
      play('off', ctx.currentTime + 0.06)
    } else play(event, ctx.currentTime, event === 'idle' ? 0.18 : 0)
  }
  function close() {
    if (disposed) return
    disposed = true
    clearTimeout(shuttingDown)
    controller.abort()
    buffers = {}
    output.disconnect()
    if (ctx.state !== 'closed') ctx.close().catch(() => {})
  }
  return {
    loaded,
    cue,
    close,
    setActive(active) {
      if (disposed || ctx.state === 'closed') return
      // Silence the bus immediately, even with an unlock pending, and
      // freeze the audio clock until the parked garage is active again.
      output.gain.value = active ? volume : 0
      if (active && ctx.state !== 'running') ctx.resume().catch(() => {})
      if (!active) ctx.suspend().catch(() => {})
    },
    powerDown() {
      cue('off')
      shuttingDown = setTimeout(close, 820)
    },
  }
}
