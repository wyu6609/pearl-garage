import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Vector3 } from 'three'
import { makeCrashDummy } from './crashDummy.js'
import { makeTestOccupants } from './testOccupants.js'

const head = (seat) => seat.getObjectByName('ATD head')
const temple = (seat) => head(seat).localToWorld(new Vector3(0.006, 0.101, 0))
const belt = (seat, i) => {
  const mesh = seat.getObjectByName('ATD shoulder restraint')
  const p = mesh.geometry.attributes.position
  return mesh.localToWorld(
    new Vector3().fromBufferAttribute(p, i).lerp(new Vector3().fromBufferAttribute(p, i + 1), 0.5),
  )
}

test('passengers rest on both rows with lap hands and anchored, moving shoulder belts', () => {
  const { root, update, dispose } = makeTestOccupants()
  const seats = root.children
  assert.equal(seats.length, 3)
  const start = seats.map(temple)
  const anchors = seats.map((s) => [belt(s, 0), belt(s, 36), belt(s, 72)])
  for (const [i, seat] of seats.entries()) {
    const sign = i === 1 ? 1 : -1
    assert.ok(Math.abs(start[i].x - (i ? 0.84 : -0.13)) < 0.01)
    assert.ok(Math.abs(start[i].z - sign * 0.4) < 0.01)
    assert.ok(anchors[i][0].z * sign > 0.62 && anchors[i][2].z * sign < 0.23)
    const hands = seat.children.filter((m) => m.name === 'ATD grip')
    assert.equal(hands.length, 2)
    for (const hand of hands) {
      const p = hand.getWorldPosition(new Vector3())
      assert.ok(p.y < 0.94 && p.y > 0.85)
      assert.ok(start[i].x - p.x > 0.19)
    }
  }
  update({ impactTime: 0.096, mph: 50 })
  for (const [i, seat] of seats.entries()) {
    assert.ok(temple(seat).x < start[i].x - 0.12)
    assert.ok(belt(seat, 36).x < anchors[i][1].x - 0.04)
    assert.ok(belt(seat, 0).distanceTo(anchors[i][0]) < 1e-6)
    assert.ok(belt(seat, 72).distanceTo(anchors[i][2]) < 1e-6)
  }
  update({ impactTime: 0.22, mph: 50 })
  assert.ok(seats.every((s, i) => temple(s).x > start[i].x))
  update({ impactTime: -1 })
  assert.deepEqual(seats.map(temple), start)
  dispose()
})

test('lateral pulse follows the strike and keeps passenger heads inside the curtain envelope', () => {
  const occupants = makeTestOccupants()
  const driver = makeCrashDummy()
  const seats = occupants.root.children
  const start = seats.map(temple)
  const p = driver.root.getObjectByName('ATD side curtain').geometry.attributes.position
  for (const side of [1, -1])
    for (const intrusion of [0, 0.32]) {
      for (const impactTime of [0.031, 0.055, 0.08, 0.096, 0.16, 0.22, 0.46]) {
        const state = { side, impactTime, intrusion, mph: 50 }
        occupants.update(state)
        driver.update(state)
        for (const [i, seat] of seats.entries()) {
          const delta = (temple(seat).z - start[i].z) * side
          if (impactTime === 0.08) assert.ok(delta > 0.045)
          if (impactTime === 0.22) assert.ok(delta < -0.02)
          if (start[i].z * side < 0) continue
          const box = new Box3().setFromObject(head(seat), true)
          const outer = side > 0 ? box.max.z : -box.min.z
          for (let j = 0; j < p.count; j++) {
            if (
              p.getX(j) < box.min.x ||
              p.getX(j) > box.max.x ||
              p.getY(j) < box.min.y ||
              p.getY(j) > box.max.y
            )
              continue
            assert.ok(p.getZ(j) * side > outer)
          }
        }
      }
    }
  occupants.dispose()
  driver.dispose()
})

