import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Group, Raycaster, Vector3 } from 'three'
import { makeWheels } from '../pearlWheels.js'
import { ko2Radius, ko2Offset, ko2Lugs, makeKo2Wheel } from './ko2.js'
import { makeTrailWheels, trailLift } from './trailWheels.js'
import { sportLugs } from './sportWheel.js'
import { makeTrailPackage } from './trailPackage.js'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' versus ' + b)
function rig() {
  const wheels = makeWheels(),
    template = makeKo2Wheel()
  const corners = wheels.children.map((hub) => {
    const disc = hub.getObjectByName('Brake rotor')
    return {
      hub,
      disc,
      rim: disc.parent,
      caliper: hub.getObjectByName('Caliper'),
      stock: hub.getObjectByName('Black alloy'),
    }
  })
  const change = makeTrailWheels(wheels, template)
  return { wheels, template, corners, change }
}

test('all twenty lugs come off in a star sequence and tighten in reverse, coaxial with each stud', () => {
  const { wheels, corners, change } = rig()
  for (const [index, id] of [0, 2, 4, 1, 3].entries()) {
    for (const fitting of [false, true]) {
      const time = 0.135 + 0.04 * index
      change.update(fitting ? 1 - time : time)
      wheels.updateMatrixWorld(true)
      for (const { hub } of corners) {
        const gun = hub.getObjectByName('Cordless impact wrench')
        const [x, y] = ko2Lugs[id]
        near(gun.position.x, x)
        near(gun.position.y, y)
        const seated = gun.parent.children.find((m) => m.name === 'Threaded lug' && m.visible)
        near(seated.position.z - gun.position.z, 0)
        if (index < 4) {
          const remaining = gun.parent.children.at(-1)
          near(remaining.position.z, fitting ? ko2Lugs[id][2] + ko2Offset + 0.0254 : 0.0855)
        }
        assert.ok(gun.getObjectByName('Rotating deep socket').rotation.z > 0)
        assert.equal(
          gun.parent.children.filter((m) => m.name === 'Threaded lug' && m.visible).length,
          5 - index,
        )
        const support = hub.getObjectByName('Hydraulic support')
        const bounds = new Box3().setFromObject(support)
        assert.ok(bounds.min.y >= 0 && bounds.max.y > 0.43 && bounds.max.y < 0.44)
      }
    }
  }
  change.dispose()
})

test('wheel change keeps brakes attached, rolls the two sets clear separately and restores the stock scene', () => {
  const { wheels, template, corners, change } = rig()
  const objects = []
  wheels.traverse((o) => objects.push(o))
  const shared = template.children[0]
  let releases = 0
  shared.geometry.addEventListener('dispose', () => releases++)
  for (const t of [0.45, 0.5, 0.55, 0.5, 0.45]) {
    near(change.update(t), 0.17)
    wheels.updateMatrixWorld(true)
    for (const { hub, disc, rim, caliper, stock } of corners) {
      assert.ok(!stock.visible && disc.visible && caliper.visible)
      assert.equal(disc.parent, rim)
      assert.equal(caliper.parent, hub)
      const old = hub.getObjectByName('SE wheel withdrawal')
      const next = hub.getObjectByName(template.name)
      assert.equal(old.visible, t < 0.5)
      assert.equal(next.visible, t > 0.5)
      assert.equal(next.children[0].geometry, shared.geometry)
      if (t === 0.5) continue
      const wheel = t < 0.5 ? old : next
      const radius = t < 0.5 ? 0.364 : ko2Radius
      near(wheel.getWorldPosition(new Vector3()).y, radius)
      assert.ok(wheel.position.z > 0.45)
      near(wheel.rotation.z * radius, -wheel.position.x)
    }
  }
  change.dispose()
  const reset = []
  wheels.traverse((o) => reset.push(o))
  assert.ok(reset.length === objects.length && reset.every((o, i) => o === objects[i]))
  for (const { hub, stock } of corners) {
    assert.ok(stock.visible)
    near(hub.position.y, 0.364)
  }
  assert.equal(releases, 0)
  assert.equal(shared.material.opacity, 1)
})

