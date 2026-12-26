import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferAttribute, BoxGeometry, Float32BufferAttribute, Mesh, Texture } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { batchParts, makeKit } from './parts.js'
import { finishSurface, shape } from './surface.js'

test('mixed body batches match expanded triangle order, shading, custom attributes and part ranges', () => {
  const { body, m, grid } = makeKit()
  const panel = grid(m.paint, 8, 4, (u, v) => [u * 3.8 - 1.9, 1 + v * 0.08, u * 0.91])
  panel.userData.assembly = 'panel'
  const trim = new Mesh(new BoxGeometry(0.17, 0.025, 0.06).toNonIndexed(), m.paint)
  trim.userData.assembly = 'trim'
  trim.position.set(2.17, 1.06, 0.23)
  trim.rotation.z = 0.25
  body.add(trim)
  body.updateMatrixWorld(true)
  const reference = body.children.map((mesh) => {
    const { geometry } = mesh
    const disc = new Float32Array(geometry.attributes.position.count * 2)
    for (let i = 0; i < disc.length; i++) disc[i] = i / disc.length
    geometry.setAttribute('disc', new BufferAttribute(disc, 2))
    const copy = geometry.clone().applyMatrix4(mesh.matrixWorld)
    finishSurface(copy, mesh.material)
    copy.deleteAttribute('uv')
    return copy.index ? copy.toNonIndexed() : copy
  })
  const expected = mergeGeometries(reference)
  const [mesh] = batchParts(body).children
  assert.equal(mesh.material, m.paint)
  const result = mesh.geometry
  assert.equal(result.index, null)
  assert.deepEqual(result.userData.pieces, [
    { assembly: 'panel', end: reference[0].attributes.position.count },
    { assembly: 'trim', end: expected.attributes.position.count },
  ])
  for (const key of ['position', 'normal', 'color', 'disc']) {
    const attr = result.attributes[key]
    assert.equal(attr.itemSize, expected.attributes[key].itemSize)
    assert.equal(attr.normalized, expected.attributes[key].normalized)
    assert.deepEqual(attr.array, expected.attributes[key].array)
  }
})

test('interior fast path agrees with full shaping at both taper and wheel arch boundaries', () => {
  const { m, body, mesh } = makeKit()
  const points = []
  for (const x of [-1.581, -1.58, -1.579, 0.15, 1.569, 1.57, 1.571])
    for (const z of [-0.741, -0.74, -0.739, 0.739, 0.74, 0.741]) points.push([x, 1.17, z])
  const source = mesh(m.dark, points, points.map((_, i) => i))
  const expected = new Float32BufferAttribute(points.flatMap((p) => shape(...p.map(Math.fround))), 3)
  const map = m.gloss.clone()
  map.map = new Texture()
  const mapped = mesh(map, points.slice(0, 3), [0, 1, 2])
  batchParts(body)
  assert.equal(source.parent, null)
  assert.ok(mapped.geometry.attributes.normal)
  assert.equal(mapped.parent, body)
  const merged = body.children.find((part) => part.material === m.dark)
  assert.deepEqual(merged.geometry.attributes.position.array, expected.array)
})
