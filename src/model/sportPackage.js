import { Color, MathUtils } from 'three'
import { makeSportWheel, sportLugs, sportRadius } from './sportWheel.js'
import { makeSportAero } from './sportAero.js'
import { makeTrailWheels } from './trailWheels.js'

// Body displacement includes the small increase in rolling radius. The
// suspension takes up the difference while both axles stay on the floor.
export const sportLift = -0.052
const fitment = {
  radius: sportRadius,
  offset: 0,
  bodyLift: sportLift,
  lugs: sportLugs,
  spacer: false,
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
  body.add(aero.root)
  return {
    sport: true,
    lift: sportLift,
    inspectionRoots: [aero.root],
    update(pose) {
      tint(pose.tint)
      aero.update(pose.aero)
      return running.update(pose.wheels, pose.exchange)
    },
    dispose() {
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
