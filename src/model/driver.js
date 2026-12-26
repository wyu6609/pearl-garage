import * as T from 'three'
import { closeAt, latchedAt, panelPose, seatedAt, startAt } from '../drive/entrance.js'
import { addFootwell } from './footwell.js'
import { makeArms } from './driverArms.js'
import { makeDriverHead } from './driverHead.js'
import { makeDriverBody } from './driverBody.js'
import { axis, hub, steeringAngle } from './steering.js'

export function addDriver(body, { deferDriver = false } = {}) {
  const wheel = body.getObjectByName('steering-wheel')
  const feet = addFootwell(body, { deferDriver })
  if (!deferDriver) return makeSeatedDriver(body, wheel, feet)

  // Park shows the pedals through the open door. Build the occupant only
  // when seated, then reset once when parking or leaving for the lab.
  feet(null, 0, true)
  let update
  let parked = true
  return (drive, pov, consoleView) => {
    if (!drive && parked) return
    parked = !drive
    update ??= makeSeatedDriver(body, wheel, feet)
    return update(drive, pov, consoleView)
  }
}

// Seated proportions for a 5 ft 10 in driver. Keep the neck pivot behind
// the eyes so a glance moves the glasses naturally along with the face.
function makeSeatedDriver(body, wheel, feet) {
  const arms = makeArms(wheel)
  const torso = makeDriverBody()
  const jacket = torso.getObjectByName('Driver full-zip fleece')
  const face = makeDriverHead()
  const neck = new T.Group()
  neck.name = 'driver-head'
  neck.position.set(-0.117, 1.278, hub.z)
  face.position.set(-0.085, 0.093, 0)
  face.scale.z = 1.035
  neck.add(face)
  body.add(neck, torso, arms.pair)

  let lastAngle, lastOffset, lastReach, lastWide
  return (drive, pov, consoleView) => {
    const steering = steeringAngle(drive)
    const shift = drive?.shift ?? drive?.intro?.shift
    torso.userData.firstPerson(pov)
    // The wide cabin lens looks down past the collar in portrait. Keep
    // the sleeves and lap visible without the chest filling the frame.
    const wide = pov && drive?.preset === 'cabin' && !!(drive.parking || drive.intro?.parking)
    jacket.visible = !wide
    const seatOffset = torso.position.x
    // The same clock runs backwards when parking. First press the inside
    // release, then slide onto the upright pull before the door swings out.
    const intro = drive?.intro
    const t = intro?.time ?? startAt
    const releaseAt = latchedAt + 0.18
    const reach =
      t < startAt
        ? T.MathUtils.smoothstep(t, seatedAt, closeAt) *
          (1 - T.MathUtils.smoothstep(t, intro.parking ? releaseAt : latchedAt + 0.03, startAt))
        : 0
    if (
      lastAngle !== steering || lastOffset !== seatOffset || lastWide !== wide ||
      reach || shift?.reach || lastReach
    ) {
      wheel.quaternion.setFromAxisAngle(axis, steering)
      const open = reach ? panelPose(intro).frontLeft : 0
      const release = intro?.parking ? T.MathUtils.smoothstep(t, latchedAt, releaseAt) : 0
      arms.update(seatOffset, reach, open, release, shift, wide)
      lastWide = wide
      lastReach = reach || shift?.reach
      lastOffset = seatOffset
      lastAngle = steering
    }
    const time = drive && !drive.reduced ? drive.elapsed : 0
    const line = drive?.remark
    if (line && !line.pan && !drive.reduced) {
      const t = (time - line.start) / 1.38
      const k = Math.floor(t * 15)
      const vowel = line.text[k] ?? ' '
      const open = /[a-z]/i.test(vowel) ? 0.15 + 0.56 * Math.sin(t * 14) ** 2 : 0
      const rounded = /[ouw]/i.test(vowel) ? 0.82 : 0.2
      face.userData.speak(open * (1 - rounded), open * rounded)
    } else face.userData.speak(0, 0)
    const pass = drive?.pass
    const glance =
      pass && !drive.reduced
        ? (pass.returning ? -1 : 1) *
          Math.sin(Math.PI * Math.min(1, (time - pass.started) / pass.warning)) ** 2
        : 0
    const look = (drive?.yaw || 0) * 0.46 + 0.017 * Math.sin(time * 0.79) + 0.22 * glance
    const glanceDown = shift?.reach ?? 0
    neck.rotation.y = look + 0.5 * reach - 0.135 * glanceDown
    neck.rotation.z =
      0.024 +
      0.009 * Math.sin(time * 1.4) +
      (drive?.pitch || 0) * 1.6 +
      0.16 * reach +
      0.088 * glanceDown
    const phase = (time + 0.52 * Math.sin(0.83 * time)) % 4.1
    face.userData.blink(1 - T.MathUtils.smoothstep(Math.abs(phase - 2.2), 0.012, 0.114))
    // Park is an empty car, including in mirror captures.
    const seated = !!drive && !consoleView
    neck.visible = seated && !pov
    torso.visible = arms.pair.visible = arms.hands.visible = seated
    feet(drive, seatOffset, !seated)
    return shift
  }
}
