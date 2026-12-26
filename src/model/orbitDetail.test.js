import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry } from 'three'
import { orbitDetail, orbitGeometry } from './orbitDetail.js'

test('moving views use a smaller index with the exact original vertex data', () => {
  const source = new PlaneGeometry(0.1, 0.1, 100, 100)
  const before = source.index.array.slice()
  const proxy = orbitGeometry(source)
  assert.ok(proxy.index.count > 0 && proxy.index.count < source.index.count / 2)
  assert.equal(proxy.attributes.position, source.attributes.position)
  assert.equal(proxy.attributes.normal, source.attributes.normal)
  assert.equal(proxy.boundingSphere, source.boundingSphere)
  assert.deepEqual(source.index.array, before)
  const ids = proxy.index.array
  for (let i = 0; i < ids.length; i += 3) {
    assert.ok(ids[i] !== ids[i + 1] && ids[i] !== ids[i + 2] && ids[i + 1] !== ids[i + 2])
    assert.ok(Math.max(ids[i], ids[i + 1], ids[i + 2]) < source.attributes.position.count)
  }
  assert.equal(orbitGeometry(new PlaneGeometry(1, 1)), null)
  assert.equal(orbitGeometry(new PlaneGeometry(0.0001, 0.0001)), null)
})

test('close-ups, rest, mode switches and cleanup keep the original Park geometry', (t) => {
  const jobs = new Set()
  t.mock.method(globalThis, 'setTimeout', fn => { jobs.add(fn); return fn })
  t.mock.method(globalThis, 'clearTimeout', fn => jobs.delete(fn))
  const parked = new Group()
  const source = new PlaneGeometry(0.1, 0.1, 100, 100)
  const mesh = new Mesh(source, new MeshStandardMaterial())
  parked.add(mesh)
  const detail = orbitDetail(new Group(), parked)
  const camera = new PerspectiveCamera(17.7, 1)
  camera.position.z = 16
  assert.ok(detail.fits(camera, 300))
  assert.ok(!detail.fits(camera, 1100))
  camera.position.z = 4
  assert.ok(!detail.fits(camera, 300))
  detail.enable(true)
  detail.enable(true)
  assert.equal(jobs.size, 1)
  detail.release()
  assert.equal(jobs.size, 0)
  detail.enable(true)
  for (const prepare of jobs) {
    jobs.delete(prepare)
    prepare()
  }
  detail.show()
  const proxy = mesh.geometry
  assert.notEqual(proxy, source)
  let released = 0
  proxy.addEventListener('dispose', () => released++)
  detail.restore()
  assert.equal(mesh.geometry, source)
  detail.enable(false)
  detail.release()
  assert.equal(released, 1)
  assert.ok(source.attributes.position)
  assert.equal(proxy.attributes.position, undefined)
})
