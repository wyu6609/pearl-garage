import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { addChassisParts } from './chassis.js'
import { makeKit, batchParts } from './parts.js'
import { addRearBumperParts, rearBumperMotion } from './rearBumper.js'

const material = new MeshBasicMaterial({ side: DoubleSide })
const parts = []
addRearBumperParts((section, name, geometry, _, offset) => {
  geometry.computeBoundingBox()
  parts.push({ name, section, mesh: new Mesh(geometry, material), offset })
})

test('both rear stays have four clear bores aligned to their rail and bolts', () => {
  const faces = []
  addChassisParts((section, name, geometry) => {
    if (name === 'Rear impact beam mounting plate') faces.push(new Mesh(geometry, material))
    else geometry.dispose()
  })
  for (const { name, mesh } of parts) if (name.endsWith('stay flange')) faces.push(mesh)
  assert.equal(faces.length, 4)
  const bolts = parts.filter((p) => p.name.endsWith('mounting bolt')).map((p) => p.mesh)
  for (const s of [-1, 1]) {
    for (const y of [0.436, 0.534]) {
      for (const z of [0.443, 0.533]) {
        const ray = new Raycaster(new Vector3(2.15, y, s * z), new Vector3(-1, 0, 0))
        assert.equal(ray.intersectObjects(faces).length, 0)
        assert.ok(ray.intersectObjects(bolts).length)
        ray.ray.origin.z -= 0.012 * s
        assert.equal(new Set(ray.intersectObjects(faces).map((hit) => hit.object)).size, 2)
        assert.equal(ray.intersectObjects(bolts).length, 0)
      }
    }
  }
})

test('the bowed rear reinforcement has two open cells and a solid central web', () => {
  const beam = parts.find((p) => p.name === 'Rear impact reinforcement')
  for (const s of [-1, 1]) {
    for (const dy of [-0.024, 0, 0.024]) {
      const ray = new Raycaster(
        new Vector3(2.117, 0.504 + dy, s * 0.72),
        new Vector3(0, 0, -s),
        0,
        0.04,
      )
      assert.equal(ray.intersectObject(beam.mesh).length > 0, dy === 0)
    }
  }
  for (const { section, mesh, offset } of parts) {
    assert.equal(section, 'rearBumper')
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
    assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite))
    assert.ok(offset.every(Number.isFinite))
  }
  const cover = rearBumperMotion('rearBumperCover', 1)
  assert.ok(beam.offset[0] < cover.offset[0])
  assert.ok(cover.offset[0] < rearBumperMotion('rearBumperValance', 1).offset[0])
  assert.equal(rearBumperMotion('curtBeam', 1), null)
})

test('paint smoothing retains contiguous bumper and fender boundaries', () => {
  const kit = makeKit()
  function sheet(x) {
    const plane = kit.grid(kit.m.paint, 1, 1, (u, v) => [x + u, v, 0.5])
    plane.geometry.userData.fender = true
  }
  kit.assembly('fender', () => {
    sheet(0)
    kit.assembly('rearBumperCorner', () => sheet(1))
  })
  const { children } = batchParts(kit.body)
  assert.equal(children.length, 1)
  assert.deepEqual(children[0].geometry.userData.pieces, [
    { end: 6, assembly: 'fender' },
    { end: 12, assembly: 'rearBumperCorner' },
  ])
})
