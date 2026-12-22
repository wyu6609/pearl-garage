import { makeGrilleLights } from './grilleLights.js'
import { makeGuardLift } from './guardLift.js'
import { makeBullGuard } from './bullGuard.js'
import { makeKo2Wheel } from './ko2.js'
import { makeSportPackage } from './sportPackage.js'
import { spoilerMotion } from './spoiler.js'
import { makeTrailCarrier, carrierEye } from './trailCarrier.js'
import { makeDitchLights, makeTrailRoof } from './trailRoof.js'
import { makeTrailWheels, trailLift } from './trailWheels.js'

// The road wheels and hitch spare can use the same KO2 buffers. Keep all
// other mounts independent, including when the car changes ride height.
export function makeTrailPackage(body, wheels) {
  const moveSpoiler = spoilerMotion(body)
  let tire, running, sport, mount, platform, ditch, grille, guard, fixture, fitment
  function attach(item, parent = body) {
    parent.add(item.root)
    return item
  }
  function release(item) {
    item?.dispose()
    return null
  }
  function releaseTire() {
    tire?.traverse((part) => {
      part.geometry?.dispose()
      part.material?.dispose()
    })
    tire = null
  }
  function configure(pose) {
    const ko2 = !pose.sport && pose.wheels > 0
    const spoiler = pose.spoiler !== 0
    if (
      fitment &&
      fitment.spoiler === spoiler &&
      fitment.trailer === !!pose.trailer &&
      fitment.camper === !!pose.camper &&
      !!sport === !!pose.sport &&
      !!running === ko2 &&
      !!mount === !!pose.carrier &&
      !!platform === !!pose.roof &&
      !!grille === !!pose.grille &&
      !!guard === !!pose.guard &&
      !!ditch === !!pose.ditch
    )
      return
    // Both wheel sets must release the original hubs before changing tires.
    if (!pose.sport) sport = release(sport)
    if (!ko2) running = release(running)
    if (!pose.carrier) mount = release(mount)
    if (!pose.roof) platform = release(platform)
    if (!pose.ditch) ditch = release(ditch)
    if (!pose.grille) grille = release(grille)
    if (!pose.guard) guard = release(guard)
    if (ko2 || pose.carrier) tire ??= makeKo2Wheel()
    else releaseTire()
    if (ko2) running ??= makeTrailWheels(wheels, tire)
    if (pose.sport) sport ??= makeSportPackage(body, wheels)
    if (pose.carrier) mount ??= attach(makeTrailCarrier(tire.clone()))
    if (pose.roof) platform ??= attach(makeTrailRoof())
    if (pose.grille) grille ??= attach(makeGrilleLights(body))
    if (pose.guard) guard ??= attach(makeBullGuard())
    // The panel carrier is offset back into body coordinates by rig().
    // Mount the entire kit there, including the optics and spill shaders.
    if (pose.ditch) ditch ??= attach(makeDitchLights(), body.getObjectByName('hood')?.children[0])
    // A new snapshot invalidates the inspection batches only on a hardware change.
    fitment = {
      spoiler,
      trailer: !!pose.trailer,
      camper: !!pose.camper,
      guard: !!pose.guard,
      lift: sport?.lift ?? (running ? trailLift : 0),
      sport: !!sport,
      carrierEye: mount ? carrierEye : undefined,
      inspectionRoots: [
        ...(sport?.inspectionRoots ?? []),
        ...[platform, ditch, mount, grille, guard].filter(Boolean).map((item) => item.root),
      ],
    }
  }
  return {
    get fitment() {
      return fitment
    },
    update(pose, swing, bikeTilt = 0, travel = 0) {
      configure(pose)
      moveSpoiler(pose.spoiler)
      const lift = sport?.update(pose, bikeTilt, travel) ?? running?.update(pose.wheels, pose.exchange) ?? 0
      mount?.update(pose.carrier, swing, lift)
      platform?.update(pose.roof, pose.lit)
      ditch?.update(pose.ditch, pose.lit)
      grille?.update(pose.grille, pose.lit)
      if (pose.guard > 0 && pose.guard < 1) {
        fixture ??= attach(makeGuardLift())
        fixture.update(pose.guard, lift, !!pose.trailer)
      } else if (fixture) fixture = release(fixture)
      guard?.update(pose.guard, pose.lit, lift)
      return lift
    },
    dispose() {
      moveSpoiler(1)
      sport?.dispose()
      running?.dispose()
      mount?.dispose()
      platform?.dispose()
      ditch?.dispose()
      grille?.dispose()
      guard?.dispose()
      fixture?.dispose()
      releaseTire()
    },
  }
}
