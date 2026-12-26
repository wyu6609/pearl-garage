// Dimensions are in metres. The nose points down -X, with Y up.
import * as T from 'three'
import { finishSurface } from './surface.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

export const mix = (a, b, t) => a + (b - a) * t
export function at(x, points) {
  if (x <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [end, b] = points[i],
      [start, a] = points[i - 1]
    if (x <= end) return mix(a, b, (x - start) / (end - start))
  }
  return points.at(-1)[1]
}
export const samples = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
const standard = (color, metalness = 0.1, roughness = 0.36, extra = {}) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide, ...extra })

// Gloss-black overlays for the body emblems.
export const badgeFinish = () =>
  standard(0x202123, 0.08, 0.14, { name: 'gloss-black-badges', envMapIntensity: 2.45 })

export function makeKit() {
  const body = new T.Group()
  const section = (name, build) => {
    const first = body.children.length
    build()
    for (let n = first; n < body.children.length; n++) body.children[n].userData.panel = name
  }
  const assembly = (id, build) => {
    const first = body.children.length
    build()
    for (let i = first; i < body.children.length; i++) body.children[i].userData.assembly ??= id
  }
  const m = {
    paint: standard(0xebebea, 0.34, 0.265, { name: 'pearl-paint', vertexColors: true }),
    gloss: standard(0x151617, 0.31, 0.135),
    visor: standard(0x090b0f, 0.14, 0.105, { name: 'gloss-black-rain-guards', envMapIntensity: 1.3 }),
    dark: standard(0x212328, 0.18, 0.47),
    black: standard(0x090a0e, 0.05, 0.64),
    smoke: standard(0x191d24, 0.35, 0.21),
    window: standard(0x23272e, 0.24, 0.17, { envMapIntensity: 1.28 }),
    chrome: standard(0xe3e4e5, 0.56, 0.18),
    mirror: standard(0x737881, 0.77, 0.12),
    metal: standard(0xc2c4c7, 0.85, 0.225),
    gunmetal: standard(0x585d65, 0.76, 0.29),
    led: standard(0xedfaff, 0.25, 0.12, { emissive: 0xcfe6ff, emissiveIntensity: 0.65 }),
    red: standard(0xc20e1b, 0.32, 0.2, { emissive: 0x720304 }),
    ruby: standard(0x630817, 0.26, 0.21),
    badge: badgeFinish(),
    badgeInset: standard(0x050507, 0.66, 0.47, { envMapIntensity: 0.31 }),
    amber: standard(0xf4770c, 0.25, 0.25),
    seam: standard(0x383b40, 0.13, 0.49),
  }
  // A separate lit layer over the existing lenses leaves all of the smoked
  // optics untouched between flashes. Batch front and rear by vehicle side.
  const turn = (side) =>
    standard(0x7b2c00, 0.16, 0.24, {
      emissive: 0xff9005,
      emissiveIntensity: 1.45,
      userData: { turnSide: side, emitters: [] },
      visible: false,
    })
  m.turn = { 1: turn(1), '-1': turn(-1) }
  const add = (geometry, material) => {
    const mesh = new T.Mesh(geometry, material)
    body.add(mesh)
    return mesh
  }
  const mesh = (mat, points, indices) => {
    const geo = new T.BufferGeometry()
    const xyz = new Float32Array(points.length * 3)
    for (let i = 0; i < points.length; i++) {
      const point = points[i]
      xyz[3 * i] = point[0]
      xyz[3 * i + 1] = point[1]
      xyz[3 * i + 2] = point[2]
    }
    geo.setAttribute('position', new T.BufferAttribute(xyz, 3))
    geo.setIndex(indices)
    // Only mapped parts bypass the final surface and normal pass.
    if (mat.map) geo.computeVertexNormals()
    return add(geo, mat)
  }
  const patch = (mat, pts) => {
    const normal = new T.Vector3()
    const points = pts.map((p) => new T.Vector3(...p))
    for (let i = 0; i < points.length; i++)
      normal.add(new T.Vector3().crossVectors(points[i], points[(i + 1) % points.length]))
    const abs = normal.toArray().map(Math.abs),
      axis = abs.indexOf(Math.max(...abs))
    const polygon = pts.map((p) => new T.Vector2(p[(axis + 1) % 3], p[(axis + 2) % 3]))
    return mesh(mat, pts, T.ShapeUtils.triangulateShape(polygon, []).flat())
  }
  // Join closed sections with a shared wrap seam, keeping the caps sharp.
  const loft = (finish, rows, mirrored = false) => {
    const n = rows[0].length
    const faces = []
    for (let r = 1; r < rows.length; r++) {
      for (let j = 0; j < n; j++) {
        const a = (r - 1) * n + j
        const b = (r - 1) * n + ((j + 1) % n)
        // Match triangle diagonals on both halves of a crowned surface.
        if (mirrored && r < rows.length / 2) faces.push(a, a + n, b + n, a, b + n, b)
        else faces.push(a, a + n, b, b, a + n, b + n)
      }
    }
    mesh(finish, rows.flat(), faces)
    patch(finish, rows[0])
    patch(finish, rows.at(-1))
  }
  const strip = (mat, a, b) => {
    const n = a.length,
      idx = []
    for (let i = 0; i < n - 1; i++) idx.push(i, i + n, i + 1, i + 1, i + n, i + n + 1)
    return mesh(mat, [...a, ...b], idx)
  }
  const grid = (mat, n, k, f) => {
    const pts = [],
      ids = []
    for (let j = 0; j <= k; j++)
      for (let i = 0; i <= n; i++) {
        pts.push(f(i / n, j / k))
        const l = j * (n + 1) + i
        if (i < n && j < k) ids.push(l, l + 1, l + n + 1, l + n + 1, l + 1, l + n + 2)
      }
    return mesh(mat, pts, ids)
  }
  // Keep creases intentional by separating bands along the stamped panel edges.
  const bands = (mat, rows, n, fn) => {
    for (let i = 1; i < rows.length; i++)
      strip(
        mat,
        samples(n, (t) => fn(rows[i - 1], t)),
        samples(n, (t) => fn(rows[i], t)),
      )
  }
  const line = (mat, pts, r = 0.004) => {
    const curve = new T.CurvePath()
    for (let i = 1; i < pts.length; i++)
      curve.add(new T.LineCurve3(new T.Vector3(...pts[i - 1]), new T.Vector3(...pts[i])))
    return add(
      new T.TubeGeometry(
        curve,
        Math.max(6, Math.min(128, Math.ceil(curve.getLength() / 0.013))),
        r,
        6,
        false,
      ),
      mat,
    )
  }
  const box = (mat, xyz, dims, bevel = 0.002) => {
    const unit = add(bevel ? new RoundedBoxGeometry(...dims, 2, bevel) : new T.BoxGeometry(...dims), mat)
    unit.position.set(...xyz)
    return unit
  }
  const oval = (mat, xyz, radii) => {
    const unit = add(new T.SphereGeometry(1, 32, 16), mat)
    unit.scale.set(...radii)
    unit.position.set(...xyz)
    return unit
  }
  const emblem = (x, y, k = 1, s = -1) => {
    // A satin recess separates the polished ovals in the black-on-black emblem.
    oval(m.badgeInset, [x, y, 0], [0.018 * k, 0.063 * k, 0.093 * k])
    oval(m.badgeInset, [x + s * 0.009 * k, y, 0], [0.012 * k, 0.057 * k, 0.086 * k])
    for (const [r, h, dy, innerR, innerH, offset] of [
      [0.088, 0.059, 0, 0.08, 0.051, 0.001],
      [0.023, 0.051, -0.001, 0.014, 0.037, 0],
      [0.065, 0.022, 0.025, 0.055, 0.014, 0.003],
    ]) {
      const loop = (r, h, dy, depth) =>
        samples(48, (t) => {
          const z = r * Math.cos(t * 2 * Math.PI),
            v = dy + h * Math.sin(t * 2 * Math.PI)
          return [
            x + s * k * (0.025 + depth - 0.009 * ((z / 0.088) ** 2 + (v / 0.059) ** 2)),
            y + k * v,
            k * z,
          ]
        })
      // Roll the outer and inner edges to pick up narrow moving reflections.
      const rows = [
        loop(r, h, dy, -0.006),
        loop(r, h, dy, 0),
        loop(r - 0.0012, h - 0.0012, dy, 0.0014),
        loop(innerR, innerH, dy + offset, 0.002),
        loop(innerR - 0.001, innerH - 0.001, dy + offset, 0.0008),
        loop(innerR - 0.001, innerH - 0.001, dy + offset, -0.006),
      ]
      for (let i = 1; i < rows.length; i++) strip(m.badge, rows[i - 1], rows[i])
    }
  }
  return { m, body, mesh, patch, loft, strip, grid, bands, line, oval, box, emblem, section, assembly }
}

