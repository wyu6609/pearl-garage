import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, MeshBasicMaterial, DoubleSide, Raycaster, Vector3 } from 'three'
import { addUnderpinnings } from './underpinnings.js'
import { addEngineInternals } from './engineInternals.js'

const parts = []
function collect(section, name, g, color, move) {
  if (
    section !== 'underCover' &&
    ![
      'Oil filter',
      'Drain plug',
      'Front lower wishbone',
      'Front crossmember rail',
      'Floor aerodynamic shield',
    ].includes(name)
  )
    return
  g.computeBoundingBox()
  parts.push({ section, name, g, bounds: g.boundingBox, move: new Vector3(...move) })
}
addUnderpinnings(collect)
addEngineInternals(collect)
const byName = (name) => parts.filter((p) => p.name === name)
const tray = byName('Engine lower cover')[0]
const flap = byName('Oil service access door')[0]
const material = new MeshBasicMaterial({ side: DoubleSide })
function below(point, part) {
  const ray = new Raycaster(new Vector3(point.x, 0, point.z), new Vector3(0, 1, 0))
  return ray.intersectObject(new Mesh(part.g, material)).length > 0
}
test('the single access door closes the opening directly below the drain and oil filter', () => {
  assert.equal(byName('Oil service access door').length, 1)
  for (const name of ['Drain plug', 'Oil filter']) {
    const p = byName(name)[0].bounds.getCenter(new Vector3())
    assert.ok(!below(p, tray), name)
    assert.ok(below(p, flap), name)
  }
  assert.ok(below(new Vector3(-1.25, 0, 0), tray))
  assert.ok(flap.move.y < tray.move.y)
  const mounts = byName('Service door screw receptacle')
  assert.equal(mounts.length, 4)
  for (const p of mounts) {
    const center = p.bounds.getCenter(new Vector3())
    assert.ok(!below(center, flap) && !below(center, tray))
    center.x += 0.009
    assert.ok(below(center, flap) && below(center, tray))
  }
})
test('side deflectors clear the hybrid cradle and move outward independently of both covers', () => {
  const sides = byName('Engine bay side deflector')
  assert.equal(sides.length, 2)
  const nose = byName('Radiator support splash shield')[0]
  assert.ok(nose.bounds.max.x < tray.bounds.min.x || nose.bounds.min.y > tray.bounds.max.y)
  assert.ok(nose.move.x < tray.move.x)
  for (const p of sides) {
    assert.ok(p.bounds.getCenter(new Vector3()).z * p.move.z > 0)
    for (const name of [
      'Front lower wishbone',
      'Front crossmember rail',
      'Floor aerodynamic shield',
    ]) {
      for (const other of byName(name)) {
        for (const t of [0, 0.5, 1]) {
          const pose = (item) => item.bounds.clone().translate(item.move.clone().multiplyScalar(t))
          assert.ok(!pose(p).intersectsBox(pose(other)), name)
        }
      }
    }
  }
  for (const { g, name } of parts.filter((p) => p.section === 'underCover')) {
    assert.ok(g.attributes.position.array.every(Number.isFinite), name)
    assert.ok(g.attributes.normal.array.every(Number.isFinite), name)
  }
})