test('all passengers share their castings and release shared resources exactly once', () => {
  const { root, dispose } = makeTestOccupants()
  const car = new Group().add(root)
  assert.equal(head(root.children[0]).geometry, head(root.children[2]).geometry)
  const seen = new Set()
  let released = 0
  root.traverse((m) => {
    if (m.isMesh) {
      seen.add(m.geometry)
      seen.add(m.material)
    }
  })
  for (const item of seen) item.addEventListener('dispose', () => released++)
  dispose()
  assert.equal(released, seen.size)
  assert.equal(car.children.length, 0)
})

test('speed scales all four skull traces and lap motion, with identical poses during report sampling', () => {
  const driver = makeCrashDummy()
  const passengers = makeTestOccupants()
  const seats = [driver.root, ...passengers.root.children]
  const relative = (seat) => temple(seat).sub(seat.position)
  const start = seats.map(relative)
  const hands = seats.slice(1).map((seat) => seat.getObjectByName('ATD grip'))
  const home = hands.map((hand) => hand.position.clone())
  for (const side of [0, 1, -1]) {
    let lastHeads = start.map(() => 0)
    let lastHands = hands.map(() => 0)
    for (const mph of [5, 15, 35, 50, 100, 150]) {
      const test = { side, mph, intrusion: 0.29, impactTime: side ? 0.08 : 0.096 }
      const before = hands.map((hand) => hand.position.clone())
      driver.update(test, true)
      passengers.update(test, true)
      const traces = seats.map(temple)
      assert.deepEqual(
        hands.map((hand) => hand.position),
        before,
      )
      driver.update(test)
      passengers.update(test)
      assert.deepEqual(seats.map(temple), traces)
      const travel = seats.map((seat, i) => relative(seat).distanceTo(start[i]))
      assert.ok(travel.every((d, i) => d > lastHeads[i] && d < 0.34))
      assert.ok(traces.every((p) => Math.abs(p.z) < 0.56 && p.y > 1.1 && p.y < 1.48))
      const handTravel = hands.map((hand, i) => hand.position.distanceTo(home[i]))
      assert.ok(handTravel.every((d, i) => d > lastHands[i] && d < 0.16))
      lastHeads = travel
      lastHands = handTravel
    }
  }
  driver.dispose()
  passengers.dispose()
})

test('severe crush moves the seats, recovers from recoil and leaves the rigs folded through replay', () => {
  const driver = makeCrashDummy()
  const passengers = makeTestOccupants()
  const seats = [driver.root, ...passengers.root.children]
  const home = seats.map((seat) => seat.position.clone())
  const atRest = seats.map(temple)
  const show = (test, measureOnly = false) => {
    driver.update(test, measureOnly)
    passengers.update(test, measureOnly)
    return seats.map(temple)
  }
  for (const side of [0, 1, -1]) {
    const test = { side, mph: 150, intrusion: side ? 0.62 : 0, crush: side ? 0 : 1.63 }
    const recoil = show({ ...test, impactTime: 0.22 })
    const finish = { ...test, impactTime: 0.85 }
    const sampled = show(finish, true)
    const down = show(finish)
    assert.deepEqual(sampled, down)
    for (const [i, seat] of seats.entries()) {
      const rear = i > 1,
        near = side === (i % 2 ? -1 : 1)
      const offset = seat.position.clone().sub(home[i])
      assert.ok(Math.abs(offset.x - (!side && !rear ? 0.2 : 0)) < 1e-7)
      assert.ok(Math.abs(offset.z + side * (near ? (rear ? 0.1 : 0.3) : rear ? 0 : 0.05)) < 1e-7)
      assert.ok(down[i].y < recoil[i].y - 0.1)
      assert.ok(head(seat).rotation.z > 1)
      assert.ok(down[i].x < recoil[i].x - 0.23)
      assert.ok(
        seat.children.filter((m) => m.name === 'ATD grip').every((m) => m.position.y < 0.88),
      )
      assert.ok(belt(seat, 36).distanceTo(belt(seat, 0)) > 0.16)
    }
    assert.deepEqual(show({ ...test, impactTime: 2 }), down)
    assert.deepEqual(show({ side, mph: 150, impactTime: -1 }), atRest)
    assert.deepEqual(show(finish), down)
  }
  driver.dispose()
  passengers.dispose()
})
