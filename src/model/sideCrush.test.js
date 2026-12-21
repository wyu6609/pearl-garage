import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { makeKit, batchParts } from './parts.js'
import { sideMotion, sideProfile, hitX, peakTime } from '../sideMotion.js'
import { makeSideCrush } from './sideCrush.js'

function fixture() {
  const { m, body, assembly, section, box } = makeKit()
  for (const s of [1, -1]) {
    const suffix = s > 0 ? 'Left' : 'Right'
    section('front' + suffix, () => {
      assembly('body', () => box(m.paint, [hitX, 0.64, 0.9 * s], [0.11, 0.075, 0.02]))
      assembly('doorCard', () => box(m.dark, [hitX, 0.64, 0.74 * s], [0.11, 0.075, 0.02]))
      assembly('doorPane', () => box(m.window, [-0.16, 1.32, 0.8 * s], [0.5, 0.27, 0.012]))
      assembly('sideMolding', () => box(m.paint, [-0.36, 0.81, 0.92 * s], [0.92, 0.036, 0.03]))
      assembly('handle', () => box(m.black, [0.04, 1.03, 0.9 * s], [0.16, 0.05, 0.04]))
    })
    section('rear' + suffix, () =>
      assembly('body', () => box(m.paint, [0.38, 0.64, 0.91 * s], [0.12, 0.075, 0.02])),
    )
  }
  batchParts(body)
  const originals = []
  body.traverse((o) => {
    if (o.isMesh) originals.push([o, o.geometry])
  })
  return { body, m, originals }
}

for (const side of [1, -1])
  test(
    'side strike crushes only the contacted doors and releases parts on replay, side ' + side,
    () => {
      const { body, m, originals } = fixture()
      const impact = makeSideCrush(body.children, side)
      const update = (t) => impact.update({ ...sideMotion(t, side), impactTime: t })
      const front = side === 1 ? 'frontLeft' : 'frontRight'
      const [skin, home] = originals.find(
        ([o]) => o.parent.parent.name === front && o.material === m.paint,
      )
      const v = new T.Vector3()
      update(-0.1)
      const outset = side * skin.getVertexPosition(0, v).z
      update(0.042)
      const pane = impact.root.getObjectByName('Side glass')
      const handle = impact.root.getObjectByName('handle')
      assert.ok(pane.visible && !handle.visible)
      update(peakTime)
      assert.ok(handle.visible && impact.root.getObjectByName('sideMolding').visible)
      assert.ok(side * skin.getVertexPosition(0, v).z < outset - 0.18)
      assert.ok(side * v.z > 0.63)
      assert.ok(skin.geometry.drawRange.count < home.attributes.position.count)
      for (const [mesh, orig] of originals)
        if (mesh.parent.parent.name.endsWith(side === 1 ? 'Right' : 'Left'))
          assert.equal(mesh.geometry, orig)
      for (let i = 1; i <= 18; i++) {
        update(i * 0.1)
        assert.ok(new T.Box3().setFromObject(handle).min.y >= 0)
      }
      const rest = handle.position.clone()
      update(-1)
      assert.equal(impact.root.visible, false)
      assert.equal(side * skin.getVertexPosition(0, v).z, outset)
      assert.equal(skin.geometry.drawRange.count, home.attributes.position.count)
      update(1.8)
      assert.deepEqual(handle.position, rest)
      impact.dispose()
      for (const [mesh, orig] of originals) assert.equal(mesh.geometry, orig)
    },
  )

test('light lateral impacts preserve glass and release trim only above its break point', () => {
  const { body, m, originals } = fixture()
  const pane = originals.find(
    ([mesh]) => mesh.material === m.window && mesh.parent.parent.name === 'frontLeft',
  )[0]
  const skin = originals.find(
    ([mesh]) => mesh.material === m.paint && mesh.parent.parent.name === 'frontLeft',
  )[0]
  const p = new T.Vector3()
  let previousDent = 0
  for (const mph of [5, 14, 15, 23, 24, 33, 34]) {
    const impact = makeSideCrush(body.children, 1, mph)
    const t = sideProfile(mph).peakTime
    impact.update({ ...sideMotion(t, 1, mph), mph, impactTime: t })
    const dent = skin.geometry.attributes.position.getZ(0) - skin.getVertexPosition(0, p).z
    assert.ok(dent > previousDent)
    previousDent = dent
    assert.equal(!!impact.root.getObjectByName('sideMolding'), mph >= 15)
    assert.equal(!!impact.root.getObjectByName('Side glass'), mph >= 24)
    assert.equal(!!impact.root.getObjectByName('handle'), mph >= 34)
    if (mph < 24) {
      assert.equal(pane.geometry.index, null)
      assert.ok(pane.geometry.morphAttributes.position[0].array.every((v) => v === 0))
    } else assert.equal(pane.geometry.drawRange.count, 0)
    impact.dispose()
    for (const [mesh, geometry] of originals) assert.equal(mesh.geometry, geometry)
  }
})

test('faster compression advances releases and increases world-space debris travel on both sides', () => {
  const { body } = fixture()
  for (const side of [1, -1]) {
    let previousDistance = 0
    for (const mph of [35, 50, 100, 150]) {
      const impact = makeSideCrush(body.children, side, mph)
      const step = (t) => {
        const test = { ...sideMotion(t, side, mph), impactTime: t, mph }
        impact.update(test)
        return test.shift
      }
      const handle = impact.root.getObjectByName('handle')
      const chips = impact.root.getObjectByName('Side glass')
      const scale = Math.min(1, 50 / mph)
      const point = (t) => {
        const shift = step(t)
        const p = handle.position.clone()
        p.z -= side * shift
        return p
      }
      for (const [name, t] of [
        ['Side glass', 0.038],
        ['sideMolding', 0.048],
        ['handle', 0.071],
      ]) {
        const piece = impact.root.getObjectByName(name)
        step(t * scale - 1e-6)
        assert.equal(piece.visible, false)
        step(t * scale + 1e-6)
        assert.equal(piece.visible, true)
      }
      const release = 0.071 * scale
      const start = point(release + 1e-6)
      const distance = point(release + 0.15).distanceTo(start)
      assert.ok(distance > previousDistance)
      previousDistance = distance
      const rest = point(2)
      const settled = chips.instanceMatrix.array.slice()
      assert.ok(settled.every(Number.isFinite))
      assert.ok(point(4).distanceTo(rest) < 1e-6)
      step(-1)
      assert.ok(point(2).distanceTo(rest) < 1e-6)
      assert.deepEqual(chips.instanceMatrix.array, settled)
      impact.dispose()
    }
  }
})
