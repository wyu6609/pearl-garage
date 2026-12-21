import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3, Group } from 'three'
import { makeImpactCar } from './impactCar.js'
import { peakTime, sideMotion } from '../sideMotion.js'

test('the striker tracks the moving contact plane and recesses the shoulder and post on either side', () => {
  const car = makeImpactCar()
  const body = car.root.getObjectByName('Striker body')
  const point = new Vector3()
  const stats = (noseCrush, side) => {
    car.update({ noseCrush, side, travel: 30 })
    const bounds = new Box3()
    let outer = 0,
      post = 0,
      opposite = 0
    for (let i = 0; i < body.geometry.attributes.position.count; i++) {
      body.getVertexPosition(i, point)
      bounds.expandByPoint(point)
      if (Math.abs(point.z) > 0.64) outer = Math.min(outer, point.x)
      if (Math.abs(point.z * side + 0.34) < 0.04) post = Math.min(post, point.x)
      if (Math.abs(point.z * side - 0.34) < 0.04) opposite = Math.min(opposite, point.x)
    }
    assert.ok(Math.abs(bounds.min.x - (-2.32 + noseCrush)) < 0.0001)
    assert.ok(bounds.max.y > 1.62 && bounds.max.y < 1.7 && bounds.min.y > 0.1)
    return { bounds, outer, post, opposite }
  }
  const home = stats(0, 1)
  for (const side of [-1, 1]) {
    stats(0.135, side)
    stats(0.41, side)
    const hit = stats(sideMotion(peakTime, side).noseCrush, side)
    assert.ok(hit.outer > hit.bounds.min.x + 0.165)
    assert.ok(hit.post > hit.opposite + 0.07)
    assert.equal(hit.bounds.max.x, home.bounds.max.x)
    assert.deepEqual(stats(0, side), home)
  }
  car.dispose()
})

test('a replay resets wheel travel and preserves the caller’s vehicle pose', () => {
  const car = makeImpactCar(),
    scene = new Group()
  scene.add(car.root)
  car.root.position.set(-0.18, 0, 3.24)
  car.root.rotation.y = -Math.PI / 2
  const wheels = car.root.children.filter((o) => o.position.y === 0.355)
  assert.equal(wheels.length, 4)
  const home = wheels.map((o) => o.position.clone())
  car.update({ noseCrush: 0.54, side: 1, travel: 0.71 })
  for (const wheel of wheels) assert.equal(wheel.rotation.z, 2)
  assert.deepEqual(car.root.position.toArray(), [-0.18, 0, 3.24])
  assert.equal(car.root.rotation.y, -Math.PI / 2)
  car.update({ noseCrush: 0, side: -1, travel: 0 })
  assert.deepEqual(
    wheels.map((o) => o.position),
    home,
  )
  assert.ok(wheels.every((o) => o.rotation.z === 0))
  car.dispose()
  assert.equal(scene.children.length, 0)
})

test('both front tires clear the pitched striker body through peak compression and rebound', () => {
  const car = makeImpactCar()
  const body = car.root.getObjectByName('Striker body')
  const front = car.root.children.filter((o) => o.position.x < 0)
  assert.equal(front.length, 2)
  const point = new Vector3()
  const p = body.geometry.attributes.position
  for (const side of [-1, 1]) {
    for (const impactTime of [0, 0.026, 0.045, peakTime, 0.11, 0.185, 0.38, 1]) {
      const motion = sideMotion(impactTime, side)
      car.update({ ...motion, impactTime, travel: motion.advance })
      body.updateMatrix()
      const x = front[0].position.x
      assert.equal(x, front[1].position.x)
      if (impactTime === peakTime) assert.ok(x > -1.15)
      for (let i = 0; i < p.count; i++) {
        if (p.getX(i) > -0.4 || p.getY(i) > 1) continue
        body.getVertexPosition(i, point).applyMatrix4(body.matrix)
        if (Math.abs(Math.abs(point.z) - 0.803) > 0.12) continue
        const clearance = Math.hypot(point.x - x, point.y - 0.355) - 0.355
        assert.ok(clearance > 0.006, 'Body vertex inside front tire envelope')
      }
    }
  }
  car.dispose()
})
