import * as T from 'three'
import { tornRails } from './tornRails.js'
import { separation, sectionMatrix } from './shellFailure.js'

// Split only the remaining indexed surface. Bumper, glass and other pieces
// already released by the crush rig must never reappear on either half.
// Shared edges use the same crossing parameter for every UV, normal and
// morph channel, including through the distorted pillars and inner skins.
export function cutSheet(source, local, station) {
  const { position } = source.attributes
  const e = local.elements
  const dist = new Float32Array(position.count)
  let min = Infinity,
    max = -Infinity
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    const u = e[0] * x + e[4] * y + e[8] * z + e[12] - station
    const d =
      Math.abs(u) > 0.16
        ? u
        : u + 0.029 * Math.sin(57 * y + 19 * z) + 0.018 * Math.sin(93 * z - 21 * y)
    dist[i] = d
    min = Math.min(min, d)
    max = Math.max(max, d)
  }
  if (max <= 0) return [source, null]
  if (min >= 0) return [null, source]
  const index = source.index?.array
  const start = source.drawRange.start
  const end = Math.min(index?.length ?? position.count, start + source.drawRange.count)
  const sides = [[], []],
    intersections = []
  for (let i = start; i < end; i += 3) {
    const a = index ? index[i] : i,
      b = index ? index[i + 1] : i + 1,
      c = index ? index[i + 2] : i + 2
    const sa = +(dist[a] > 0),
      sb = +(dist[b] > 0),
      sc = +(dist[c] > 0)
    if (sa === sb && sa === sc) {
      sides[sa].push(a, b, c)
      continue
    }
    // Rotate the triangle to put its lone vertex first, preserving winding.
    const [v, j, k] = sb === sc ? [a, b, c] : sc === sa ? [b, c, a] : [c, a, b]
    const l = +(dist[v] > 0)
    const p = position.count + intersections.length
    for (const w of [j, k]) intersections.push([v, w, dist[v] / (dist[v] - dist[w])])
    sides[l].push(v, p, p + 1)
    sides[1 - l].push(p, j, k, p, k, p + 1)
  }
  return sides.map((indices) => {
    if (!indices.length) return null
    const g = new T.BufferGeometry()
    // Each side keeps only its own vertices, even for the large shared
    // body-paint batch. No extra parked or normal-speed model is retained.
    const key = new Int32Array(position.count + intersections.length).fill(-1)
    const vertices = []
    for (let i = 0; i < indices.length; i++) {
      const old = indices[i]
      if (key[old] === -1) key[old] = vertices.push(old) - 1
      indices[i] = key[old]
    }
    g.setIndex(indices)
    function pack(attr) {
      const { itemSize: n, array: data } = attr
      const values = new data.constructor(n * vertices.length)
      let j = 0
      for (const id of vertices) {
        if (id < position.count) {
          for (let k = 0; k < n; k++) values[j++] = data[id * n + k]
        } else {
          const [a, b, t] = intersections[id - position.count]
          for (let k = 0; k < n; k++) values[j++] = data[a * n + k] * (1 - t) + data[b * n + k] * t
        }
      }
      return new T.BufferAttribute(values, n, attr.normalized)
    }
    for (const [name, attr] of Object.entries(source.attributes)) g.setAttribute(name, pack(attr))
    for (const [name, attrs] of Object.entries(source.morphAttributes))
      g.morphAttributes[name] = attrs.map(pack)
    g.morphTargetsRelative = source.morphTargetsRelative
    return g
  })
}

