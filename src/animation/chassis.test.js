import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { createChassis } from './chassis.js'

const { root, update } = createChassis()
const part = (name) => root.getObjectByName(name)
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, actual + ' != ' + expected)

test('the accelerator linkage slides in the tread guide as the heel pivots', () => {
  const lever = part('Sensor rocker'),
    pad = part('Accelerator tread')
  const follower = new Vector3(-16, 133, 0)
    .applyAxisAngle(new Vector3(0, 0, 1), 0.56)
    .add(pad.position)
    .sub(lever.position)
  for (const t of [57.15, 58.11, 59.15]) {
    update('pedal', t)
    const angle = 0.56 + pad.rotation.z
    const tip = follower.clone().applyQuaternion(lever.quaternion).add(lever.position).sub(pad.position)
    near(tip.x * Math.cos(angle) + tip.y * Math.sin(angle), -16)
    const y = tip.y * Math.cos(angle) - tip.x * Math.sin(angle)
    assert.ok(y > 120 && y < 154)
  }
  near(pad.rotation.z, 0.21)
})

test('spring seats track wheel travel while the chassis end remains anchored', () => {
  for (const [view, group, span] of [
    ['front', 'Front suspension', 166],
    ['rear', 'Rear suspension', 265],
  ]) {
    const axle = part(group)
    const seat = axle.getObjectByName('Lower seat'),
      coil = axle.getObjectByName('Coil')
    const mount = coil.parent.position.clone()
    update(view, Math.PI / 7)
    const rise = axle.getObjectByName('Wheel carrier').position.y - 364
    near(rise, 27)
    const frontTravel = Math.hypot(42, 379, 82) - Math.hypot(42, 379 - rise, 82)
    near(seat.position.y, view === 'front' ? frontTravel : (rise * 226) / 403)
    near(span * (1 - coil.scale.y), seat.position.y)
    near(mount.distanceTo(coil.parent.position), 0)
  }
})

test('the rack slides with steering angle and both ends of the linkage turn', () => {
  const knuckles = part('Steering').children.filter((node) => node.name === 'Steering knuckle')
  assert.equal(knuckles.length, 2)
  const shafts = part('Steering').children.filter(node => node.name === 'Front half-shaft')
  assert.equal(shafts.length,2)
  update('chassis',0)
  assert.ok(shafts.every(shaft => !shaft.visible))
  for (const t of [95.1, 96.3, 99.7, 104.1]) {
    update('steering', t)
    const yaw = (1.22 * Math.sin(t * 1.9)) / 14.3
    near(part('Sliding rack').position.z, -142 * Math.sin(yaw))
    const rods = part('Steering').children.filter(node => node.name === 'Tie rod')
    for (let i=0;i<2;i++) {
      const arm = knuckles[i], rod = rods[i]
      assert.ok(shafts[i].visible)
      near(shafts[i].position.distanceTo(arm.position),0)
      const side = Math.sign(arm.position.z)
      const outer = new Vector3(-1203,362,648*side).sub(arm.position)
        .applyQuaternion(arm.quaternion).add(arm.position)
      const inner = new Vector3(-1160,365,542*side + part('Sliding rack').position.z)
      const rest = new Vector3(43,3,-106*side)
      near(rod.position.distanceTo(outer),0)
      near(rod.position.distanceTo(inner),rest.length())
      near(rest.applyQuaternion(rod.quaternion).add(rod.position).distanceTo(inner),0)
    }
    assert.ok(part('Pinion').quaternion.angleTo(part('Steering').quaternion) > 0.001)
  }
})

test('brake stroke compresses the fixed-end spring and both pads meet the stopped disc', () => {
  update('hydraulic', Math.PI / 2.9)
  near(part('Master pistons').position.x, -10.5)
  near(part('Return spring').scale.x, 1 - 10.5 / 32)
  for (const t of [0,.3,Math.PI/2.9,2]) {
    update('hydraulic',t)
    const pedal = part('Brake pedal'), rod = part('Brake pushrod and clevis')
    const pin = new Vector3(15,-72,0).applyQuaternion(pedal.quaternion).add(pedal.position)
    const clevis = new Vector3(188,0,0).multiply(rod.scale).applyQuaternion(rod.quaternion).add(rod.position)
    near(pin.distanceTo(clevis),0)
    near(rod.scale.x,1)
    near(rod.position.x,part('Master pistons').position.x - 985)
    near(pin.distanceTo(rod.position),188)
  }
  const rotor = part('Front brake').getObjectByName('Brake rotor')
  update('disc', 123, 0.64)
  const open = part('Outboard brake pad').position.z
  const start = rotor.rotation.z
  update('disc', 125, 0.2)
  near(part('Outboard brake pad').position.z, -0.00024)
  near(part('Inboard brake pad').position.z, 0.00024)
  assert.ok(open > 0.01)
  const stopped = rotor.rotation.z
  assert.notEqual(stopped, start)
  update('disc', 125.6)
  near(rotor.rotation.z, stopped)
  assert.ok(rotor.material.emissive.r > 0)
})

test('all chassis shots have finite transforms and are repeatable after seeking', () => {
  function snapshot(view) {
    update(view, 58.5, 0.23)
    root.updateMatrixWorld(true)
    const data = []
    root.traverseVisible((obj) => {
      if (obj.isMesh) data.push([obj.id, ...obj.matrixWorld.elements])
    })
    assert.ok(data.length > 0 && data.length < 80)
    assert.ok(data.every((row) => row.every(Number.isFinite)))
    return data
  }
  for (const view of ['all', 'front', 'rear', 'steering', 'pedal', 'hydraulic', 'disc']) {
    const before = snapshot(view)
    update('all', 0)
    update('steering', 97.3)
    update('disc', 125.7)
    assert.deepEqual(snapshot(view), before)
  }
})
