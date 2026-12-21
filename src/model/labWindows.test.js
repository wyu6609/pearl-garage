import assert from 'node:assert/strict'
import test from 'node:test'
import { makeKit, batchParts } from './parts.js'
import { smokedPane } from './glazing.js'
import { prepareLabWindows } from './labWindows.js'
import { makeCrashDeformation } from './crashDeformation.js'
import { makeSideCrush } from './sideCrush.js'
import { sideMotion } from '../sideMotion.js'

function doors() {
  const { body, grid, assembly, section } = makeKit()
  for (const s of [-1, 1]) {
    for (const row of ['front', 'rear']) {
      const x = row === 'front' ? -0.6 : 0.3
      const glass = smokedPane(0.8)
      section(row + (s === 1 ? 'Left' : 'Right'), () => {
        assembly('fixedPane', () =>
          grid(glass, 1, 1, (u, v) => [x - u * 0.1, 1 + v * 0.2, s * 0.82]),
        )
        assembly('doorPane', () =>
          grid(glass, 4, 8, (u, v) => {
            const h = (0.2 + 0.3 * u) * v
            return [x + u * 0.7, 1 + h, s * (0.82 - 0.2 * h - 0.1 * h * h)]
          }),
        )
      })
    }
  }
  // These samples already include the lateral curvature of the glass.
  for (const mesh of body.children) mesh.geometry.userData.shaped = true
  const parts = batchParts(body).children
  const glass = Object.fromEntries(parts.map((o) => [o.name, o.children[0].children[0]]))
  return { parts, glass }
}

test('front panes follow their curved tracks and replay without changing the fixed or rear glass', () => {
  const { parts, glass } = doors()
  const originals = Object.values(glass).map((m) => [m, m.geometry])
  const impact = makeCrashDeformation(parts, 150)
  const rig = prepareLabWindows(parts, { side: 0 })
  const rear = glass.rearRight.geometry
  const front = glass.frontLeft.geometry
  const { position } = front.attributes
  const fixed = front.userData.pieces[0].end
  const home = position.array.slice()
  rig.update({ elapsed: 0.805 })
  const middle = position.array.slice()
  assert.deepEqual(middle.slice(0, fixed * 3), home.slice(0, fixed * 3))
  assert.deepEqual(
    glass.frontRight.geometry.attributes.position.array.map(Math.abs),
    middle.map(Math.abs),
  )
  let top = 0
  for (let i = fixed; i < position.count; ++i) {
    const h = position.getY(i) - 1
    assert.ok(h >= 0)
    assert.ok(Math.abs(position.getZ(i) - (0.82 - 0.2 * h - 0.1 * h * h)) < 0.0002)
    top = Math.max(h, top)
  }
  assert.equal(top, 0.25)
  rig.update({ elapsed: 3 })
  assert.deepEqual(front.drawRange, { start: 0, count: fixed })
  assert.equal(rear, glass.rearRight.geometry)
  assert.equal(rear.drawRange.count, Infinity)
  rig.update({ elapsed: 0.805 })
  assert.deepEqual(position.array, middle)
  rig.update({ elapsed: 0 })
  assert.deepEqual(position.array, home)
  rig.update({ elapsed: 0 }, true)
  assert.equal(front.drawRange.count, fixed)
  rig.dispose()
  impact.dispose()
  for (const [mesh, g] of originals) assert.equal(mesh.geometry, g)
})

test('each side test leaves only struck door glass for the impact, then restores all four doors', () => {
  const { parts, glass } = doors()
  for (const side of [1, -1]) {
    const impact = makeSideCrush(parts, side, 90)
    const rig = prepareLabWindows(parts, { side })
    for (const [name, mesh] of Object.entries(glass))
      assert.equal(mesh.visible, name.endsWith(side > 0 ? 'Left' : 'Right'))
    impact.update({ ...sideMotion(0.12, side, 90), impactTime: 0.12 })
    assert.ok(impact.root.getObjectByName('Side glass').visible)
    assert.ok(impact.root.getObjectByName('Rear side glass').visible)
    rig.dispose()
    impact.dispose()
    assert.ok(Object.values(glass).every((pane) => pane.visible))
  }
})

test('preview, structure and prevention tests keep the original windows closed', () => {
  const { parts, glass } = doors()
  const original = Object.values(glass).map((m) => m.geometry)
  for (const program of ['roof', 'rollover', 'front', 'rear', 'night', 'restraint', null]) {
    assert.equal(prepareLabWindows(parts, program ? { program } : { phase: 'ready' }), undefined)
    Object.values(glass).forEach((m, i) => assert.ok(m.visible && m.geometry === original[i]))
  }
})
