import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Vector3 } from 'three'
import { dropTrim } from './loosePart.js'

const up = new Vector3(0, 1, 0)
const hit = { x: -21, z: 18, yaw: 0.72, time: 10, speed: 13, localX: -2.34, localZ: -0.36 }
const bumper = new Vector3(-2.2, 0.29, 0)
const box = new Box3().setFromCenterAndSize(bumper, new Vector3(0.2, 0.11, 1.78))
test('released spoiler starts on the car and stays in the world after sliding to a stop', () => {
  const group = new Group()
  const update = dropTrim(group, hit, bumper, box)
  const original = bumper.clone().applyAxisAngle(up, hit.yaw)
  assert.ok(group.position.distanceTo(original) < 1e-8)
  const initial = { x: hit.x, z: hit.z, courseTime: hit.time + 0.25 }
  update(initial)
  const early = group.position.clone()
  update({ ...initial, courseTime: hit.time + 4 })
  const rest = group.position.clone()
  const q = group.quaternion.clone()
  assert.ok(rest.clone().applyAxisAngle(up, -hit.yaw).z < -1.4)
  update({ ...initial, courseTime: hit.time + 100, x: hit.x + 40, z: hit.z - 80, yaw: -2 })
  assert.ok(group.position.distanceTo(rest.clone().add(new Vector3(-40, 0, 80))) < 1e-8)
  assert.ok(group.quaternion.equals(q))
  update(initial)
  assert.ok(group.position.equals(early))
  update({ ...initial, reduced: true })
  assert.ok(group.position.distanceTo(rest) < 1e-8)
})

test('ground and contact planes support every corner through both bounces', () => {
  for (const [center, size, x, z] of [
    [bumper, [0.2, 0.11, 1.78], -2.34, -0.955],
    [new Vector3(2.2, 0.37, 0.03), [0.25, 0.17, 1.68], 2.34, 0.955],
    [new Vector3(-0.64, 1.16, 0.985), [0.18, 0.21, 0.23], -0.8, 1.12],
    [new Vector3(0.68, 0.36, -0.91), [0.85, 0.16, 0.057], 0.94, -0.955],
  ]) {
    const group = new Group()
    const bounds = new Box3().setFromCenterAndSize(center, new Vector3(...size))
    const pivot = center.clone().add(new Vector3(0.008, 0.01, 0))
    const normal = new Vector3(
      Math.abs(x) > 2 ? -Math.sign(x) : 0,
      0,
      Math.abs(x) > 2 ? 0 : -Math.sign(z),
    ).applyAxisAngle(up, hit.yaw)
    const face = new Vector3(x, 0, z).applyAxisAngle(up, hit.yaw)
    const update = dropTrim(
      group,
      { ...hit, localX: x, localZ: z, normalX: normal.x, normalZ: normal.z },
      pivot,
      bounds,
    )
    function gap(duration) {
      update({ ...hit, courseTime: hit.time + duration })
      let minY = Infinity
      for (const a of [bounds.min, bounds.max])
        for (const b of [bounds.min, bounds.max])
          for (const c of [bounds.min, bounds.max]) {
            const p = new Vector3(a.x, b.y, c.z)
              .sub(pivot)
              .applyQuaternion(group.quaternion)
              .add(group.position)
            minY = Math.min(minY, p.y)
            assert.ok(p.sub(face).dot(normal) > 0)
          }
      assert.ok(minY >= 0)
      return minY
    }
    for (let i = 0; i <= 180; i++) gap(i / 100)
    assert.ok(gap(update.landAfter) < 0.004)
    assert.ok(gap((update.landAfter + update.reboundAfter) / 2) > 0.01)
    assert.ok(gap(update.reboundAfter) < 0.004)
    assert.ok(gap(2) < 0.004)
  }
})
