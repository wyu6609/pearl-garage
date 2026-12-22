import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Raycaster, Vector3 } from 'three'
import { makeBullGuard } from './bullGuard.js'
import { makeSportAero } from './sportAero.js'

test('guard clears the plate, has open skid vents and misses the Sport splitter and stays', t => {
  const guard = makeBullGuard()
  const sport = makeSportAero()
  t.after(() => { guard.dispose(); sport.dispose() })
  guard.update(1, true)
  sport.update(1, 1)
  const root = guard.root
  const bounds = new Box3().setFromObject(root, true)
  assert.ok(bounds.min.y >= 0.173 && bounds.min.y < 0.20 && bounds.max.y < 0.68)
  assert.ok(bounds.max.z > 0.84 && bounds.max.z < 0.9 && Math.abs(bounds.max.z + bounds.min.z) < 1e-6)
  const front = new Vector3(1, 0, 0)
  const hits = (y, z, parts) => new Raycaster(new Vector3(-3, y, z), front).intersectObjects(parts, false)
  for (const y of [0.422, 0.508, 0.594]) {
    for (const z of [-0.164, 0, 0.164]) assert.equal(hits(y, z, root.children).length, 0)
  }
  const skid = root.getObjectByName('Vented skid plate')
  for (let i = -3; i <= 3; i++) {
    assert.equal(hits(0.31, i * 0.082, [skid]).length, 0)
    assert.ok(hits(0.31, i * 0.082 + 0.041, [skid]).length)
  }
  // The lip rolls back beneath the skid panel, and two stays angle in
  // alongside the bracket flanges. Check actual vertices on both sides.
  const point = new Vector3()
  const aero = sport.root.children.filter(m => m.userData.sportPart.section === 'sportFront')
  const rails = root.children.map(m => new Box3().setFromObject(m, true).expandByScalar(0.005))
  const up = new Vector3(0, 1, 0)
  const side = new Vector3(-1, 0, 0)
  for (const mesh of aero) {
    const p = mesh.geometry.attributes.position
    const stay = mesh.name.includes('stay')
    const ray = new Raycaster()
    const checked = new Set()
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i)
      if (!rails.some(b => b.containsPoint(point))) continue
      const key = point.toArray().join()
      if (checked.has(key)) continue
      checked.add(key)
      ray.set(point, stay ? side : up)
      const hit = ray.intersectObjects(root.children, false)[0]
      if (hit) assert.ok(hit.distance > 0.005, mesh.name + ' touches ' + hit.object.name)
    }
  }
})

test('guard stages reverse exactly, both lamp arrays follow power and all hardware detaches', () => {
  const { root, update, dispose } = makeBullGuard()
  const body = new Group()
  body.add(root)
  assert.equal(root.visible, false)
  const snapshot = p => {
    update(p, true)
    root.updateMatrixWorld()
    return root.children.map(m => m.visible && m.matrixWorld.toArray())
  }
  const steps = [0.09, 0.31, 0.48, 0.61, 0.68, 0.82]
  const states = steps.map(snapshot)
  const visibleAt = (i, name) => !!states[i][root.children.indexOf(root.getObjectByName(name))]
  assert.ok(visibleAt(0, 'Guard service tools') && !visibleAt(0, 'Tubular bumper guard'))
  assert.ok(visibleAt(1, 'Radiator support crossbar') && !visibleAt(1, 'Tubular bumper guard'))
  assert.ok(visibleAt(2, 'Tubular bumper guard') && !visibleAt(2, 'Left rear support bolt'))
  assert.ok(visibleAt(3, 'Right rear support bolt') && !visibleAt(3, 'Vented skid plate'))
  assert.ok(visibleAt(4, 'Left front washer and nut') && !visibleAt(4, 'Right red bow shackle'))
  assert.ok(visibleAt(5, 'Vented skid plate') && !visibleAt(5, 'Guard service tools'))
  for (const s of ['Left', 'Right']) {
    const lamp = root.getObjectByName(s + ' guard LED array')
    const halo = root.getObjectByName(s + ' guard lamp').getObjectByName('LED spill')
    for (const [progress, on, powered] of [[0.90, true, false], [1, true, true], [1, false, false]]) {
      update(progress, on)
      assert.equal(lamp.material.emissiveIntensity > 0, powered)
      assert.equal(halo.visible, powered)
    }
  }
  root.traverseVisible(m => {
    if (m.isMesh && m.name !== 'LED spill') assert.equal(m.userData.trailPart.section, 'trailGuard')
  })
  for (let i = steps.length - 1; i >= 0; i--) assert.deepEqual(snapshot(steps[i]), states[i])
  update(0, true)
  assert.equal(root.visible, false)
  dispose()
  assert.equal(body.children.length, 0)
})
