import { hybridAudio } from './hybridAudio'
import { persist, read } from './storage'

// Only the ignition persists across reloads. Keep the current cycle in memory
// when navigating away from the overview, and always require a tap for sound.
let unsavedPower
let pausedCycle
function savePower(on) {
  unsavedPower = persist('hybrid', on) ? undefined : on
}

// Illustrative parked timing in seconds. Warm-up runs once per start.
const phases = {
  off: { mode: 'off' },
  ready: { mode: 'ev', seconds: [8, 12], next: 'warmup' },
  warmup: { mode: 'gas', seconds: [45, 75], next: 'standby' },
  standby: { mode: 'ev', seconds: [90, 180], next: 'recharge' },
  recharge: { mode: 'gas', seconds: [30, 55], next: 'standby' },
}
function duration(phase) {
  if (!phase.seconds) return 0
  const [lo, hi] = phase.seconds
  return (lo + Math.random() * (hi - lo)) * 1000
}

export function createHybrid(refresh) {
  const restored = unsavedPower ?? read('hybrid', false) === true
  const saved = restored ? pausedCycle : null
  pausedCycle = null
  let phase = saved?.phase ?? (restored ? phases.ready : phases.off),
    remainingMs = saved?.remainingMs ?? duration(phase),
    highBeams = false,
    sound = false,
    audio = null,
    audioReady = false,
    audioError = false
  let timer = null,
    dueAt,
    poweredAt = null,
    changed = saved?.changed ?? 0,
    driving = false,
    shuttingDown = false,
    stopping = false
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  function state() {
    const { mode } = phase
    return { mode, drl: mode !== 'off', highBeams, sound, audioError }
  }
  function pause() {
    if (timer === null) return
    remainingMs = Math.max(0, dueAt - performance.now())
    clearTimeout(timer)
    timer = null
  }
  function resume() {
    if (driving || !phase.next || timer !== null || document.hidden || shuttingDown) return
    dueAt = performance.now() + remainingMs
    timer = setTimeout(() => {
      timer = null
      change(phases[phase.next], phase.mode === 'ev' ? 'start' : 'stop')
    }, remainingMs)
  }
  function change(next, cue) {
    pause()
    stopping = phase.mode === 'gas'
    phase = next
    remainingMs = duration(phase)
    changed = performance.now()
    if (cue && sound && audioReady) audio.cue(cue)
    resume()
    refresh()
  }
  function powerOn() {
    savePower(true)
    poweredAt = performance.now()
    change(phases.ready, 'ready')
  }
  function powerOff() {
    savePower(false)
    highBeams = false
    if (sound && audioReady) audio.powerDown()
    else audio?.close()
    sound = audioReady = audioError = false
    change(phases.off)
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
    if (phase.mode === 'off') powerOn()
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
          if (phase.mode === 'gas') player.cue('idle')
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
    const { mode } = phase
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
      pause()
      audio?.close()
      sound = audioReady = audioError = false
    } else resume()
    refresh()
  }
  resume()
  document.addEventListener('visibilitychange', background)
  return {
    state,
    frame,
    toggleSound,
    setDriving(active) {
      driving = active
      if (active) {
        pause()
        audio?.close()
        sound = audioReady = audioError = false
      } else resume()
    },
    togglePower: () => (phase.mode === 'off' ? powerOn() : powerOff()),
    toggleHighBeams: () => {
      if (phase.mode === 'off') return
      highBeams = !highBeams
      refresh()
    },
    dispose() {
      shuttingDown = true
      pause()
      pausedCycle = phase.next ? { phase, remainingMs, changed } : null
      document.removeEventListener('visibilitychange', background)
      audio?.close()
    },
  }
}
