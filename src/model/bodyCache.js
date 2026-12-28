import { BufferAttribute, BufferGeometry, Matrix4, Quaternion } from 'three'
import { prepareMotionBounds } from './mechanics.js'

const closed = new Quaternion()

// At idle, walk the closed pose locally. The user may be orbiting the car
// or moving a door. Neither its pose nor its visible trim should change.
export function bodySources(parts, equipment, trimSources) {
  const trim = trimSources && new Set(trimSources)
  const all = []
  for (const unit of parts) {
    const kind = unit.name === 'engine-bay' ? 'bay' : (unit.userData.panel ?? unit.userData.assembly)
    function visit(node, parent) {
      if (!node.visible && !(trim && (trim.has(node) || (unit === node && kind === 'bay')))) return
      let pose
      if (trim) {
        const rotation = unit === node && unit.userData.panel ? closed : node.quaternion
        pose = node.matrixAutoUpdate
          ? new Matrix4().compose(node.position, rotation, node.scale)
          : node.matrix.clone()
        if (parent) pose.premultiply(parent)
      }
      if (node.isMesh && node.material.visible && !equipment.has(node)) {
        if (!pose) {
          node.updateWorldMatrix(true, false)
          pose = node.matrixWorld.clone()
        }
        all.push({ mesh: node, kind, pose })
      }
      for (const child of node.children) visit(child, pose)
    }
    visit(unit)
  }
  return all
}

// Compare actual source buffers (including replacements and in-place updates),
// piece boundaries and poses. Paint color and light intensity remain live.
function signature(material, sources) {
  const key = [material.name, !!material.map]
  for (const { mesh, kind, pose } of sources) {
    const { geometry: g } = mesh
    key.push(mesh.id, mesh.name, kind, mesh.userData.assembly, ...pose.elements,
      g.id, g.userData.indexedParts, g.index, g.index?.array, g.index?.version)
    for (const [name, a] of Object.entries(g.attributes))
      key.push(name, a, a.array, a.version, a.itemSize, a.normalized)
    for (const p of g.userData.pieces ?? []) key.push(p.end, p.until, p.assembly)
  }
  return key
}

// Only the unrendered CPU templates survive leaving inspection. Each visit
// owns its WebGL resources. Intact Park buffers keep their original identity
// so the viewer can share them and detach them again before disposal.
function instantiate(template) {
  const g = new BufferGeometry()
  const borrowed = template.userData.borrowed
  const attribute = a => new BufferAttribute(a.array, a.itemSize, a.normalized)
  for (const [name, a] of Object.entries(template.attributes))
    g.setAttribute(name, borrowed ? a : attribute(a))
  if (template.index) g.setIndex(borrowed ? template.index : attribute(template.index))
  g.userData = { ...template.userData }
  g.morphTargetsRelative = template.morphTargetsRelative
  if (template.morphAttributes.position)
    g.morphAttributes.position = template.morphAttributes.position.map(attribute)
  g.boundingSphere = template.boundingSphere.clone()
  return g
}

export function* cachedBody(all, cache, output, buildPanels) {
  const finishes = new Map(), separate = []
  for (const source of all) {
    const { material, userData } = source.mesh
    if (material.transparent || material.transmission || material.isShaderMaterial ||
        userData.trailPart || userData.sportPart) {
      separate.push(source)
      continue
    }
    if (!finishes.has(material.id)) finishes.set(material.id, [])
    finishes.get(material.id).push(source)
  }
  // Keep at most one entry per current stock finish, regardless of how
  // many times the model is changed or inspection is reopened.
  for (const id of cache.keys()) if (!finishes.has(id)) cache.delete(id)
  if (output) yield* buildPanels(separate, output)
  for (const [id, sources] of finishes) {
    if (!sources.some(({ mesh }) => mesh.geometry.userData.indexedParts)) {
      cache.delete(id)
      if (output) yield* buildPanels(sources, output)
      continue
    }
    const material = sources[0].mesh.material
    const key = signature(material, sources)
    let entry = cache.get(id)
    if (!entry || key.length !== entry.key.length || key.some((v, i) => v !== entry.key[i])) {
      const batches = []
      yield* buildPanels(sources, (section, g, mat, pieces, pose, rigid) => {
        prepareMotionBounds(section, g, pieces, pose, rigid)
        batches.push({ section, g, pieces, pose, rigid })
      })
      entry = { key, batches }
      cache.set(id, entry)
    }
    if (output) {
      for (const { section, g, pieces, pose, rigid } of entry.batches) {
        const ranges = pieces.map(p => ({ ...p, bounds: p.bounds.clone(), offset: p.offset.slice() }))
        output(section, instantiate(g), material, ranges, pose, rigid)
      }
    }
  }
}
