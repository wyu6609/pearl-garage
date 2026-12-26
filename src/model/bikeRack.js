import { Group } from 'three'
import { makeTrek } from './trek.js'
import { makeYakima } from './yakima.js'
import { ease } from '../rack.js'

// Share the bicycle geometry. Each bike has its own finish so one can fade
// in over the cradles while the other stays fully opaque.
function fade(group) {
  const finishes = new Set()
  group.traverse((obj) => {
    if (obj.isMesh) finishes.add(obj.material)
  })
  return (alpha) => {
    group.visible = alpha > 0
    for (const material of finishes) {
      material.opacity = alpha
      material.transparent = alpha < 1
    }
  }
}
export function makeBikeRack(body) {
  const { rack, upright, arms, straps } = makeYakima()
  const inner = makeTrek()
  const outer = inner.clone()
  outer.traverse((obj) => {
    if (obj.isMesh) obj.material = obj.material.clone()
  })
  // Use rack position, never individual mesh bounds, to distinguish the
  // opposite-facing bikes in inspection. Their handlebars overlap in X.
  inner.userData.station = 'inner'
  outer.userData.station = 'outer'
  const bikes = [inner, outer]
  const reveal = bikes.map(fade)
  const showRack = fade(rack)
  // These coordinates are relative to the car. +X points out of the hitch.
  body.add(rack, inner, outer)
  let previous, previousTilt
  function pose(time, tilt = 0) {
    if (previous === time && previousTilt === tilt) return
    previous = time
    previousTilt = tilt
    showRack(ease(time, 0, 0.23))
    rack.position.x = 0.48 * (1 - ease(time, 0.08, 0.78))
    // At the 48° access stop the outer tire still clears the ground by 132 mm.
    upright.rotation.z =
      -((48 * Math.PI) / 180) * Math.min(1, Math.max(0, tilt)) * ease(time, 0.78, 1.42)
    arms.rotation.z = (-Math.PI / 2) * (1 - ease(time, 0.79, 1.42))
    for (const [i, bike] of bikes.entries()) {
      const t = time - 1.42 - i * 1.22
      const approach = 1 - ease(t, 0, 0.69)
      const lift = 1 - ease(t, 0.64, 1)
      // Rear wheels on opposite sides let the bar and saddle of each bike nest.
      const sign = i ? 1 : -1
      const seat = straps[i].position
      reveal[i](ease(t, 0, 0.31))
      bike.position.set(
        arms.position.x + seat.x + 0.38 * approach,
        arms.position.y + seat.y + 0.019 + 0.063 * lift + 0.095 * approach,
        0.041 * sign,
      )
      bike.rotation.set(
        sign * 0.08 * approach,
        (1 - i) * Math.PI + sign * 0.095 * approach,
        0,
        'YXZ',
      )
      // Bikes are independent of the arm-folding and strap scales. Transform
      // both their centres and their axes by the mast's lower hinge.
      bike.position.applyQuaternion(upright.quaternion).add(upright.position).add(rack.position)
      bike.quaternion.premultiply(upright.quaternion)
      const lock = ease(t, 1, 1.21)
      straps[i].visible = lock > 0
      straps[i].scale.y = Math.max(0.001, lock)
    }
  }
  pose.detach = () => new Group().add(rack, inner, outer)
  return pose
}
