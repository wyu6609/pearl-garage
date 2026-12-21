import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Raycaster, Vector3 } from 'three'
import { makeDitchLights, makeTrailRoof } from './trailRoof.js'

const bounds = (part) => new Box3().setFromObject(part, true)
const installed = (t, make = makeTrailRoof) => {
  const kit = make()
  t.after(kit.dispose)
  kit.update(1, true)
  kit.root.updateMatrixWorld(true)
  return kit
}

test('Prinsu rail clamps land on both flush rails and the last crossbars clear the antenna and open gate', (t) => {
  const { root } = installed(t)
  const frame = root.getObjectByName('Prinsu platform')
  const rack = bounds(frame)
  const feet = root.getObjectByName('Prinsu feet')
  // The cap and blade stay aft of 1.64 m over the full swing (liftgate.test).
  assert.ok(rack.max.x + 0.06 < 1.64)
  assert.ok(rack.min.x > -0.36 && rack.min.y > 1.6)
  for (const sign of [1, -1]) {
    for (const [x, y, z] of [
      [0.145, 1.689, 0.605],
      [0.55, 1.702, 0.599],
      [1.005, 1.705, 0.597],
      [1.386, 1.696, 0.6],
    ]) {
      const ray = new Raycaster(new Vector3(x, y - 0.02, z * sign), new Vector3(0, 1, 0))
      const contact = ray.intersectObject(feet)[0].point.y
      assert.ok(Math.abs(contact - y) < 0.005)
    }
  }
  for (const x of [1.318, 1.414, 1.486, 1.512]) {
    const ray = new Raycaster(new Vector3(x, 1.678, 0), new Vector3(0, 1, 0), 0, 0.11)
    assert.equal(ray.intersectObject(root).length, 0)
  }
  for (const name of ['Starlink Mini', 'Camping case', 'Bedroll', 'Recovery boards', 'Awning']) {
    const gear = bounds(root.getObjectByName(name))
    assert.ok(gear.max.y < 2 && gear.min.y > 1.735)
    assert.ok(gear.min.z > -0.78 && gear.max.z < 0.78)
    assert.ok(gear.max.x < rack.max.x)
  }
})

test('ditch beams and the roof flood bar install and power independently', (t) => {
  const roof = installed(t)
  const ditch = installed(t, makeDitchLights)
  const bar = roof.root.getObjectByName('40-inch LED flood bar')
  const size = bounds(bar).getSize(new Vector3())
  assert.ok(size.z > 1 && size.z < 1.05)
  assert.equal(ditch.root.getObjectByName(bar.name), undefined)
  const left = ditch.root.getObjectByName('Left ditch light')
  const right = ditch.root.getObjectByName('Right ditch light')
  assert.ok(bounds(left).min.z > 0.53 && bounds(right).max.z < -0.53)
  for (const [lamp, side] of [
    [left, 1],
    [right, -1],
  ]) {
    assert.equal(roof.root.getObjectByName(lamp.name), undefined)
    const seat = new Vector3(-1.126, 1.253, side * 0.602)
    seat.x -= 0.005 * Math.cos(0.41)
    seat.z += side * 0.005 * Math.sin(0.41)
    assert.ok(lamp.getWorldPosition(new Vector3()).distanceTo(seat) < 1e-8)
    const axis = new Vector3(-1, 0, 0).transformDirection(lamp.matrixWorld)
    assert.ok(Math.abs(axis.z - Math.sin(side * 0.41)) < 1e-8)
  }
  for (const [progress, power, roofOn, ditchOn] of [
    [0.55, true, false, false],
    [0.92, true, false, false],
    [0.93, true, false, true],
    [0.97, true, true, true],
    [1, false, false, false],
    [1, true, true, true],
  ]) {
    roof.update(progress, power)
    ditch.update(progress, power)
    for (const lamp of [bar, left, right]) {
      const lit = lamp === bar ? roofOn : ditchOn
      assert.equal(lamp.getObjectByName('LED spill').visible, lit)
      const lens = lamp.getObjectByName('LED reflector cells')
      assert.equal(lens.material.emissiveIntensity > 0, lit)
    }
  }
  roof.update(0, false)
  assert.equal(left.getObjectByName('LED spill').visible, true)
  ditch.update(0, false)
  roof.update(1, true)
  assert.equal(left.getObjectByName('LED spill').visible, false)
  assert.equal(bar.getObjectByName('LED spill').visible, true)
})

