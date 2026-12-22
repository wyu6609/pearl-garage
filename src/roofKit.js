import { ease } from './rack.js'

// Model coordinates are in metres. The vehicle faces -X.
export const barX = [0.145, 1.005]
export const barTop = 1.801
export const boxCenter = 0.51
export const boxModel = 'Thule Motion 3 XL Low'
// Model 639450. The PowerClick claws extend below the bar's load face.
// https://www.thule.com/en-us/cargo-carrier/car-top-carrier/thule-motion-3-xl-low-_-639450
const inch = 0.0254
export const boxSize = {
  length: 84.8 * inch,
  width: 35 * inch,
  height: 14 * inch,
  rise: 12 * inch,
}

export const roofDuration = 4.65
export function roofPose(t) {
  return {
    front: ease(t, 0, 0.84),
    rear: ease(t, 0.32, 1.16),
    fasten: ease(t, 1.16, 2.58),
    box: ease(t, barsReady, 4.08),
    lock: ease(t, 4.08, roofDuration),
  }
}

// Both bases must be secured before their payload descends. The Prinsu
// platform and Thule bars can only change places on a fully cleared roof.
const barsReady = 2.61
const deploymentSeconds = 4
const lidSeconds = 1.62

export function roofSequence(camera) {
  let requested = null,
    kind = 'box',
    opened = false,
    side = 1,
    time = 0,
    deploy = 0
  let shot = null,
    pan = null,
    closeUp = 0,
    hold = 0

  function targetTime() {
    return requested === kind ? roofDuration : 0
  }
  function nextShot() {
    // Close the current payload before loosening its mounts, even when
    // the next payload has already been asked to open.
    const motion = kind === 'tent' ? 'camp' : 'lid'
    if (deploy && (!opened || requested !== kind)) return motion
    if (time !== targetTime()) return 'mount'
    return opened && deploy < 1 ? motion : null
  }

  function cancelLook(orbit = false) {
    // A manual orbit takes precedence even across a swap or queued opening.
    shot = 'manual'
    pan = null
    if (!orbit || kind !== 'box' || !opened) closeUp = 0
    hold = 0
  }
  function settle(open) {
    kind = requested ?? 'box'
    time = requested ? roofDuration : 0
    opened = open
    deploy = Number(open)
    cancelLook()
  }
  function finish() {
    // Drive and the other full-car views need both payloads in travel position.
    settle(false)
  }

  function request(item, open, reduced) {
    requested = item
    opened = open
    if (item && time === 0) kind = item
    if (reduced) {
      const camp = item === 'tent' && (open || nextShot() === 'camp')
      const lid = item === 'box' && open
      settle(open)
      closeUp = Number(lid)
      Object.assign(camera, {
        azimuth: lid ? side * 1.39 : camp ? 2.08 : 1.12,
        elevation: lid ? 0.38 : camp ? 0.2 : 0.22,
        zoom: 1,
      })
      return
    }
    if (!nextShot()) {
      // A second tap can cancel a command during its initial camera pan.
      cancelLook()
      return
    }
    if (shot === 'manual') shot = null
    hold = 0
  }

  function frame(next) {
    if (shot === 'manual' || shot === next) return
    shot = next
    const delta = (shot === 'lid' ? side * 1.39 : shot === 'mount' ? 1.12 : 2.08) - camera.azimuth
    const travel = Math.atan2(Math.sin(delta), Math.cos(delta))
    const elevation = shot === 'lid' ? 0.38 : shot === 'mount' ? 0.29 : 0.2
    const focus = Number(shot !== 'camp')
    const move =
      Math.abs(travel) +
      Math.abs(elevation - camera.elevation) +
      Math.abs(1 - camera.zoom) +
      Math.abs(focus - closeUp)
    const duration = Math.min(1, move * 2) * (0.85 + (0.4 * Math.abs(travel)) / Math.PI)
    pan =
      duration > 1e-6
        ? { ...camera, closeUp, travel, elevationTo: elevation, focus, duration, elapsed: 0 }
        : null
  }

  function step(dt) {
    // Consume overshoot at every boundary. Changing direction preserves
    // both clocks, including when a slow frame passes the payload handoff.
    let next = nextShot()
    while (next && dt > 0) {
      frame(next)
      if (pan) {
        pan.elapsed += dt
        const f = ease(pan.elapsed, 0, pan.duration)
        camera.azimuth = pan.azimuth + f * pan.travel
        camera.elevation = pan.elevation + (pan.elevationTo - pan.elevation) * f
        camera.zoom = pan.zoom + (1 - pan.zoom) * f
        closeUp = pan.closeUp + (pan.focus - pan.closeUp) * f
        if (pan.elapsed < pan.duration) return true
        dt = pan.elapsed - pan.duration
        pan = null
      }
      const movingLid = next !== 'mount'
      const target = movingLid ? Number(opened && requested === kind) : targetTime()
      const current = movingLid ? deploy : time
      const rate = next === 'camp' ? deploymentSeconds : next === 'lid' ? lidSeconds : 1
      const seconds = Math.abs(target - current) * rate
      const at = dt >= seconds ? target : current + (Math.sign(target - current) * dt) / rate
      if (movingLid) deploy = at
      else time = at
      dt = Math.max(0, dt - seconds)
      if (requested && time === 0) kind = requested
      next = nextShot()
      if (!next) {
        if (shot === 'mount') hold = 1.18
        if (shot === 'lid' && !opened) hold = 1.05
        shot = null
      }
    }
    if (next) return true
    if (kind === 'box' && opened) return false
    hold = Math.max(0, hold - dt)
    closeUp = ease(hold, 0, 0.9)
    return hold > 0
  }

  return {
    step,
    finish,
    cancelLook,
    toggle(reduced) {
      request(requested === 'box' ? null : 'box', false, reduced)
    },
    toggleLid(reduced, from = Math.sin(camera.azimuth)) {
      if (requested !== 'box') return
      // Keep the hinge on the same side through a mid-stroke reversal.
      if (!opened && !deploy) side = from < 0 ? -1 : 1
      request('box', !opened, reduced)
    },
    toggleTent(reduced) {
      request('tent', requested === 'tent' && !opened, reduced)
    },
    removeTent(reduced) {
      if (requested === 'tent') request(null, false, reduced)
    },
    clear() {
      requested = null
      finish()
    },
    get time() {
      return time
    },
    get kind() {
      return kind
    },
    get active() {
      return requested === 'box'
    },
    get tent() {
      return requested === 'tent'
    },
    get deployed() {
      return requested === 'tent' && opened
    },
    get boxOpen() {
      return requested === 'box' && opened
    },
    get lid() {
      return kind === 'box' ? deploy * side : 0
    },
    get deploy() {
      return kind === 'tent' ? deploy : 0
    },
    get installing() {
      // A switch can still be waiting for an open lid to shut at full height.
      return time !== targetTime() || (requested !== null && requested !== kind)
    },
    finishInstall() {
      // Keep a queued lid or tent request, unlike entering a driving view.
      settle(opened)
    },
    get busy() {
      return !!nextShot() || hold > 0
    },
    get closeUp() {
      return closeUp
    },
    get caption() {
      const next = nextShot()
      if (next === 'lid')
        return opened && requested === kind ? 'Opening roof box' : 'Closing roof box'
      if (next === 'camp')
        return opened && requested === kind ? 'Opening roof tent' : 'Folding roof tent'
      if (!next) {
        if (requested === 'tent') return opened ? 'Tap tent to fold' : 'Tap tent to deploy'
        if (requested === 'box') return opened ? 'Tap box to close' : 'Tap box to open'
        return ''
      }
      const fitting = targetTime() > time
      if (kind === 'tent' && time < barsReady) {
        if (time < 1.16) return fitting ? 'Seating the Prinsu rack' : 'Removing the Prinsu rack'
        return fitting ? 'Fitting the tent mounts' : 'Unbolting the tent mounts'
      }
      if (time < 1.16) return fitting ? 'Fitting crossbars' : 'Removing crossbars'
      if (time < barsReady) return fitting ? 'Tightening mounts' : 'Loosening mounts'
      if (time < 4.08) {
        const payload = kind === 'tent' ? 'roof tent' : boxModel
        return fitting ? `Lowering ${payload}` : `Lifting off ${payload}`
      }
      const name = kind === 'tent' ? 'roof tent' : 'cargo box'
      return fitting ? `Securing ${name}` : `Releasing ${name}`
    },
  }
}
