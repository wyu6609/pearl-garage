import test from 'node:test'
import assert from 'node:assert/strict'
import { makeStreetLife } from './streetLife.js'
import { approachLength, coneyAt, jerseyAt, turnAt, walkAt } from './route.js'
import { tourZ } from './tour.js'

function sample() {
  const { group, update } = makeStreetLife()
  const drive = { elapsed: 200, conditions: { rain: 0 }, tour: {}, reduced: false }
  const shadows = group.getObjectByName('Contact shadows')
  const wheels = group.getObjectByName('Bicycle wheels')
  function render(distance) {
    const station = distance - approachLength
    drive.offset = tourZ(station)
    update(distance, station, drive)
    return shadows.instanceMatrix.array.slice(0, shadows.count * 16)
  }
  return { group, drive, render, shadows, wheels }
}

test('busy waterfronts have walkers, dog companions and cyclists in their own lanes', () => {
  const { render, shadows, wheels } = sample()
  for (const [lap, bikeLanes] of [
    [coneyAt + 255, [-9.49]],
    [approachLength + walkAt + 200, [-8.04, -9.39]],
  ]) {
    const footprint = render(lap)
    assert.ok(shadows.count > 55)
    // A dog's shadow immediately follows its handler at the length of the leash.
    let dogs = 0
    for (let i = 16; i < footprint.length; i += 16) {
      const gap = Math.hypot(
        footprint[i + 12] - footprint[i - 4],
        footprint[i + 14] - footprint[i - 2],
      )
      if (gap > 1.2 && gap < 1.41 && Math.abs(footprint[i + 14] - footprint[i - 2]) < 0.45) dogs++
    }
    assert.ok(dogs > 0)
    assert.ok(wheels.count >= 2 && wheels.count % 2 === 0)
    for (let i = 0; i < wheels.count; i++) {
      const z = wheels.instanceMatrix.array[16 * i + 14]
      assert.ok(bikeLanes.some((lane) => Math.abs(lane - z) < 0.2))
    }
  }
})
test('walkers move with the trip clock, freeze for reduced motion and clear outside the district', () => {
  const { drive, render, shadows } = sample()
  const lap = approachLength + jerseyAt + 170
  const before = render(lap)
  assert.ok(shadows.count > 20)
  assert.deepEqual(render(lap), before)
  drive.elapsed += 0.3
  assert.notDeepEqual(render(lap), before)
  drive.reduced = true
  const still = render(lap)
  drive.elapsed += 1
  assert.deepEqual(render(lap), still)
  drive.tour = null
  render(lap)
  assert.equal(shadows.count, 0)
})
test('rain and corner crowds fit their shared draw buffers without invalid geometry', () => {
  const { drive, render, group } = sample()
  drive.conditions.rain = 1
  for (const [start, end] of [
    [coneyAt, coneyAt + 800],
    [approachLength + jerseyAt, approachLength + turnAt + 1000],
  ]) {
    for (let lap = start; lap <= end; lap += 57) {
      drive.elapsed += 3
      render(lap)
      for (const mesh of group.children) {
        assert.ok(mesh.count < mesh.instanceMatrix.count, mesh.name)
        assert.ok(
          mesh.instanceMatrix.array.subarray(0, 16 * mesh.count).every(Number.isFinite),
          mesh.name,
        )
      }
    }
  }
})
