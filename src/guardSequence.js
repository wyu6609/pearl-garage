// Normalized assembly time, shared by the jack, fasteners, camera and audio.
const start = 0.64, seconds = 8.8
const at = p => start + p * seconds
const approach = [0.56, 0.12, -1.84, 0.54, 0, 3.38, 1.88, 1]
const underside = [0.32, -0.52, -2.085, 0.155, 0, 1.56, 0.76, 1]
const cradle = [0.85, -0.08, -2.285, 0.215, 0, 2.31, 1.09, 1]
const nuts = [0.32, -0.92, -2.064, 0.169, 0.296, 0.55, 0.395, 1]
const plate = [0.21, -0.09, -2.395, 0.318, 0, 1.52, 0.73, 1]
const finished = [0.35, 0.135, -2.29, 0.542, 0, 2.51, 1.39, 1]
export const guardTrack = {
  start, seconds, duration: at(1) + 0.72, angle: 0.48,
  shots: [
    [start, approach], [at(0.055), approach],
    [at(0.134), underside], [at(0.303), underside],
    [at(0.39), cradle], [at(0.507), cradle],
    [at(0.572), nuts], [at(0.689), nuts],
    [at(0.76), plate], [at(0.838), plate],
    [at(0.915), finished], [at(1), finished],
  ],
  cues: [
    [0.005, 'lift', 'fit'], [0.112, 'loosen', 'tighten'], [0.173, 'clip'],
    [0.205, 'loosen', 'tighten'], [0.266, 'fit'], [0.289, 'tighten', 'loosen'],
    [0.321, 'loosen', 'tighten'], [0.425, 'lift', 'fit'], [0.526, 'fit'],
    [0.578, 'lock'], [0.625, 'lock'], [0.65, 'tighten', 'loosen'],
    [0.681, 'tighten', 'loosen'], [0.728, 'clip'], [0.791, 'fit'],
    [0.81, 'tighten', 'loosen'], [0.85, 'lock'], [0.91, 'clip'],
    [0.925, 'fit', 'lift'], [0.974, 'power'],
  ].map(([p, ...cue]) => [at(p), ...cue]),
}

export function guardCaption(p, installing, lit) {
  if (p < 0.08) return installing ? 'Raising Pearl' : 'Lowering Pearl'
  if (p < 0.18) return installing ? 'Removing the front undertray' : 'Refitting the front undertray'
  if (p < 0.22) return installing ? 'Removing the upper support bolts' : 'Replacing the upper support bolts'
  if (p < 0.30) return installing ? 'Bolting on the crossbar' : 'Removing the crossbar'
  if (p < 0.34) return installing ? 'Releasing the lower support bolts' : 'Refitting the lower support bolts'
  if (p < 0.53) return installing ? 'Jacking the guard into position' : 'Lowering the guard on the jack'
  if (p < 0.58) return installing ? 'Starting the rear bolts' : 'Removing the rear bolts'
  if (p < 0.63) return installing ? 'Fitting front washers and nuts' : 'Removing front nuts and washers'
  if (p < 0.69) return installing ? 'Tightening the guard mounts' : 'Loosening the guard mounts'
  if (p < 0.74) return installing ? 'Securing the fender tabs' : 'Releasing the fender tabs'
  if (p < 0.815) return installing ? 'Bolting on the skid plate' : 'Removing the skid plate'
  if (p < 0.86) return installing ? 'Pinning the red shackles' : 'Releasing the shackles'
  if (p < 0.915) return installing ? 'Fitting the LED pods' : 'Removing the LED pods'
  if (lit && p > 0.974) return installing ? 'Guard lights on' : 'Switching off the guard lights'
  return installing ? 'Lowering Pearl' : 'Raising Pearl'
}
