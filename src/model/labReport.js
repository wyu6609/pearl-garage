import { Vector3 } from 'three'
import { frontalMotion, maxCrush } from '../crashTest.js'
import { dummyReleaseTime } from '../rupture.js'
import { sideProfile, sideMotion } from '../sideMotion.js'

// House rules for this game only. These thresholds have no relationship
// to a crash standard or to human injury probabilities.
export const travelStep = 75
export const intrusionStep = 200

export const frontLimit = maxCrush * 1000
export const buckleStep = 400

export function labStars(travel, intrusion, frontal = 0) {
  const average = travel.reduce((sum, value) => sum + value, 0) / travel.length
  const folds = Math.floor(Math.max(0, frontal - frontLimit) / buckleStep)
  return Math.max(
    1,
    5 - Math.floor(average / travelStep) - Math.floor(intrusion / intrusionStep) - folds,
  )
}

// Measure the animated skull centers relative to their seats. Sampling
// physical time directly makes the result independent of FPS and scrubbing.
// Skip webbing, airbags and arm IK except for one restraint check at 60 ms.
export function measureLab(test, driver, passengers) {
  const { side, mph } = test
  const seats = [driver.root, ...passengers.root.children]
  const heads = seats.map((seat) => seat.getObjectByName('ATD head'))
  const rest = heads.map(() => new Vector3())
  const travel = heads.map(() => 0)
  const center = new Vector3()
  let bags
  try {
    // Stop comparing head travel to a seat once the scripted belt lets go.
    const lastMs = mph === 150 ? dummyReleaseTime * 1000 : mph > 50 ? 850 : 470
    for (let ms = 0; ms <= lastMs; ms += 5) {
      const impactTime = ms / 1000
      const sample = {
        impactTime,
        side,
        mph,
        crush: side ? 0 : frontalMotion(impactTime, test).crush,
        intrusion: side ? sideMotion(impactTime, side, mph).intrusion : 0,
      }
      driver.update(sample, ms !== 60)
      passengers.update(sample, true)
      if (ms === 60) {
        bags = driver.root.children.filter(
          (m) => m.visible && / (airbag|curtain)$/.test(m.name),
        ).length
      }
      for (const [i, head] of heads.entries()) {
        center
          .set(0, 0.1, 0)
          .applyQuaternion(head.quaternion)
          .add(head.position)
          .multiply(seats[i].scale)
        if (ms === 0) rest[i].copy(center)
        travel[i] = Math.max(travel[i], Math.round(center.distanceTo(rest[i]) * 1000))
      }
    }
  } finally {
    driver.update(test)
    passengers.update(test)
  }
  const intrusion = side
    ? Math.round(sideMotion(sideProfile(mph).peakTime, side, mph).intrusion * 1000)
    : 0
  const deformation = side ? intrusion : Math.round(test.peakCrush * 1000)
  return { stars: labStars(travel, intrusion, side ? 0 : deformation), travel, bags, deformation }
}