test('brackets and base bolts seat before each pod pivots and aims', (t) => {
  const lights = installed(t, makeDitchLights)
  for (const [name, delay, sign] of [
    ['Left ditch light', 0, 1],
    ['Right ditch light', 0.05, -1],
  ]) {
    const part = (suffix) => lights.root.getObjectByName(name + suffix)
    const pod = part('')
    const bolt = part(' base bolt')
    const pivot = part(' · Outer pivot')
    lights.update(0.22 + delay, true)
    assert.equal(part(' hood mount').position.x, 0)
    assert.equal(part(' · Front hinge bolt').rotation.y, 0)
    assert.ok(part(' · Rear hinge bolt').rotation.y < 0)
    assert.ok(!part(' bracket').visible && !pod.visible)
    lights.update(0.5 + delay, true)
    assert.equal(part(' bracket').position.y, -0.047)
    assert.ok(bolt.visible && bolt.rotation.y > 0)
    assert.ok(!pod.visible && !pivot.visible)
    lights.update(0.59 + delay, true)
    assert.equal(bolt.rotation.y, 0)
    assert.ok(pod.visible && pod.position.y > 0 && pod.rotation.z < 0)
    lights.update(0.72 + delay, true)
    assert.equal(pod.position.y, 0)
    assert.ok(pivot.visible && Math.abs(pivot.position.z) > 0.054)
    assert.equal(Math.abs(pod.parent.rotation.y), 0)
    lights.update(0.8 + delay, true)
    assert.equal(pivot.position.z, sign * 0.054)
    assert.ok(Math.abs(pod.parent.rotation.y) > 0 && Math.abs(pod.parent.rotation.y) < 0.41)
  }
})

test('the two slotted feet wrap the rear hem and support both swivels above the hood', (t) => {
  const lights = installed(t, makeDitchLights)
  for (const [name, s] of [['Left ditch light', 1], ['Right ditch light', -1]]) {
    const mount = lights.root.getObjectByName(name + ' hood mount')
    const bracket = lights.root.getObjectByName(name + ' bracket')
    const swivel = lights.root.getObjectByName(name + ' swivel')
    const ray = (x, z) => new Raycaster(new Vector3(x, 1.13, s * z), new Vector3(0, 1, 0))
    for (const x of [-1.154, -1.099]) {
      const slot = ray(x, 0.58)
      assert.equal(slot.intersectObject(mount).length, 0)
      assert.match(slot.intersectObject(lights.root)[0].object.name, /hinge bolt/)
      assert.ok(ray(x, 0.57).intersectObject(mount)[0].point.y < 1.16)
    }
    assert.ok(Math.abs(bounds(bracket).min.y - bounds(mount).max.y) < 1e-6)
    assert.equal(ray(swivel.position.x, 0.602).intersectObject(mount).length, 0)
    // Only the return in the cowl gap may cross the thickness of the hood.
    const vertices = mount.geometry.attributes.position
    let crossings = 0
    for (let i = 0; i < vertices.count; i++) {
      const a = new Vector3().fromBufferAttribute(vertices, i)
      const b = new Vector3().fromBufferAttribute(vertices, i % 3 === 2 ? i - 2 : i + 1)
      if ((a.y - 1.17) * (b.y - 1.17) >= 0) continue
      const { x, z } = a.lerp(b, (1.17 - a.y) / (b.y - a.y))
      const glass = -1.12 + 0.16 * (z / 0.825) ** 2
      assert.ok(x > glass - 0.032 && x < glass)
      crossings++
    }
    assert.ok(crossings > 0)
  }
})

test('feet seat before the rack levels, clamps engage, and cargo arrives', (t) => {
  const roof = installed(t)
  const part = (name) => roof.root.getObjectByName(name)
  roof.update(0.16, true)
  assert.equal(part('Prinsu feet').position.y, 1.715)
  assert.ok(part('Prinsu platform').rotation.z > 0)
  assert.equal(part('Left rack bolts').visible, false)
  roof.update(0.36, true)
  assert.equal(part('Prinsu platform').rotation.z, 0)
  assert.ok(part('Left rack bolts').position.z > 0.632)
  assert.ok(part('Right rack bolts').position.z < -0.632)
  assert.ok(part('Prinsu clamps').position.y > 1.8)
  roof.update(0.44, true)
  assert.equal(part('Prinsu clamps').position.y, 1.8)
  assert.equal(part('Left rack bolts').position.z, 0.632)
  assert.equal(part('Right rack bolts').position.z, -0.632)
  assert.equal(part('Awning').visible, false)
  assert.equal(part('Camping case').visible, false)
})

