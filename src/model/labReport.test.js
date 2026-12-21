import test from 'node:test'
import assert from 'node:assert/strict'
import { createCrashTest, seekCrashTest, contactTime, finish } from '../crashTest.js'
import { makeCrashDummy } from './crashDummy.js'
import { makeTestOccupants } from './testOccupants.js'
import { labStars, measureLab } from './labReport.js'

test('The game rating loses stars for motion and cabin intrusion, with a floor of one', () => {
  assert.equal(labStars([0, 0, 0, 0], 0), 5)
  assert.equal(labStars([50, 100, 50, 100], 0), 4)
  assert.equal(labStars([50, 100, 50, 100], 220), 3)
  assert.equal(labStars([0, 0, 0, 0], 0, 770), 5)
  assert.equal(labStars([0, 0, 0, 0], 0, 1170), 4)
  assert.equal(labStars([0, 0, 0, 0], 0, 1630), 3)
  assert.equal(labStars([400, 400, 400, 400], 300), 1)
})

test('All four traces survive scrubbing, with side-specific movement and no change to the displayed pose', () => {
  const driver = makeCrashDummy()
  const passengers = makeTestOccupants()
  for (const side of [0, 1, -1]) {
    const run = createCrashTest(12, side)
    const initial = measureLab(run, driver, passengers)
    assert.equal(initial.travel.length, 4)
    assert.equal(initial.bags, side ? 2 : 4)
    assert.equal(initial.deformation, side ? 290 : 770)
    if (side) {
      const [l, r, rl, rr] = initial.travel
      assert.ok((r - l) * side > 0 && (rr - rl) * side > 0)
    }
    for (const elapsed of [finish, contactTime + 1.5, 0]) {
      seekCrashTest(run, elapsed)
      driver.update(run)
      passengers.update(run)
      const snapshot = () =>
        [driver.root, ...passengers.root.children].flatMap((seat) =>
          seat.children.map((part) => [
            part.visible,
            ...part.position.toArray(),
            ...part.quaternion.toArray(),
          ]),
        )
      const before = snapshot()
      assert.deepEqual(measureLab(run, driver, passengers), initial)
      assert.deepEqual(snapshot(), before)
    }
  }
  driver.dispose()
  passengers.dispose()
})

test('Scores, head travel, peak damage and bag count respond to the selected launch speed', () => {
  const driver = makeCrashDummy()
  const passengers = makeTestOccupants()
  for (const side of [0, 1, -1]) {
    const measure = (mph) => measureLab(createCrashTest(1, side, mph), driver, passengers)
    const low = measure(5),
      standard = measure(50),
      fast = measure(150)
    assert.equal(low.bags, 0)
    assert.ok(low.stars > fast.stars)
    assert.ok(low.deformation < standard.deformation)
    assert.ok(standard.deformation < measure(100).deformation)
    assert.ok(measure(100).deformation < fast.deformation)
    assert.equal(fast.deformation, side ? 620 : 1630)
    assert.equal(fast.stars, 1)
    assert.ok(fast.travel.every((value, i) => value > low.travel[i]))
  }
  driver.dispose()
  passengers.dispose()
})
