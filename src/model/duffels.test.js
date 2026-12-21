import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group } from 'three'
import { makeDuffels } from './duffels.js'
import { makePassenger } from './passenger.js'
import { aboardAt, approachTime } from '../ride.js'

test('two stacked bags rest on the narrow folded seat and clear the luggage bay', () => {
  const bags = makeDuffels()
  const [base, top] = bags.children.map((bag) => new Box3().setFromObject(bag.clone(), true))
  assert.equal(bags.children.length, 2)
  assert.equal(base.min.y, 0)
  assert.ok(Math.abs(top.min.y - base.max.y) < 0.015)
  for (const bounds of [base, top]) {
    assert.ok(bounds.min.z > -0.511 / 2 && bounds.max.z < 0.511 / 2)
    assert.ok(bounds.min.x > -0.557 / 2 && bounds.max.x < 0.557 / 2)
  }
  const load = new Box3().setFromObject(bags, true)
  assert.ok(load.min.x > 0.42 && load.max.x < 1.2)
  assert.ok(load.min.y > 0.75 && load.max.y < 1.42)
  assert.ok(load.min.z > 0.14 && load.max.z < 0.62)
})

test('helmets stay clear on the passenger side during loading, riding and unloading', () => {
  const load = new Box3().setFromObject(makeDuffels(), true)
  const actor = makePassenger(new Group())
  for (const time of [
    approachTime + 1,
    approachTime + 1.5,
    aboardAt,
    aboardAt + 6.45,
    aboardAt + 7.1,
  ]) {
    actor.pose(time)
    for (const helmet of actor.helmets)
      assert.ok(!new Box3().setFromObject(helmet, true).intersectsBox(load))
  }
})