for (const make of [makeTrailRoof, makeDitchLights]) {
  test(make.name + ' reverses cleanly and disposes all hardware', () => {
    const kit = make()
    const car = new Group()
    car.add(kit.root)
    const frame = kit.root.getObjectByName('Prinsu platform')
    const camp = kit.root.getObjectByName('Camping case')
    assert.equal(kit.root.visible, false)
    const state = (p) => {
      kit.update(p, true)
      if (camp?.visible) assert.equal(frame.position.y, 1.725)
      if (frame?.visible) assert.ok(bounds(frame).min.y > 1.6)
      const pose = []
      kit.root.traverse((part) => {
        part.updateMatrix()
        pose.push(part.visible, ...part.matrix.elements)
      })
      return pose
    }
    const poses = Array.from({ length: 41 }, (_, i) => state(i / 40))
    for (let i = 40; i >= 0; i--) assert.deepEqual(state(i / 40), poses[i])
    assert.equal(kit.root.visible, false)
    let resources = 0
    kit.root.traverse((m) => {
      if (!m.isMesh) return
      for (const resource of [m.geometry, m.material]) {
        resources++
        resource.addEventListener('dispose', () => resources--)
      }
    })
    assert.ok(resources > 0)
    kit.dispose()
    assert.equal(resources, 0)
    assert.equal(car.children.length, 0)
  })
}

test('rack hardware, optics and cargo separate into individually pickable parts above the roof', (t) => {
  const root = new Group()
  const ditch = installed(t, makeDitchLights)
  root.add(installed(t).root, ditch.root)
  root.updateMatrixWorld(true)
  const boxes = new Map()
  const point = new Vector3()
  root.traverseVisible((mesh) => {
    if (!mesh.isMesh || mesh.userData.trailPart?.section === 'trailPanel') return
    const { position } = mesh.geometry.attributes
    const single = mesh.userData.trailPart
    const ranges = mesh.geometry.userData.pieces
    if (mesh.name === 'LED spill') {
      assert.ok(!single && !ranges)
      return
    }
    assert.equal(mesh.geometry.index, null)
    let cursor = 0
    for (const { assembly, end } of ranges ?? [{ assembly: single, end: position.count }]) {
      const { section, name, offset } = assembly
      if (ditch.root.getObjectById(mesh.id)) assert.equal(section, 'trailDitch')
      else assert.ok(['trailRoof', 'trailGear', 'trailLights'].includes(section))
      assert.ok(end > cursor && end % 3 === 0, name)
      assert.ok(!boxes.has(name), name)
      const box = new Box3()
      while (cursor < end) {
        point.fromBufferAttribute(position, cursor++).applyMatrix4(mesh.matrixWorld)
        box.expandByPoint(point)
      }
      box.translate(new Vector3(...offset))
      // The original flush rails, moonroof and raised socket heads top out below 4 m.
      assert.ok(box.min.y > 4, name)
      for (const [other, bounds] of boxes) {
        assert.ok(!box.intersectsBox(bounds), name + ' overlaps ' + other)
      }
      boxes.set(name, box)
    }
    assert.equal(cursor, position.count)
  })
  const names = [...boxes.keys()]
  assert.equal(names.filter((n) => n.startsWith('Prinsu crossbar ')).length, 8)
  assert.equal(names.filter((n) => n.endsWith('Prinsu side rail')).length, 2)
  assert.equal(names.filter((n) => n.endsWith('Isolator')).length, 8)
  assert.equal(names.filter((n) => n.endsWith('Reflector array')).length, 3)
  assert.equal(names.filter((n) => n.endsWith('recovery board')).length, 2)
  assert.ok(boxes.get('Camping case lid').min.y > boxes.get('Camping case').max.y)
  assert.ok(boxes.get('Starlink Mini').min.y > boxes.get('Starlink tilt mount').max.y)
})
