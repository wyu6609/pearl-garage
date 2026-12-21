import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { addSpareWheel } from './spareWheel.js'

const material = new MeshBasicMaterial({ side: DoubleSide })
const meshes = []
const center = new Vector3(1.638, 0.638, 0)
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' should equal ' + b)

addSpareWheel((section, name, geometry, color, offset) => {
  const mesh = new Mesh(geometry, material)
  mesh.userData = { section, name, offset }
  meshes.push(mesh)
})

test('17 inch compact spare is one rigid selection and fits the well below the foam tray', () => {
  const box = new Box3(),
    point = new Vector3()
  for (const mesh of meshes) {
    assert.deepEqual(mesh.userData, {
      section: 'spareWheel',
      name: 'Compact spare · 17 in',
      offset: [0, 0, 0],
    })
    const { position, normal } = mesh.geometry.attributes
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(normal.array.every(Number.isFinite))
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i)
      box.expandByPoint(point)
      const r = Math.hypot(point.x - center.x, point.z)
      assert.ok(r <= 0.348001)
      if (r < 0.19) assert.ok(point.y < 0.647)
    }
  }
  near(box.getCenter(point).distanceTo(center), 0)
  const size = box.getSize(point)
  near(size.x, 0.696)
  near(size.z, 0.696)
  near(size.y, 0.165)
})

test('steel spare has an open center bore, five clear bolt holes, and pierced vents', () => {
  function probe(r, angle) {
    const ray = new Raycaster(
      new Vector3(center.x + r * Math.cos(angle), 0.78, r * Math.sin(angle)),
      new Vector3(0, -1, 0),
    )
    return ray.intersectObjects(meshes)
  }
  assert.equal(probe(0, 0).length, 0)
  assert.equal(probe(0.029, 0).length, 0)
  assert.ok(probe(0.031, 0).length)
  near(probe(0.049, 0).at(-1).point.y, 0.596)
  for (const [count, r] of [
    [5, 0.05715],
    [15, 0.154],
  ]) {
    for (let i = 0; i < count; i++) {
      const a = (i * 2 * Math.PI) / count
      assert.equal(probe(r, a + Math.PI / count).length, 0)
      assert.ok(probe(r, a).length > 0)
    }
  }
})
