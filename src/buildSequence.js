import { applyBuild, captureBuild, isInstalling, skipInstall } from './buildMounts.js'
import { planBuild } from './buildPlan.js'
import { sameBuild } from './builds.js'

// Presets and snapshots use the mount clocks already driving the camera,
// hardware and audio. Advance only when the previous action has settled.
export function createBuildSequence(trail, carrier, roof) {
  let run = null

  function advance() {
    if (!run || isInstalling(trail, carrier, roof) || roof.busy) return false
    const id = run.steps[run.index++]
    if (id === 'bike') carrier.toggle(false)
    else if (id === 'box') roof.toggle(false)
    else if (id === 'tent') trail.toggleTent(false)
    else if (id === 'remove') roof.removeTent(false)
    else if (id === 'lights') trail.toggleLights()
    else if (id) trail.toggle(id, false)
    // Power is always the last action and has no animation of its own.
    if (!id || id === 'lights') run = null
    return true
  }

  function start(target, instant) {
    if (instant) {
      run = null
      applyBuild(target, trail, carrier, roof)
      return
    }
    if (run && sameBuild(run.target, target)) return
    // A different preset replaces the remaining steps. Finish only the
    // current operation and plan from the equipment now on the car.
    skipInstall(trail, carrier, roof)
    carrier.finish()
    roof.finish()
    const steps = planBuild(captureBuild(trail, carrier, roof), target)
    const total = steps.length - Number(steps.at(-1) === 'lights')
    run = { target, steps, total, index: 0 }
    advance()
  }

  function finish() {
    if (!run) return
    applyBuild(run.target, trail, carrier, roof)
    run = null
  }

  return {
    start,
    advance,
    finish,
    get active() { return !!run },
    get progress() { return run?.total > 1 ? run.index + '/' + run.total : '' },
  }
}
