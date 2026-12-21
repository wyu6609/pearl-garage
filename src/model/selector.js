// Selector travel along the console's sloping gate in metres.
export const selectorTilt = 0.235
export const selectorTravel = (gear) => (gear === 'D' ? 0.054 : gear === 'R' ? 0.018 : 0)
const reachTime = 0.36
const shiftStart = reachTime + 0.04
export const shiftEnd = shiftStart + 0.19
// Let the hand settle on the new detent before releasing the knob.
export const shiftDuration = shiftEnd + 0.29 + reachTime
const clamp = (x) => Math.max(0, Math.min(1, x))
const ease = (x) => x * x * (3 - 2 * x)
const extension = (t) => clamp(Math.min(t, shiftDuration - t) / reachTime)

export function selectorPose(t, from, target, pose = {}) {
  pose.reach = ease(extension(t))
  const move = clamp((t - shiftStart) / (shiftEnd - shiftStart))
  pose.travel = move === 1 ? target : from + (target - from) * ease(move)
  return pose
}

// Reverse a reach in flight without snapping the fingers back to the wheel.
// A change while gripping the knob can start directly from that position.
export function makeSelector() {
  const pose = { reach: 0, travel: 0 }
  let last = 0,
    start = -shiftDuration,
    from = 0,
    target = 0
  return (drive) => {
    const now = drive.elapsed
    const next = selectorTravel(drive.requestedGear ?? drive.gear)
    if (drive.reduced || now < last) {
      start = now - shiftDuration
      from = target = next
    }
    last = now
    const t = now - start
    selectorPose(t, from, target, pose)
    if (target !== next) {
      from = pose.travel
      target = next
      const elapsed = extension(t) * reachTime
      start = now - (target === from ? shiftDuration - elapsed : elapsed)
    }
    return pose
  }
}
