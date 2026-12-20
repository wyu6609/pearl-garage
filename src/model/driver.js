import * as T from 'three'
import { addFootwell } from './footwell.js'
import { makeArms } from './driverArms.js'
import { makeDriverHead } from './driverHead.js'
import { makeDriverBody } from './driverBody.js'
import { axis, hub, steeringAngle } from './steering.js'

// Seated proportions for a 5 ft 10 in driver. Keep the neck pivot behind
// the eyes so a glance moves the glasses naturally along with the face.
export function addDriver(body) {
  const wheel = body.getObjectByName('steering-wheel')
  const arms = makeArms(wheel)
  const feet = addFootwell(body)
  const torso = makeDriverBody()
  const face = makeDriverHead()
  const neck = new T.Group()
  neck.position.set(-0.117, 1.278, hub.z)
  face.position.set(-0.085, 0.093, 0)
  face.scale.z = 1.035
  neck.add(face)
  body.add(neck, torso, arms.pair)

  let lastAngle
  return (drive, pov, consoleView) => {
    const steering = steeringAngle(drive)
    if (lastAngle !== steering) {
      wheel.quaternion.setFromAxisAngle(axis, steering)
      arms.update()
      lastAngle = steering
    }
    const time = drive && !drive.reduced ? drive.elapsed : 0
    const pass = drive?.pass
    const glance =
      pass && !drive.reduced
        ? (pass.returning ? -1 : 1) *
          Math.sin(Math.PI * Math.min(1, (time - pass.started) / pass.warning)) ** 2
        : 0
    const look = (drive?.yaw || 0) * 0.46 + 0.017 * Math.sin(time * 0.79) + 0.22 * glance
    neck.rotation.y = look
    neck.rotation.z = 0.024 + 0.009 * Math.sin(time * 1.4) + (drive?.pitch || 0) * 1.6
    const phase = (time + 0.52 * Math.sin(0.83 * time)) % 4.1
    face.userData.blink(1 - T.MathUtils.smoothstep(Math.abs(phase - 2.2), 0.012, 0.114))
    // Never render the inside of the head over the driver's own view.
    neck.visible = !pov
    torso.visible = !consoleView
    torso.userData.firstPerson(pov)
    feet(drive, torso.position.x, consoleView)
    arms.pair.visible = !consoleView
    arms.hands.visible = !consoleView
  }
}
