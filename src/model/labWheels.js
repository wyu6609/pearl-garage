import { severeImpact, sideProfile } from '../sideMotion.js'
import { frontalOffsets } from './crushPanels.js'

// The lab borrows the four real hub groups, including brakes and struts.
// Always pose from their straight-ahead mounts so reverse scrubbing is exact.
export function labWheels(wheels, shadow) {
  wheels.userData.roll(0)
  const mounts = wheels.children.map((hub) => ({
    hub,
    position: hub.position.clone(),
    rotation: hub.rotation.clone(),
    front: hub.position.x < 0,
    side: Math.sign(hub.position.z),
  }))

  const frontRest = mounts.find((m) => m.front).position.x
  const rearRest = mounts.find((m) => !m.front).position.x
  const track = 2 * Math.abs(mounts[0].position.z)
  const wheelbase = rearRest - frontRest

  function reset() {
    shadow.position.x = shadow.position.z = 0
    shadow.scale.set(1, 1, 1)
    shadow.material.opacity = 1
    for (const { hub, position, rotation } of mounts) {
      hub.position.copy(position)
      hub.rotation.copy(rotation)
    }
  }

  function update(test, lift = 0) {
    reset()
    wheels.userData.roll(test.side ? 0 : test.towStart - test.x)
    if (test.impactTime <= 0) return

    const frontHit = !test.side && frontalOffsets(test.crush)
    const sideLoad = test.side
      ? severeImpact(test.mph) * Math.min(1, test.intrusion / sideProfile(test.mph).peakIntrusion)
      : 0
    // The contact texture has four baked tire patches. Match the deformed
    // wheelbase and track instead of projecting those patches ahead of the car.
    if (frontHit) {
      shadow.position.x = (frontHit.frontX + frontHit.rearX) / 2
      shadow.scale.x = 1 + (frontHit.rearX - frontHit.frontX) / wheelbase
      shadow.scale.y = 1 + frontHit.frontOut / track
      shadow.material.opacity = 1 - 1.22 * lift
    } else {
      const narrowing = 0.055 * sideLoad
      shadow.position.z = (-test.side * narrowing) / 2
      shadow.scale.y = 1 - narrowing / track
    }

    for (const { hub, position, rotation, front, side } of mounts) {
      let toe, camber
      if (test.side) {
        if (side !== test.side || !sideLoad) continue
        hub.position.z -= side * (front ? 0.07 : 0.04) * sideLoad
        toe = (front ? -0.24 : 0.18) * sideLoad
        camber = -0.29 * sideLoad
      } else {
        const { frontX, frontOut, rearX, buckle } = frontHit
        if (front) {
          hub.position.x += frontX
          hub.position.z += side * frontOut
          // Unequal tie rod and strut collapse on the two sides.
          toe = (side > 0 ? 0.69 : 0.41) * buckle
          camber = (side > 0 ? -0.59 : 0.34) * buckle
        } else {
          hub.position.x += rearX
          hub.position.y += (wheelbase + rearX - frontX) * Math.sin(lift)
          toe = -0.11 * buckle
          camber = -0.15 * buckle
        }
      }
      if (camber || toe) {
        hub.rotation.set(camber, rotation.y + side * toe, 0, 'YXZ')
        // Keep the outside shoulder of a tilted tire on the floor.
        hub.position.y += position.y * (Math.cos(camber) - 1) + 0.105 * Math.abs(Math.sin(camber))
      }
    }
  }

  return { reset, update }
}
