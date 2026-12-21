import assert from 'node:assert/strict'
import test from 'node:test'
import { bikeOuting } from './ride.js'
import { roofSequence } from './roofKit.js'
import { trailDuration, trailPose, trailSequence } from './trailKit.js'

function garage() {
  const camera = { azimuth: 0.8, elevation: 0.2, zoom: 1.1 }
  const carrier = bikeOuting(camera)
  const roof = roofSequence(camera)
  const kit = trailSequence(camera, carrier, roof)
  const sounds = []
  const step = (dt, blocked = false) => kit.step(dt, blocked, { trail: (s) => sounds.push(s) })
  return { camera, carrier, roof, kit, step, sounds }
}

test('wait for closed panels, then change wheels before mounting the spare and loading the rack', () => {
  const { kit, step, sounds } = garage()
  kit.toggle(false)
  step(3, true)
  assert.equal(kit.pose, null)
  assert.equal(kit.rackState, 'moving')
  assert.deepEqual(sounds, [])
  step(4.6)
  assert.equal(kit.caption, 'Fitting 1-inch wheel spacers')
  step(3.9)
  assert.deepEqual(trailPose(8.5), { wheels: 1, carrier: 0, roof: 0 })
  assert.equal(kit.pose.wheels, 1)
  assert.equal(sounds.filter((s) => s === 'loosen').length, 5)
  assert.equal(sounds.filter((s) => s === 'tighten').length, 5)
  step(4)
  assert.equal(kit.pose.carrier, 1)
  assert.equal(kit.pose.roof, 0)
  step(6)
  assert.equal(kit.rackState, 'loaded')
  assert.equal(kit.pose.roof, 1)
  assert.equal(kit.pose.shot, null)
  assert.equal(kit.pose.lit, true)
  assert.equal(sounds.at(-1), 'power')
  kit.toggle(false)
  step(20)
  assert.equal(kit.pose, null)
  assert.equal(kit.fitted, false)
  assert.equal(kit.rackState, null)
})

test('reverse the install without a jump and let manual orbit take over mid-swap', () => {
  const { kit, step, camera, sounds } = garage()
  kit.toggle(false)
  step(2.18)
  const partial = kit.pose
  assert.equal(partial.shot.weight, 1)
  kit.toggle(false)
  assert.deepEqual(kit.pose, partial)
  step(0.2)
  assert.ok(kit.pose.wheels < partial.wheels)
  kit.toggle(false)
  kit.cancelLook()
  camera.azimuth = 2.74
  step(3)
  assert.equal(kit.pose.shot, null)
  assert.equal(camera.azimuth, 2.74)
  kit.toggleLights()
  step(11.6)
  assert.equal(kit.pose.lit, false)
  assert.doesNotMatch(kit.caption, /lights on/)
  step(trailDuration)
  assert.equal(sounds.includes('power'), false)
  assert.equal(kit.busy, false)
})

test('stow both occupied mounts, then return them in travel position', () => {
  const { kit, step, carrier, roof } = garage()
  carrier.toggle(false)
  carrier.finish()
  roof.toggleTent(true)
  roof.toggleTent(true)
  assert.equal(roof.deployed, true)
  kit.toggle(false)
  assert.equal(carrier.active, false)
  assert.equal(roof.tent, false)
  step(20)
  kit.toggle(false)
  step(6)
  assert.equal(roof.tent, false)
  step(12)
  assert.equal(roof.tent, true)
  assert.equal(roof.deployed, false)
  assert.equal(carrier.active, true)
  assert.equal(carrier.boarding, false)
  kit.toggle(true)
  assert.equal(kit.busy, false)
  assert.equal(kit.pose.roof, 1)
  kit.clear()
  assert.equal(kit.pose, null)
  assert.equal(roof.tent, false)
  assert.equal(carrier.active, false)
})

test('changing a single accessory only restores the other mount and hands off once', () => {
  for (const item of ['bike', 'tent', 'box']) {
    const { kit, step, carrier, roof } = garage()
    carrier.toggle(true)
    roof.toggle(true)
    kit.toggle(true)
    kit.toggle(false, item)
    assert.equal(step(0.5), undefined)
    assert.equal(item === 'tent' ? kit.finish() : step(4), item)
    assert.equal(kit.finish(), null)
    assert.equal(carrier.active, item !== 'bike')
    assert.equal(roof.active, item === 'bike')
    assert.equal(kit.fitted, false)
  }
})
