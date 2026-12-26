import { Group } from 'three'
import { makeCamperBody } from './camperBody.js'
import { makeCamperInterior } from './camperInterior.js'
import { axle, ballX, trailerMotion, trailerSignals } from '../towing.js'
import { makeTrailerChassis, trailerApproach, trailerLift, trailerTyreRadius, camperTyreRadius } from './trailerChassis.js'
import { makeTrailerBody } from './trailerBody.js'
import { makeTrailerCargo } from './trailerCargo.js'

// The tongue rotates about the ball. Pitch for hookup is about the axle,
// keeping both tires on the ground as the socket drops onto the ball.
export function makeTrailer(vehicle, shadow, plateMaterial, camper = false) {
  const radius = camper ? camperTyreRadius : trailerTyreRadius
  const frame = makeTrailerChassis(camper)
  const shell = camper ? makeCamperBody(plateMaterial) : makeTrailerBody(plateMaterial)
  const motion = trailerMotion()
  const hitch = new Group()
  const cradle = new Group()
  let load
  hitch.name = camper ? 'Teardrop camper' : 'U-Haul 5x8'
  shell.door.userData.trailerDoor = shell.aperture.userData.trailerDoor = true
  cradle.add(shell.group, frame.chassis)
  cradle.position.set(-axle, -radius, 0)
  const suspension = new Group()
  suspension.position.set(axle, radius, 0)
  suspension.add(cradle)
  if (camper) shadow.scale.x = 0.94
  shadow.position.set(camper ? 2.26 : 2.38, 0.003, 0)
  shadow.layers.set(1)
  hitch.add(suspension, shadow)
  vehicle.add(frame.adapter, hitch)

  function cargo() {
    if (!load) {
      load = camper ? makeCamperInterior() : makeTrailerCargo()
      cradle.add(load)
    }
    return load
  }

  // Snapshot a fully coupled rig even on a direct /explodedview/ visit.
  // The packed load is normally culled while the garage door is shut.
  function inspectionRoots(ride) {
    update(1, 0, ride, null, false, null, false)
    cargo().visible = camper
    return [frame.adapter, frame.chassis, shell.group, load]
  }

  function hide() {
    if (!hitch.visible) return
    hitch.visible = false
    frame.update({ fit: 0 })
    motion(null)
  }
  function update(fit, door, ride, car, on, signals, hazards, cabin = 0) {
    const { yaw, distance } = motion(car)
    const approach = trailerApproach(fit)
    const lift = trailerLift(fit)
    hitch.visible = true
    hitch.position.x = ballX + approach
    hitch.rotation.y = yaw
    suspension.rotation.z = -Math.atan2(lift, axle)
    const roll = (distance - approach) / radius
    frame.update({ fit, ride, yaw, roll })
    if (camper || door > 0) cargo()
    if (load) load.visible = camper || door > 0
    shell.update(door, trailerSignals(on, signals, hazards, fit > 0.975), cabin)
  }
  function detach() {
    // The leads can move between the adapter and the chassis during hookup.
    return new Group().add(frame.adapter, hitch)
  }
  return { update, hide, detach, plate: shell.plate, inspectionRoots, camper, shadow }
}
