import { hybridAudio } from './hybridAudio.js'
import { persist, read } from './storage.js'

// Only ignition persists across reloads. Keep a deliberate mute while
// switching sections, independent of whether an audio player is running.
let soundEnabled = true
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

export function createHybrid(refresh, { createAudio = hybridAudio, inspecting = false } = {}) {
  const restored = unsavedPower ?? read('hybrid', false) === true
  const saved = restored ? pausedCycle : null
  pausedCycle = null
  let phase = saved?.phase ?? (restored ? phases.ready : phases.off),
    remainingMs = saved?.remainingMs ?? duration(phase),
    highBeams = false,
    audio = null,
    shutdownAudio = null,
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
    return { mode, drl: mode !== 'off', highBeams, sound: soundEnabled && !audioError, audioError }
  }
  function pause() {
    if (timer === null) return
    remainingMs = Math.max(0, dueAt - performance.now())
    clearTimeout(timer)
    timer = null
  }
  function resume() {
    if (driving || inspecting || !phase.next || timer !== null || document.hidden || shuttingDown) return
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
    if (cue && audioReady) audio.cue(cue)
    resume()
    refresh()
  }
  function powerOn() {
    savePower(true)
    poweredAt = performance.now()
    change(phases.ready, 'ready')
    unlockSound()
  }
  function powerOff() {
    savePower(false)
    highBeams = false
    if (audioReady) {
      shutdownAudio?.close()
      shutdownAudio = audio
      audio.powerDown()
    } else audio?.close()
    audio = null
    audioReady = audioError = false
    change(phases.off)
  }
  function releaseSound() {
    audio?.close()
    audio = null
    audioReady = false
  }
  function onAudioError() {
    releaseSound()
    audioError = true
    refresh()
  }
  function unlockSound() {
    if (!soundEnabled || audioError || shuttingDown || driving || inspecting || document.hidden || !phase.next)
      return
    if (audio) {
      audio.setActive(true)
      return
    }
    try {
      const player = createAudio()
      audio = player
      player.loaded
        .then(() => {
          if (player !== audio) return
          audioReady = true
          if (phase.mode === 'gas') player.cue('idle')
          else if (poweredAt !== null && performance.now() - poweredAt < 1650) player.cue('ready')
        })
        .catch(() => {
          if (player === audio) onAudioError()
        })
    } catch {
      onAudioError()
    }
  }
  function toggleSound() {
    soundEnabled = audioError || !soundEnabled
    audioError = false
    if (!soundEnabled) releaseSound()
    else if (!phase.next) powerOn()
    else unlockSound()
    refresh()
  }
  function frame(now, dt, out = {}) {
    const { mode } = phase
    const elapsed = Math.max(0, (now - changed) / 1000)
    const running = mode === 'gas'
    const intensity = running ? Math.min(elapsed * 2.5, 1) : 0
    const kick = running || stopping ? Math.exp(-elapsed * 4) : 0
    const awake = motion.matches || poweredAt === null ? 1 : Math.max(0, (now - poweredAt) / 1000)
    out.dt = dt
    out.mode = mode
    // The screens stay powered when the gasoline engine cycles off.
    out.poweredSeconds = mode === 'off' ? 0 : awake
    out.highBeams = highBeams
    out.engine = intensity
    out.phase = elapsed
    out.shake = motion.matches ? 0 : 0.42 * intensity + 1.9 * kick
    return out
  }
  function syncActivity() {
    const active = !document.hidden && !driving && !inspecting
    if (active) resume()
    else pause()
    audio?.setActive(active)
  }
  // Browsers can block playback on a restored ignition. Use the first
  // gesture to unlock it without turning a parked, powered-off car on.
  const gestures = new AbortController()
  for (const type of ['pointerup', 'keydown', 'click']) {
    document.addEventListener(type, unlockSound, { capture: true, signal: gestures.signal })
  }
  resume()
  if (window.navigator?.userActivation?.hasBeenActive) unlockSound()
  document.addEventListener('visibilitychange', syncActivity)
  return {
    state,
    frame,
    toggleSound,
    // Inspection owns a separate effects bus. Preserve parked ignition, fuel
    // cycle time and the driver's mute preference across both URL and UI entry.
    setInspecting(active) {
      if (active === inspecting) return
      inspecting = active
      if (active) {
        shutdownAudio?.close()
        shutdownAudio = null
      }
      syncActivity()
      if (!active && !audio) unlockSound()
    },
    setDriving(active) {
      driving = active
      syncActivity()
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
      shutdownAudio?.close()
      gestures.abort()
      document.removeEventListener('visibilitychange', syncActivity)
      releaseSound()
    },
  }
}
