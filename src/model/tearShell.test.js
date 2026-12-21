import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { cutSheet, tearShell } from './tearShell.js'
import { separation, sectionMatrix } from './shellFailure.js'
import { ruptureAt } from '../rupture.js'
import { createCrashTest, seekCrashTest, contactTime } from '../crashTest.js'
import { inside } from './labCamera.js'

test('shearing the mesh preserves UVs and morph targets without reattaching released faces', () => {
  const g = new T.PlaneGeometry(2, 2)
  g.morphAttributes.position = [g.attributes.position.clone()]
  g.morphTargetsRelative = true
  g.setDrawRange(0, 3)
  const pair = cutSheet(g, new T.Matrix4(), 0.3)
  let area = 0
  for (const half of pair) {
    const { position, uv } = half.attributes
    assert.equal(position.count, uv.count)
    assert.ok(half.morphTargetsRelative)
    assert.deepEqual(half.morphAttributes.position[0].array, position.array)
    for (let i = 0; i < half.index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) =>
        new T.Vector3().fromBufferAttribute(position, half.index.getX(i + k)),
      )
      area += new T.Triangle(a, b, c).getArea()
    }
    half.dispose()
  }
  assert.ok(Math.abs(area - 2) < 1e-6)
  g.dispose()
})

test('rupture follows initial compression and leaves supported axles on the ground', () => {
  for (const side of [-1, 0, 1]) {
    const full = { side, mph: 150, impactTime: 2 }
    assert.equal(ruptureAt({ ...full, mph: 130 }), Infinity)
    assert.equal(separation({ ...full, impactTime: 0.04 }), 0)
    assert.ok(separation({ ...full, mph: 144 }) < 0.1)
    assert.ok(separation({ ...full, mph: 145 }) >= 0.5)
    assert.equal(separation(full), 1)
    const front = sectionMatrix(full, false),
      rear = sectionMatrix(full, true)
    const seam = new T.Vector3(side ? 0.3 : 0.42, 0.7, 0)
    assert.ok(seam.clone().applyMatrix4(front).distanceTo(seam.clone().applyMatrix4(rear)) > 1.7)
    for (const [axle, transform] of [
      [side ? -1.345 : -0.215, front],
      [side ? 1.345 : 1.225, rear],
    ]) {
      const p = new T.Vector3(axle, 0.36, 0).applyMatrix4(transform)
      assert.ok(Math.abs(p.y - 0.36) < 1e-6)
    }
    const test = createCrashTest(1, side, 150)
    seekCrashTest(test, test.finish)
    const cam = new T.PerspectiveCamera()
    inside(cam, test)
    const origin = cam.position.clone()
    inside(cam, test, true)
    assert.ok(origin.distanceTo(cam.position) > 1.5)
  }
})

test('scrubbing and disposal restore the original geometry, wheel mounts and shadow', () => {
  const body = new T.Group(),
    wheels = new T.Group()
  const mesh = new T.Mesh(new T.BoxGeometry(3, 1, 1), new T.MeshBasicMaterial())
  mesh.layers.set(1)
  const shadow = new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial())
  new T.Group().add(body, wheels, shadow)
  body.add(mesh)
  const axle = new T.Group()
  axle.position.set(1.225, 0.36, 0.8)
  wheels.add(axle)
  const driver = { root: new T.Group() }
  const run = createCrashTest(1, 0, 150)
  const shell = tearShell({ body, wheels, shadow, occupants: driver, dummy: driver }, 0)
  for (let i = 0; i < 2; i++) {
    seekCrashTest(run, run.finish)
    shell.update(run)
    assert.equal(mesh.layers.mask, 0)
    assert.equal(shadow.visible, false)
    assert.ok(axle.matrix.elements[12] > 3)
    seekCrashTest(run, contactTime)
    shell.update(run)
    assert.equal(mesh.layers.mask, 2)
    assert.equal(shadow.visible, true)
    assert.equal(axle.matrix.elements[12], 1.225)
  }
  shell.dispose()
  assert.equal(body.children.length, 1)
  assert.equal(body.parent.children.length, 3)
  assert.equal(axle.matrixAutoUpdate, true)
})
