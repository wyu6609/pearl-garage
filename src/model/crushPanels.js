import { MathUtils } from 'three'
import { nose, maxCrush } from '../crashTest.js'

const { smoothstep } = MathUtils
export const cowlX = -1.12
// The front plate and its surround move as a rigid unit. Their bracket
// folds an extra 38 mm to clear the slab as the sprung body pitches down.
export const plateTravel = maxCrush + 0.038
// The carrier releases its tether at the same instant its mount separates.
export const carrierRelease = { mph: 34, phase: 0.93 }

// Linear folds leave creases in the sheet without adding high-frequency
// noise to the paint or tearing the trim off at material boundaries.
function ridge(distance, width) {
  // Give each bend a small radius so neighbouring triangles keep
  // consistent normals at the crest and where the sheet flattens out.
  const d = Math.abs(distance) / width
  const radius = 0.14
  const slope = 1 / (1 - radius)
  if (d >= 1) return 0
  if (d < radius) return 1 - (slope * d * d) / (2 * radius)
  if (d > 1 - radius) return (slope * (1 - d) ** 2) / (2 * radius)
  return slope * (1 - radius / 2 - d)
}

// Both targets are offsets from the undamaged shell in body metres.
// The first consumes space in the bumper and cooling pack. The second
// transfers the load back through the rails and buckles the sheet metal.
export function fold(out, x, y, z, assembly, stage = 1, severity = 1) {
  if (x >= cowlX || stage <= 0) return out.set(0, 0, 0)
  if (assembly === 'nose') return out.set(stage * plateTravel, -stage * 0.03, 0)

  const w = Math.abs(z)
  const side = Math.sign(z)
  const late = Math.max(0, 2 * stage - 1)
  const q = (cowlX - x) / (nose + cowlX)
  const load = smoothstep(-x, -cowlX, 1.91)
  const face = smoothstep(-x, 1.79, 2.13)
  const wing = smoothstep(w, 0.59, 0.9)
  const flank = wing * load
  const buckle = (stage * 0.38 + late * 0.62) * severity
  // At half stroke the grille moves first. At full stroke even the panel
  // over the front wheel has shortened. Stop ahead of the windscreen.
  let dx = stage * plateTravel * q * ((1 - late) * q * q + late * (0.61 + 0.39 * q))
  let dy = 0
  let dz = 0

  const hood = assembly === 'hood'
  if (y > 0.9) {
    const crown = hood ? 1 : smoothstep(y, 0.9, 1.055) * (1 - 0.8 * smoothstep(w, 0.63, 0.86))
    // A diagonal plastic hinge runs between the two pressed bonnet ribs.
    // A secondary return folds under the centre, biased toward the driver.
    const axis = x + 1.71 + 0.105 * z - 0.14 * Math.abs(z - 0.13)
    const tent = ridge(axis, axis < 0 ? 0.43 : 0.53)
    const returnFold = ridge(axis - 0.09 - 0.22 * z, 0.113) * ridge(z - 0.23, 0.46)
    const lip = ridge(axis + 0.224 + 0.14 * z, 0.093) * ridge(z + 0.22, 0.48)
    const crease = (0.398 - 0.048 * z) * tent - 0.108 * returnFold + 0.079 * lip
    const root = smoothstep(-x, -cowlX, 1.35)
    const lift = root * crown
    dy += lift * (buckle * crease + (stage - late) * severity * 0.14 * ridge(x + 1.85, 0.256))
    // Keep the rolled edge, face and acoustic liner in the same order
    // as the raised ridge folds back toward the cowl.
    const slide = (maxCrush + 0.055) * q * ((stage - late) * q * q + late)
    dx += crown * (slide + 0.042 * buckle * ridge(x + 1.635, 0.48) - dx)
    // Two oblique crush lines fan back from the latch plate. Taper the
    // ridges into the primary fold before they reach the hinge line.
    const fan = ridge(z + 0.085 + 0.45 * (x + 2), 0.156)
    const trough = ridge(z - 0.33 - 0.55 * (x + 2), 0.155)
    dx += lift * buckle * face * (0.037 * fan - 0.027 * trough)
    dy += lift * buckle * face * (0.036 * trough - 0.042 * fan)
    dz += lift * buckle * (0.048 * tent - 0.036 * z)
    if (hood) {
      // Break the leading catches. The sprung edge skews across the
      // adjacent fixed wing instead of following it as a single skin.
      dy += lift * late * (0.01 * z + 0.021) * load
      dz += lift * late * (0.021 + 0.044 * z)
    }
  }

  if (flank > 0) {
    // A pair of oblique folds runs from the lamp pocket to the wheel arch.
    // The front of the arch kicks out while its rear edge stays attached.
    const line = x + 1.79 - 0.36 * (y - 0.8) + 0.043 * side
    const kink = ridge(line, 0.143)
    const valley = ridge(line + 0.179, 0.133)
    const flange = ridge(y - 0.8 + 0.22 * (x + 1.68), 0.158)
    const bend = buckle * flank
    dx += bend * (0.047 * kink - 0.048 * valley - 0.052 * (1 - face))
    dy += bend * (0.094 * kink - 0.06 * valley + 0.056 * flange + 0.023 * side)
    dz += side * bend * (0.166 + 0.127 * kink - 0.083 * valley + 0.022 * side)
  }

  if (face > 0) {
    const upper = smoothstep(y, 0.55, 0.91)
    const lower = 1 - smoothstep(y, 0.29, 0.59)
    const tuck = ridge(z + 0.14 + 0.47 * (y - 0.8), 0.354)
    const split = ridge(z - 0.336 - 0.53 * (y - 0.71), 0.173)
    const recess = (0.115 * tuck + 0.071 * split) * (hood ? 0 : 1 - smoothstep(y, 0.86, 1.04))
    // Fold the grille in two places, rolling the undertray beneath the beam.
    // Keep the upper lip lower than the raised leading edge of the bonnet.
    dx += face * (stage * 0.087 * lower + buckle * upper * recess)
    dy -=
      face *
      (stage * (0.095 * lower + 0.062 * upper) +
        buckle * (0.83 * recess * upper + 0.047 * wing + 0.025 * z))
    dz += face * buckle * (0.036 * split - 0.035 * tuck) * upper
    if (assembly === 'inspectionBacking') {
      // The garage's opaque fill is not the radiator. Retract it behind
      // the impact beam as the outer grille and its fasteners come free.
      const cavity = smoothstep(y, 0.34, 0.46) * (1 - smoothstep(w, 0.7, 0.83))
      dx += face * cavity * (stage * 0.119 + late * 0.14)
    }
  }

  // Leave clearance for the pitch of the sprung body against the slab.
  const limit = -nose + stage * (maxCrush + 0.05)
  return out.set(Math.max(limit - x, dx), dy, dz)
}
