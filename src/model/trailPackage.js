import { makeKo2Wheel } from './ko2.js'
import { makeTrailCarrier, carrierEye } from './trailCarrier.js'
import { makeTrailRoof } from './trailRoof.js'
import { makeTrailWheels, trailLift } from './trailWheels.js'

// The fifth wheel shares the road wheels' buffers. Keep the carrier and
// platform on the sprung body while the wheels steer and roll on their hubs.
export function makeTrailPackage(body, wheels) {
  const tire = makeKo2Wheel()
  const running = makeTrailWheels(wheels, tire)
  const mount = makeTrailCarrier(tire.clone())
  const platform = makeTrailRoof()
  body.add(mount.root, platform.root)
  return {
    carrierEye,
    lift: trailLift,
    inspectionRoots: [platform.root, mount.root],
    update(pose, swing) {
      const lift = running.update(pose.wheels)
      mount.update(pose.carrier, swing, lift)
      platform.update(pose.roof, pose.lit)
      return lift
    },
    dispose() {
      running.dispose()
      mount.dispose()
      platform.dispose()
      tire.traverse((part) => {
        part.geometry?.dispose()
        part.material?.dispose()
      })
    },
  }
}
