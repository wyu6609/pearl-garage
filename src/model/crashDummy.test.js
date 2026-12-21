import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { hub } from './steering.js'
import { makeCrashDummy } from './crashDummy.js'

test('dummy starts at the wheel, loads the belt, flexes and rebounds without losing its anchors', () => {
  const { root, update, dispose } = makeCrashDummy()
  const grips = root.children.filter((part) => part.name === 'ATD grip')
  const head = root.getObjectByName('ATD head')
  const belt = root.getObjectByName('ATD shoulder restraint').geometry.attributes.position
  const vertex = (i) => new T.Vector3().fromBufferAttribute(belt, i)
  const anchor = (i) => vertex(i).lerp(vertex(i + 1), 0.5)
  const seat = [anchor(0), anchor(belt.count - 2)]
  const temple = () => head.localToWorld(new T.Vector3(0.006, 0.101, 0.086))
  const rest = temple()
  assert.equal(grips.length, 2)
  for (const [i, grip] of grips.entries()) {
    const contact = grip.localToWorld(new T.Vector3(-0.061, 0.03, 0))
    const side = i === 0 ? 1 : -1
    assert.ok(
      contact.distanceTo(new T.Vector3(hub.x - 0.016, hub.y + 0.052, hub.z + side * 0.166)) < 0.015,
    )
  }
  const center = anchor(36)
  update({ impactTime: 0.096 })
  assert.ok(temple().x < rest.x - 0.12)
  assert.ok(anchor(36).x < center.x - 0.045)
  assert.ok(anchor(0).distanceTo(seat[0]) < 1e-6)
  assert.ok(anchor(belt.count - 2).distanceTo(seat[1]) < 1e-6)
  update({ impactTime: 0.227 })
  assert.ok(temple().x > rest.x)
  update({ impactTime: -3 })
  assert.deepEqual(temple(), rest)
  dispose()
})

test('airbag deploys from the wheel, compresses, vents and resets on replay', () => {
  const { root, update, dispose } = makeCrashDummy()
  const airbag = root.getObjectByName('ATD driver airbag')
  const size = (impactTime) => {
    update({ impactTime })
    assert.ok(airbag.geometry.attributes.normal.array.every(Number.isFinite))
    return new T.Box3()
      .setFromBufferAttribute(airbag.geometry.attributes.position)
      .getSize(new T.Vector3())
  }
  size(0.012)
  assert.equal(airbag.visible, false)
  const full = size(0.041)
  assert.equal(airbag.visible, true)
  assert.ok(full.z > 0.55)
  assert.ok(size(0.096).x < full.x)
  assert.ok(size(0.46).z < full.z * 0.73)
  size(-1)
  assert.equal(airbag.visible, false)
  assert.deepEqual(size(0.041), full)
  const body = new T.Group()
  body.add(root)
  const disposed = new Set()
  root.children.forEach((p) => p.geometry.addEventListener('dispose', () => disposed.add(p)))
  dispose()
  assert.equal(disposed.size, root.children.length)
  assert.equal(body.children.length, 0)
})

test('T-bone restraint tracks impact side, door intrusion and rebound even across replay switches', () => {
  const { root, update, dispose } = makeCrashDummy()
  const driver = root.getObjectByName('ATD driver airbag')
  const head = root.getObjectByName('ATD head')
  const curtain = root.getObjectByName('ATD side curtain')
  const seat = root.getObjectByName('ATD seat airbag')
  const center = () => head.localToWorld(new T.Vector3(0, 0.1, 0)).z
  const rest = center()
  const extent = (mesh) => new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position)
  const strike = (side, impactTime = 0.08, intrusion = 0.26) =>
    update({ side, impactTime, intrusion })
  strike(1, 0.007, 0)
  assert.ok(!curtain.visible && !seat.visible && !driver.visible)
  strike(1, 0.08, 0)
  const clear = extent(seat).max.z
  for (const side of [1, -1]) {
    strike(side)
    assert.ok(!driver.visible && curtain.visible && seat.visible)
    assert.ok((center() - rest) * side > 0.08)
    for (const bag of [curtain, seat]) {
      const bounds = extent(bag)
      assert.ok(bounds.min.z * side > 0.45 && bounds.max.z * side > 0.45)
      assert.ok(bag.geometry.attributes.normal.array.every(Number.isFinite))
    }
    assert.ok(extent(curtain).max.x - extent(curtain).min.x > 2)
    if (side === 1) assert.ok(extent(seat).max.z < clear - 0.05)
    strike(side, 0.21)
    assert.ok((center() - rest) * side < -0.025)
    strike(side, 0.46)
    assert.ok(curtain.visible)
    strike(side)
  }
  strike(0)
  assert.ok(driver.visible && !curtain.visible && !seat.visible)
  strike(1, -1, 0)
  assert.equal(center(), rest)
  assert.ok(!curtain.visible && !seat.visible && !driver.visible)
  dispose()
})

