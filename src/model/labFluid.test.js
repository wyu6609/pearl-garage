import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Matrix4, Vector3 } from 'three'
import { contactTime, createCrashTest, seekCrashTest } from '../crashTest.js'
import { leakMph, makeLabFluid } from './labFluid.js'

test('test dye is restricted to severe impacts and waits for the compression stroke', () => {
  for (const run of [
    createCrashTest(1, 0, leakMph - 1),
    createCrashTest(1, 1, 30),
    { program: 'rollover', mph: 90 },
  ]) {
    const fx = makeLabFluid(run)
    fx.update({ ...run, impactTime: 2 })
    assert.equal(fx.root.visible, false)
    assert.equal(fx.root.children.length, 0)
    fx.dispose()
  }
  const run = createCrashTest(1, 0, leakMph)
  const fx = makeLabFluid(run)
  seekCrashTest(run, contactTime)
  fx.update(run)
  assert.equal(fx.root.visible, false)
  seekCrashTest(run, contactTime + 2)
  fx.update(run)
  assert.ok(fx.root.getObjectByName('Test fluid drips').count)
  assert.equal(fx.root.getObjectByName('Test fluid pool').visible, false)
  fx.update(run, true)
  assert.equal(fx.root.getObjectByName('Test fluid drips').count, 0)
  fx.dispose()
})

test('landed dye stays on the lab floor through a slide, seeks, and replay', () => {
  for (const side of [0, 1, -1]) {
    const run = createCrashTest(1, side, 150)
    const fx = makeLabFluid(run)
    const hall = new Group()
    hall.add(fx.root)
    const trail = fx.root.getObjectByName('Test fluid trail')
    const pool = fx.root.getObjectByName('Test fluid pool')
    const point = () => {
      const m = new Matrix4()
      trail.getMatrixAt(0, m)
      return new Vector3().setFromMatrixPosition(m)
    }
    const sample = (t) => {
      seekCrashTest(run, t)
      fx.update(run)
    }
    sample(contactTime + 5)
    assert.ok(trail.count > 0)
    const first = point()
    assert.ok(first.y > 0 && first.y < 0.02)
    const initial = fx.root.position.clone()
    sample(run.finish)
    assert.deepEqual(point(), first)
    assert.ok(fx.root.position.distanceTo(initial) > 0.01)
    const marks = trail.instanceMatrix.array.slice(0, 16 * trail.count)
    assert.ok(marks.every(Number.isFinite))
    trail.computeBoundingBox()
    assert.ok(trail.boundingBox.min.y > 0)
    assert.ok(pool.visible)
    const location = pool.position.clone().add(fx.root.position)
    if (side) {
      assert.ok(location.x > 1 && side * location.z > 0.9)
    } else {
      assert.ok(trail.boundingBox.min.x > 0)
      assert.ok(location.x < 0 && pool.position.x > pool.scale.x)
    }
    sample(0)
    assert.equal(fx.root.visible, false)
    sample(contactTime + 2.2)
    assert.equal(pool.visible, false)
    assert.equal(trail.count, 0)
    sample(run.finish)
    assert.deepEqual(trail.instanceMatrix.array.slice(0, 16 * trail.count), marks)
    fx.dispose()
    assert.equal(hall.children.length, 0)
  }
})