export function tearShell({ body, wheels, occupants, dummy, shadow }, side, released) {
  const pieces = [new T.Group(), new T.Group()]
  pieces[0].name = 'Separated front structure'
  pieces[1].name = 'Separated rear structure'
  const rails = tornRails(side)
  pieces[0].add(rails.front)
  pieces[1].add(rails.rear)
  const owned = new Set(),
    meshes = []
  const local = new T.Matrix4(),
    inverse = new T.Matrix4()
  const hubs = wheels.children.map((hub) => ({
    hub,
    auto: hub.matrixAutoUpdate,
    rear: hub.position.x > 0,
  }))
  const shadows = pieces.map(() => {
    const patch = new T.Mesh(shadow.geometry, shadow.material.clone())
    patch.visible = false
    patch.rotation.copy(shadow.rotation)
    patch.scale.set(0.56, 0.94, 1)
    body.parent.add(patch)
    return patch
  })
  const shadowHome = shadow.visible
  let active = false,
    ready = false
  for (const piece of pieces) {
    piece.visible = false
    piece.matrixAutoUpdate = false
    body.add(piece)
  }
  function prepare() {
    // Build after the existing contact pulse finishes detaching components.
    // The copies share their source materials and live morph weights.
    body.traverseVisible((obj) => {
      if (!obj.isMesh || obj.isInstancedMesh || !obj.geometry.attributes.position) return
      let row,
        hideInCrushedCabin = false
      for (let node = obj; node !== body; node = node.parent) {
        if (node === released || node.userData.dummyRelease) return
        if (node.userData.labSection !== undefined) row = node.userData.labSection
        if (node.parent === occupants.root) row = node.name.startsWith('Rear') ? 1 : 0
        if (node === dummy.root && !obj.name.endsWith(' curtain')) row = 0
        if (
          node.name === 'engine-bay' ||
          node.name === 'Front structure' ||
          node.userData.panel === 'hood'
        ) {
          row = 0
          hideInCrushedCabin = true
        }
        if (node.userData.panel) row = /^(rear|hatch|tail)/i.test(node.userData.panel) ? 1 : 0
      }
      const { geometry } = obj
      local.multiplyMatrices(inverse, obj.matrixWorld)
      const pair =
        row === undefined
          ? cutSheet(geometry, local, side ? 0.3 : 0.25)
          : row
            ? [null, geometry]
            : [geometry, null]
      const copies = []
      pair.forEach((g, i) => {
        if (!g) return
        if (g !== geometry) owned.add(g)
        const copy = new T.Mesh(g, obj.material)
        copy.morphTargetInfluences = obj.morphTargetInfluences
        copy.layers.mask = obj.layers.mask
        copy.renderOrder = obj.renderOrder
        copy.matrixAutoUpdate = false
        copy.frustumCulled = false
        copy.name = obj.name
        copy.userData = { hideInCrushedCabin }
        copies.push(copy)
        pieces[i].add(copy)
      })
      meshes.push({ obj, mask: obj.layers.mask, copies })
    })
    ready = true
  }

  function show(enabled) {
    if (active === enabled) return
    active = enabled
    for (const { obj, mask } of meshes) obj.layers.mask = active ? 0 : mask
    for (const p of [...pieces, ...shadows]) p.visible = active
    shadow.visible = active ? false : shadowHome
    for (const { hub, auto } of hubs) {
      hub.matrixAutoUpdate = active ? false : auto
      hub.updateMatrix()
    }
  }

  function update(test) {
    const f = separation(test)
    if (!f) return show(false)
    body.updateWorldMatrix(true, true)
    inverse.copy(body.matrixWorld).invert()
    if (!ready) prepare()
    show(true)
    for (const { obj, copies } of meshes) {
      local.multiplyMatrices(inverse, obj.matrixWorld)
      for (const copy of copies) {
        copy.matrix.copy(local)
        copy.visible = obj.visible
      }
    }
    for (const [i, piece] of pieces.entries()) {
      const transform = sectionMatrix(test, !!i)
      piece.matrix.copy(transform)
      piece.matrixWorldNeedsUpdate = true
      const patch = shadows[i]
      patch.position.set(i ? 1.17 : side ? -1 : -0.12, 0, 0).applyMatrix4(transform)
      patch.position.y = shadow.position.y
      patch.rotation.z = Math.atan2(transform.elements[8], transform.elements[10])
      patch.material.opacity = shadow.material.opacity * 0.82
      const edges = i ? rails.rear : rails.front
      edges.visible = f > 0.035
      edges.scale.x = Math.min(1, f * 6.5)
      edges.position.x = (side ? 0.3 : 0.42) * (1 - edges.scale.x)
    }
    for (const { hub, rear } of hubs) {
      hub.updateMatrix()
      hub.matrix.premultiply(pieces[+rear].matrix)
    }
  }
  function dispose() {
    show(false)
    for (const mesh of shadows) {
      mesh.removeFromParent()
      mesh.material.dispose()
    }
    for (const g of owned) g.dispose()
    for (const piece of pieces) piece.removeFromParent()
    rails.dispose()
  }
  return { update, dispose }
}
