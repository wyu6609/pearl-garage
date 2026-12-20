// Reversible geometry track. Seat the shank before unfolding the arms,
// then lower and secure each top tube in its own pair of cradles.
export const rackDuration = 3.85
export const panDuration = 1.5
// Both passenger doors and the cradles are visible from this quarter.
export const rackAngle = -2.36
export function ease(t, start = 0, end = 1) {
  const v = Math.max(0, Math.min(1, (t - start) / (end - start)))
  return v * v * (3 - 2 * v)
}

export function bikeSequence(camera) {
  let active = false,
    time = 0,
    framing = null,
    motion = null,
    closeUp = 0
  function cancelLook() {
    framing = null
    closeUp = 0
  }
  function finish() {
    time = active ? rackDuration : 0
    motion = null
    cancelLook()
  }
  function clear() {
    active = false
    finish()
  }
  function toggle(reduced, instantFocus = false, finishAt = panDuration + rackDuration) {
    active = !active
    if (reduced || (!active && !time)) {
      finish()
      if (active) Object.assign(camera, { azimuth: rackAngle, elevation: 0.16, zoom: 1 })
      return
    }
    const turn = rackAngle - camera.azimuth
    const travel = Math.atan2(Math.sin(turn), Math.cos(turn))
    const pan = active ? panDuration : 0.9 + 0.6 * ease(Math.abs(travel), 0, Math.PI)
    const delay = instantFocus ? 0 : pan * (1 - 0.8 * closeUp)
    // Spend the remainder of the passenger's movement on the hardware.
    // Skipping the pan or taking over the camera never advances the end cue.
    motion = { from: time, delay, finishAt, elapsed: 0 }
    framing = { ...camera, start: closeUp, travel }
    if (instantFocus) {
      Object.assign(camera, { azimuth: framing.azimuth + travel, elevation: 0.16, zoom: 1 })
      closeUp = 1
    }
  }
  function step(dt, blocked, reduced, passengerClock) {
    if (reduced && !blocked) finish()
    if (!motion) return false
    if (blocked) return true
    const { delay, finishAt, from } = motion
    const elapsed = passengerClock ?? motion.elapsed + dt
    const panning = motion.elapsed < delay
    motion.elapsed = elapsed
    if (framing && panning) {
      const f = framing
      const blend = ease(elapsed, 0, delay)
      camera.azimuth = f.azimuth + f.travel * blend
      camera.elevation = f.elevation + (0.16 - f.elevation) * blend
      camera.zoom = f.zoom + (1 - f.zoom) * blend
      closeUp = f.start + (1 - f.start) * blend
    }
    if (elapsed < delay) return true
    const endpoint = active ? rackDuration : 0
    if (elapsed < finishAt) {
      time = from + (endpoint - from) * ((elapsed - delay) / (finishAt - delay))
      return true
    }
    time = endpoint
    if (framing) {
      // Let the last stride clear the wider view before the camera settles.
      closeUp = 1 - ease(elapsed - finishAt, 0.2, active ? 1.1 : 1.8)
      if (closeUp > 0) return true
    }
    finish()
    return false
  }
  return {
    toggle,
    step,
    clear,
    finish,
    cancelLook,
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
      if (!active) return time ? (time > 1.4 ? 'Unloading bikes' : 'Removing rack') : ''
      if (time < 0.78) return 'Fitting RidgeBack 2'
      if (time < 1.42) return 'Unfolding arms'
      if (time < 2.64) return 'Loading bike 1 of 2'
      if (time < rackDuration) return 'Loading bike 2 of 2'
      return '2 bikes on board'
    },
  }
}
