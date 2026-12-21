import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, PerspectiveCamera, Vector3 } from 'three'
import { makeExploded } from './exploded.js'
import { cargoSections } from './spareBay.js'
import { addHybrid } from './hybridLayout.js'

test('the cargo deck folds before extraction, stays selectable and closes over the spare', () => {
  const view = makeExploded([], new Group())
  const camera = new PerspectiveCamera(18, 0.55)
  const focus = (amount, part) => {
    view.frame(camera, 2.49, 0.51, 1, { mode: 'frame', amount, part })
    view.root.updateMatrixWorld(true)
    camera.updateMatrixWorld()
  }
  const visible = () => view.root.children.filter((m) => m.visible && m.userData.ranges)
  const bounds = (id) => {
    const box = new Box3()
    for (const mesh of visible()) {
      if (mesh.name === id) box.union(new Box3().setFromObject(mesh, true))
    }
    return box
  }
  focus(0)
  assert.deepEqual(new Set(visible().map((m) => m.name)), new Set(['chassis', ...cargoSections]))
  const floor = bounds('cargoDeck')
  assert.ok(floor.min.y > bounds('spareHolder').max.y)
  assert.ok(floor.min.y > bounds('spareWheel').max.y)
  assert.ok(bounds('spareHolder').min.y > bounds('spareScrew').max.y)
  const hit = floor.getCenter(new Vector3()).project(camera)
  const name = view.pick(camera, hit.x, hit.y)
  assert.equal(name, 'Folding cargo deck')
  const highlighter = view.root.children.find((m) => !m.userData.ranges)
  for (const t of [0.2, 0.4, 0.75, 1, 0.6, 0.4, 0]) {
    focus(t, name)
    const deck = bounds('cargoDeck')
    const selected = new Box3().setFromObject(highlighter, true)
    assert.ok(selected.min.distanceTo(deck.min) < 1e-5 && selected.max.distanceTo(deck.max) < 1e-5)
    if (t >= 0.4) assert.ok(deck.getSize(new Vector3()).y > 0.84)
    const wheel = bounds('spareWheel')
    if (t <= 0.4) assert.ok(Math.abs(wheel.min.y - 0.559 * t - 0.5555) < 1e-5)
    if (t === 1) {
      assert.ok(wheel.min.y > bounds('spareTrim').max.y)
      assert.ok(bounds('spareScrew').min.y > wheel.max.y)
      assert.ok(bounds('spareHolder').min.y > bounds('spareScrew').max.y)
      assert.ok(bounds('spareJack').min.y > bounds('spareHolder').max.y)
    }
  }
  assert.ok(bounds('cargoDeck').equals(floor))
})

test('the rear motor and wiring clear the stamped spare wheel well', () => {
  addHybrid((section, name, g) => {
    if (section === 'rear' || section === 'cables') {
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        if (Math.hypot(p.getX(i) - 1.638, p.getZ(i)) < 0.376) assert.ok(p.getY(i) < 0.5415, name)
      }
    }
    g.dispose()
  })
})
