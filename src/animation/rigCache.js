import { disposeTree } from '../model/renderResources.js'
import { createPowertrain } from './powertrain.js'
import { createChassis } from './chassis.js'

// One viewer can lend its two stock rigs to one tour at a time. Neither
// carries paint, accessories, or references to the current exploded shell.
export function createRigCache(motion) {
  let power, chassis, owner, disposed = false

  function check() {
    if (disposed) throw new Error('Animation rig cache was disposed')
  }

  function* acquire(scene) {
    check()
    if (owner) throw new Error('Animation rigs are already in use')
    owner = scene
    // The viewer may close or lose its WebGL context between frames.
    if (!power) {
      yield [45, 'Connecting pistons and gears']
      check()
      power = createPowertrain(motion?.power)
      if (motion) motion.power = null
    }
    if (!chassis) {
      yield [68, 'Fitting suspension, steering and brakes']
      check()
      chassis = createChassis(motion?.chassis)
      motion = null
    }
    return { power, chassis }
  }

  function release(scene) {
    if (owner !== scene) return
    power?.root.removeFromParent()
    chassis?.root.removeFromParent()
    owner = null
  }

  function dispose() {
    if (disposed) return
    disposed = true
    if (owner) release(owner)
    if (power) disposeTree(power.root)
    if (chassis) disposeTree(chassis.root)
    power = chassis = motion = null
  }

  return { acquire, release, dispose, check, get disposed() { return disposed } }
}
