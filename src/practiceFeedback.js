import { impactRemark, impactTrack } from './impactRemarks.js'
import { selectorTravel } from './model/selector.js'

export function resumePracticeVoice(car, garage) {
  garage.prepareRemarks([impactTrack])
  if (car.remark) garage.remark(car.remark, car.elapsed - car.remark.start)
}

// Read the lever *after* the rig draws. A quick change of direction can
// reverse the hand before it reaches the requested detent.
export function selectorSound(car, garage) {
  const travel = car.selectorTravel
  if (travel == null || car.lastTravel === travel) return
  if (car.audio && car.lastTravel != null && travel === selectorTravel(car.gear))
    garage.shift(car.gear, car.preset !== 'chase')
  car.lastTravel = travel
}

// Keep impact sounds independent of the driver's cooldown. A pile of cones
// can tumble in quick succession without queuing a new line for each one.
export function practiceFeedback(car, garage) {
  const { impact, elapsed, trimDrops } = car
  const cabin = car.preset !== 'chase'
  // Slip measures tire saturation, independent of steering input. Gate off
  // parking maneuvers and let the sound build between 4 and 15 m/s.
  const scrubbing = !!car.audio && !car.parking && car.speed > 4 && car.slip > 0.2
  if (scrubbing) garage.tireScrub((car.slip - 0.2) / 0.8, Math.min(1, (car.speed - 4) / 11), cabin)
  else if (car.scrubbing) garage.tireScrub(0, 0, cabin)
  car.scrubbing = scrubbing
  // Detachment may happen after the main collision. Consume each release
  // once, even while muted, without triggering another insurance joke.
  if (trimDrops?.length) {
    if (car.audio) {
      for (const drop of trimDrops) {
        // The scene detects loose trim when drawing, one frame after contact.
        const age = Math.max(0, car.courseTime - drop.time) || 0
        garage.impact('trim', drop.speed, cabin, { ...drop, age })
      }
    }
    trimDrops.length = 0
  }
  if (car.remark && elapsed >= car.remark.until) {
    garage.endRemark()
    car.remark = null
  }
  if (impact && car.handledImpact !== impact) {
    car.handledImpact = impact
    if (car.audio) {
      if (impact.tangentialSpeed != null || impact.localZ != null || impact.barrier)
        garage.impact(impact.kind, impact.speed, cabin, impact)
      else garage.impact(impact.kind, impact.speed, cabin)
    }
    if (
      !car.remark &&
      elapsed >= (car.nextRemark ?? 0) &&
      (!car.pendingImpact || impact.kind === 'car')
    ) {
      car.pendingImpact = { kind: impact.kind, at: elapsed + 0.37 }
    }
  }
  if (car.pendingImpact && elapsed >= car.pendingImpact.at && !car.parking) {
    car.remark = impactRemark(car.pendingImpact.kind, elapsed)
    car.pendingImpact = null
    car.nextRemark = car.remark.until + 2.3
    if (car.audio) garage.remark(car.remark)
  }
}
