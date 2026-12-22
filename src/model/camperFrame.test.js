import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Vector3 } from 'three'
import { axle } from '../towing.js'
import { trailerPart } from './trailerInspection.js'
import { camperTyreRadius, makeTrailerChassis, trailerLift } from './trailerChassis.js'

function fixture(t) {
  const model = makeTrailerChassis(true)
  model.update({ fit: 1 })
  t.after(() => {
    for (const group of [model.adapter, model.chassis]) group.traverse(mesh => {
      mesh.geometry?.dispose()
      mesh.material?.dispose()
      if (mesh.isInstancedMesh) mesh.dispose()
    })
  })
  return model
}

test('the Abode chassis uses a 175/80-13 tire, 80.5-inch fender width and road-height axle', t => {
  const { chassis, update } = fixture(t)
  const frame = chassis.getObjectByName('A-frame, axle and fenders')
  const extents = new Box3().setFromObject(frame, true)
  assert.ok(Math.abs(extents.max.z - 80.5 * 0.0254 / 2) < 0.0001)
  assert.ok(Math.abs(extents.min.z + extents.max.z) < 0.0001)
  const wheel = chassis.getObjectByName('Left trailer wheel')
  const tire = wheel.getObjectByName('Grooved trailer radial')
  for (const roll of [0, 1.3, -0.73, 7.8]) {
    update({ fit: 1, roll })
    chassis.updateMatrixWorld(true)
    const b = new Box3().setFromObject(tire, true)
    assert.ok(Math.abs(b.max.z - b.min.z - 0.175) < 0.0001)
    assert.ok(b.min.y >= -0.00001 && b.min.y < 0.001)
    assert.ok(Math.abs(b.max.y - (13 * 0.0254 + 2 * 0.175 * 0.8)) < 0.001)
    assert.ok(b.min.z > 0.76835 && b.max.z < extents.max.z)
  }
})

test('the caster rolls on the ground until the coupler seats and stows clear of the front wall', t => {
  const { chassis, update } = fixture(t)
  const pivot = chassis.getObjectByName('Folding tongue jack')
  const lever = chassis.getObjectByName('Coupler toggle latch')
  const suspension = new Group()
  suspension.position.set(axle, camperTyreRadius, 0)
  chassis.position.copy(suspension.position).negate()
  suspension.add(chassis)
  let previous = -1
  const snapshots = []
  function picture(fit) {
    update({ fit })
    suspension.rotation.z = -Math.atan2(trailerLift(fit), axle)
    suspension.updateMatrixWorld(true)
    return new Box3().setFromObject(pivot, true)
  }
  for (let n = 0; n <= 100; n++) {
    const box = picture(n / 100)
    snapshots.push(box)
    assert.ok(box.max.x < 1.04)
    assert.ok(box.min.y > -0.00001)
    if (n <= 80) {
      assert.ok(box.min.y < 0.0005)
      assert.ok(lever.rotation.z > 0.9)
    } else assert.ok(box.min.y >= previous - 0.0001)
    if (n <= 87) assert.equal(pivot.rotation.z, 0)
    previous = box.min.y
  }
  assert.equal(lever.rotation.z, 0)
  assert.equal(pivot.rotation.z, Math.PI / 2)
  assert.ok(previous > 0.34)
  for (let n = 99; n >= 0; n--) assert.deepEqual(picture(n / 100), snapshots[n])
})

test('all camper fasteners, wheels, jack and hitch pieces have distinct service positions', t => {
  const { chassis } = fixture(t)
  chassis.updateMatrixWorld(true)
  const point = new Vector3()
  const boxes = new Map()
  chassis.traverseVisible(mesh => {
    if (!mesh.isMesh) return
    const { position } = mesh.geometry.attributes
    const center = new Box3().setFromObject(mesh, true).getCenter(new Vector3())
    const pieces = mesh.geometry.userData.pieces ??
      [{ end: position.count, assembly: mesh.userData.assembly ?? trailerPart(mesh, center) }]
    let first = 0
    for (const { end, assembly } of pieces) {
      assert.ok(assembly, mesh.name)
      const { section, name, offset } = assembly
      assert.equal(section, name.includes('coupler') || name.includes('latch') ? 'towLink' : 'towFrame')
      assert.ok(first < end && end % 3 === 0)
      const box = new Box3()
      for (let i = first; i < end; i++)
        box.expandByPoint(point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld))
      if (name === 'Camper axle and spindles') assert.ok(Math.abs(box.min.y - 11.25 * 0.0254) < 0.0001)
      box.translate(new Vector3(...offset))
      for (const [other, b] of boxes) assert.ok(!box.intersectsBox(b), name + ' crosses ' + other)
      boxes.set(name, box)
      first = end
    }
    assert.equal(first, position.count)
  })
  assert.ok(boxes.has('Jack caster wheel'))
  assert.ok(boxes.has('High-mount two-inch coupler'))
  assert.ok(boxes.has('Camper four-wire lighting lead'))
})
