import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { panels } from '../inspection.js'
import { addHeadlamps } from './headlamps.js'
import { addMirror } from './mirrors.js'
import { makeKit, batchParts } from './parts.js'
import { addRearLamps, smokedOptics } from './rearLamps.js'
import { runningLights } from './runningLights.js'
import { shape } from './surface.js'

test('each mirror halo follows its front door while front and rear indicators stay fixed', () => {
  const kit = makeKit()
  kit.front = (y, z) => -2.16 + 0.16 * Math.abs(z / 0.82) ** 3.6
  kit.rear = (y, z) => 2.23 - 0.08 * Math.abs(z / 0.87) ** 3
  kit.side = () => 0.87
  const doors = [[1, 'frontLeft'], [-1, 'frontRight']]
  for (const [side, name] of doors)
    kit.section(name, () => kit.assembly('mirror', () => addMirror(kit, side)))
  addHeadlamps(kit)
  addRearLamps(kit, smokedOptics(kit.m))
  const body = batchParts(kit.body)
  for (const [, name] of doors) {
    const door = body.getObjectByName(name)
    door.position.set(...panels[name].pivot)
    door.children[0].position.copy(door.position).negate()
  }
  const lights = runningLights(body)
  const amber = body.children.filter((m) => m.isPoints && m.material.uniforms.tint?.value[1] === 0.53)
  assert.equal(amber.length, 2)
  const read = (a, i) => new Vector3().fromBufferAttribute(a, i)
  for (const [left, right, blink] of [[1, 0.4, 0], [0.5, 1, 1], [0, 0.7, -1], [0, 0, 0]]) {
    body.getObjectByName('frontLeft').rotation.y = left * panels.frontLeft.angle
    body.getObjectByName('frontRight').rotation.y = right * panels.frontRight.angle
    lights(true, false, 0, 720, 'exterior', 1, { blink }, 0, !blink)
    for (const [side, name] of doors) {
      const points = amber.find((m) => Math.sign(m.geometry.attributes.position.getZ(0)) === side)
      assert.equal(points.visible, !blink || blink === side)
      if (!points.visible) continue
      const door = body.getObjectByName(name)
      const { position, normal } = points.geometry.attributes
      const { emitters, mirrorEmitters } = kit.m.turn[side].userData
      assert.equal(mirrorEmitters.length, 2)
      assert.equal(position.count, emitters.length + mirrorEmitters.length)
      emitters.concat(mirrorEmitters).forEach((xyz, i) => {
        const expected = new Vector3(...shape(...xyz))
        const axis = new Vector3(Math.sign(expected.x), 0, 0)
        if (i >= emitters.length) {
          door.children[0].localToWorld(expected)
          axis.transformDirection(door.matrixWorld)
        }
        assert.ok(read(position, i).distanceTo(expected) < 1e-6)
        assert.ok(read(normal, i).distanceTo(axis) < 1e-6)
      })
    }
  }
})
