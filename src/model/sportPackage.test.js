import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, PerspectiveCamera, Vector3 } from 'three'
import { makeWheels } from '../pearlWheels.js'
import { sportDuration, sportPose } from '../trailKit.js'
import { makeExploded } from './exploded.js'
import { addHeadlamps } from './headlamps.js'
import { batchParts, makeKit } from './parts.js'
import { makeSportPackage, sportLift } from './sportPackage.js'
import { sportRadius } from './sportWheel.js'

function garage() {
  const kit = makeKit()
  kit.front = (h, z) => -2.16 + 0.16 * (z / 0.82) ** 3.6
  kit.side = () => 0.91
  addHeadlamps(kit)
  const body = batchParts(kit.body)
  const parts = body.children.slice()
  const wheels = makeWheels()
  const sport = makeSportPackage(body, wheels)
  return { body, wheels, parts, sport }
}

const finish = (m) => [m.color.getHex(), m.opacity, m.envMapIntensity]
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' versus ' + b)

test('Sport lowers the body, rolls on four unspaced tires and restores the SE hardware and lenses', () => {
  const { body, parts, wheels, sport } = garage()
  const [aero] = sport.inspectionRoots
  const lamp = (name) => parts.find((m) => m.material.name === name).material
  const lens = lamp('pearl-lens-cover'),
    drl = lamp('pearl-drl')
  const clear = finish(lens),
    optic = finish(drl)
  const stock = wheels.children.map((h) => h.position.clone())
  assert.equal(aero.parent, body)
  assert.ok(!aero.visible)
  for (const time of [1.8, 4.3, 5.8, 8.3]) {
    sport.update(sportPose(time))
    assert.equal(wheels.getObjectByName('1-inch wheel spacer'), undefined)
    assert.deepEqual(finish(lens), clear)
  }
  sport.update(sportPose(9))
  assert.ok(lens.opacity > clear[1] && lens.opacity < 0.68)
  near(sport.update(sportPose(sportDuration)), sportLift)
  assert.ok(sportLift < 0)
  assert.ok(aero.visible && aero.children.every((m) => m.visible))
  assert.deepEqual(finish(lens), [0x121820, 0.68, 0.85])
  assert.deepEqual(finish(drl), optic)
  near(wheels.userData.rollingRadius, sportRadius)
  wheels.updateMatrixWorld(true)
  for (const hub of wheels.children) {
    const pieces = []
    hub.traverseVisible((m) => {
      if (m.userData.sportWheel) pieces.push(m)
    })
    assert.deepEqual(
      pieces.map((m) => m.userData.sportWheel),
      ['tire', 'rim', 'lugs'],
    )
    assert.ok(!hub.getObjectByName('Black alloy').visible)
    assert.ok(hub.getObjectByName('Brake rotor').visible)
    near(hub.position.y, sportRadius)
    const tire = new Box3().setFromObject(pieces[0], true)
    assert.ok(Math.abs(tire.min.y) < 0.001)
    near(tire.getCenter(new Vector3()).z, hub.position.z)
  }

  function checkStock() {
    assert.deepEqual(finish(lens), clear)
    assert.deepEqual(finish(drl), optic)
    assert.equal(wheels.userData.rollingRadius, undefined)
    assert.deepEqual(
      wheels.children.map((h) => h.position),
      stock,
    )
    assert.ok(wheels.children.every((h) => h.getObjectByName('Black alloy').visible))
    assert.equal(wheels.getObjectByName('Continental SportContact 7'), undefined)
  }
  near(sport.update(sportPose(0)), 0)
  assert.ok(!aero.visible)
  checkStock()
  sport.update(sportPose(sportDuration))
  sport.dispose()
  assert.equal(aero.parent, null)
  checkStock()
})

test('Sport inspection separates the installed aero, smoked optics and wheel stacks into pickable parts', (t) => {
  const { parts, wheels, sport } = garage()
  sport.update(sportPose(sportDuration))
  const view = makeExploded(parts, wheels, sport)
  t.after(() => {
    view.dispose()
    sport.dispose()
  })
  const camera = new PerspectiveCamera(18, 1.44)
  function show(mode, a, e, amount = 1) {
    view.frame(camera, a, e, 1, { mode, amount })
    view.root.updateMatrixWorld(true)
    camera.updateMatrixWorld(true)
    return view.root.children.filter((m) => m.visible && m.userData.ranges)
  }
  function pick(range) {
    const aim = range.bounds
      .getCenter(new Vector3())
      .add(new Vector3(...range.offset))
      .project(camera)
    assert.equal(view.pick(camera, aim.x, aim.y), range.name)
  }
  const whole = show('all', 1.02, 0.39, 0)
  assert.equal(whole.filter((m) => m.name === 'sportWheels').length, 12)
  assert.ok(!whole.some((m) => ['trailWheels', 'wheels'].includes(m.name)))
  const list = show('sport', 1.02, 0.39)
  const lenses = list.filter((m) => m.material.name === 'pearl-lens-cover')
  assert.deepEqual(new Set(lenses.map((m) => m.name)), new Set(['lampRight', 'lampLeft']))
  for (const lens of lenses) {
    assert.equal(lens.userData.ranges[0].name, 'Smoked wraparound lens')
    near(lens.material.opacity, 0.68)
  }
  pick(lenses.find((m) => m.name === 'lampLeft').userData.ranges[0])
  const headlight = show('lampLeft', 1.23, 0.62).flatMap((m) => m.userData.ranges)
  assert.ok(headlight.some((part) => part.name === 'Smoked wraparound lens'))
  assert.ok(!headlight.some((part) => part.name === 'Clear wraparound lens'))
  for (const [mode, a, e, part] of [
    ['sportFront', 0.51, 0.45, 'Front splitter'],
    ['sportRear', 2.77, 0.33, 'Twin-channel diffuser'],
    ['sportSides', 0.93, 0.48, 'Left · Side skirt'],
  ]) {
    const aero = show(mode, a, e)
    assert.ok(aero.every((m) => m.name === mode))
    pick(aero.flatMap((m) => m.userData.ranges).find((p) => p.name === part))
  }
  for (const mode of ['frontWheel', 'rearWheel']) {
    const stack = show(mode, 0.26, 0.16).filter((m) => m.name === 'sportWheels')
    assert.equal(stack.length, 3)
    assert.ok(stack.some((m) => m.userData.ranges[0].name.includes('Continental')))
    for (const m of stack) pick(m.userData.ranges[0])
  }
})
