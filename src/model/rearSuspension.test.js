import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { makeWheels } from '../pearlWheels.js'
import { addRearSuspension } from './rearSuspension.js'

test('rear springs and dampers stay fixed behind both rolling tires at their inspection locations', () => {
  const wheels = makeWheels()
  wheels.updateMatrixWorld(true)
  const axle = wheels.children.filter((h) => h.position.x > 0)
  assert.equal(axle.length, 2)
  for (const hub of axle) {
    const side = Math.sign(hub.position.z)
    const suspension = hub.children.find((m) => m.userData.rearSuspension)
    assert.ok(suspension?.isMesh)
    const fixed = suspension.matrixWorld.clone()
    wheels.userData.roll(4 * side, 0.23)
    wheels.updateMatrixWorld(true)
    assert.ok(suspension.matrixWorld.equals(fixed))
    const geometry = new Map()
    const bounds = new T.Box3()
    addRearSuspension((section, name, g) => {
      g.computeBoundingBox()
      geometry.set(name, g.boundingBox)
      bounds.union(g.boundingBox)
    }, side)
    const assembly = new T.Box3().setFromObject(suspension)
    assert.ok(assembly.min.distanceTo(bounds.min) < 1e-6 && assembly.max.distanceTo(bounds.max) < 1e-6)
    assert.ok(!geometry.get('Rear SE coil spring').intersectsBox(geometry.get('Gas damper')))
    assert.ok(geometry.get('Gas damper').intersectsBox(geometry.get('Damper piston rod')))
    assert.ok(Math.max(Math.abs(assembly.min.z), Math.abs(assembly.max.z)) < 0.6925)
  }
})
