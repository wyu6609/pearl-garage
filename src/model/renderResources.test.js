import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { makeWheels } from '../pearlWheels.js'
import { closedTrim, disposeTree, parkedWheels, releaseParkBuffers } from './renderResources.js'
import { batchParts, makeKit } from './parts.js'
import { indexParts } from './indexedParts.js'

test('only closed rigid trim shares a draw, with original hinges available to raycasts', () => {
  const kit = makeKit()
  const clear = kit.m.chrome.clone()
  clear.transparent = true
  for (const side of [-1, 1]) {
    kit.section(side > 0 ? 'frontLeft' : 'frontRight', () => {
      kit.box(kit.m.dark, [0, 0, side], [0.1, 0.1, 0.1])
      kit.box(clear, [0, 1, side], [0.1, 0.1, 0.1])
    })
  }
  const body = batchParts(kit.body)
  indexParts(body)
  const trim = closedTrim(body)
  assert.equal(trim.batches.children.length, 1)
  const [batch] = trim.batches.children
  const triangles = trim.sources.reduce((n, item) => n + item.geometry.index.count, 0)
  assert.equal(batch.geometry.index.count, triangles)
  assert.ok(batch.geometry.boundingSphere.radius > 1)
  trim.show(true)
  body.updateMatrixWorld()
  assert.ok(trim.sources.every((item) => !item.visible))
  const pick = new T.Raycaster(new T.Vector3(0, 0, 3), new T.Vector3(0, 0, -1))
  const [hit] = pick.intersectObjects(trim.sources, false)
  assert.equal(hit.object.parent.parent.userData.panel, 'frontLeft')
  trim.show(false)
  assert.ok(!trim.batches.visible && trim.sources.every((item) => item.visible))
})

test('the parked draws preserve all axle geometry, finishes, transforms and bounds', () => {
  const wheels = makeWheels()
  let original = 0
  wheels.traverseVisible((m) => {
    if (m.isMesh) original += m.geometry.index?.count ?? m.geometry.attributes.position.count
  })
  const parked = parkedWheels(wheels)
  const source = []
  wheels.traverseVisible((o) => { if (o.isMesh) source.push(o) })
  const matrix = new T.Matrix4()
  const sphere = new T.Sphere()
  assert.ok(parked.children.length < source.length / 2)
  let submitted = 0, vertices = 0
  for (const batch of parked.children) {
    assert.ok(batch.isInstancedMesh && batch.frustumCulled)
    submitted += batch.count * (batch.geometry.index?.count ?? batch.geometry.attributes.position.count)
    vertices += batch.count * batch.geometry.attributes.position.count
    if (batch.name === 'Caliper') assert.equal(batch.geometry.index, null)
    for (let i = 0; i < batch.count; i++) {
      batch.getMatrixAt(i, matrix)
      const index = source.findIndex((mesh) => mesh.geometry === batch.geometry &&
        mesh.material === batch.material &&
        mesh.matrixWorld.elements.every((value, n) => Math.abs(value - matrix.elements[n]) < 1e-6))
      assert.ok(index >= 0)
      source.splice(index, 1)
      sphere.copy(batch.geometry.boundingSphere).applyMatrix4(matrix)
      const bounds = batch.boundingSphere
      assert.ok(bounds.center.distanceTo(sphere.center) + sphere.radius <= bounds.radius + 1e-6)
    }
  }
  assert.equal(source.length, 0)
  assert.equal(submitted, original)
  assert.ok(vertices < 0.6 * original)
})

test('teardown releases shared buffers, arrays, lines and uniforms once, excluding borrowed targets', () => {
  const group = new T.Group()
  const texture = new T.Texture()
  const target = new T.WebGLRenderTarget(32, 32)
  const g = new T.PlaneGeometry()
  const basic = new T.MeshBasicMaterial({ map: texture, alphaMap: texture })
  const shader = new T.ShaderMaterial({
    uniforms: { maps: { value: [texture, target.texture] }, detail: { value: texture } },
  })
  const batch = new T.InstancedMesh(g, basic, 2)
  group.add(batch, new T.LineSegments(g, [basic, shader]), new T.Mesh(g, shader))
  const released = []
  for (const item of [batch, texture, target.texture, g, basic, shader])
    item.addEventListener('dispose', () => released.push(item))
  disposeTree(group)
  for (const item of [batch, texture, g, basic, shader])
    assert.equal(released.filter((obj) => obj === item).length, 1)
  assert.equal(released.length, 5)
  target.dispose()
})

test('removing equipment preserves the car plate, shared buffers and texture uniforms', () => {
  const car = new T.Group(), removed = new T.Group()
  const map = new T.Texture()
  const plate = new T.MeshBasicMaterial({ map })
  const shared = new T.PlaneGeometry()
  const unique = new T.BoxGeometry()
  const trim = new T.ShaderMaterial({ uniforms: { paint: { value: map } } })
  car.add(new T.Mesh(shared, plate))
  removed.add(new T.Mesh(unique, plate), new T.Mesh(shared, trim))
  const freed = []
  for (const asset of [map, plate, shared, unique, trim])
    asset.addEventListener('dispose', () => freed.push(asset))
  disposeTree(removed, car)
  assert.deepEqual(freed, [unique, trim])
  disposeTree(car)
  assert.equal(new Set(freed).size, 5)
})

test('inspection evicts only unused garage buffers and keeps their CPU arrays', () => {
  const park = new T.Group()
  const hidden = new T.BoxGeometry(), original = new T.PlaneGeometry()
  const buffer = hidden.attributes.position.array
  park.add(new T.Mesh(hidden), new T.Mesh(hidden), new T.Mesh(original))
  const wrapper = new T.BufferGeometry().setAttribute('position', original.attributes.position)
  const released = []
  for (const g of [hidden, original, wrapper]) g.addEventListener('dispose', () => released.push(g))
  releaseParkBuffers(park, new T.Mesh(wrapper))
  assert.deepEqual(released, [hidden])
  assert.equal(hidden.attributes.position.array, buffer)
})
