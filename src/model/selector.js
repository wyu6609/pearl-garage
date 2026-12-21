// Shift gate coordinates in metres. The grip and the boot travel along
// the same raked deck, with 18 mm between each P, R, N and D detent.
export const selectorTilt = 0.235
export const selectorTravel = (gear) => (gear === 'D' ? 0.054 : gear === 'R' ? 0.018 : 0)
const reachTime = 0.34
const shiftStart = reachTime + 0.045
const shiftEnd = shiftStart + 0.17
export const shiftDuration = shiftEnd + 0.045 + reachTime
const clamp = (x) => Math.max(0, Math.min(1, x))
const ease = (x) => x * x * (3 - 2 * x)

// One clock for the shoulder, wrist and selector. On a quick change of
// direction, pick up the current reach and lever position without snapping
// back to the wheel or queuing a shift that the driver no longer wants.
export function makeSelector() {
  const pose = { reach: 0, travel: 0 }
  let last = 0,
    start = -shiftDuration,
    from = 0,
    target = 0
  return (drive) => {
    const now = drive?.elapsed ?? 0
    const next = selectorTravel(drive?.gear)
    if (!drive?.free || drive.reduced || now < last) {
      start = now - shiftDuration
      from = target = drive?.free ? next : 0
      pose.reach = 0
      pose.travel = target
    } else {
      const t = now - start
      const progress = clamp(Math.min(t, shiftDuration - t) / reachTime)
      pose.reach = ease(progress)
      const move = clamp((t - shiftStart) / (shiftEnd - shiftStart))
      pose.travel = move === 1 ? target : from + (target - from) * ease(move)
      if (target !== next) {
        from = pose.travel
        target = next
        const elapsed = progress * reachTime
        start = now - (target === from ? shiftDuration - elapsed : elapsed)
      }
    }
    last = now
    return drive?.free ? pose : null
  }
}