test('50 mph front run unrolls paired A-to-C curtains and both frontal bags, then replays cleanly', () => {
  const { root, update, dispose } = makeCrashDummy()
  const left = root.getObjectByName('ATD side curtain')
  const right = root.getObjectByName('ATD opposite curtain')
  const driver = root.getObjectByName('ATD driver airbag')
  const passenger = root.getObjectByName('ATD passenger airbag')
  const bolster = root.getObjectByName('ATD seat airbag')
  const extent = (mesh) => new T.Box3().setFromObject(mesh, true)
  const show = (impactTime, side = 0, mph = 50) => update({ impactTime, side, mph })
  show(0.006)
  assert.ok([left, right, driver, passenger, bolster].every((mesh) => !mesh.visible))
  show(0.016)
  assert.ok(extent(left).min.y > 1.36)
  show(0.044)
  assert.ok([left, right, driver, passenger].every((mesh) => mesh.visible))
  assert.equal(bolster.visible, false)
  const deployed = extent(passenger)
  assert.ok(deployed.min.x < -0.71 && deployed.max.x > -0.29 && deployed.max.z < 0)
  show(0.092)
  assert.ok(extent(passenger).max.x < deployed.max.x - 0.08)
  const wide = extent(left)
  assert.ok(wide.min.x < -0.67 && wide.max.x > 1.4 && wide.min.y < 1.14 && wide.max.y > 1.53)
  assert.ok(wide.min.z > 0.5 && extent(right).max.z < -0.5)
  assert.ok(left.geometry.attributes.normal.array.every(Number.isFinite))
  show(0.46)
  assert.ok(extent(left).min.y < wide.min.y && extent(passenger).max.y < deployed.max.y)
  show(0.46, 1)
  assert.ok(
    left.visible && !right.visible && !passenger.visible && !driver.visible && bolster.visible,
  )
  show(0.46, 0, 35)
  assert.ok(
    !left.visible && !right.visible && passenger.visible && driver.visible && !bolster.visible,
  )
  show(0.46)
  assert.ok(left.visible && right.visible)
  show(-3)
  assert.ok([left, right, driver, passenger, bolster].every((mesh) => !mesh.visible))
  dispose()
})

test('speed changes refresh the grips and airbags even on the same playback frame', () => {
  const { root, update, dispose } = makeCrashDummy()
  const grips = root.children.filter((m) => m.name === 'ATD grip')
  const home = grips.map((grip) => grip.position.clone())
  const visible = () =>
    root.children.filter((m) => m.visible && / (airbag|curtain)$/.test(m.name)).length
  const show = (mph, side = 0) => update({ mph, side, impactTime: 0.096, intrusion: 0.26 })
  for (const side of [0, 1, -1]) {
    show(150, side)
    assert.equal(visible(), side ? 2 : 4)
    const fast = grips.map((grip, i) => grip.getWorldPosition(new T.Vector3()).distanceTo(home[i]))
    show(50, side)
    assert.ok(
      grips.every(
        (grip, i) => grip.getWorldPosition(new T.Vector3()).distanceTo(home[i]) < fast[i],
      ),
    )
    show(49, side)
    assert.equal(visible(), 2)
    show(15, side)
    assert.equal(visible(), 2)
    show(14, side)
    assert.equal(visible(), 0)
    assert.deepEqual(
      grips.map((grip) => grip.position),
      home,
    )
    show(5, side)
    assert.equal(visible(), 0)
    assert.deepEqual(
      grips.map((grip) => grip.position),
      home,
    )
  }
  dispose()
})

test('the severe seat displacement follows crush while scrubbing at a fixed impact time', () => {
  const { root, update, dispose } = makeCrashDummy()
  const legs = root.getObjectByName('ATD pelvis and legs')
  const wheel = root.getObjectByName('ATD driver airbag')
  const side = { mph: 150, side: 1, impactTime: 0.1 }
  update({ ...side, intrusion: 0.34 })
  const early = root.position.z
  update({ ...side, intrusion: 0.62 })
  assert.ok(root.position.z < early - 0.1)
  root.updateMatrixWorld()
  assert.ok(new T.Box3().setFromObject(legs, true).max.z < 0.21)
  const frontal = { ...side, side: 0 }
  update({ ...frontal, crush: 0.77 })
  const initial = wheel.getWorldPosition(new T.Vector3())
  update({ ...frontal, crush: 1.63 })
  const final = wheel.getWorldPosition(new T.Vector3())
  assert.ok(Math.abs(final.x - initial.x - 0.34) < 1e-6)
  assert.ok(new T.Box3().setFromObject(legs, true).min.x > -0.23)
  update({ ...frontal, impactTime: -1, crush: 0 })
  assert.deepEqual(legs.morphTargetInfluences, [0, 0])
  dispose()
})
