// IIHS/IIWPG dynamic head restraint protocol, version VI, table 1.
// The historical target is a 16 km/h sled velocity change, equivalent to
// being struck from behind by an equal-mass car going about 20 mph.
const deltaV = 16 / 3.6
const peakTime = 0.027
const pulseEnd = 0.091
const brakeStart = 0.5
const brakeEnd = 1.2
const step = 0.0005

function acceleration(t) {
  if (t <= pulseEnd) {
    const triangle = Math.min(t / peakTime, (pulseEnd - t) / (pulseEnd - peakTime))
    return ((2 * deltaV) / pulseEnd) * triangle
  }
  // Recover the sled well after the measurement interval.
  if (t < brakeStart || t >= brakeEnd) return 0
  const duration = brakeEnd - brakeStart
  return ((-Math.PI * deltaV) / (2 * duration)) * Math.sin((Math.PI * (t - brakeStart)) / duration)
}

// Two coupled masses in the accelerating seat frame. Positive displacement
// is rearward. Spring and damper coefficients are illustrative. The pad
// follows the flexing seat frame and can only push while in contact.
function simulate(gap) {
  const frames = []
  let distance = 0,
    speed = 0
  let torso = 0,
    head = 0,
    torsoV = 0,
    headV = 0
  let contactTime,
    peakLag = 0,
    peakG = 0
  for (let i = 0; i <= 1.5 / step; i++) {
    const time = i * step
    const lag = head - torso
    const flex = 0.45 * Math.max(0, torso)
    const compression = Math.max(0, head - gap - flex)
    const padV = torso > 0 ? 0.45 * torsoV : 0
    const pad = compression ? Math.max(0, 24000 * compression + 240 * (headV - padV)) : 0
    const neck = 2300 * lag + 95 * (headV - torsoV)
    const seatAndBelt = 50000 * torso + 1200 * torsoV
    const torsoA = (neck - seatAndBelt) / 33
    if (time <= 0.3) {
      if (compression > 0) contactTime ??= time
      peakLag = Math.max(peakLag, lag)
      peakG = Math.max(peakG, Math.abs(torsoA) / 9.81)
    }
    frames.push({ distance, speed, torso, head, flex, compression })
    const a = acceleration(time + step / 2)
    torsoV += (a + torsoA) * step
    headV += (a - (neck + pad) / 4.6) * step
    torso += torsoV * step
    head += headV * step
    distance += (speed + 0.5 * a * step) * step
    speed = time + step >= brakeEnd ? 0 : speed + a * step
  }
  return { frames, contactTime, peakLag, peakG }
}

const mm = (value) => Math.round(value * 1000) + ' mm'
const ms = (value) => Math.round(value * 1000) + ' ms'

export function restraintTest(test) {
  const gap = test.variant === 'wide' ? 0.085 : 0.04
  const { frames, contactTime, peakLag, peakG } = simulate(gap)
  const report = {
    title: 'Head restraint contact',
    rows: [
      ['Sled speed change', '16 km/h'],
      ['Initial head gap', mm(gap)],
      ['First contact', ms(contactTime)],
      ['Peak head lag', mm(peakLag)],
      ['Peak torso acceleration', peakG.toFixed(1) + ' g'],
    ],
    note: 'Head lag measures rearward head travel relative to the torso. Compare both gaps under the same pulse. This simplified sled model cannot predict injury.',
  }
  const eventTime = 1.5
  const slowEnd = eventTime + 6
  const duration = slowEnd + 2.4

  // Stretch the first 300 ms for inspection. Read the same fixed-step run
  // for every camera, paused frame and replay regardless of render rate.
  function sample(t) {
    const rate = t < eventTime ? 0.1 : t < slowEnd ? 0.05 : 0.5
    const time = t < slowEnd ? (t - eventTime) * rate : 0.3 + (t - slowEnd) * rate
    const frame = Math.max(0, Math.min(frames.length - 1, time / step))
    const i = Math.floor(frame)
    const a = frames[i],
      b = frames[i + 1] || a
    const read = (key) => a[key] + (b[key] - a[key]) * (frame - i)
    const torso = read('torso'),
      head = read('head')
    const compression = read('compression')
    const braking = time >= brakeStart && time < brakeEnd
    let status = 'Sled ready'
    let reading = mm(gap) + ' gap'
    if (time >= 0 && time < 0.3) {
      status = compression > 0 ? 'Headrest contact' : time < contactTime ? 'Rear pulse' : 'Rebound'
      reading = ms(time) + ' · ' + mm(Math.abs(head - torso)) + (head >= torso ? ' lag' : ' lead')
    } else if (time >= 0.3) {
      status = braking ? 'Sled braking' : time < brakeStart ? 'Coasting' : 'Sled stopped'
      reading = ms(contactTime) + ' to contact'
    }
    return {
      distance: read('distance'),
      speed: read('speed'),
      time,
      rate,
      braking,
      gap,
      torso,
      head,
      flex: read('flex'),
      compression,
      contactTime,
      status,
      reading,
      report,
    }
  }
  return { eventTime, duration, sample }
}
