import { BufferAttribute, BufferGeometry, Sphere } from 'three'

// Transfer the final draw buffers, never the intermediate Three.js objects.
// Precompute culling bounds here so the first frame needn't scan every vertex.
export function packGeometry(geometry) {
  if (!geometry.boundingSphere) geometry.computeBoundingSphere()
  const { center, radius } = geometry.boundingSphere
  const attributes = {}
  for (const [name, { array, itemSize, normalized }] of Object.entries(geometry.attributes)) {
    attributes[name] = { array, itemSize, normalized }
  }
  return {
    attributes,
    index: geometry.index?.array,
    sphere: [...center.toArray(), radius],
    groups: geometry.groups,
    userData: geometry.userData,
  }
}

export function restoreGeometry(data) {
  const geometry = new BufferGeometry()
  for (const [name, { array, itemSize, normalized }] of Object.entries(data.attributes)) {
    geometry.setAttribute(name, new BufferAttribute(array, itemSize, normalized))
  }
  if (data.index) geometry.setIndex(new BufferAttribute(data.index, 1))
  geometry.boundingSphere = new Sphere()
  geometry.boundingSphere.center.fromArray(data.sphere)
  geometry.boundingSphere.radius = data.sphere[3]
  geometry.groups = data.groups
  geometry.userData = data.userData
  return geometry
}
