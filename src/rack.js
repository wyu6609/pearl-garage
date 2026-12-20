// Reversible timeline in seconds. Keep the rack folded until the shank is
// seated. Each top tube has its own arrival, lowering and restraint phase.
export const rackDuration = 3.85
const rearQuarter = 2.36
// Stay on the nearer rear quarter. From the driver's side, a slightly
// wider angle separates the inner wheel from the far passenger door.
export const rackAngle = (azimuth) => (Math.sin(azimuth) < 0 ? -rearQuarter : 2.2)
const unloadDuration = 4.1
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
      if (active) Object.assign(camera, { azimuth: rearQuarter, elevation: 0.16, zoom: 1 })
      return
    }
    const goal = rackAngle(camera.azimuth)
    const turn = goal - camera.azimuth
    const travel = Math.atan2(Math.sin(turn), Math.cos(turn))
    framing = {
      ...camera,
      start: closeUp,
      travel,
      returnTurn: Math.sign(goal) * rearQuarter - goal,
      // A reversal while already close to the hitch needs a shorter move.
      duration: active ? 0.86 : 0.94 - 0.68 * closeUp + 0.38 * ease(Math.abs(travel), 0.55, 2.36),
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
      // Let the passenger move immediately. Keep the hitch and both bikes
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
    const remaining = active ? rackDuration - time : (time * unloadDuration) / rackDuration
    time = active
      ? Math.min(endpoint, time + dt)
      : Math.max(endpoint, time - dt * (rackDuration / unloadDuration))
    if (time !== endpoint) return true
    if (framing) {
      framing.out = (framing.out || 0) + Math.max(0, dt - remaining)
      const pullback = ease(framing.out, 0.2, active ? 1.1 : 1.2)
      camera.azimuth = framing.azimuth + framing.travel + framing.returnTurn * pullback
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
