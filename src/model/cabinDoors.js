import { Raycaster, Vector3 } from 'three'
import { doors } from '../inspection.js'

// Use the last rendered camera and hinge transforms. The screen position of
// the pull changes with the driver's view, the suspension and the door swing.
export function cabinDoorAt(body, camera, x, y) {
  if (!body.visible || !(Math.abs(x) <= 1 && Math.abs(y) <= 1)) return null
  const pick = new Raycaster()
  pick.layers.mask = camera.layers.mask
  const aim = camera.getWorldDirection(new Vector3())
  pick.setFromCamera({ x, y }, camera)
  const forward = pick.ray.direction.dot(aim)
  pick.near = camera.near / forward
  pick.far = camera.far / forward

  // Test the four hinged groups first. A tap on empty space or a window
  // needn't raycast the much larger body and interior batches.
  const surfaces = [], blockers = []
  for (const part of body.children) {
    const list = doors.includes(part.userData.panel) ? surfaces : blockers
    part.traverseVisible((mesh) => {
      if (mesh.isMesh && mesh.material.visible) list.push(mesh)
    })
  }
  const [hit] = pick.intersectObjects(surfaces, false)
  if (!hit) return null
  const { object, faceIndex } = hit

  // Wing mirrors share the door's hinge and some of its batched materials.
  // Keep the view through the glass and the mirror controls independent.
  const piece = object.geometry.userData.pieces?.find(({ end, until }) => (until ?? end) > faceIndex * 3)
  if (piece?.assembly === 'mirror' || object.material.name === 'side-glass') return null

  // A seat, occupant or the dash in front of the door wins the hit.
  pick.far = hit.distance
  if (pick.intersectObjects(blockers, false).length) return null
  let hinge = object
  while (hinge.parent !== body) hinge = hinge.parent
  return hinge.userData.panel
}