// Expand the indexed triangle stream straight into the combined buffers.
// Calling toNonIndexed on each source first would hold a full second copy
// of the body and thousands of temporary geometries until the merge ends.
function mergeParts(batch) {
  const layout = batch[0].attributes
  const names = Object.keys(layout)
  const compatible = (attributes) => {
    if (Object.keys(attributes).length !== names.length) return false
    for (const name of names) {
      const a = attributes[name], b = layout[name]
      if (!a || a.isInterleavedBufferAttribute || a.itemSize !== b.itemSize ||
          a.normalized !== b.normalized || a.array.constructor !== b.array.constructor) return false
    }
    return true
  }
  let count = 0
  for (const geometry of batch) {
    const attributes = geometry.attributes
    if (Object.keys(geometry.morphAttributes).length || !compatible(attributes)) {
      return mergeGeometries(batch.map((g) => g.index ? g.toNonIndexed() : g))
    }
    count += geometry.index?.count ?? attributes.position.count
  }
  const merged = new T.BufferGeometry()
  for (const name of names) {
    const { array, itemSize, normalized } = layout[name]
    const dst = new array.constructor(count * itemSize)
    let offset = 0
    for (const geometry of batch) {
      const src = geometry.attributes[name].array
      const indices = geometry.index?.array
      if (!indices) {
        dst.set(src, offset)
        offset += src.length
        continue
      }
      for (let i = 0; i < indices.length; i++) {
        const first = itemSize * indices[i]
        for (let k = 0; k < itemSize; k++) dst[offset++] = src[first + k]
      }
    }
    merged.setAttribute(name, new T.BufferAttribute(dst, itemSize, normalized))
  }
  return merged
}

