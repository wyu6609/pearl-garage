import { createChassis } from './chassis.js'
import { createPowertrain } from './powertrain.js'

// Capture the same geometry that the synchronous fallback builds. Transfer
// once and retain the live rigs, since animation writes to the coil colours.
export function prepareMotion() {
  const power = { batches: {}, pulses: [], layers: [], turns: [], hoses: [], travels: [] }
  const chassis = { parts: [] }
  createPowertrain(undefined, power)
  createChassis(undefined, chassis)
  return { power, chassis }
}
