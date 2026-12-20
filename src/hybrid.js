import { hybridAudio } from './hybridAudio'

// Short, varied cycles make a parked hybrid's quiet and running states
// observable in a single visit. They are independent of real vehicle data.
export function createHybrid(refresh) {
  let mode = 'off',
    drl = true,
    sound = false,
    audio = null,
    audioReady = false,
    audioError = false
  let timer,
    poweredAt,
    changed = 0,
    shuttingDown = false,
    stopping = false
  const between = (lo, hi) => lo + Math.random() * (hi - lo)
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  function state() {
    return { mode, drl, sound, audioError }
  }
  function change(next, seconds, cue) {
    clearTimeout(timer)
    stopping = mode === 'gas'
    mode = next
    changed = performance.now()
    if (sound && audioReady) audio.cue(cue)
    if (seconds) timer = setTimeout(cycle, seconds * 1000)
    refresh()
  }
  function cycle() {
    if (mode === 'ev') change('gas', between(10, 17), 'start')
    else if (mode === 'gas') change('ev', between(7, 14), 'stop')
  }
  function powerOn() {
    poweredAt = performance.now()
    change('ev', between(3, 4), 'ready')
  }
  function powerOff(quiet = false) {
    if (!quiet && sound && audioReady) audio.powerDown()
    else audio?.close()
    sound = audioReady = audioError = false
    change('off', 0)
  }
  function onAudioError() {
    sound = audioReady = false
    audio?.close()
    audioError = true
    refresh()
  }
  function toggleSound() {
    if (sound) {
      sound = audioReady = false
      audio?.close()
      refresh()
      return
    }
    if (mode === 'off') powerOn()
    sound = true
    audioError = false
    audio?.close()
    try {
      const player = hybridAudio()
      audio = player
      player.loaded
        .then(() => {
          if (player !== audio || !sound || shuttingDown) return
          audioReady = true
          if (mode === 'gas') player.cue('idle')
          else if (performance.now() - poweredAt < 1650) player.cue('ready')
        })
        .catch(() => {
          if (player === audio && sound && !shuttingDown) onAudioError()
        })
    } catch {
      onAudioError()
    }
    refresh()
  }
  function frame(now, dt) {
    const elapsed = Math.max(0, (now - changed) / 1000)
    const running = mode === 'gas'
    const intensity = running ? Math.min(elapsed * 2.5, 1) : 0
    const kick = running || stopping ? Math.exp(-elapsed * 4) : 0
    return {
      dt,
      mode,
      // The screens stay powered when the gasoline engine cycles off.
      poweredSeconds: mode === 'off' ? 0 : motion.matches ? 1 : Math.max(0, (now - poweredAt) / 1000),
      drl,
      engine: intensity,
      phase: elapsed,
      shake: motion.matches ? 0 : 0.42 * intensity + 1.9 * kick,
    }
  }
  function background() {
    if (document.hidden) powerOff(true)
  }
  document.addEventListener('visibilitychange', background)
  return {
    state,
    frame,
    toggleSound,
    togglePower: () => (mode === 'off' ? powerOn() : powerOff()),
    toggleDrl: () => {
      drl = !drl
      refresh()
    },
    dispose() {
      shuttingDown = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', background)
      audio?.close()
    },
  }
}
