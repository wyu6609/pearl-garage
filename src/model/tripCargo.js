import { Box3, Vector3 } from 'three'
import { makeTripCat } from './tripCats.js'
import { makeKennels } from './kennels.js'
import { makeDuffels } from './duffels.js'

// Keep removable cargo separate from the mechanical inspection batches.
// The cats, mats and wire doors all share the same four bed coordinates.
export function addTripCargo(body) {
  const { root, beds } = makeKennels()
  const doors = []
  const centers = []
  const cats = beds.map((bed, i) => {
    const cat = makeTripCat(i)
    bed.add(cat.root)
    centers.push(bed.position.clone().add(new Vector3(0.14, 0.124, 0)))
    const door = bed.position.clone().add(new Vector3(0.26, 0.123, 0))
    doors.push(new Box3().setFromCenterAndSize(door, new Vector3(0.045, 0.32, 0.45)))
    return cat
  })
  body.add(root, makeDuffels())
  return {
    pick(ray) {
      const local = ray.clone().applyMatrix4(body.matrixWorld.clone().invert())
      return doors.findIndex((box) => local.intersectsBox(box))
    },
    update(state) {
      if (!state) return null
      for (const [i, cat] of cats.entries())
        cat.pose(state.time, state.mouths[i], state.panic, state.reduced)
      return state.focus > 0 ? { center: centers[state.index], amount: state.focus } : null
    },
  }
}
