import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { addSideDoorParts, sideDoorMotion } from './sideDoorParts.js'

test('fixed hardware joins its own door in inspection and each glass pane travels separately', () => {
  assert.equal(sideDoorMotion('hatch', 'visor', 1), null)
  assert.equal(sideDoorMotion('body', 'chassisThreshold', 1), null)
  for (const s of [-1, 1]) {
    for (const end of ['front', 'rear']) {
      const id = end + (s > 0 ? 'Left' : 'Right')
      for (const tag of ['doorStriker', 'doorHingeBase']) {
        assert.equal(sideDoorMotion('body', tag + ':' + id, s).section, id)
      }
      const motions = [
        'doorPane', 'fixedPane', 'divisionBar', 'glassRun', 'doorFrame', 'handle',
        'doorGarnish', 'sideMolding', 'visor', 'doorCard', 'body',
      ].map((name) => sideDoorMotion(id, name, s))
      assert.ok(motions.every((m) => m.section === id && Math.sign(m.offset[2]) === s))
      assert.equal(new Set(motions.map((m) => m.offset.join())).size, motions.length)
    }
  }
})

test('door stampings have real speaker and service holes, with mirrored hardware', () => {
  const doors = {}
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide })
  addSideDoorParts((section, name, geo, color, motion) => {
    assert.ok(geo.attributes.position.array.every(Number.isFinite))
    assert.ok(geo.attributes.normal.array.every(Number.isFinite))
    const id = name.split(' · ')[1]
    const parts = (doors[section] ??= [])
    parts.push([id, motion[0], motion[1], Math.abs(motion[2])])
    if (id === 'Stamped inner door panel' && geo.type === 'ExtrudeGeometry') {
      const panel = new T.Mesh(geo, material)
      const hits = (x, y) => new T.Raycaster(
        new T.Vector3(x, y, -2), new T.Vector3(0, 0, 1),
      ).intersectObject(panel).length
      const rear = section.startsWith('rear')
      assert.equal(hits(rear ? 0.375 : -0.645, 0.604), 0)
      assert.equal(hits(rear ? 0.62 : -0.24, 0.689), 0)
      assert.ok(hits(rear ? 0.42 : -0.34, 0.429))
    }
    geo.dispose()
  })
  for (const end of ['front', 'rear']) {
    const left = doors[end + 'Left']
    assert.deepEqual(left, doors[end + 'Right'])
    const labels = new Set(left.map(([name]) => name))
    for (const name of ['Stamped inner door panel', 'Door speaker', 'Window regulator',
      'Window lift motor', 'Door hinge leaf', 'Side impact beam', 'Door harness and grommet'])
      assert.ok(labels.has(name))
  }
  material.dispose()
})

test('the beam stays behind the lower character line and lift clamps below the belt', () => {
  addSideDoorParts((section, name, geo) => {
    if (name.endsWith('Side impact beam')) {
      const pos = geo.attributes.position
      for (let i = 0; i < pos.count; i++) assert.ok(Math.abs(pos.getZ(i)) < 0.866)
    }
    if (name.endsWith('Window regulator')) {
      geo.computeBoundingBox()
      assert.ok(geo.boundingBox.max.y < (section.startsWith('front') ? 1.09 : 1.15))
    }
    geo.dispose()
  })
})
