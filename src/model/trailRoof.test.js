import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Raycaster, Vector3 } from 'three'
import { panels } from '../inspection.js'
import { makeTrailRoof } from './trailRoof.js'

const bounds = (part) => new Box3().setFromObject(part, true)
const installed = (t) => {
  const roof = makeTrailRoof()
  t.after(roof.dispose)
  roof.update(1, true)
  roof.root.updateMatrixWorld(true)
  return roof
}

test('Prinsu rail clamps land on both flush rails and the last crossbars clear the antenna and open gate', (t) => {
  const { root } = installed(t)
  const frame = root.getObjectByName('Prinsu platform')
  const rack = bounds(frame)
  assert.ok(rack.max.x < panels.hatch.pivot[0] - 0.21)
  assert.ok(rack.min.x > -0.36 && rack.min.y > 1.6)
  for (const sign of [1, -1]) {
    for (const [x, y, z] of [
      [0.145, 1.689, 0.605],
      [0.55, 1.702, 0.599],
      [1.005, 1.705, 0.597],
      [1.386, 1.696, 0.6],
    ]) {
      const ray = new Raycaster(new Vector3(x, y - 0.02, z * sign), new Vector3(0, 1, 0))
      const contact = ray.intersectObject(frame)[0].point.y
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

test('both ditch beams face outboard of the hood and all optics activate after their mounts settle', (t) => {
  const roof = installed(t)
  const bar = roof.root.getObjectByName('40-inch LED flood bar')
  const size = bounds(bar).getSize(new Vector3())
  assert.ok(size.z > 1 && size.z < 1.05)
  const left = roof.root.getObjectByName('Left ditch light')
  const right = roof.root.getObjectByName('Right ditch light')
  assert.ok(bounds(left).min.z > 0.655 && bounds(right).max.z < -0.655)
  assert.ok(left.rotation.y > 0 && right.rotation.y === -left.rotation.y)
  for (const [progress, power, lit] of [
    [0.55, true, false],
    [1, false, false],
    [1, true, true],
  ]) {
    roof.update(progress, power)
    for (const lamp of [bar, left, right]) {
      assert.equal(lamp.getObjectByName('LED spill').visible, lit)
      const lens = lamp.getObjectByName('LED reflector cells')
      assert.equal(lens.material.emissiveIntensity > 0, lit)
    }
  }
})

test('installation reverses cleanly, never passing the platform through the cabin', () => {
  const roof = makeTrailRoof()
  const car = new Group()
  car.add(roof.root)
  const frame = roof.root.getObjectByName('Prinsu platform')
  const camp = roof.root.getObjectByName('Camping case')
  assert.equal(roof.root.visible, false)
  const state = (p) => {
    roof.update(p, true)
    if (camp.visible) assert.equal(frame.position.y, 1.725)
    if (frame.visible) assert.ok(bounds(frame).min.y > 1.6)
    return roof.root.children.map((part) => [
      part.visible,
      ...part.position.toArray(),
      part.scale.x,
    ])
  }
  const poses = Array.from({ length: 41 }, (_, i) => state(i / 40))
  for (let i = 40; i >= 0; i--) assert.deepEqual(state(i / 40), poses[i])
  assert.equal(roof.root.visible, false)
  let resources = 0
  roof.root.traverse((m) => {
    if (!m.isMesh) return
    for (const resource of [m.geometry, m.material]) {
      resources++
      resource.addEventListener('dispose', () => resources--)
    }
  })
  assert.ok(resources > 0)
  roof.dispose()
  assert.equal(resources, 0)
  assert.equal(car.children.length, 0)
})

test('rack hardware, optics and cargo separate into individually pickable parts above the roof', (t) => {
  const { root } = installed(t)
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
      assert.ok(['trailRoof', 'trailGear', 'trailLights'].includes(section))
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
