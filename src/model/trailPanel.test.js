import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Raycaster, Vector3 } from 'three'
import { panels } from '../inspection.js'
import { makeTrailPanel } from './trailPanel.js'

function installed(t) {
  const panel = makeTrailPanel()
  const { root } = panel
  t.after(() =>
    root.traverse((m) => {
      m.geometry?.dispose()
      m.material?.dispose()
    }),
  )
  panel.update(1)
  root.updateMatrixWorld(true)
  return panel
}

test('the carrier leaves the rear door swing, fuel door and liftgate clear throughout installation', (t) => {
  const { root, update } = installed(t)
  const [x, , z] = panels.rearLeft.pivot
  // Furthest sweep of the upper rear door edge around its hinge.
  const sweep = x + Math.hypot(1.114 - x, 0.682 - z)
  const panel = root.getObjectByName('Slotted accessory panel')
  const pack = root.getObjectByName('Red fuel pack')
  const home = new Box3().setFromObject(root, true)
  for (let step = 0; step <= 40; step++) {
    update(step / 40)
    root.updateMatrixWorld(true)
    if (step === 0) assert.equal(root.visible, false)
    root.traverseVisible((m) => {
      if (!m.isMesh) return
      const b = new Box3().setFromObject(m, true)
      assert.ok(b.min.x > sweep, m.name)
      // The panel tapers outboard past the hinge. Separate it from the
      // 800 mm half-width door and the narrower, forward-sweeping blade.
      if (b.max.x > 1.64) {
        const p = new Vector3()
        const pos = m.geometry.attributes.position
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)
          assert.ok(p.x - 2 * (p.z - 0.8) < panels.hatch.pivot[0], m.name)
          assert.ok(p.x - 2 * (p.z - 0.77) < 1.64, m.name)
        }
      }
      assert.ok(b.min.y > 1.2 && b.min.z > 0.62, m.name)
    })
  }
  assert.ok(home.equals(new Box3().setFromObject(root, true)))
  assert.ok(home.max.z < 1 && home.min.y < 1.26)
  update(0.66)
  assert.ok(panel.visible && !pack.visible)
  update(0)
  assert.ok(!root.visible && !panel.visible && !pack.visible)
})

test('slotted plate, fuel pack handles and central lock use through-holes', (t) => {
  const { root } = installed(t)
  const plate = root.getObjectByName('Slotted accessory panel')
  const fuel = root.getObjectByName('Red fuel pack')
  const lock = root.getObjectByName('Quarter-turn fuel pack lock')
  function hit(mesh, x, y) {
    const frame = plate.parent
    const start = frame.localToWorld(new Vector3(x, y, 0.3))
    const direction = new Vector3(0, 0, -1).transformDirection(frame.matrixWorld)
    return new Raycaster(start, direction).intersectObject(mesh).length > 0
  }
  assert.ok(hit(plate, -0.105, 0.09) && !hit(plate, -0.105, 0.104))
  assert.ok(hit(fuel, 0.06, 0) && !hit(fuel, 0.107, 0) && !hit(fuel, 0.009, 0.137))
  assert.ok(!hit(fuel, 0, 0) && hit(lock, 0, 0))
})

test('all seven side carrier pieces separate into individually selectable, disjoint bounds', (t) => {
  const { root } = installed(t)
  const bounds = new Map()
  root.traverseVisible((m) => {
    if (!m.isMesh) return
    const { name, section, offset } = m.userData.trailPart
    assert.equal(section, 'trailPanel')
    assert.equal(name, m.name)
    assert.equal(m.geometry.index, null)
    const box = new Box3().setFromObject(m, true).translate(new Vector3(...offset))
    for (const [other, b] of bounds) assert.ok(!b.intersectsBox(box), name + ' overlaps ' + other)
    bounds.set(name, box)
  })
  assert.equal(bounds.size, 7)
})