test('installed stance adds two inches plus tire growth and rolls at the new radius in both drive modes', () => {
  const { wheels, template, corners, change } = rig()
  const distance = 0.924
  wheels.userData.roll(distance)
  near(change.update(1), trailLift)
  near(trailLift, 0.0508 + ko2Radius - 0.364)
  wheels.userData.roll(distance, 0.22)
  for (const { hub, rim, stock } of corners) {
    const next = hub.getObjectByName(template.name)
    near(next.position.z, ko2Offset + 0.0254)
    near(hub.position.y, ko2Radius)
    assert.equal(next.parent, rim)
    near(rim.rotation.z, (Math.sign(hub.position.z) * distance) / ko2Radius)
    assert.ok(!stock.visible && next.visible && next.getObjectByName('Lug nuts').visible)
    assert.equal(hub.getObjectByName('Wheel service'), undefined)
    assert.equal(hub.getObjectByName('Wheel lift'), undefined)
    const coil = hub.getObjectByName('SE front coil')
    if (coil) near(coil.parent.position.y, 0.0508)
  }
  const free = { x: 0, z: 0, yaw: 0 }
  wheels.userData.roll(0, 0, free)
  free.x = -ko2Radius
  wheels.userData.roll(ko2Radius, 0, free)
  for (const { hub, rim } of corners) near(rim.rotation.z, Math.sign(hub.position.z))
  wheels.userData.roll(distance)
  near(change.update(0), 0)
  wheels.userData.roll(distance)
  for (const { hub, rim } of corners)
    near(rim.rotation.z, (Math.sign(hub.position.z) * distance) / 0.364)
  change.dispose()
})

test('one-inch spacers seat between each rotor and KO2 pad without moving the brakes or spare', () => {
  const { wheels, corners, template, change } = rig()
  const name = '1-inch wheel spacer'
  const brakeCenters = corners.map(({ disc }) => disc.getWorldPosition(new Vector3()))
  for (const t of [0.4, 0.5, 0.56, 0.68, 1, 0.5, 0.4]) {
    change.update(t)
    wheels.updateMatrixWorld(true)
    for (const [i, { hub, rim, disc }] of corners.entries()) {
      const spacer = hub.getObjectByName(name)
      assert.equal(spacer.visible, t > 0.45)
      if (t === 0.5) assert.ok(spacer.position.z > 0.03)
      if (t < 0.56) continue
      assert.equal(spacer.parent, rim)
      near(spacer.position.z, 0.03)
      near(disc.getWorldPosition(new Vector3()).z, brakeCenters[i].z)
      if (t < 0.68) continue
      const wheel = hub.getObjectByName(template.name)
      const z = wheel.getWorldPosition(new Vector3()).z
      near(z - brakeCenters[i].z, Math.sign(z) * 0.0434)
      // Measure the two mating faces along the axle, between two studs.
      const ray = new Raycaster(
        rim.localToWorld(new Vector3(0.047, 0, 0.18)),
        new Vector3(0, 0, -1).transformDirection(rim.matrixWorld),
      )
      const face = ray.intersectObject(spacer)[0]
      near(0.18 - face.distance, 0.0554)
      ray.ray.origin.copy(rim.localToWorld(new Vector3(0.047, 0, -0.18)))
      ray.ray.direction.negate()
      const alloy = wheel.getObjectByName('17-inch bronze alloy and bead ring')
      near(ray.intersectObject(alloy)[0].distance - 0.18, 0.0554)
    }
  }
  assert.equal(template.getObjectByName(name), undefined)
  change.dispose()
  assert.equal(wheels.getObjectByName(name), undefined)
})

test('a direct wheel exchange keeps the SE tire and its floor shadow out of the hub handoff', () => {
  const { change, corners } = rig()
  for (const t of [0.51, 0.49, 0.45, 0.46, 0.5]) {
    change.update(t, true)
    for (const { hub, stock } of corners) {
      assert.equal(stock.visible, false)
      assert.equal(hub.getObjectByName('SE wheel withdrawal').visible, false)
      const fixture = hub.getObjectByName('Wheel lift')
      assert.ok(fixture.children.filter((m) => m.name === 'Tire contact').every((m) => !m.visible))
    }
  }
  change.dispose()
})

