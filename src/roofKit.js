import { ease } from './rack.js'

// Model coordinates are in metres. The vehicle faces -X.
export const barX = [0.145, 1.005]
export const barTop = 1.801
export const boxCenter = 0.51
// Motion 3 L (639750). The PowerClick feet extend below the bar's load face.
const inch = 0.0254
export const boxSize = {
  length: 76.5 * inch,
  width: 34.2 * inch,
  height: 16.5 * inch,
  rise: 15 * inch,
}

export const roofDuration = 4.65
export function roofPose(t) {
  return {
    front: ease(t, 0, 0.84),
    rear: ease(t, 0.32, 1.16),
    fasten: ease(t, 1.16, 2.58),
    box: ease(t, 2.61, 4.08),
    lock: ease(t, 4.08, roofDuration),
  }
}

// A single reversible clock keeps the order mechanical even on a second tap
// during assembly. Taking over the camera leaves the clock alone.
export function roofSequence(camera) {
  let active = false,
    time = 0,
    closeUp = 0,
    pan = null,
    hold = 0
  function cancelLook() {
    pan = null
    closeUp = 0
    hold = 0
  }
  function finish() {
    time = active ? roofDuration : 0
    cancelLook()
  }
  function toggle(reduced) {
    active = !active
    const angle = 1.12
    if (reduced || time === (active ? roofDuration : 0)) {
      finish()
      if (reduced) Object.assign(camera, { azimuth: angle, elevation: 0.22, zoom: 1 })
      return
    }
    const delta = angle - camera.azimuth
    const travel = Math.atan2(Math.sin(delta), Math.cos(delta))
    const duration = (1 - closeUp) * (0.85 + (0.4 * Math.abs(travel)) / Math.PI)
    pan = duration ? { ...camera, closeUp, travel, duration, elapsed: 0 } : null
    hold = 1.18
  }
  function step(dt) {
    if (pan) {
      pan.elapsed += dt
      const f = ease(pan.elapsed, 0, pan.duration)
      camera.azimuth = pan.azimuth + f * pan.travel
      camera.elevation = pan.elevation + (0.29 - pan.elevation) * f
      camera.zoom = pan.zoom + (1 - pan.zoom) * f
      closeUp = pan.closeUp + (1 - pan.closeUp) * f
      if (f < 1) return true
      dt = pan.elapsed - pan.duration
      pan = null
    }
    const target = active ? roofDuration : 0
    time = active ? Math.min(target, time + dt) : Math.max(0, time - dt)
    if (time !== target) return true
    hold = Math.max(0, hold - dt)
    closeUp = ease(hold, 0, 0.9)
    return hold > 0
  }
  return {
    step,
    toggle,
    finish,
    cancelLook,
    clear() {
      active = false
      finish()
    },
    get time() {
      return time
    },
    get active() {
      return active
    },
    get closeUp() {
      return closeUp
    },
    get caption() {
      if (time === (active ? roofDuration : 0))
        return hold && active ? 'Thule Motion 3 L fitted' : ''
      if (time < 1.16) return active ? 'Fitting crossbars' : 'Removing crossbars'
      if (time < 2.61) return active ? 'Tightening mounts' : 'Loosening mounts'
      if (time < 4.08) return active ? 'Lowering Thule Motion 3 L' : 'Lifting off Thule Motion 3 L'
      return active ? 'Securing cargo box' : 'Releasing cargo box'
    },
  }
}
