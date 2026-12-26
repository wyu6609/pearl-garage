import { BufferAttribute, BufferGeometry } from 'three'

// All stock body and wheel buffers are in metres. Collapse corners within
// the same tiny cell using only indices. Leave the source vertex attributes,
// panel boundaries, picking geometry and exploded-view ranges untouched.
const cell = 0.0055
const maxShift = cell * Math.sqrt(3)

export function orbitGeometry(source) {
  const position = source.attributes.position
  const index = source.index.array
  const cells = new Map()
  const ids = new Uint32Array(position.count)
  const xyz = position.array
  for (let i = 0; i < position.count; i++) {
    const x = Math.round(xyz[3 * i] / cell)
    const y = Math.round(xyz[3 * i + 1] / cell)
    const z = Math.round(xyz[3 * i + 2] / cell)
    // Each coordinate fits within +/-12 m on the stock vehicle.
    const key = (x * 4096 + y) * 4096 + z
    const first = cells.get(key)
    if (first === undefined) {
      cells.set(key, i)
      ids[i] = i
    } else {
      // Keep the original face normals at a hard edge.
      ids[i] = xyz[3 * first] === xyz[3 * i] && xyz[3 * first + 1] === xyz[3 * i + 1] &&
        xyz[3 * first + 2] === xyz[3 * i + 2] ? i : first
    }
  }
  const compact = new index.constructor(index.length)
  let count = 0
  for (let i = 0; i < index.length; i += 3) {
    const a = ids[index[i]], b = ids[index[i + 1]], c = ids[index[i + 2]]
    if (a === b || b === c || c === a) continue
    compact[count++] = a
    compact[count++] = b
    compact[count++] = c
  }
  // Never discard an entire component or duplicate a large index for a
  // marginal reduction. A shared bounding sphere encloses both versions.
  if (!count || count > index.length * 0.65) return null
  const proxy = new BufferGeometry()
  for (const name in source.attributes) proxy.setAttribute(name, source.attributes[name])
  proxy.setIndex(new BufferAttribute(compact.slice(0, count), 1))
  if (!source.boundingSphere) source.computeBoundingSphere()
  proxy.boundingSphere = source.boundingSphere
  return proxy
}

export function orbitDetail(body, parked) {
  const sources = [], batches = []
  function collect(mesh) {
    if (!mesh.isMesh || mesh.isSkinnedMesh || mesh.material.transparent || mesh.material.map ||
        mesh.material.isShaderMaterial || mesh.morphTargetInfluences) return
    const source = mesh.geometry
    if (!source.index || source.index.count < 3000 || source.groups.length ||
        source.drawRange.start || Number.isFinite(source.drawRange.count) ||
        (!source.userData.indexedParts && mesh.parent !== parked)) return
    sources.push({ mesh, source })
  }
  body.traverseVisible(collect)
  parked.traverseVisible(collect)
  let timer, next = 0, enabled = false
  const idle = typeof requestIdleCallback === 'function' && typeof cancelIdleCallback === 'function'
  function prepare() {
    timer = undefined
    const start = performance.now()
    while (next < sources.length) {
      const { mesh, source } = sources[next++]
      const proxy = orbitGeometry(source)
      if (proxy) batches.push({ mesh, source, proxy })
      if (performance.now() - start > 4) break
    }
    schedule()
  }
  function schedule() {
    if (enabled && timer === undefined && next < sources.length)
      timer = idle ? requestIdleCallback(prepare, { timeout: 200 }) : setTimeout(prepare, 16)
  }
  function release() {
    if (timer !== undefined) {
      if (idle) cancelIdleCallback(timer)
      else clearTimeout(timer)
    }
    timer = undefined
    for (const { proxy } of batches) {
      // Three deletes GPU buffers by attribute identity. Release only the
      // second index, even if the owner has already been re-uploaded.
      for (const name in proxy.attributes) proxy.deleteAttribute(name)
      proxy.dispose()
    }
    batches.length = next = 0
    enabled = false
  }
  return {
    enable(active) {
      if (enabled === active) return
      if (!active) return release()
      enabled = true
      schedule()
    },
    // The camera looks toward the car. Use its closest possible depth so
    // the worst movement of a vertex projects to less than one pixel.
    fits(camera, bufferHeight) {
      const depth = camera.position.length() - 3.2
      return depth > maxShift * camera.projectionMatrix.elements[5] * bufferHeight * 0.5
    },
    show() {
      for (let i = 0; i < batches.length; i++) {
        const { mesh, source, proxy } = batches[i]
        if (mesh.geometry === source) mesh.geometry = proxy
      }
    },
    restore() {
      for (let i = 0; i < batches.length; i++) {
        const { mesh, source, proxy } = batches[i]
        if (mesh.geometry === proxy) mesh.geometry = source
      }
    },
    release,
  }
}
