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
  const { impact, elapsed } = car
  if (car.remark && elapsed >= car.remark.until) {
    garage.endRemark()
    car.remark = null
  }
  if (impact && car.handledImpact !== impact) {
    car.handledImpact = impact
    if (car.audio) garage.impact(impact.kind, impact.speed, car.preset !== 'chase')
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
