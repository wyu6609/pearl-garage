import { Vector3 } from 'three'
import { backrestFold } from './seats.js'

// Seat trim shares finish batches with other panels. Rotate only the ranges
// that normally carry the duffels, preserving the resource used by Free Drive.
export function raiseLabBench(parts) {
  const restore = []
  const upright = backrestFold.clone().invert()
  const point = new Vector3()
  for (const mesh of parts) {
    if (mesh.userData.assembly === 'foldedBackrest') {
      const original = mesh.matrix.clone().compose(mesh.position, mesh.quaternion, mesh.scale)
      mesh.applyMatrix4(upright)
      restore.push(() => original.decompose(mesh.position, mesh.quaternion, mesh.scale))
      continue
    }
    const source = mesh.geometry
    const pieces = source?.userData.pieces
    if (!pieces?.some((p) => p.assembly === 'foldedBackrest')) continue
    const copy = source.clone()
    const { position, normal } = copy.attributes
    let start = 0
    for (const { end, assembly } of pieces) {
      if (assembly === 'foldedBackrest')
        for (let i = start; i < end; i++) {
          point.fromBufferAttribute(position, i).applyMatrix4(upright)
          position.setXYZ(i, point.x, point.y, point.z)
          point.fromBufferAttribute(normal, i).transformDirection(upright)
          normal.setXYZ(i, point.x, point.y, point.z)
        }
      start = end
    }
    copy.boundingBox = copy.boundingSphere = null
    mesh.geometry = copy
    restore.push(() => {
      mesh.geometry = source
      copy.dispose()
    })
  }
  return () => restore.forEach((reset) => reset())
}
