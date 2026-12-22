import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { makeKit, batchParts } from './parts.js'
import { addSeats } from './seats.js'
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
    'chassis',
    'frame',
    'wiring',
    'engineWiring',
    'cabinWiring',
    'underCover',
    'forwardCamera',
    'backupCamera',
    'frontRadar',
    'leftRadar',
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
      const names = new Set(visible.flatMap((m) => m.userData.ranges.map((r) => r.name)))
      if (mode === 'all') {
        assert.ok(!visible.some((m) => ['roofWiring', 'wiring'].includes(m.name)))
        assert.ok(names.has('Auxiliary battery · 12 V'))
      }
      if (mode === 'wiring') {
        assert.deepEqual(
          new Set(visible.map((m) => m.name)),
          new Set([
            'wiring',
            'engineHardware',
            'engineWiring',
            'distribution',
            'roofWiring',
            'forwardCamera',
          ]),
        )
        assert.ok(names.has('Cross-dash harness'))
        assert.ok(names.has('Windshield camera mounting shoe'))
      }
      const showHarness = ['all', 'wiring', 'engineWiring'].includes(mode)
      assert.equal(visible.some((m) => m.name === 'engineWiring'), showHarness, mode)
      for (const part of [
        'Engine room main harness',
        'Front lighting and horn harness',
        'Auxiliary battery feed',
        'Ignition coil harness',
        'ECM lever connector A',
        'Left loom support',
      ]) {
        assert.equal(names.has(part), showHarness, mode + ' / ' + part)
      }
      for (const part of [
        'Engine room junction block',
        'Engine control module',
        'Ignition coil 1',
        'Coolant temperature sensor',
      ]) {
        assert.equal(names.has(part), showHarness || mode === 'engine', mode + ' / ' + part)
      }
      if (['all', 'hybrid'].includes(mode)) {
        assert.ok(names.has('Battery air intake elbow'))
        assert.ok(names.has('PCU supply hose'))
      }
      if (['all', 'chassis', 'frame'].includes(mode)) {
        const wheel = visible.find((m) => m.name === 'spareWheel')
        assert.ok(wheel && names.has('Folding cargo deck'))
        assert.equal(wheel.position.z > 1, mode === 'all' && t === 1)
      }
      for (const m of visible) {
        assert.equal(m.morphTargetInfluences[0], t)
        for (const range of m.userData.ranges) {
          const center = range.bounds
            .getCenter(new T.Vector3())
            .addScaledVector(new T.Vector3(...range.offset), t)
            .add(m.userData.travel)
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
    assert.equal(show('bars'), kind === 'box')
    assert.equal(show('tentkit'), kind === 'tent')
    assert.equal(show('roofkit'), kind === 'box')
  }
  pose('all', 0)
  assert.ok(hood.position.equals(new T.Vector3(-1, 1, 0)))
  assert.equal(hood.geometry.morphAttributes.position, undefined)
})

test('inspection keeps both rear seatbacks upright while the loaded car stays folded', () => {
  const kit = makeKit()
  addSeats(kit)
  for (const mesh of kit.body.children) mesh.userData.assembly ??= 'seats'
  batchParts(kit.body)
  const folded = kit.body.children.find((m) => m.userData.assembly === 'foldedBackrest')
  const cargoPose = new T.Box3().setFromObject(folded, true)
  assert.ok(cargoPose.max.y < 0.9)
  const view = makeExploded(kit.body.children, new T.Group())
  const camera = new T.PerspectiveCamera(18, 1.5)
  const point = new T.Vector3()
  for (const amount of [0, 0.47, 1, 0.25, 0]) {
    view.frame(camera, 1.07, 0.26, 1, { mode: 'all', amount })
    view.root.updateMatrixWorld()
    const inserts = []
    const headrests = []
    for (const mesh of view.root.children) {
      if (mesh.name !== 'shell') continue
      for (const part of mesh.userData.ranges) {
        if (part.name !== 'Rear seat') continue
        // Match the textured backrest inserts and the wide outer head
        // restraints in the plain trim batches. Compare actual posed vertices.
        const size = part.bounds.getSize(point)
        const insert = mesh.material.map && size.y > 0.3
        const headrest = part.bounds.min.y > 1.19 && size.y > 0.16 && size.z > 0.21
        if (!insert && !headrest) continue
        const bounds = new T.Box3()
        for (let i = part.first; i < part.end; i++) {
          mesh.getVertexPosition(i, point)
          bounds.expandByPoint(point.applyMatrix4(mesh.matrixWorld))
        }
        if (insert) inserts.push(bounds)
        if (headrest) headrests.push(bounds)
      }
    }
    for (const pair of [inserts, headrests]) {
      assert.equal(pair.length, 2)
      assert.ok(pair[0].min.z * pair[1].min.z < 0)
      for (const axis of ['x', 'y']) {
        assert.ok(Math.abs(pair[0].min[axis] - pair[1].min[axis]) < 0.001)
        assert.ok(Math.abs(pair[0].max[axis] - pair[1].max[axis]) < 0.001)
      }
    }
  }
  assert.ok(new T.Box3().setFromObject(folded, true).equals(cargoPose))
})
