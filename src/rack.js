// Reversible timeline in seconds. Keep the rack folded until the shank is
// seated. Each top tube has its own arrival, lowering and restraint phase.
export const rackDuration = 3.85
const rearQuarter = 2.36
// Show the folded arms from behind, then move to a three-quarter angle
// to separate the two bicycles against the white bodywork.
// On removal keep looking from the passenger side, well clear of the
// departing walk. A straight rear view would catch her again in the distance.
const angleAt = (t, side) =>
  side < 0 ? -rearQuarter : rearQuarter + 0.55 * (1 - ease(t, 0.58, 2.42))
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
  function toggle(reduced, side = 1) {
    active = !active
    const goal = angleAt(time, side)
    const turn = goal - camera.azimuth
    if (reduced) {
      finish()
      Object.assign(camera, { azimuth: rearQuarter, elevation: 0.16, zoom: 1 })
      return
    }
    framing = {
      ...camera,
      side,
      start: closeUp,
      initialTime: time,
      travel: Math.atan2(Math.sin(turn), Math.cos(turn)),
      elapsed: 0,
    }
  }
  function step(dt, blocked, reduced) {
    if (reduced && !blocked) finish()
    if (framing) {
      const f = framing
      f.elapsed += dt
      const blend = ease(f.elapsed, 0, 0.86)
      camera.azimuth = f.azimuth + f.travel * blend
      camera.elevation = f.elevation + (0.16 - f.elevation) * blend
      camera.zoom = f.zoom + (1 - f.zoom) * blend
      closeUp = f.start + (1 - f.start) * blend
      if (blend < 1) return true
    }
    if (blocked && active) return true
    const endpoint = active ? rackDuration : 0
    time = active ? Math.min(endpoint, time + dt) : Math.max(endpoint, time - dt * 1.65)
    if (framing)
      camera.azimuth =
        framing.azimuth +
        framing.travel +
        angleAt(time, framing.side) -
        angleAt(framing.initialTime, framing.side)
    if (time !== endpoint) return true
    if (framing) {
      framing.out = (framing.out || 0) + dt
      const pullback = ease(framing.out, 0.24, 1.1)
      closeUp = 1 - pullback
      camera.azimuth += (framing.side * rearQuarter - angleAt(time, framing.side)) * pullback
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
