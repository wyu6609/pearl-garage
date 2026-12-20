import { hybridAudio } from './hybridAudio'
import { persist, read } from './storage'

// Remember ignition only. EV/gas cycles are transient and sound always needs a tap.
// Keep the choice between viewer visits even if storage is unavailable.
let unsavedPower
function savePower(on) {
  unsavedPower = persist('hybrid', on) ? undefined : on
}

// Short, varied cycles make a parked hybrid's quiet and running states
// observable in a single visit. They are independent of real vehicle data.
export function createHybrid(refresh) {
  const restored = unsavedPower ?? read('hybrid', false) === true
  let mode = restored ? 'ev' : 'off',
    highBeams = false,
    sound = false,
    audio = null,
    audioReady = false,
    audioError = false
  let timer,
    poweredAt = null,
    changed = 0,
    shuttingDown = false,
    stopping = false
  const between = (lo, hi) => lo + Math.random() * (hi - lo)
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  function state() {
    return { mode, drl: mode !== 'off', highBeams, sound, audioError }
  }
  function schedule(seconds) {
    clearTimeout(timer)
    if (seconds && !document.hidden) timer = setTimeout(cycle, seconds * 1000)
  }
  function change(next, seconds, cue) {
    stopping = mode === 'gas'
    mode = next
    changed = performance.now()
    if (sound && audioReady) audio.cue(cue)
    schedule(seconds)
    refresh()
  }
  function cycle() {
    if (mode === 'ev') change('gas', between(10, 17), 'start')
    else if (mode === 'gas') change('ev', between(7, 14), 'stop')
  }
  function powerOn() {
    savePower(true)
    poweredAt = performance.now()
    change('ev', between(3, 4), 'ready')
  }
  function powerOff() {
    savePower(false)
    highBeams = false
    if (sound && audioReady) audio.powerDown()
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
          else if (poweredAt !== null && performance.now() - poweredAt < 1650) player.cue('ready')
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
    const awake = motion.matches || poweredAt === null ? 1 : Math.max(0, (now - poweredAt) / 1000)
    return {
      dt,
      mode,
      // The screens stay powered when the gasoline engine cycles off.
      poweredSeconds: mode === 'off' ? 0 : awake,
      highBeams,
      engine: intensity,
      phase: elapsed,
      shake: motion.matches ? 0 : 0.42 * intensity + 1.9 * kick,
    }
  }
  function background() {
    // Leaving the page pauses the simulation without pressing the ignition.
    if (document.hidden) {
      clearTimeout(timer)
      audio?.close()
      sound = audioReady = audioError = false
    } else if (mode !== 'off') {
      schedule(mode === 'gas' ? between(10, 17) : between(3, 4))
    }
    refresh()
  }
  if (restored) schedule(between(3, 4))
  document.addEventListener('visibilitychange', background)
  return {
    state,
    frame,
    toggleSound,
    togglePower: () => (mode === 'off' ? powerOn() : powerOff()),
    toggleHighBeams: () => {
      if (mode === 'off') return
      highBeams = !highBeams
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
