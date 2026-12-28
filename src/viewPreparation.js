function createWorker() {
  return new Worker(new URL('./prepare.worker.js', import.meta.url), { type: 'module' })
}

export function preparationMode(profile, device = navigator) {
  const link = device.connection
  if (profile.tier === 'Low' || profile.recommended === 'Low' || device.onLine === false ||
      link?.saveData || ['slow-2g', '2g', '3g'].includes(link?.effectiveType) ||
      (link?.downlink > 0 && link.downlink < 1.5)) return 'off'
  return !profile.mobile && profile.tier === 'High' && profile.recommended === 'High'
    ? 'full' : 'shared'
}

// A viewer owns one worker and one set of reusable buffers. No live objects,
// paint, user settings or WebGL resources go to the worker.
export function createViewPreparation(profile, spawn = createWorker) {
  const mode = preparationMode(profile)
  const full = mode === 'full'
  const bodyCache = full ? new Map() : undefined
  let worker, timer, mechanics, motion, started = false, closed = false, supplied = false
  let resolveParts, resolveTour
  const partsReady = new Promise(resolve => { resolveParts = resolve })
  const tourReady = new Promise(resolve => { resolveTour = resolve })

  function finish() {
    clearTimeout(timer)
    worker?.terminate()
    worker = null
    resolveParts()
    resolveTour()
  }

  function start(guard) {
    if (closed || started || mode === 'off' || preparationMode(profile) === 'off') return
    started = true
    try {
      worker = spawn()
      worker.onmessage = ({ data }) => {
        if (!worker) return
        if (data.kind === 'mechanics') {
          mechanics = data.value
          resolveParts()
          if (full && !supplied) return
        } else if (data.kind === 'motion') {
          motion = data.value
        }
        finish()
      }
      worker.onerror = worker.onmessageerror = finish
      timer = setTimeout(finish, 15000)
      worker.postMessage({ guard, full, animate: full && !supplied })
    } catch {
      finish()
    }
  }

  // Join an in-flight build instead of generating the same parts twice.
  // A stalled request must never block the normal foreground path.
  async function wait(tour = false) {
    if (!worker) return
    // Give each stage its own deadline. If mechanics finishes near the
    // deadline, don't discard a nearly complete animation to rebuild it.
    for (const ready of tour ? [partsReady, tourReady] : [partsReady]) {
      const timeout = setTimeout(finish, 1500)
      try {
        await ready
      } finally {
        clearTimeout(timeout)
      }
    }
  }

  return {
    full, bodyCache, start, wait,
    get enabled() { return !closed && mode !== 'off' && preparationMode(profile) !== 'off' },
    get mechanics() { return mechanics },
    takeMotion() {
      supplied = true
      const data = motion
      motion = undefined
      return data
    },
    dispose() {
      closed = true
      finish()
      mechanics = motion = undefined
      bodyCache?.clear()
    },
  }
}

// Process body panels in short, interruptible slices between interactive
// frames. Resuming walks past already cached groups without copying them.
export function idleBuild(steps) {
  const schedule = window.requestIdleCallback
    ? callback => window.requestIdleCallback(callback, { timeout: 500 })
    : callback => setTimeout(callback, 32)
  let handle = schedule(advance)
  function advance(deadline) {
    const end = performance.now() + 4
    try {
      do {
        if (steps.next().done) return
      } while (performance.now() < end && (!deadline || deadline.timeRemaining() > 1))
      handle = schedule(advance)
    } catch {
      steps.return()
    }
  }
  return () => {
    if (window.requestIdleCallback) window.cancelIdleCallback(handle)
    else clearTimeout(handle)
    steps.return()
  }
}
