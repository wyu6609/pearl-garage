import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Vector3 } from 'three'
import { createCrashTest, frontalBody, frontalMotion } from '../crashTest.js'
import { sideMotion } from '../sideMotion.js'
import { dummyReleaseTime } from '../rupture.js'
import { sectionMatrix } from './shellFailure.js'
import { makeTestOccupants } from './testOccupants.js'
import { makeDummyRelease } from './dummyRelease.js'

function rig(side, mph) {
  const occupants = makeTestOccupants()
  const vehicle = new Group()
  const body = new Group()
  vehicle.add(body)
  body.add(occupants.root)
  const run = createCrashTest(1, side, mph)
  const release = makeDummyRelease({ body, occupants }, run)
  const { mount } = release
  function seek(t) {
    Object.assign(run, { impactTime: t }, side ? sideMotion(t, side, mph) : frontalMotion(t, run))
    if (side) {
      vehicle.rotation.y = run.yaw
      body.rotation.x = run.roll
      body.position.z = -0.46 * Math.sin(run.roll)
    } else {
      const { pitch, x, y } = frontalBody(run)
      body.rotation.z = pitch
      body.position.set(x, y, 0)
    }
    occupants.update(run)
    release.update(run)
    vehicle.updateMatrixWorld(true)
    return run
  }
  return { seek, occupants, body, mount, release }
}

test('the rear mount follows the opening shell once per frame before release', () => {
  const { seek, mount, body, release, occupants } = rig(1, 149)
  const sample = seek(0.54)
  const matrix = mount.matrix.clone()
  const local = matrix.clone().compose(mount.position, mount.quaternion, mount.scale)
  assert.ok(matrix.equals(sectionMatrix(sample, true).multiply(local)))
  seek(0.54)
  assert.ok(mount.matrix.equals(matrix))
  seek(1.7)
  assert.ok(mount.visible)
  assert.equal(body.getObjectByName('Released test hardware'), undefined)
  release.dispose()
  assert.ok(mount.matrixAutoUpdate)
  occupants.dispose()
})

const marker = (part, name) => part.getObjectByName(name).getWorldPosition(new Vector3())
const bottom = (part) => new Box3().setFromObject(part, true).min.y
for (const side of [0, 1, -1]) {
  test('maximum speed release is continuous, grounded and reversible for side ' + side, () => {
    const { seek, mount, body, release, occupants } = rig(side, 150)
    const hardware = body.getObjectByName('Released test hardware')
    const dummy = hardware.getObjectByName('Released ATD')
    const arm = hardware.getObjectByName('Detached shoulder assembly')
    const belt = mount.getObjectByName('ATD shoulder restraint')
    assert.equal(mount, occupants.root.children[side > 0 ? 2 : 1])
    let disposed = false
    belt.geometry.addEventListener('dispose', () => (disposed = true))

    seek(dummyReleaseTime - 1e-6)
    const head = marker(mount, 'ATD head')
    const hand = marker(mount, 'ATD grip')
    assert.ok(mount.visible && !hardware.visible)
    seek(dummyReleaseTime)
    assert.ok(!mount.visible && hardware.visible)
    assert.ok(marker(dummy, 'ATD head').distanceTo(head) < 0.0001)
    assert.ok(marker(arm, 'ATD grip').distanceTo(hand) < 0.0001)
    assert.equal(dummy.getObjectByName('ATD shoulder restraint'), undefined)
    assert.ok(
      hardware.getObjectByName('Broken restraint').getObjectByName('ATD shoulder restraint'),
    )
    seek(0.62)
    const angle = dummy.matrixWorld.clone()
    const elbow = marker(arm, 'ATD forearm')
    seek(0.620001)
    assert.ok(marker(arm, 'ATD forearm').distanceTo(elbow) < 0.0001)
    seek(0.9)
    assert.ok(Math.abs(dummy.matrixWorld.elements[5] - angle.elements[5]) > 0.1)
    for (let i = 0; i <= 15; i++) {
      seek(0.65 + 0.06 * i)
      assert.ok(bottom(dummy) >= 0 && bottom(arm) >= 0)
    }
    seek(1.7)
    const settled = marker(dummy, 'ATD head')
    const loose = marker(arm, 'ATD grip')
    assert.ok(bottom(dummy) < 0.01 && bottom(arm) < 0.01)
    assert.ok(loose.distanceTo(settled) > 0.55 && Math.abs(settled.z) > 2.5)
    seek(2.1)
    assert.ok(marker(dummy, 'ATD head').distanceTo(settled) < 1e-6)
    assert.ok(marker(arm, 'ATD grip').distanceTo(loose) < 1e-6)
    seek(0)
    assert.ok(mount.visible && !hardware.visible)
    seek(1.7)
    assert.ok(marker(dummy, 'ATD head').distanceTo(settled) < 1e-6)
    release.dispose()
    assert.ok(!disposed && !hardware.parent && mount.visible && mount.matrixAutoUpdate)
    occupants.dispose()
  })
}
