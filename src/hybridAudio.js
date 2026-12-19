// Created only from a direct tap or key press. All recordings are local,
// with their provenance and edits recorded in public/audio/CREDITS.txt.
const clips = ['ready', 'start', 'idle', 'stop', 'off']
export function hybridAudio() {
  const Context = window.AudioContext || window.webkitAudioContext
  const ctx = new Context()
  const output = ctx.createGain()
  output.gain.value = 0.64
  output.connect(ctx.destination)
  const controller = new AbortController()
  const sources = new Set()
  let buffers = {},
    shuttingDown,
    disposed = false
  const loaded = Promise.all([
    ctx.resume(),
    ...clips.map(async (name) => {
      const file = await fetch(import.meta.env.BASE_URL + 'audio/' + name + '.mp3', {
        signal: controller.signal,
      })
      if (!file.ok) throw Error('Audio file unavailable')
      const decoded = await ctx.decodeAudioData(await file.arrayBuffer())
      if (!disposed) buffers[name] = decoded
    }),
  ])

  function play(name, delay = 0, fade = 0) {
    const buffer = buffers[name]
    if (!buffer || disposed) return
    const sample = ctx.createBufferSource()
    const level = ctx.createGain()
    const t = ctx.currentTime + delay
    sample.buffer = buffer
    sample.loop = name === 'idle'
    if (fade > 0) {
      level.gain.setValueAtTime(0, t)
      level.gain.linearRampToValueAtTime(1, t + fade)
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
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(t > now ? 0 : gain.value, now)
      gain.linearRampToValueAtTime(0, now + duration)
      sample.stop(now + duration + 0.01)
    }
  }
  function cue(event) {
    if (disposed) return
    if (event === 'start') {
      fadeOut(0.06)
      play('start')
      play('idle', Math.max(0.01, buffers.start.duration - 0.14), 0.14)
    } else if (event === 'stop') {
      fadeOut(0.11)
      play('stop')
    } else if (event === 'off') {
      fadeOut(0.12)
      play('off', 0.06)
    } else play(event, 0, event === 'idle' ? 0.18 : 0)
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
    powerDown() {
      cue('off')
      shuttingDown = setTimeout(close, 820)
    },
  }
}
