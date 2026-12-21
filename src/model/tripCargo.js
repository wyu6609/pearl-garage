import { Box3, Vector3 } from 'three'
import { makeTripCat } from './tripCats.js'
import { makeKennels } from './kennels.js'
import { makeDuffels } from './duffels.js'

// Keep removable cargo separate from the mechanical inspection batches.
// The cats, mats and wire doors all share the same four bed coordinates.
export function addTripCargo(body) {
  const { root, beds, gateOffset, gateSize } = makeKennels()
  const doors = []
  const centers = []
  const cats = beds.map((bed, i) => {
    const cat = makeTripCat(i)
    bed.add(cat.root)
    const door = bed.position.clone().add(gateOffset)
    doors.push(new Box3().setFromCenterAndSize(door, gateSize))
    // Aim at the animal behind the wires so the face stays centred as we orbit.
    centers.push(bed.position.clone().add(new Vector3(0.143, 0.123, 0)))
    return cat
  })
  const bags = makeDuffels()
  body.add(root, bags)
  return {
    setVisible(visible) {
      root.visible = bags.visible = visible
    },
    pick(ray) {
      const local = ray.clone().applyMatrix4(body.matrixWorld.clone().invert())
      // At an angle, the two stepped rows can overlap on screen.
      const hit = new Vector3()
      let nearest = Infinity
      let selected = -1
      for (const [index, door] of doors.entries()) {
        if (!local.intersectBox(door, hit)) continue
        const distance = local.origin.distanceToSquared(hit)
        if (distance < nearest) {
          nearest = distance
          selected = index
        }
      }
      return selected
    },
    update(state) {
      if (!state) return null
      for (const [i, cat] of cats.entries())
        cat.pose(state.time, state.mouths[i], state.panic, state.reduced)
      return state.focus > 0 ? { center: centers[state.index], amount: state.focus } : null
    },
  }
}
