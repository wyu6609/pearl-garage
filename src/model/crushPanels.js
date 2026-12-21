import { MathUtils } from 'three'
import { nose, maxCrush, extraStroke } from '../crashTest.js'

const { smoothstep } = MathUtils
export const cowlX = -1.12
// Secondary crush starts when the front rail travel is exhausted.
export { extraStroke }
export function frontalOffsets(crush = 0) {
  const stroke = Math.max(0, Math.min(1, crush / maxCrush))
  const buckle = Math.max(0, Math.min(1, (crush - maxCrush) / extraStroke))
  return {
    buckle,
    frontX: 0.25 * stroke + 0.88 * buckle,
    frontOut: 0.14 * buckle,
    rearX: -0.12 * buckle,
    seatX: 0.2 * buckle,
    rearSeatX: 0,
  }
}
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
  if (stage > 1) return collapse(out, x, y, z, assembly)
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

// Once the rails bottom out, the load folds the toe board and travels
// through the sill and cant rails. This target is the end of that stroke.
// The roof, pillars, seals and glazing share the same continuous field.
export function collapse(out, x, y, z, assembly) {
  const w = Math.abs(z),
    side = Math.sign(z)
  const wall = maxCrush + extraStroke - nose
  if (assembly === 'nose') return out.set(plateTravel + extraStroke, -0.13, 0.04)
  if (assembly === 'seats')
    return out.set(Math.max(0.2 * (1 - smoothstep(x, 0.18, 0.56)), wall + 0.05 - x), 0, 0)
  const outer = smoothstep(w, 0.46, 0.84)
  const high = smoothstep(y, 1.04, 1.61)
  const aft = smoothstep(x, 0.88, 1.52)
  const rear = smoothstep(x, 1.48, 2.31)
  const firewall = smoothstep(-x, 0.58, 1.12)
  const cell = 1 - smoothstep(x, 0.16, 0.58)
  let dx =
    0.2 * cell +
    0.4 * Math.min(0.97, Math.max(0, -x - 0.15)) +
    0.22 * firewall -
    0.12 * aft -
    0.24 * rear
  let dy = -0.05 * smoothstep(-x, 0.15, 0.5) - 0.055 * firewall
  let dz = 0
  if (x < -0.9) {
    const bow = smoothstep(-x, 0.9, 1.51)
    const shoulder = smoothstep(w, 0.55, 0.87)
    // The hood folds back against the windscreen in two diagonal pleats.
    // A rolled return at the latch tucks beneath the raised rear fold.
    const crown = assembly === 'hood' ? 1 : 0.34 * smoothstep(y, 0.89, 1.08) * (1 - 0.78 * shoulder)
    const axis = x + 0.084 * z - 0.14 * Math.abs(z - 0.16)
    const forward = ridge(axis + 1.98, 0.215)
    const rearward = ridge(axis + 1.59, 0.276)
    const trough = ridge(axis + 1.777, 0.134)
    const sheet = bow * crown
    dx +=
      bow * (wall + 0.102 + 0.28 * (x + 2.18) - x - dx) +
      sheet * (0.152 * forward + 0.184 * rearward - 0.054 * trough)
    dy += sheet * (0.48 * forward + 0.572 * rearward - 0.122 * trough + 0.05 * z)
    dz += sheet * (0.086 * rearward - 0.09 * forward - 0.055 * z)
    const line = x + 1.49 - 0.37 * (y - 0.66) + side * 0.062
    const kink = ridge(line, 0.232) - 0.6 * ridge(line + 0.31, 0.18)
    const wing = shoulder * bow
    dx += wing * (0.087 * kink + 0.117)
    dy += wing * (0.164 * kink + 0.172 * ridge(y - 0.79 - 0.15 * line, 0.18))
    dz += side * wing * (0.212 + 0.182 * kink + 0.043 * side)
    const face = smoothstep(-x, 1.83, 2.23)
    const twist = ridge(z - 0.31 + 0.4 * y, 0.27) - 0.58 * ridge(z + 0.46 - 0.11 * y, 0.22)
    dx += face * (0.105 * twist + 0.04)
    dy -= face * (0.09 * twist + 0.083 * smoothstep(y, 0.26, 0.52) + 0.055 * z)
    dz += face * (0.066 * twist + 0.037)
    if (assembly === 'inspectionBacking') dx += 0.26 * bow
    if (assembly === 'hood') dz += 0.043 * bow
    if (assembly === 'body') {
      dx += 0.075 * bow
      dy -= 0.055 * bow
    }
  }
  if (x > -1.18 && x < 1.34) {
    // Crushed front door jamb, folded lower sill and raked A-pillar.
    const leg = ridge(x + 0.55 - 0.31 * (y - 0.75), 0.58)
    const crease = ridge(x + 0.43 + 0.24 * (y - 0.66), 0.17)
    const hinge = ridge(x + 0.25 - 0.23 * (y - 0.54), 0.128)
    const cabin = outer * smoothstep(x, -1.18, -0.85) * (1 - smoothstep(x, 0.15, 0.58))
    dx += cabin * (0.148 * leg - 0.069 * hinge + 0.056 * crease)
    dy += cabin * (0.151 * crease - 0.063 * hinge - 0.18 * high * leg + 0.065 * leg)
    dz += side * cabin * (0.21 * leg + 0.125 * hinge - 0.115 * crease - 0.18 * high)
    if (high > 0) {
      const panel = high * smoothstep(x, -1.18, -0.81) * (1 - smoothstep(x, 0.88, 1.34))
      const beam = x - 0.112 * z + 0.04 * w
      const wave =
        0.17 * ridge(beam - 0.29, 0.33) -
        0.122 * ridge(beam + 0.062, 0.226) +
        0.075 * ridge(beam - 0.76, 0.26)
      dy += panel * (wave - 0.068 * cell - 0.072 * outer + 0.069 * z)
      dx += panel * (0.148 * ridge(beam + 0.19, 0.42) - 0.079 * ridge(beam - 0.62, 0.285))
      dz += panel * (0.066 * cell + 0.077 * side * wave)
    }
  }
  if (x > 0.94) {
    // The tail follows the cabin forward. Crush dies away across the
    // wheel opening, with a smaller diagonal buckle in the rear quarters.
    const line = x - 1.69 - 0.31 * (y - 0.82) - 0.072 * side
    const seam = ridge(line, 0.278) - 0.63 * ridge(line - 0.288, 0.208)
    const kink = aft * outer
    const sweep = rear * smoothstep(w, 0.19, 0.52)
    dx += kink * (0.062 * seam - 0.042 * side) - sweep * 0.058 * ridge(y - 0.52, 0.19)
    dy += 0.073 * rear + 0.136 * seam * kink - 0.107 * high * aft + 0.045 * z * sweep
    dz += side * kink * (0.086 * seam + 0.041) + 0.038 * rear
  }
  // Account for the body pitching down toward the stationary wall.
  return out.set(
    Math.max(dx, wall + 0.032 + 0.157 * Math.max(0, y + dy - 0.46) - x),
    Math.max(0.095 - y, dy),
    dz,
  )
}
