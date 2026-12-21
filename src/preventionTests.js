// Straight-line surrogate tests, in SI units. Speeds come from the lab picker.
// The brake ramp, sensor limits and actuation distances are illustrative. They
// don't describe a particular manufacturer's calibration or installed options.
const mphToMps = 0.44704
const bumper = 2.31
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi))

// Integrate a linear pressure build-up followed by constant deceleration.
// At zero velocity, the vehicle holds its position even as the target moves.
function brakeProfile(v, a, ramp) {
  const stop = ramp / 2 + v / a
  const distance = (v * v) / (2 * a) + (v * ramp) / 2 - (a * ramp * ramp) / 24
  function at(t) {
    if (t >= stop) return { travel: distance, speed: 0 }
    if (t < ramp)
      return { travel: v * t - (a * t ** 3) / (6 * ramp), speed: v - (a * t * t) / (2 * ramp) }
    const speed = a * (stop - t)
    return { travel: distance - (speed * speed) / (2 * a), speed }
  }
  return { at, distance, stop }
}

// Central portion of the crossing runs at constant velocity. Smooth the
// ends so both the platform and the cross-traffic car start and finish still.
function crossingPosition(t, speed) {
  const run = 4.6
  const u = clamp(Math.abs(t) * speed, 0, run + 0.6)
  const slowdown = Math.max(0, u - (run - 0.6))
  return Math.sign(t) * (u - (slowdown * slowdown) / 2.4)
}

function suspension(t) {
  if (t <= 0) return 0
  return 1 - Math.exp(-7 * t) * (Math.cos(10 * t) + 0.7 * Math.sin(10 * t))
}

export function preventionTests({ program, variant, mph }) {
  const reverse = program === 'rear'
  const crossing = variant === 'crossing'
  const pedestrian = variant === 'pedestrian'
  const pole = variant === 'obstacle'
  const sign = reverse ? -1 : 1
  const v = mphToMps * mph
  const a = reverse ? 3.8 : 8
  const brake = brakeProfile(v, a, reverse ? 0.13 : 0.21)
  const launch = Math.max(1.35, v / 4.45)
  const brakeAt = launch + (reverse ? 2.05 : 1.55)
  const runup = v * (brakeAt - launch / 2)
  // A front target must be confirmed within this modeled sensing envelope.
  // At the fastest car trial the limited distance leaves residual velocity.
  const buffer = crossing ? 0.82 : pole ? 0.43 : pedestrian ? 1.08 : 1.45
  const brakeGap = Math.min(brake.distance + buffer, 24.7)
  const startGap = runup + brakeGap
  const warningLead = reverse ? ((crossing ? 3.4 : 2.2) - brakeGap) / v : 0.84
  const warningAt = brakeAt - warningLead
  const impactSpeed = Math.sqrt(2 * a * Math.max(0, brake.distance - brakeGap))
  const contact = impactSpeed ? brake.stop - impactSpeed / a : Infinity
  const targetRadius = pedestrian ? 0.26 : pole ? 0.13 : crossing ? 1.064 : 2.32
  // Time the crossing to the conflict point on the unbraked trajectory.
  const conflict = (brakeGap + targetRadius) / v
  const traverseSpeed = crossing ? 1.9 : pedestrian ? 1.39 : 0
  const clearLane = traverseSpeed ? brakeAt + conflict + 5.2 / traverseSpeed : 0
  const halfSpeedEnd = brakeAt + brake.stop + 0.15
  const eventTime = brakeAt + warningLead
  const duration = Math.max(halfSpeedEnd + 1.35, clearLane + 0.2) + (halfSpeedEnd - warningAt)
  const alert = crossing ? 'Cross traffic' : pole ? 'Parking sensor' : 'Collision warning'
  const report = {
    title: impactSpeed ? 'Soft target contact' : 'Contact avoided',
    rows: [
      ['Approach', mph + ' mph'],
      [alert, (brakeGap + warningLead * v).toFixed(1) + ' m'],
      ['AEB onset', brakeGap.toFixed(2) + ' m'],
      ['Braking distance', brake.distance.toFixed(2) + ' m'],
      impactSpeed
        ? ['Contact speed', (impactSpeed / mphToMps).toFixed(1) + ' mph']
        : [crossing || pedestrian ? 'Path clearance' : 'Final gap', buffer.toFixed(2) + ' m'],
    ],
    note: crossing
      ? 'A cross-traffic alert precedes automatic braking. Clearance is measured to the passing car’s path.'
      : pole
        ? 'Parking sensors detect the offset post. Rear AEB stops the car before it reaches the post.'
        : pedestrian
          ? 'The moving dummy crosses the projected path. Clearance is measured to the crossing line.'
          : 'The simulated brake trigger is limited to 24.7 m. A soft vehicle target can slide on contact.',
  }

  function sample(t) {
    // Stretch just the intervention. The same physical time drives the
    // wheels, sprung mass, moving targets, radar animation and HUD.
    const time = t - clamp((t - warningAt) / 2, 0, halfSpeedEnd - warningAt)
    const u = time - brakeAt
    const braking = u >= -1e-9
    const ramp = Math.min(time, launch)
    const cruise = Math.max(0, time - launch)
    const { speed, travel } = braking
      ? brake.at(Math.max(0, u))
      : { speed: (v * ramp) / launch, travel: 0 }
    const distance = braking ? runup + travel : v * ((ramp * ramp) / (2 * launch) + cruise)
    const hit = u >= contact
    // The soft car rolls forward on its carrier instead of interpenetrating
    // Pearl. It has a longer runout under friction than the braking SUV.
    const slide = clamp(u - contact, 0, impactSpeed / 5)
    const push = slide * (impactSpeed - 2.5 * slide)
    const gap = Math.max(0, startGap - distance + push)
    const targetZ =
      crossing || pedestrian ? crossingPosition(u - conflict, traverseSpeed) : pole ? 0.46 : 0
    const warning = time >= warningAt && (pole ? speed > 0 : u < 0.2)
    // The belted headforms lag the initial body pitch, then settle after
    // the brake release. A soft target impact adds a short, small pulse.
    function load(lag) {
      const decel = a * (suspension(u - lag) - suspension(u - lag - brake.stop))
      const accel = (v / launch) * (suspension(time - lag) - suspension(time - lag - launch))
      return sign * (decel - accel)
    }
    const pitch = 0.004 * load(0)
    const nod =
      0.016 * load(0.065) +
      (hit ? 0.045 * Math.sin(23 * (u - contact)) * Math.exp(-9 * (u - contact)) : 0)
    const status = hit
      ? 'Soft target contact'
      : braking
        ? speed === 0
          ? 'Stopped clear'
          : reverse
            ? 'Rear AEB'
            : 'Auto braking'
        : warning
          ? alert
          : reverse
            ? 'Reversing'
            : 'Approach'

    return {
      time,
      distance: sign * distance || 0,
      speed: sign * speed || 0,
      pitch,
      nod,
      gap,
      warning,
      braking,
      hit,
      rate: time >= warningAt && time < halfSpeedEnd ? 0.5 : 1,
      targetX: -sign * (bumper + gap + targetRadius),
      targetZ,
      targetTravel: crossing || pedestrian ? targetZ + 4.6 : push,
      status,
      reading: hit
        ? (impactSpeed / mphToMps).toFixed(1) + ' mph hit'
        : gap.toFixed(gap >= 10 ? 1 : 2) + (crossing || pedestrian ? ' m to path' : ' m gap'),
      report,
    }
  }
  return { sample, eventTime, duration }
}
