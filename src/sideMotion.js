// Illustrative perpendicular collision. Striker mass is inspired by
// https://www.iihs.org/ratings/about-our-tests/side. The lab launcher speed
// is a game setting, independent of any official test procedure.
// The mass of Pearl with ballast, inertia, grip and crush split are estimates.
// World -X is forward on Pearl. The struck side lies at signed Z = side * .92.
export const impactMph = 50
export const sideVelocity = impactMph * 0.44704
export const hitX = -0.18
export const gap = 2.32 + 0.92
const striker = 1900,
  target = 1810,
  inertia = 3250
const inverseMass = 1 / striker + 1 / target + hitX ** 2 / inertia
const compression = 0.83
export const peakTime = (2 * compression) / sideVelocity
const restitution = 0.14
const unload = 0.052

// Second-stage folding of the cabin after the outer crush zones yield.
// Both cars use this ramp so their contact surfaces move together.
export function severeImpact(mph = impactMph) {
  const u = Math.max(0, Math.min(1, (mph - impactMph) / 100))
  return u * u * (3 - 2 * u)
}

export function sideProfile(mph = impactMph) {
  const v = mph * 0.44704
  const first = Math.min(1, mph / impactMph)
  const fold = severeImpact(mph)
  const peakIntrusion = 0.29 * first + 0.33 * fold
  const peakNoseCrush = 0.54 * first + 0.66 * fold
  // The integral of closing velocity up to maximum compression is v*t/2.
  const scale = ((peakIntrusion + peakNoseCrush) / compression) * (impactMph / mph)
  const end = (peakTime + unload) * scale
  const impulse = (v * (1 + restitution)) / inverseMass
  return {
    sideVelocity: v,
    peakIntrusion,
    peakNoseCrush,
    peakTime: peakTime * scale,
    unload: unload * scale,
    pulseEnd: end,
    stopTime: end + impulse / target / (0.79 * g),
    strikerStop: end + (v - impulse / striker) / (0.88 * g),
  }
}
const g = 9.81

// Integrate a raised-cosine impulse analytically. The two bodies exchange
// equal and opposite momentum. Offset from the mass centre also creates yaw.
function pulse(t, { peakTime, unload, sideVelocity }) {
  const rebound = t > peakTime
  const span = rebound ? unload : peakTime
  const u = Math.min(1, (rebound ? t - peakTime : t) / span)
  const phase = Math.PI * u
  const scale = rebound ? restitution : 1
  const fraction = (rebound ? 1 : 0) + (scale * (1 - Math.cos(phase))) / 2
  const integral =
    (rebound ? peakTime / 2 + t - peakTime : 0) +
    (scale * span * (u - Math.sin(phase) / Math.PI)) / 2
  return {
    impulse: (sideVelocity * fraction) / inverseMass,
    displacement: (sideVelocity * integral) / inverseMass,
    crush: sideVelocity * (t - integral),
  }
}

function slide(initial, decel, time) {
  const stop = initial / decel
  const t = Math.min(time, stop)
  return { v: time >= stop ? 0 : initial - decel * t, d: t * (initial - (decel * t) / 2) }
}

// Physical seconds since first contact, independent of playback speed.
// The renderer follows Pearl's centre. Both vehicles and loose debris use
// this same displacement so the contact point stays aligned in slow motion.
export function sideMotion(time, side, mph = impactMph) {
  const profile = sideProfile(mph)
  const { sideVelocity, pulseEnd } = profile
  const t = Math.max(0, time)
  const contact = Math.min(t, pulseEnd)
  const dt = t - contact
  const { impulse, displacement, crush } = pulse(contact, profile)
  const targetSlide = slide(impulse / target, 0.79 * g, dt)
  const strikerSlide = slide(sideVelocity - impulse / striker, 0.88 * g, dt)
  const shift = displacement / target + targetSlide.d
  const advance = sideVelocity * contact - displacement / striker + strikerSlide.d
  const spin = slide((-hitX * impulse) / inertia, 1.26, dt)
  const yaw = side * ((hitX * displacement) / inertia - spin.d)
  const roll =
    -side *
    Math.min(1.4, mph / impactMph) *
    0.158 *
    (1 - Math.exp(-20 * t)) *
    Math.sin(12 * t) *
    Math.exp(-3.45 * t)
  const intrusion =
    crush * (profile.peakIntrusion / (profile.peakIntrusion + profile.peakNoseCrush))
  return {
    side,
    hitX,
    intrusion,
    noseCrush: crush - intrusion,
    shift,
    yaw,
    roll,
    strikerZ: side * (gap + shift - advance),
    advance,
    speed: strikerSlide.v,
    lateralSpeed: targetSlide.v,
  }
}
