import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { makeExploded } from './exploded.js'
import { makeRoofKit } from './roofBox.js'
import { roofDuration } from '../roofKit.js'

test('inspection separates components, frames the subsystems and restores unmodified parts', () => {
  const hood = new T.Mesh(new T.BoxGeometry(1, 0.02, 1), new T.MeshBasicMaterial())
  hood.userData.panel = 'hood'
  hood.position.set(-1, 1, 0)
  const view = makeExploded([hood], new T.Group())
  const camera = new T.PerspectiveCamera(18, 1.5)
  const batches = view.root.children.filter((m) => m.userData.ranges)
  const pose = (mode, amount, kind) => {
    view.frame(camera, 0.44, 0.41, 1, { mode, amount }, false, !!kind, kind)
    view.root.updateMatrixWorld()
    camera.updateMatrixWorld()
  }
  assert.ok(batches.reduce((n, m) => n + m.userData.ranges.length, 0) > 3000)
  for (const m of batches) {
    const g = m.geometry
    assert.equal(m.userData.ranges.at(-1).until, g.index?.count ?? g.attributes.position.count)
    assert.ok(g.morphAttributes.position[0].array.every(Number.isFinite))
  }
  for (const mode of [
    'all',
    'engine',
    'engineCore',
    'transaxle',
    'hybrid',
    'battery',
    'rear',
    'inverter',
    'underside',
    'suspension',
    'exhaust',
    'floor',
  ]) {
    camera.aspect = mode === 'all' ? 0.5 : 1.5
    for (const t of [0, 0.4, 1]) {
      pose(mode, t)
      const visible = batches.filter((m) => m.visible)
      assert.ok(visible.length, mode)
      for (const m of visible) {
        assert.equal(m.morphTargetInfluences[0], t)
        for (const range of m.userData.ranges) {
          const center = range.bounds
            .getCenter(new T.Vector3())
            .addScaledVector(new T.Vector3(...range.offset), t)
            .project(camera)
          assert.ok(
            Math.max(Math.abs(center.x), Math.abs(center.y), Math.abs(center.z)) <= 1,
            mode + ' ' + range.name,
          )
        }
      }
    }
    if (mode === 'battery')
      assert.ok([0, 0.15, -0.17, 0.37, -0.38].some((y) => view.pick(camera, 0, y)))
  }
  const kit = new T.Group()
  const mount = makeRoofKit(kit)
  for (const kind of ['box', 'tent', 'box']) {
    mount(roofDuration, kind)
    view.accessories(kit.children)
    pose('all', 1, kind)
    const show = (name) => view.root.children.some((m) => m.name === name && m.visible)
    assert.equal(show('bars'), true)
    assert.equal(show('tentkit'), kind === 'tent')
    assert.equal(show('roofkit'), kind === 'box')
  }
  pose('all', 0)
  assert.ok(hood.position.equals(new T.Vector3(-1, 1, 0)))
  assert.equal(hood.geometry.morphAttributes.position, undefined)
})
