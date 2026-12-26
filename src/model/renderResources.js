import { Group, InstancedMesh, Mesh } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { indexGeometry } from './indexedParts.js'

// batchParts builds hinge geometry in body space. At the closed stop, its
// two opposing pivot translations cancel. Join only small opaque details
// to avoid duplicating whole body panels for a handful of saved calls.
export function closedTrim(body) {
  const batches = new Group()
  batches.name = 'Closed panel trim'
  const sources = []
  const byFinish = new Map()
  for (const hinge of body.children) {
    if (!hinge.userData.panel) continue
    for (const mesh of hinge.children[0].children) {
      const { geometry, material } = mesh
      if (!mesh.isMesh || !mesh.visible || !geometry.userData.indexedParts ||
          !material.visible || material.transparent || material.map || material.isShaderMaterial ||
          geometry.attributes.position.count > 3600 || mesh.layers.mask !== 1 ||
          mesh.position.lengthSq() !== 0 || mesh.quaternion.w !== 1 ||
          mesh.scale.x !== 1 || mesh.scale.y !== 1 || mesh.scale.z !== 1) continue
      if (!byFinish.has(material)) byFinish.set(material, [])
      byFinish.get(material).push(mesh)
    }
  }
  for (const [finish, members] of byFinish) {
    if (members.length < 2) continue
    const geometry = mergeGeometries(members.map((mesh) => mesh.geometry))
    geometry.computeBoundingSphere()
    const proxy = new Mesh(geometry, finish)
    proxy.matrixAutoUpdate = false
    batches.add(proxy)
    sources.push(...members)
  }
  batches.visible = false
  body.add(batches)
  return {
    batches,
    sources,
    show(active) {
      if (active === batches.visible) return
      batches.visible = active
      for (const mesh of sources) mesh.visible = !active
    },
  }
}

// A stationary stock axle never changes its transforms. Keep the source
// rig intact for steering, equipment swaps, deformation and parts inspection.
export function parkedWheels(wheels) {
  wheels.updateMatrixWorld(true)
  const sets = new Map()
  wheels.traverseVisible((mesh) => {
    if (!mesh.isMesh) return
    const key = mesh.geometry.id + '/' + mesh.material.id
    if (!sets.has(key)) sets.set(key, [])
    sets.get(key).push(mesh)
  })
  const parked = new Group()
  parked.name = 'Parked stock wheels'
  for (const members of sets.values()) {
    const { geometry, material, name } = members[0]
    // Caliper paint edits the original face ranges during Sport swaps.
    // All other stock hardware is rigid, including the two rotor designs.
    if (!geometry.userData.pieces || name === 'Brake rotor') indexGeometry(geometry)
    const batch = new InstancedMesh(geometry, material, members.length)
    batch.name = name
    for (let i = 0; i < members.length; i++) batch.setMatrixAt(i, members[i].matrixWorld)
    batch.computeBoundingSphere()
    batch.matrixAutoUpdate = false
    parked.add(batch)
  }
  return parked
}

// Material maps, shader uniforms and cloned meshes can reference the
// same GPU resource many times.
function resourcesIn(root) {
  const resources = new Set()
  function texture(value) {
    if (value?.isTexture && !value.isRenderTargetTexture) resources.add(value)
  }
  function material(mat) {
    if (!mat || resources.has(mat)) return
    resources.add(mat)
    for (const map of Object.values(mat)) texture(map)
    if (mat.uniforms) {
      for (const { value } of Object.values(mat.uniforms)) {
        if (Array.isArray(value)) value.forEach(texture)
        else texture(value)
      }
    }
  }
  root.traverse((obj) => {
    if (obj.isInstancedMesh || obj.isBatchedMesh) resources.add(obj)
    if (obj.skeleton) resources.add(obj.skeleton)
    if (obj.geometry) resources.add(obj.geometry)
    if (Array.isArray(obj.material)) obj.material.forEach(material)
    else material(obj.material)
  })
  return resources
}

// Detach first, then protect anything still shared with the retained scene.
export function disposeTree(root, retainedRoot) {
  const retained = retainedRoot && resourcesIn(retainedRoot)
  for (const resource of resourcesIn(root)) {
    if (!retained?.has(resource)) resource.dispose()
  }
}

// Drop only the hidden vertex/index buffers on a memory-limited device.
// Inspection wraps some of the car's original attributes in new geometries.
// Keep those shared buffers and the compiled materials for the return trip.
export function releaseParkBuffers(park, inspection) {
  const shared = new Set()
  inspection.traverse(({ geometry }) => {
    if (geometry) shared.add(geometry.attributes.position)
  })
  const hidden = new Set()
  park.traverse(({ geometry }) => {
    if (geometry && !shared.has(geometry.attributes.position)) hidden.add(geometry)
  })
  for (const geometry of hidden) geometry.dispose()
}
