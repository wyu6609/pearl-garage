import { Box3, Matrix4, Ray, Vector3 } from 'three'
import { makeTripCats } from './tripCats.js'
import { makeKennels } from './kennels.js'
import { makeDuffels } from './duffels.js'

// Keep removable cargo separate from the mechanical inspection batches.
// The cats, mats and wire doors all share the same four bed coordinates.
export function addTripCargo(body, { distant = false } = {}) {
  const { root, beds, gateOffset, gateSize } = makeKennels()
  const doors = []
  const centers = []
  for (const bed of beds) {
    const door = bed.position.clone().add(gateOffset)
    doors.push(new Box3().setFromCenterAndSize(door, gateSize))
    // Aim at the animal behind the wires so the face stays centred as we orbit.
    centers.push(bed.position.clone().add(new Vector3(0.143, 0.123, 0)))
  }
  function addCats(far) {
    const group = makeTripCats(far)
    for (let i = 0; i < beds.length; i++) beds[i].add(group[i].root)
    return group
  }
  let compact = distant ? addCats(true) : null
  let detailed = distant ? null : addCats(false)
  let cats = compact ?? detailed
  const target = { center: centers[0], amount: 0 }
  const local = new Ray()
  const inverse = new Matrix4()
  const hit = new Vector3()
  const bags = makeDuffels()
  body.add(root, bags)
  return {
    // Keep both levels on the bed for scene disposal, but only pose and
    // render one. Opening the hatch repeatedly never builds another copy.
    setDetailed(active) {
      active = !!active
      if (active === (cats === detailed)) return
      compact ??= addCats(true)
      detailed ??= addCats(false)
      for (let i = 0; i < beds.length; i++) {
        compact[i].root.visible = !active
        detailed[i].root.visible = active
      }
      cats = active ? detailed : compact
    },
    setVisible(visible) {
      root.visible = bags.visible = visible
    },
    pick(ray) {
      local.copy(ray).applyMatrix4(inverse.copy(body.matrixWorld).invert())
      // At an angle, the two stepped rows can overlap on screen.
      let nearest = Infinity
      let selected = -1
      for (let index = 0; index < doors.length; index++) {
        if (!local.intersectBox(doors[index], hit)) continue
        const distance = local.origin.distanceToSquared(hit)
        if (distance < nearest) {
          nearest = distance
          selected = index
        }
      }
      return selected
    },
    update(state) {
      if (!state || !root.visible) return null
      for (let i = 0; i < cats.length; i++)
        cats[i].pose(state.time, state.mouths[i], state.panic, state.reduced)
      if (!(state.focus > 0)) return null
      target.center = centers[state.index]
      target.amount = state.focus
      return target
    },
  }
}