// Batch rigid trim pieces once. This keeps GPU work proportional to the
// number of finishes, even for the mesh grille and light assemblies.
function batchGroup(body) {
  const groups = new Map()
  const fenders = []
  body.updateMatrixWorld(true)
  for (const obj of body.children) {
    if (!obj.isMesh || obj.material.map) continue
    // The final surface regenerates normals in body space. Transforming
    // primitive normals first would throw away a full pass over the mesh.
    if (obj.geometry.attributes.tangent) obj.geometry.applyMatrix4(obj.matrixWorld)
    else obj.geometry.attributes.position.applyMatrix4(obj.matrixWorld)
    finishSurface(obj.geometry, obj.material)
    if (!groups.has(obj.material)) groups.set(obj.material, [])
    if (obj.geometry.userData.fender) {
      obj.geometry.deleteAttribute('normal')
      fenders.push(obj)
      continue
    }
    const geo = obj.geometry
    geo.deleteAttribute('uv')
    geo.userData.assembly = obj.userData.assembly
    groups.get(obj.material).push(geo)
  }
  // Join only the matching vertices of the fixed fender sheets. Moving
  // panels and deliberate creases keep their independent edge normals.
  if (fenders.length) {
    const sheets = mergeGeometries(fenders.map((obj) => obj.geometry))
    const sheet = mergeVertices(sheets, 1e-5)
    sheet.computeVertexNormals()
    // Vertex welding smooths shared seams but preserves triangle order.
    // Carry the original sheet boundaries through the final indexed join.
    sheet.userData.panels = fenders.map(({ geometry, userData }) => ({
      count: geometry.index?.count ?? geometry.attributes.position.count,
      assembly: userData.assembly,
    }))
    groups.get(fenders[0].material).push(sheet)
    sheets.dispose()
  }
  for (const obj of [...body.children]) {
    if (obj.isMesh && !obj.material.map) {
      body.remove(obj)
      if (obj.geometry.userData.fender) obj.geometry.dispose()
    }
  }
  for (const [mat, batch] of groups) {
    const finalGeometry = mergeParts(batch)
    // Preserve part boundaries without adding draw calls to the garage.
    // The inspection view can separate a panel from its glass or hardware
    // even when both use the same finish as the rest of the car.
    let end = 0
    const pieces = (finalGeometry.userData.pieces = [])
    for (const g of batch) {
      if (g.userData.panels) {
        for (const { count, assembly } of g.userData.panels)
          pieces.push({ end: (end += count), assembly })
      } else {
        end += g.index?.count ?? g.attributes.position.count
        pieces.push({ end, assembly: g.userData.assembly })
      }
    }
    body.add(new T.Mesh(finalGeometry, mat))
    for (const geom of batch) geom.dispose()
  }
  return body
}

// Keep each moving panel in body coordinates until the surface shaping has
// finished. The nested group then offsets the panel to its real hinge axis.
export function batchParts(body) {
  const panels = new Map()
  for (const child of [...body.children]) {
    const name = child.userData.panel
    if (!name) continue
    if (!panels.has(name)) panels.set(name, new T.Group())
    panels.get(name).add(child)
  }
  batchGroup(body)
  for (const [name, geometry] of panels) {
    const hinge = new T.Group()
    hinge.name = name
    hinge.userData.panel = name
    hinge.add(batchGroup(geometry))
    body.add(hinge)
  }
  return body
}
