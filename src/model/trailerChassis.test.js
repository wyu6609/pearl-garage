import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { makeTrailerChassis, trailerTyreRadius } from './trailerChassis.js'

function fixture(t) {
  const model = makeTrailerChassis()
  t.after(() => {
    for (const group of [model.adapter, model.chassis]) {
      group.traverse((part) => {
        part.geometry?.dispose()
        part.material?.dispose()
        if (part.isInstancedMesh) part.dispose()
      })
    }
  })
  return model
}

const bounds = (group) => new T.Box3().setFromObject(group, true)
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' versus ' + b)

test('the drawbar follows the receiver but the ball stays centered under the socket', (t) => {
  const { adapter, update } = fixture(t)
  const pin = adapter.getObjectByName('Receiver pin and retainer')
  const head = adapter.getObjectByName('Two-inch hitch ball and locking saddle')
  const bar = adapter.getObjectByName('Receiver shank')
  update({ fit: 0.01 })
  assert.ok(bounds(bar).min.x > 2.279)
  assert.equal(pin.visible, false)
  for (const ride of [-0.168, 0, 0.0738]) {
    update({ fit: 1, ride })
    near(bounds(bar).min.x, 2.094)
    near(bar.position.y, 0.232 + ride)
    near(pin.position.y, bar.position.y)
    near(pin.position.z, 0)
    near(bounds(head).max.y, 0.457 + 0.0254)
    const plug = adapter.getObjectByName('Four-flat trailer plug')
    near(plug.position.y, 0.23 + ride)
    near(plug.position.x, 2.279)
  }
})

test('both tires roll in the same direction, sit on the road and clear the side walls', (t) => {
  const { chassis, update } = fixture(t)
  for (const roll of [0, 1.3, -0.73, 7.8]) {
    update({ fit: 1, roll })
    for (const side of ['Left', 'Right']) {
      const wheel = chassis.getObjectByName(side + ' trailer wheel')
      const b = bounds(wheel)
      assert.ok(b.min.y >= -0.0001 && b.min.y < 0.001)
      assert.ok(b.max.y <= 2 * trailerTyreRadius)
      assert.ok(Math.min(Math.abs(b.min.z), Math.abs(b.max.z)) > 0.765)
      const radial = new T.Vector3(0, 1, 0).applyQuaternion(wheel.quaternion)
      near(radial.x, -Math.sin(roll))
    }
  }
})

test('the plug and hooks ride with the tongue before crossing to the receiver', (t) => {
  const { chassis, adapter, update } = fixture(t)
  const links = chassis.getObjectByName('Crossed safety chains')
  const matrix = new T.Matrix4()
  const position = (i) => {
    links.getMatrixAt(i, matrix)
    return new T.Vector3().setFromMatrixPosition(matrix)
  }
  for (const fit of [0.4, 0.8, 1, 0.82, 0.6]) {
    update({ fit })
    assert.equal((fit < 0.8 ? chassis : adapter).getObjectByName(links.name), links)
  }
  update({ fit: 1 })
  assert.ok(position(0).z < 0 && position(24).z > 0)
  assert.ok(position(25).z > 0 && position(49).z < 0)
  const first = position(0), last = position(24)
  update({ fit: 1, yaw: 0.63 })
  // The first link is free to rock around the fixed hook.
  assert.ok(position(0).distanceTo(first) < 0.001)
  assert.ok(position(24).distanceTo(last) > 0.09)
  for (const ride of [-0.168, 0, 0.0738]) {
    for (const yaw of [-1, 0, 1]) {
      update({ fit: 1, ride, yaw })
      for (let i = 0; i < links.count; i++) {
        links.getMatrixAt(i, matrix)
        assert.ok(new T.Box3().setFromBufferAttribute(links.geometry.attributes.position).applyMatrix4(matrix).min.y > 0)
      }
    }
  }
})
