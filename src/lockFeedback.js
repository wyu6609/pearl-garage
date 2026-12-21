import { allPanels } from './inspection.js'

// Wait for the actual hinges to settle, including the loaded liftgate.
// Measure each pulse on the visible clock so a slow frame can't skip one.
export function createLockFeedback(chirp) {
  let pending = false,
    pattern = null,
    index = 0,
    elapsed = 0
  const unlock = [0, 0.28]
  const lock = [0.14, 0.28, 0.22, 0.28]
  function cancel() {
    pending = false
    pattern = null
    index = elapsed = 0
  }
  function request(open, group = false) {
    cancel()
    if (open) pattern = group ? unlock : null
    else pending = true
  }
  function step(dt, { targets, positions }) {
    if (pending) {
      if (allPanels.some((key) => targets[key])) {
        cancel()
        return false
      }
      if (allPanels.some((key) => positions[key])) return false
      pending = false
      pattern = lock
      return false
    }
    if (!pattern) return false
    elapsed += dt
    if (elapsed >= pattern[index]) {
      elapsed = 0
      index++
      if (index === 1) chirp()
      if (index === pattern.length) cancel()
    }
    return index % 2 === 1
  }
  return {
    request,
    cancel,
    step,
    get active() {
      return pending || !!pattern
    },
  }
}
