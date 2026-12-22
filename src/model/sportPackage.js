import { Color, MathUtils } from 'three'
import { makeSportWheel, sportLugs, sportRadius } from './sportWheel.js'
import { makeSportAero } from './sportAero.js'
import { makeTrailWheels } from './trailWheels.js'
import { makeCaliperSpray } from './caliperSpray.js'

// Total parked drop including the change in tire radius. This leaves
// 30 mm under the front splitter and 5.7 mm at the inner wheel liners.
export const sportLift = -0.143
const fitment = {
  radius: sportRadius,
  offset: 0,
  bodyLift: sportLift,
  lugs: sportLugs,
  // The adapter's replacement studs sit halfway between the factory five.
  spacer: { inches: 2, key: 'sportWheel', clock: Math.PI / 5 },
}

// Leave room for suspension travel when rolling. At rest the arches sit
// close to the tires, so limit the visual compression at the outer corners.
export function sportTravel(speed) {
  return 0.016 * MathUtils.smoothstep(Math.abs(speed), 0, 4)
}

export function limitSportMotion(body, travel) {
  const compression =
    1.65 * Math.abs(body.rotation.z) + 0.96 * Math.abs(body.rotation.x) + Math.max(0, -body.position.y)
  const room = travel + 0.0045
  if (compression <= room) return
  const factor = room / compression
  body.rotation.x *= factor
  body.rotation.z *= factor
  body.position.multiplyScalar(factor)
}

function lensTint(body) {
  // Only the clear outer polycarbonate is tinted. Leave the projector,
  // running-light guides, turn signals and road illumination independent.
  const lenses = new Map()
  const smoke = new Color(0x121820)
  body.traverse(({ material }) => {
    if (material?.name !== 'pearl-lens-cover' || lenses.has(material)) return
    lenses.set(material, {
      color: material.color.clone(),
      opacity: material.opacity,
      reflections: material.envMapIntensity,
    })
  })
  let previous = 0
  return (amount) => {
    if (previous === amount) return
    previous = amount
    for (const [lens, clear] of lenses) {
      lens.color.copy(clear.color).lerp(smoke, amount)
      lens.opacity = MathUtils.lerp(clear.opacity, 0.68, amount)
      lens.envMapIntensity = MathUtils.lerp(clear.reflections, 0.85, amount)
    }
  }
}

export function makeSportPackage(body, wheels) {
  const wheel = makeSportWheel()
  const running = makeTrailWheels(wheels, wheel, fitment)
  const aero = makeSportAero()
  const tint = lensTint(body)
  let tools
  body.add(aero.root)
  return {
    sport: true,
    lift: sportLift,
    inspectionRoots: [aero.root],
    update(pose, rackTilt = 0, travel = 0) {
      // Loaded builds and instant installs never allocate the spray tools.
      const spray = pose.spray ?? Number(pose.wheels > 0.45)
      const amount = MathUtils.smoothstep(spray, 0.12, 0.88)
      if (spray > 0 && spray < 1) tools ??= makeCaliperSpray(wheels)
      tools?.update(spray, amount, pose.sprayingGray)
      wheels.userData.paintCalipers(amount)
      tint(pose.tint)
      aero.update(pose.aero, pose.guard)
      // Raise just enough for the outer bicycle to swing clear of the ground.
      const clearance = Math.max(travel, 0.048 * MathUtils.smoothstep(rackTilt, 0.65, 1))
      const target = (sportLift + clearance) * (pose.drop ?? 1)
      return running.update(pose.wheels, pose.exchange, target)
    },
    dispose() {
      tools?.dispose()
      wheels.userData.paintCalipers(0)
      tint(0)
      aero.dispose()
      running.dispose()
      for (const mesh of wheel.children) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    },
  }
}
