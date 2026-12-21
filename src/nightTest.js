// One straight approach on a closed course. Distances are relative to the
// front bumper, positive lateral offsets to the driver's left.
export const probeDistance = 150
export const laneWidth = 3.66
export const nose = 2.31
const clamp = (n) => Math.max(0, Math.min(1, n))
const smooth = (n) => clamp(n) ** 2 * (3 - 2 * clamp(n))
const gaussian = (n) => Math.exp(-n * n)

// Illustrative pair of LED projectors. The low beam has an asymmetric
// cutoff towards oncoming traffic. Apply the incidence cosine at a flat
// vertical receiver as well as inverse square falloff. The visual beam
// texture and the instruments both use this distribution.
export function illuminance(distance, lateral, height, high) {
  if (distance <= 0) return 0
  const dz = height - 0.82
  const pitch = dz / distance
  let lux = 0
  for (const offset of [-0.69, 0.69]) {
    const dy = lateral - offset
    const angle = dy / distance
    const cutoff = smooth((-0.003 - pitch - 0.005 * smooth(angle / 0.05)) / 0.007)
    const projector = 18500 * gaussian(angle / 0.15) + 3100 * gaussian(angle / 0.44)
    let intensity = (0.008 + 0.992 * cutoff) * projector * gaussian((pitch + 0.016) / 0.092)
    if (high) intensity += 33000 * gaussian(angle / 0.11) * gaussian(pitch / 0.047)
    lux += (intensity * distance) / (distance * distance + dz * dz + dy * dy) ** 1.5
  }
  return lux
}

// Like the IIHS straightaway, measure continuous 5 lux at 25 cm on the
// right edge and exposure at 110 cm in the opposing lane. The high-beam
// exposure is a comparison only. This is not a full headlight rating.
function scan(high) {
  let reach = 10
  while (reach < probeDistance && illuminance(reach + 0.25, -laneWidth / 2, 0.25, high) >= 5)
    reach += 0.25
  let peak = 0
  for (let d = 5; d <= probeDistance; d += 0.25)
    peak = Math.max(peak, illuminance(d, laneWidth, 1.1, high))
  return { reach, peak }
}

function drift(t, start, extent) {
  const p = clamp((t - start) / 3)
  return extent * Math.sin(Math.PI * p) ** 4
}

export function nightTest(test) {
  const high = test.variant === 'high'
  const { reach, peak } = scan(high)
  const cruise = test.mph * 0.44704
  const eventTime = 15.6
  const reactionTime = 0.73
  const warningTtc = 2.3
  const decel = 6.7
  const brakeTime = eventTime + reactionTime
  const stopped = brakeTime + cruise / decel
  const obstacle = cruise * (eventTime + warningTtc)
  const remaining = obstacle - (cruise * brakeTime + cruise ** 2 / (2 * decel))
  const report = {
    title: 'Night run complete',
    rows: [
      [high ? 'High beam at 5 lx' : 'Low beam at 5 lx', Math.round(reach) + ' m'],
      ['Peak glare at eye', peak.toFixed(2) + ' lx'],
      ['Lane assist', '0.78 m drift'],
      ['Blind spot', 'Merge blocked'],
      ['Forward warning', warningTtc + ' s to contact'],
    ],
    note:
      'Simulated straight-road lighting and steering assists. The driver braked ' +
      reactionTime +
      ' s after the alert and stopped ' +
      remaining.toFixed(1) +
      ' m short.',
  }
  const offset = (t) => drift(t, 8.7, -0.78) + drift(t, 12, 0.65)
  const heading = (t) => Math.atan2(offset(t + 0.01) - offset(t - 0.01), 0.02 * cruise)

  function sample(t) {
    const brakingFor = Math.min(cruise / decel, Math.max(0, t - brakeTime))
    const distance = cruise * Math.min(t, stopped) - 0.5 * decel * brakingFor ** 2
    const speed = Math.max(0, cruise - decel * brakingFor)
    const gap = obstacle - distance
    const lateral = offset(t)
    const yaw = heading(t)
    const yawRate = (heading(t + 0.01) - heading(t - 0.01)) / 0.02
    const steer = Math.atan2(2.69 * yawRate, cruise)
    const target = probeDistance - distance
    const edge = illuminance(target, -laneWidth / 2, 0.25, high)
    const glare = illuminance(target, laneWidth, 1.1, high)
    // The passing car starts behind Pearl, crossing the left blind zone
    // during the second drift. Positions are relative to Pearl's centre.
    const passingSpeed = cruise + 6
    const passingDistance = t * passingSpeed
    const passingX = 82.5 + distance - passingDistance
    const indicator = t >= 11.95 && t < 14.2 ? 'left' : null
    const braking = t >= brakeTime
    let alert = null
    let status
    let reading
    if (t < 8.7) {
      status =
        (high ? 'High beam' : 'Low beam') +
        (target < 5 ? ' clear' : ' · ' + Math.round(target) + ' m')
      reading =
        target < 5
          ? Math.round(reach) + ' m at 5 lx'
          : 'Edge ' + edge.toFixed(1) + ' · Glare ' + glare.toFixed(2) + ' lx'
    } else if (t < 11.95) {
      const correcting = t >= 9.77 && t < 11.25
      if (correcting) alert = 'lane'
      status = correcting ? 'Lane assist steering' : t < 9.77 ? 'Lane drift' : 'Lane centred'
      reading = Math.abs(lateral).toFixed(2) + ' m offset'
    } else if (t < 15) {
      const blind = passingX < 9 && passingX > -2
      if (blind && indicator) alert = 'blind'
      status = blind
        ? lateral > 0.21
          ? 'Blind spot steering'
          : 'Blind spot occupied'
        : indicator
          ? 'Left signal'
          : 'Merge cancelled'
      reading = (laneWidth - lateral - 1.85).toFixed(2) + ' m side gap'
    } else if (braking) {
      status = t < stopped ? 'Driver braking' : 'Stopped short'
      reading = gap.toFixed(1) + ' m gap'
    } else {
      if (t >= eventTime) alert = 'forward'
      status = alert ? 'Collision warning' : 'Stopped car ahead'
      reading = (gap / speed).toFixed(1) + ' s to contact'
    }
    return {
      distance,
      speed,
      status,
      reading,
      report,
      lateral,
      yaw,
      steer,
      roll: -yawRate * 0.19,
      pitch: 0.032 * smooth(brakingFor / 0.27) * smooth((stopped + 0.2 - t) / 0.35),
      indicator,
      braking,
      alert,
      warning: !!alert,
      gap,
      passingX,
      passingDistance,
      edge,
      glare,
      reach,
    }
  }
  return { duration: stopped + 1, eventTime, sample }
}
