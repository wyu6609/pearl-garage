import assert from 'node:assert/strict'
import test from 'node:test'
import {
  Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Raycaster, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeWheels } from '../pearlWheels.js'
import { makeExploded } from './exploded.js'
import { indexGeometry } from './indexedParts.js'

function panels(material, entries) {
  const pieces = []
  let end = 0
  const planes = entries.map(([assembly, x], i) => {
    const plane = new PlaneGeometry(0.7, 0.6, i + 3, 4).translate(x, 4, 0).toNonIndexed()
    pieces.push({ assembly, end: end += plane.attributes.position.count })
    return plane
  })
  const g = mergeGeometries(planes)
  g.userData.pieces = pieces
  indexGeometry(g)
  assert.equal(g.userData.indexedParts, true)
  return new Mesh(g, material)
}

test('indexed inspection splits interleaved sections, merges compatible finishes and preserves every face', () => {
  const paint = new MeshBasicMaterial()
  const first = panels(paint, [
    ['roofSkin', -4], ['inspectionBacking', -3], ['moonroof', -2], ['occlusion', -1], ['roofSkin', 0],
  ])
  const second = panels(paint, [['roofSkin', 2]])
  const rail = panels(new MeshBasicMaterial(), [['roofRailLeft', 4]])
  const mixed = panels(new MeshBasicMaterial(), [['windscreen', 5], ['pillarLiner', 6]])
  const sources = [first, second, rail, mixed]
  const expected = new Map()
  for (const source of sources) {
    source.position.z = 0.31
    source.rotation.y = 0.18
    const { geometry } = source
    let start = 0
    const flat = geometry.toNonIndexed().attributes.position.array
    for (const { assembly, until } of geometry.userData.pieces) {
      if (!expected.has(assembly)) expected.set(assembly, [])
      expected.get(assembly).push(...flat.slice(start * 3, until * 3))
      start = until
    }
  }
  const view = makeExploded(sources, new Group())
  const active = view.root.children.filter(m => m.material === paint || m.material === rail.material)
  const mixedBatch = view.root.children.find(m => m.material === mixed.material)
  assert.ok(mixedBatch.geometry.morphAttributes.position, 'different paths require per-vertex motion')
  assert.equal(active.length, 3)
  for (const mesh of active) {
    const g = mesh.geometry
    assert.ok(g.index)
    assert.equal(g.morphAttributes.position, undefined, 'one path only needs a mesh translation')
    assert.deepEqual([...g.toNonIndexed().attributes.position.array], expected.get(mesh.name))
    let firstIndex = 0
    for (const { first, end, until } of mesh.userData.ranges) {
      const span = g.index.array.subarray(firstIndex, until)
      assert.ok(span.length && span.every(i => first <= i && i < end))
      firstIndex = until
    }
    assert.equal(firstIndex, g.index.count)
  }
  const camera = new PerspectiveCamera(18, 1.5)
  const point = new Vector3()
  for (const amount of [0, 0.42, 1, 0]) {
    view.frame(camera, Math.PI / 2, 0, 1, { mode: 'roofSkin', amount })
    camera.updateMatrixWorld(true)
    view.root.updateMatrixWorld(true)
    for (const mesh of active) {
      for (const range of mesh.userData.ranges) {
        const source = new Vector3().fromBufferAttribute(mesh.geometry.attributes.position, range.first)
        source.applyMatrix4(first.matrixWorld).addScaledVector(new Vector3(...range.offset), amount)
        mesh.getVertexPosition(range.first, point).applyMatrix4(mesh.matrixWorld)
        assert.ok(point.distanceTo(source) < 1e-7)
        range.bounds.getCenter(point).addScaledVector(new Vector3(...range.offset), amount).project(camera)
        assert.equal(view.pick(camera, point.x, point.y), range.name)
        assert.deepEqual(mesh.geometry.drawRange, { start: 0, count: Infinity })
      }
    }
  }
  const shared = active.find(m => m.material === rail.material).geometry
  const original = rail.geometry.attributes.position
  const index = rail.geometry.index
  assert.equal(shared.attributes.position, original)
  assert.equal(shared.index, index)
  let disposed = 0
  shared.addEventListener('dispose', () => {
    disposed++
    assert.equal(shared.index, null)
    assert.deepEqual(shared.attributes, {})
  })
  view.dispose()
  assert.equal(disposed, 1)
  assert.equal(rail.geometry.attributes.position, original)
  assert.equal(rail.geometry.index, index)
})

test('posed bounds and picks follow orbit, aspect, subsystem and reversible wheel travel', t => {
  const view = makeExploded([], makeWheels())
  t.after(() => view.dispose())
  const camera = new PerspectiveCamera()
  const point = new Vector3()
  const ray = new Raycaster()
  for (const mode of ['engineCore', 'frontWheel', 'battery', 'rearWheel']) {
    for (const [amount, angle, aspect] of [[0, 1, 1.5], [0.45, 1, 1.5], [1, 1, 1.5],
      [1, 1, 0.5], [1, 1.46, 0.5], [0, 1, 1.5]]) {
      camera.aspect = aspect
      view.frame(camera, angle, 0.27, 1, { mode, amount })
      camera.updateMatrixWorld(true)
      view.root.updateMatrixWorld(true)
      const active = view.root.children.filter(m => m.visible && m.userData.ranges)
      assert.ok(active.length)
      for (const mesh of active) {
        const g = mesh.geometry
        assert.ok(mesh.frustumCulled && g.boundingSphere)
        if (mesh.name === 'wheels') assert.equal(g.morphAttributes.position, undefined)
        if (mesh.name === 'engine') {
          assert.ok(g.attributes.normal.normalized && g.attributes.normal.array instanceof Int16Array)
          assert.ok(g.attributes.color.normalized && g.attributes.color.array instanceof Uint16Array)
        }
        for (let i = 0; i < g.attributes.position.count; i += 43) {
          mesh.getVertexPosition(i, point)
          assert.ok(g.boundingSphere.distanceToPoint(point) < 1e-6)
          point.applyMatrix4(mesh.matrixWorld).project(camera)
          assert.ok(Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) <= 1)
        }
      }
      const target = active[0]
      target.getVertexPosition(0, point).applyMatrix4(target.matrixWorld).project(camera)
      ray.setFromCamera(point, camera)
      const hit = ray.intersectObjects(active, false)[0]
      const expected = hit?.object.userData.ranges.find(p => p.until > hit.faceIndex * 3)
      assert.equal(view.pick(camera, point.x, point.y), expected?.name ?? null)
    }
  }
})