test('each Sport adapter seats on the rotor before the rim and has a flush 50.8 mm pad', (t) => {
  const wheels = makeWheels()
  const kit = makeTrailPackage(new Group(), wheels)
  t.after(kit.dispose)
  const name = '2-inch wheel spacer'
  function fit(progress, sport = true) {
    kit.update({ sport, wheels: progress, exchange: true, tint: 0, aero: 0 }, 0)
    wheels.updateMatrixWorld(true)
  }
  fit(1, false)
  for (const p of [0.45, 0.5, 0.56, 1, 0.56, 0.5, 0.45]) {
    fit(p)
    for (const hub of wheels.children) {
      assert.equal(hub.getObjectByName('1-inch wheel spacer'), undefined)
      const adapter = hub.getObjectByName(name)
      const axle = hub.getObjectByName('Brake rotor').parent
      const wheel = hub.getObjectByName('Continental SportContact 7')
      assert.equal(adapter.userData.sportWheel, 'spacer')
      assert.equal(adapter.parent, axle)
      assert.equal(adapter.visible, p > 0.45)
      if (p === 0.5) assert.ok(adapter.position.z > 0.03 && !wheel.visible)
      if (p < 0.56) continue
      near(adapter.position.z, 0.03)
      if (p === 0.56) {
        assert.ok(wheel.position.z > 0.45)
        continue
      }
      near(wheel.position.z, 0.0508)
      const ray = new Raycaster(
        axle.localToWorld(new Vector3(0.047, 0, 0.18)),
        new Vector3(0, 0, -1).transformDirection(axle.matrixWorld),
      )
      near(0.18 - ray.intersectObject(adapter)[0].distance, 0.0808)
      ray.ray.origin.copy(axle.localToWorld(new Vector3(0.047, 0, -0.18)))
      ray.ray.direction.negate()
      near(ray.intersectObject(wheel.children[1])[0].distance - 0.18, 0.0808)
      // The stepped pilot projects into the bore without intersecting its bevel.
      ray.ray.origin.copy(axle.localToWorld(new Vector3(0, 0, 0.085)))
      ray.ray.direction.set(1, 0, 0).transformDirection(axle.matrixWorld)
      const bore = ray.intersectObject(wheel.children[1])[0].distance
      ray.ray.origin.copy(axle.localToWorld(new Vector3(0.04, 0, 0.085)))
      ray.ray.direction.negate()
      const pilot = 0.04 - ray.intersectObject(adapter)[0].distance
      assert.ok(pilot < bore && bore - pilot < 0.0003)
    }
  }
  fit(1, false)
  assert.equal(wheels.getObjectByName(name), undefined)
  assert.ok(wheels.getObjectByName('1-inch wheel spacer').visible)
})

test('the Sport wrench, replacement studs and alloy lug seats share the clocked bolt pattern', (t) => {
  const wheels = makeWheels()
  const kit = makeTrailPackage(new Group(), wheels)
  t.after(kit.dispose)
  for (const [index, id] of [0, 2, 4, 1, 3].entries()) {
    const time = 0.135 + 0.04 * index
    for (const fitting of [false, true]) {
      kit.update({ sport: true, wheels: fitting ? 1 - time : time, tint: 0, aero: 0 }, 0)
      wheels.updateMatrixWorld(true)
      for (const hub of wheels.children) {
        const tool = hub.getObjectByName('Cordless impact wrench')
        const wheel = hub.getObjectByName('Continental SportContact 7')
        const [x, y, z] = sportLugs[id]
        const target = new Vector3(x, y, z)
        if (fitting) target.applyMatrix4(wheel.matrix)
        near(tool.position.x, target.x)
        near(tool.position.y, target.y)
        if (!fitting) continue
        const spacer = hub.getObjectByName('2-inch wheel spacer')
        const axis = new Vector3(0, 0, -1).transformDirection(spacer.parent.matrixWorld)
        const ray = new Raycaster(spacer.parent.localToWorld(target), axis)
        const tip = ray.intersectObject(spacer)[0].distance
        assert.ok(tip > 0.002 && tip < 0.004)
        assert.equal(ray.intersectObject(wheel.children[1]).length, 0)
      }
    }
  }
})
