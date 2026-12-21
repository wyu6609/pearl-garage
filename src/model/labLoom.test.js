import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Group, Quaternion, Vector3 } from 'three'
import { maxCrush, extraStroke } from '../crashTest.js'
import { makeLabLoom } from './labLoom.js'
import { mirrorCenter, rearMirrorRotation } from './sightlines.js'

test('Impact Lab leads meet both camera jacks, four head restraints and all eight recorder ports during crush and replay', () => {
  const loom = makeLabLoom()
  const { root } = loom
  const point = new Vector3()
  function reaches(x, y, z) {
    const jack = new Vector3(x, y, z)
    for (const lead of root.children)
      for (let i = 0; i < lead.geometry.attributes.position.count; i++) {
        lead.getVertexPosition(i, point)
        if (point.distanceTo(jack) < 0.004) return
      }
    assert.fail('Unplugged lead at ' + jack.toArray())
  }
  for (const [state, k] of [
    [{ crush: 0 }, 0],
    [{ crush: maxCrush + extraStroke }, 1],
    [{ crush: maxCrush + extraStroke / 2 }, 0.5],
    [{ crush: maxCrush + extraStroke, side: -1 }, 0],
    [{ crush: maxCrush + extraStroke, program: 'roof' }, 0],
  ]) {
    loom.update(state, false)
    reaches(-0.6 + 0.24 * k, 1.355, 0.055)
    reaches(0.075, 1.375, -0.055)
    for (const side of [-1, 1]) {
      reaches(0.091 + 0.2 * k, 1.2335, 0.454 * side)
      reaches(1.086, 1.2175, 0.493 * side)
      for (let i = 0; i < 4; i++)
        reaches(1.57 + 0.065 * i - 0.135 * k, 1.11 + 0.024 * k, 0.385 * side)
    }
  }
  loom.dispose()
})

test('Leads clear the seat cores, mask their own video feeds and release their shared material', () => {
  const loom = makeLabLoom()
  const { root } = loom
  const group = new Group()
  group.add(root)
  const [sensors, front, rear] = root.children
  assert.equal(root.children.length, 3)
  assert.equal(sensors.layers.mask, 1)
  assert.equal(front.layers.mask, 1 << 2)
  assert.equal(rear.layers.mask, 1 << 3)
  assert.equal(front.userData.labSection, undefined)
  assert.equal(rear.userData.labSection, 1)
  // Mirror backing plus 2 mm clearance around the housing and glass.
  const housing = new Box3(new Vector3(-0.05, -0.043, -0.132), new Vector3(0.002, 0.043, 0.132))
  const local = new Quaternion().setFromEuler(rearMirrorRotation).invert()
  const center = mirrorCenter(0),
    v = new Vector3()
  const lead = front.geometry.attributes.position
  for (let i = 0; i < lead.count; i++) {
    v.fromBufferAttribute(lead, i).sub(center).applyQuaternion(local)
    assert.ok(!housing.containsPoint(v), 'The camera lead must pass around the mirror')
  }
  let triangles = 0
  const disposed = []
  for (const { geometry, material } of root.children) {
    assert.equal(material, sensors.material)
    triangles += geometry.index.count / 3
    const p = geometry.attributes.position
    for (const attr of [
      p,
      geometry.attributes.normal,
      geometry.attributes.color,
      geometry.morphAttributes.position[0],
    ]) {
      assert.ok(attr.array.every(Number.isFinite))
    }
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = Math.abs(p.getZ(i))
      assert.ok(y >= 0.425 && y < 1.62 && z < 0.722)
      if (y < 1.16 && ((x > -0.45 && x < 0.015) || (x > 0.53 && x < 0.99))) assert.ok(z > 0.68)
    }
    geometry.addEventListener('dispose', () => disposed.push(geometry))
  }
  assert.ok(triangles < 15000)
  sensors.material.addEventListener('dispose', () => disposed.push(sensors.material))
  loom.dispose()
  assert.deepEqual(disposed, [sensors.geometry, front.geometry, rear.geometry, sensors.material])
  assert.equal(group.children.length, 0)
})
