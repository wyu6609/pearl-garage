// Reversible timeline in seconds. Keep the rack folded until the shank is
// seated. Each top tube has its own arrival, lowering and restraint phase.
export const rackDuration = 3.85
// Keep the geometry clock above independent of the viewing time. The
// original outing reached "Ready to ride" at 15.17 s including the pan.
export const panDuration = 1.5
const installDuration = 15.17 - panDuration
const unloadDuration = 9.55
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
    closeUp = 0
  function cancelLook() {
    framing = null
    closeUp = 0
  }
  function finish() {
    time = active ? rackDuration : 0
    cancelLook()
  }
  function clear() {
    active = false
    finish()
  }
  function toggle(reduced, instantFocus = false) {
    active = !active
    if (reduced || (!active && !time)) {
      finish()
      if (active) Object.assign(camera, { azimuth: rackAngle, elevation: 0.16, zoom: 1 })
      return
    }
    const turn = rackAngle - camera.azimuth
    const travel = Math.atan2(Math.sin(turn), Math.cos(turn))
    framing = {
      ...camera,
      start: closeUp,
      travel,
      // A reversal while already close to the hitch needs a shorter move.
      duration:
        (active ? panDuration : 0.9 + 0.6 * ease(Math.abs(travel), 0, Math.PI)) *
        (1 - 0.8 * closeUp),
      elapsed: 0,
    }
    if (instantFocus) {
      // Skip the orbit without skipping either bike or the folding hitch.
      framing.elapsed = framing.duration
      Object.assign(camera, { azimuth: framing.azimuth + travel, elevation: 0.16, zoom: 1 })
      closeUp = 1
    }
  }
  function step(dt, blocked, reduced) {
    if (reduced && !blocked) finish()
    if (framing && framing.elapsed < framing.duration) {
      // Allow the passenger to get out. Keep the hitch and both bikes
      // still until the camera has reached its mark.
      const f = framing
      const remaining = f.duration - f.elapsed
      f.elapsed = Math.min(f.duration, f.elapsed + dt)
      const blend = ease(f.elapsed, 0, f.duration)
      camera.azimuth = f.azimuth + f.travel * blend
      camera.elevation = f.elevation + (0.16 - f.elevation) * blend
      camera.zoom = f.zoom + (1 - f.zoom) * blend
      closeUp = f.start + (1 - f.start) * blend
      if (f.elapsed < f.duration) return true
      dt = Math.max(0, dt - remaining)
    }
    if (blocked && active) return true
    const endpoint = active ? rackDuration : 0
    const rate = rackDuration / (active ? installDuration : unloadDuration)
    const remaining = Math.abs(endpoint - time) / rate
    time = dt >= remaining ? endpoint : time + (active ? dt : -dt) * rate
    if (time !== endpoint) return true
    if (framing) {
      framing.out = (framing.out || 0) + Math.max(0, dt - remaining)
      // Ease back more slowly on removal so the wider view does not
      // bring her trailing foot back into the shot after she walks out.
      const pullback = ease(framing.out, 0.2, active ? 1.1 : 3.6)
      closeUp = 1 - pullback
      if (closeUp > 0) return true
      cancelLook()
    }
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
