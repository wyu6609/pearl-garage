import { disposeTree } from '../model/renderResources.js'
import { makeCity } from './city.js'
import { makeStreetLife } from './streetLife.js'
import { makeSuburb } from './suburb.js'
import { makeWaterfront } from './waterfront.js'
import { makeHollandTunnel } from './holland.js'
import { makeJerseyCity } from './jersey.js'
import { makeNarrows } from './narrows.js'
import { makeConeyIsland } from './coney.js'
import { makeParkway } from './parkway.js'
import { makeCentralPark } from './centralPark.js'
import { makeHudsonWalk } from './hudsonWalk.js'
import { makeTurnBlocks } from './turnBlocks.js'
import { makeTurnSignals } from './turnSignals.js'
import { makeShore } from './shore.js'
import { makePort } from './port.js'
import { makeMeadows } from './meadows.js'
import { makePalisades } from './palisades.js'
import { avenueZ } from './tour.js'
import {
  approachLength, harborStart, narrowsAt, narrowsEnd, bridgeAt, downtownAt,
  coneyAt, parkwayAt, centralAt, walkAt, turnAt, shoreAt, portAt, meadowsAt,
  palisadesAt, cityAt, suburbsAt, tunnelAt, jerseyAt,
} from './route.js'

// Express the approach windows in lap metres. The avenue's station origin
// is at the signed exit. Keep its own coordinates for positions and motion.
export function makeScenery(world, nursery) {
  const zones = []
  function zone(make, from, to, draw, inclusive = false) {
    zones.push({ make, from, to, draw, inclusive, scene: null })
  }
  function landscape(make, start, length, street = false, reach = 350) {
    const at = street ? approachLength + start : start
    zone(make, at - reach, at + length + reach, (scene, lap, s, drive) => {
      const local = (street ? s : lap) - start
      scene.group.position.set(local, 0, (street ? avenueZ : 0) - drive.offset)
      scene.update(local, drive.conditions, drive.elapsed, drive.reduced)
    })
  }
  landscape(makeNarrows, narrowsAt, 910, false, 525)
  landscape(makeConeyIsland, coneyAt, 800)
  landscape(makeParkway, parkwayAt, 2450)
  landscape(makeCentralPark, centralAt, 1200, true)
  landscape(makeHudsonWalk, walkAt, 1160, true)
  landscape(makeTurnBlocks, turnAt, 1000, true)
  landscape(makeShore, shoreAt, 2450)
  landscape(makePort, portAt, 2300)
  landscape(makeMeadows, meadowsAt, 2450)
  landscape(makePalisades, palisadesAt, 3400)

  function street(make, start, from, to, update) {
    zone(make, approachLength + from, approachLength + to, (scene, lap, s, drive) => {
      const local = s - start
      scene.group.position.set(local, 0, avenueZ - drive.offset)
      update?.(scene, local, drive)
    })
  }
  const district = (scene, local, drive) =>
    scene.update(local, drive.conditions, drive.elapsed, drive.intersection)
  street(makeCity, cityAt, cityAt - 270, cityAt + 670, district)
  street(makeSuburb, suburbsAt, suburbsAt - 270, suburbsAt + 670, district)
  street(() => ({ group: makeHollandTunnel() }), tunnelAt, tunnelAt - 265, jerseyAt + 265)
  street(makeJerseyCity, jerseyAt, jerseyAt - 265, walkAt + 265,
    (scene, local, drive) => scene.update(drive.conditions))
  street(makeTurnSignals, turnAt, turnAt + 210, turnAt + 790,
    (scene, local, drive) => scene.update(local, drive))

  // Both stretches of waterfront use the same builder. Neither it nor the
  // crowd buffers need to remain resident during the intervening drive.
  const water = (scene, lap, s, drive, conditions) =>
    scene.update(lap, drive.offset, conditions, drive.elapsed)
  zone(makeWaterfront, harborStart - 570, narrowsEnd + 570, water)
  zone(makeWaterfront, bridgeAt - 365 - 570, downtownAt + 850, water)
  const crowd = (scene, lap, s, drive) => scene.update(lap, s, drive)
  zone(makeStreetLife, coneyAt - 150, coneyAt + 1310, crowd, true)
  zone(makeStreetLife, approachLength + jerseyAt - 150, approachLength + turnAt + 1310, crowd, true)
  zones.sort((a, b) => a.from - b.from)

  function build(zone) {
    zone.scene = zone.make(nursery)
    zone.scene.group.visible = false
    world.add(zone.scene.group)
  }
  let pending
  function cancel() {
    if (!pending) return
    const { idle, id } = pending
    pending = null
    if (id == null) return
    if (idle) cancelIdleCallback(id)
    else clearTimeout(id)
  }
  function warm(next) {
    if (pending?.zone === next) return
    cancel()
    if (!next || next.scene) return
    const idle = typeof requestIdleCallback === 'function' && typeof cancelIdleCallback === 'function'
    const job = { zone: next, idle }
    pending = job
    const prepare = () => {
      if (pending !== job || job.id == null) return
      job.id = null
      try {
        build(next)
      } catch (error) {
        // Retry once on entry, inside the viewer's normal drive error handling.
        if (import.meta.env?.DEV) console.warn(error)
      }
    }
    job.id = idle ? requestIdleCallback(prepare, { timeout: 1500 }) : setTimeout(prepare, 100)
  }
  function update(lap, s, drive, conditions) {
    const visible = drive.preset !== 'pedals'
    const approaching = visible && !drive.intro?.parking
    let next = null
    for (const zone of zones) {
      const inside = zone.inclusive
        ? lap >= zone.from && lap <= zone.to
        : lap > zone.from && lap < zone.to
      if (inside) {
        if (!visible) {
          if (zone.scene) zone.scene.group.visible = false
          continue
        }
        // A jump or busy main thread can outrun the idle callback.
        if (!zone.scene) build(zone)
        zone.scene.group.visible = true
        zone.draw(zone.scene, lap, s, drive, conditions)
      } else if (approaching && !next && lap <= zone.from && zone.from - lap <= 500) {
        next = zone
        if (zone.scene) zone.scene.group.visible = false
      } else if (zone.scene) {
        const { group } = zone.scene
        world.remove(group)
        // Other visible districts and the woodland still own the tree atlas.
        disposeTree(group, world)
        zone.scene = null
      }
    }
    warm(next)
  }
  // Final teardown follows disposal of the whole world. A context reset
  // only cancels idle work, keeping the live scene objects for re-upload.
  function clear() {
    for (const zone of zones) zone.scene?.group.removeFromParent()
    zones.length = 0
  }
  return { update, cancel, clear }
}
