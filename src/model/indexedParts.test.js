import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BufferAttribute, DynamicDrawUsage, Group, Mesh, PerspectiveCamera, PlaneGeometry, Raycaster, Vector3,
} from 'three'
import { indexGeometry, indexParts, expandParts } from './indexedParts.js'
import { batchParts, makeKit } from './parts.js'
import { cabinDoorAt } from './cabinDoors.js'

function sameTriangles(before, after) {
  for (const [name, attr] of Object.entries(before.attributes)) {
    const copy = after.attributes[name]
    assert.equal(copy.normalized, attr.normalized)
    assert.equal(copy.itemSize, attr.itemSize)
    assert.deepEqual(copy.array, attr.array)
  }
}

test('rigid trim keeps every face, original vertex attributes and independent part ranges', () => {
  const kit = makeKit()
  for (const name of ['doorSkin', 'mirror']) {
    kit.assembly(name, () => kit.grid(kit.m.paint, 12, 6, (u, v) => [u, v, 0.2]))
  }
  const root = batchParts(kit.body)
  const mesh = root.children[0]
  const original = mesh.geometry.clone()
  const ray = new Raycaster(new Vector3(0.37, 0.29, 2), new Vector3(0, 0, -1))
  const hits = () => ray.intersectObject(mesh).map(({ faceIndex }) => faceIndex)
  const faces = hits()
  assert.equal(faces.length, 2)
  indexParts(root)
  const g = mesh.geometry
  assert.equal(g.userData.indexedParts, true)
  assert.equal(g.index.count, original.attributes.position.count)
  assert.deepEqual(hits(), faces)
  assert.ok(Number.isFinite(g.boundingSphere.radius))
  sameTriangles(original, g.toNonIndexed())
  const [left, right] = g.userData.pieces
  assert.equal(left.until, original.userData.pieces[0].end)
  assert.equal(right.until, original.userData.pieces[1].end)
  assert.equal(right.end, g.attributes.position.count)
  assert.ok(right.end < right.until / 2)
  assert.ok(g.index.array.slice(0, left.until).every((i) => i < left.end))
  assert.ok(g.index.array.slice(left.until).every((i) => i >= left.end))
  assert.deepEqual(
    faces.map((face) => g.userData.pieces.find((p) => p.until > face * 3).assembly),
    ['doorSkin', 'mirror'],
  )
})

test('exact matching preserves sharp edges, tiny gaps, paint, UVs and custom attributes', () => {
  const g = new PlaneGeometry(1, 1, 6, 6).toNonIndexed()
  const { position, normal, uv } = g.attributes
  const paint = new BufferAttribute(new Uint8Array(position.count * 3), 3, true)
  const custom = new BufferAttribute(new Float32Array(position.count), 1)
  g.setAttribute('color', paint)
  g.setAttribute('custom', custom)
  position.setZ(3, 1e-8)
  normal.setY(9, -0)
  normal.setZ(15, -1)
  uv.setX(21, 0.037)
  paint.array[27 * 3] = 1
  custom.setX(33, 7)
  const before = g.clone()
  assert.equal(indexGeometry(g), g)
  assert.equal(g.userData.pieces, undefined)
  assert.ok(g.index.array instanceof Uint16Array)
  sameTriangles(before, g.toNonIndexed())
})

test('door and mirror taps stay distinct across indexed and flat versions of one finish', () => {
  const kit = makeKit()
  kit.section('frontLeft', () => {
    for (const [id, x] of [['doorCard', -0.8], ['mirror', 0]]) {
      kit.assembly(id, () => kit.grid(kit.m.dark, 8, 8, (u, v) => [x + 0.8 * u, v + 0.25, 0]))
    }
  })
  const root = batchParts(kit.body)
  root.updateMatrixWorld(true)
  const camera = new PerspectiveCamera(60, 1, 0.01, 10)
  camera.position.set(0, 0.75, 2)
  camera.updateMatrixWorld()
  function check() {
    for (const [x, expected] of [[-0.43, 'frontLeft'], [0.43, null]]) {
      const point = new Vector3(x, 0.59, 0).project(camera)
      assert.equal(cabinDoorAt(root, camera, point.x, point.y), expected)
    }
  }
  check()
  indexParts(root)
  check()
  const restore = expandParts(root)
  check()
  restore()
  check()
})

test('damage modes get editable flat buffers that release once and restore shared sources', () => {
  const root = new Group()
  const g = new PlaneGeometry(1, 1, 4, 4).toNonIndexed()
  g.name = 'Window'
  g.setDrawRange(3, 87)
  g.userData = { custom: 'shared', pieces: [{ end: 48, assembly: 'fixed' }, { end: 96, assembly: 'pane' }] }
  const before = g.clone()
  const a = new Mesh(g), b = new Mesh(g)
  b.visible = false
  root.add(a, b)
  indexParts(root)
  const index = g.index
  indexParts(root)
  assert.equal(g.index, index)
  let sourceDisposals = 0
  g.addEventListener('dispose', () => sourceDisposals++)
  for (let i = 0; i < 2; i++) {
    const restore = expandParts(root, i === 1)
    assert.equal(sourceDisposals, i)
    const flat = a.geometry
    assert.equal(flat, b.geometry)
    assert.equal(flat.index, null)
    assert.equal(flat.name, g.name)
    assert.deepEqual(flat.drawRange, before.drawRange)
    assert.deepEqual(flat.userData, before.userData)
    sameTriangles(before, flat)
    flat.attributes.position.setY(1, -8)
    let released = 0
    flat.addEventListener('dispose', () => released++)
    restore()
    restore()
    assert.equal(released, 1)
    assert.equal(a.geometry, g)
    assert.equal(b.geometry, g)
    sameTriangles(before, g.toNonIndexed())
  }
})

test('unrelated, animated, pre-indexed and incomplete batches stay untouched', () => {
  const root = new Group()
  const source = new PlaneGeometry(1, 1, 5, 5)
  const flat = () => source.toNonIndexed()
  const plain = flat(), dynamic = flat(), morph = flat(), incomplete = flat()
  for (const g of [source, dynamic, morph, incomplete]) {
    g.userData.pieces = [{ end: 150, assembly: 'trim' }]
  }
  dynamic.attributes.position.setUsage(DynamicDrawUsage)
  morph.morphAttributes.position = [morph.attributes.position.clone()]
  incomplete.userData.pieces[0].end = 147
  for (const g of [source, plain, dynamic, morph, incomplete]) root.add(new Mesh(g))
  const previous = root.children.map((m) => m.geometry.attributes.position)
  indexParts(root)
  const restore = expandParts(root)
  root.children.forEach(({ geometry }, i) => assert.equal(geometry.attributes.position, previous[i]))
  restore()
})

test('index width depends on the final vertex count and cannot wrap at 65535', () => {
  for (const [side, Type] of [[128, Uint16Array], [256, Uint32Array]]) {
    const g = new PlaneGeometry(1, 1, side, side).toNonIndexed()
    assert.ok(g.attributes.position.count > 65535)
    indexGeometry(g)
    assert.ok(g.index.array instanceof Type)
    assert.equal(g.attributes.position.count, (side + 1) ** 2)
    assert.equal(g.index.array.reduce((max, id) => Math.max(max, id), 0), g.attributes.position.count - 1)
  }
})
