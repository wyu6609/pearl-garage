import { BufferAttribute, StaticDrawUsage } from 'three'

// Compare raw float bits, including signed zero. In particular a seam can
// have identical positions but different normals, UVs or paint shading.
function bits(array) {
  return array instanceof Float32Array
    ? new Uint32Array(array.buffer, array.byteOffset, array.length)
    : array
}

function sameVertex(xyz, attributes, i, j) {
  const x = i * 3, y = j * 3
  if (xyz[x] !== xyz[y] || xyz[x + 1] !== xyz[y + 1] || xyz[x + 2] !== xyz[y + 2]) return false
  for (let a = 0; a < attributes.length; a++) {
    const { values, size } = attributes[a]
    for (let k = 0; k < size; k++)
      if (values[i * size + k] !== values[j * size + k]) return false
  }
  return true
}

function mapVertices(position, attributes, ranges, largest) {
  const xyz = bits(position.array)
  const extra = attributes.filter(({ name }) => name !== 'position')
  // The table only needs space for the largest piece. Store the original
  // vertex offset plus one so earlier ranges count as empty without a clear.
  const slots = new Uint32Array(2 ** Math.ceil(Math.log2(largest * 2)))
  const mask = slots.length - 1
  const Index = position.count > 65535 ? Uint32Array : Uint16Array
  const index = new Index(position.count)
  const ends = new Uint32Array(ranges.length)
  let count = 0
  let first = 0
  for (let p = 0; p < ranges.length; p++) {
    const end = ranges[p].end
    for (let i = first; i < end; i++) {
      const j = 3 * i
      const hash =
        Math.imul(xyz[j], 73856093) ^
        Math.imul(xyz[j + 1], 19349663) ^
        Math.imul(xyz[j + 2], 83492791)
      let slot = (hash ^ (hash >>> 16)) & mask
      while (slots[slot] > first && !sameVertex(xyz, extra, i, slots[slot] - 1))
        slot = (slot + 1) & mask
      if (slots[slot] > first) index[i] = index[slots[slot] - 1]
      else {
        slots[slot] = i + 1
        index[i] = count++
      }
    }
    ends[p] = count
    first = end
  }
  return { count, index, ends }
}

function gather(index, out, values, size) {
  let next = 0
  for (let i = 0; i < index.length; i++) {
    if (index[i] !== next) continue
    for (let k = 0; k < size; k++) out[next * size + k] = values[i * size + k]
    next++
  }
}

// Run once on a new, flat batch before its first upload. The index stream
// retains the original face order. Never weld across a part boundary, even
// if the parts are flush, since they can travel independently in inspection.
export function indexGeometry(geometry, pieces = geometry.userData.pieces) {
  const { position } = geometry.attributes
  if (
    geometry.index || !position || position.itemSize !== 3 ||
    !(position.array instanceof Float32Array) || position.count < 6 ||
    Object.keys(geometry.morphAttributes).length
  ) return geometry

  const attributes = []
  let stride = 0
  for (const [name, attr] of Object.entries(geometry.attributes)) {
    if (
      attr.isInterleavedBufferAttribute || attr.isInstancedBufferAttribute ||
      attr.isFloat16BufferAttribute || attr.usage !== StaticDrawUsage ||
      attr.count !== position.count || attr.array instanceof Float64Array
    ) return geometry
    attributes.push({ name, attr, values: bits(attr.array), size: attr.itemSize })
    stride += attr.itemSize * attr.array.BYTES_PER_ELEMENT
  }

  const ranges = pieces ?? [{ end: position.count }]
  let largest = 0, first = 0
  for (const { end } of ranges) {
    if (!Number.isInteger(end) || end < first || end % 3) return geometry
    largest = Math.max(largest, end - first)
    first = end
  }
  if (first !== position.count) return geometry

  const { count, index, ends } = mapVertices(position, attributes, ranges, largest)
  const indexBytes = count > 65535 ? 4 : 2
  if ((position.count - count) * stride <= position.count * indexBytes) return geometry

  // New IDs appear in ascending order. Gather once without retaining a
  // second lookup table or a view into the old, larger backing buffer.
  for (const { name, attr, values, size } of attributes) {
    const array = new attr.array.constructor(count * size)
    const out = bits(array)
    gather(index, out, values, size)
    const packed = new BufferAttribute(array, size, attr.normalized)
    packed.name = attr.name
    packed.gpuType = attr.gpuType
    geometry.setAttribute(name, packed)
  }
  const indices = indexBytes < index.BYTES_PER_ELEMENT ? new Uint16Array(index) : index
  geometry.setIndex(new BufferAttribute(indices, 1))
  if (pieces) {
    geometry.userData = {
      ...geometry.userData,
      pieces: pieces.map((part, i) => ({ ...part, end: ends[i], until: part.end })),
      indexedParts: true,
    }
    geometry.computeBoundingSphere()
  }
  return geometry
}

export function indexParts(root) {
  root.traverse(({ isMesh, isInstancedMesh, geometry }) => {
    if (!isMesh || isInstancedMesh || geometry.index) return
    const pieces = geometry.userData.pieces
    if (pieces?.length && pieces.every((p) => 'assembly' in p && p.until == null)) {
      indexGeometry(geometry, pieces)
    }
  })
}

// Impact effects edit individual triangle corners. Expand only our own
// batches while those effects are active, then release the temporary GPU
// buffers after damage and window handlers have restored their inputs.
export function expandParts(root, releaseBuffers = false) {
  const expanded = new Map()
  const meshes = []
  root.traverse((mesh) => {
    const source = mesh.geometry
    if (!source?.userData.indexedParts) return
    let flat = expanded.get(source)
    if (!flat) {
      flat = source.toNonIndexed()
      flat.name = source.name
      flat.setDrawRange(source.drawRange.start, source.drawRange.count)
      const { indexedParts, pieces, ...info } = source.userData
      flat.userData = { ...info, pieces: pieces.map(({ until, ...part }) => ({ ...part, end: until })) }
      expanded.set(source, flat)
      // The CPU attributes stay intact for Park. Avoid retaining both GPU
      // copies for an entire crash session on memory-constrained devices.
      if (releaseBuffers) source.dispose()
    }
    meshes.push({ mesh, source })
    mesh.geometry = flat
  })
  return () => {
    for (const { mesh, source } of meshes) mesh.geometry = source
    for (const flat of expanded.values()) flat.dispose()
    meshes.length = 0
    expanded.clear()
  }
}
