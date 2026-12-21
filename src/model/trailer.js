import { Group } from 'three'
import { ease } from '../rack.js'
import { axle, ballX, trailerMotion, trailerSignals } from '../towing.js'
import { makeTrailerChassis, trailerTyreRadius } from './trailerChassis.js'
import { makeTrailerBody } from './trailerBody.js'
import { makeTrailerCargo } from './trailerCargo.js'

// The tongue rotates about the ball. Pitch for hookup is about the axle,
// keeping both tires on the ground as the socket drops onto the ball.
export function makeTrailer(vehicle, shadow, plateMaterial) {
  const frame = makeTrailerChassis()
  const shell = makeTrailerBody(plateMaterial)
  const motion = trailerMotion()
  const hitch = new Group()
  const cradle = new Group()
  let load
  hitch.name = 'U-Haul 5x8'
  shell.door.userData.trailerDoor = shell.aperture.userData.trailerDoor = true
  cradle.add(shell.group, frame.chassis)
  cradle.position.set(-axle, -trailerTyreRadius, 0)
  const suspension = new Group()
  suspension.position.set(axle, trailerTyreRadius, 0)
  suspension.add(cradle)
  shadow.position.set(2.38, 0.003, 0)
  shadow.layers.set(1)
  hitch.add(suspension, shadow)
  vehicle.add(frame.adapter, hitch)

  function cargo() {
    if (!load) {
      load = makeTrailerCargo()
      cradle.add(load)
    }
    return load
  }

  // Snapshot a fully coupled rig even on a direct /explodedview/ visit.
  // The packed load is normally culled while the garage door is shut.
  function inspectionRoots(ride) {
    update(1, 0, ride, null, false, null, false)
    cargo().visible = false
    return [frame.adapter, frame.chassis, shell.group, load]
  }

  function hide() {
    if (!hitch.visible) return
    hitch.visible = false
    frame.update({ fit: 0 })
    motion(null)
  }
  function update(fit, door, ride, car, on, signals, hazards) {
    const { yaw, distance } = motion(car)
    const approach = 1.8 * (1 - ease(fit, 0.25, 0.67))
    const lift = 0.104 * (1 - ease(fit, 0.67, 0.8))
    hitch.visible = true
    hitch.position.x = ballX + approach
    hitch.rotation.y = yaw
    suspension.rotation.z = -Math.atan2(lift, axle)
    const roll = (distance - approach) / trailerTyreRadius
    frame.update({ fit, ride, yaw, roll })
    if (door > 0) cargo()
    if (load) load.visible = door > 0
    shell.update(door, trailerSignals(on, signals, hazards, fit > 0.975))
  }
  return { update, hide, plate: shell.plate, inspectionRoots }
}
