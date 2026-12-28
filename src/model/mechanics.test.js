import test from 'node:test'
import assert from 'node:assert/strict'
import { Color, Group, PerspectiveCamera } from 'three'
import { assembleExploded, makeExploded, prepareMechanics } from './exploded.js'
import { finishBuild } from '../viewerLoading.js'

function transferred(source) {
  const transfer = []
  for (const batch of [...source.common, ...(source.internals ?? [])]) {
    for (const field of Object.values(batch)) {
      if (ArrayBuffer.isView(field)) transfer.push(field.buffer)
    }
  }
  const data = structuredClone(source, { transfer })
  assert.ok(transfer.length && transfer.every(buffer => buffer.byteLength === 0))
  return data
}

function hasPart(view, name) {
  return view.root.children.some(m => m.userData.ranges?.some(p => p.name === name))
}

test('one mechanical build feeds two independent views, including paint, picking and movable bounds', () => {
  const prepared = transferred(prepareMechanics())
  const tint = new Color(0xcc2222)
  function open(animated, paint) {
    const steps = assembleExploded([], new Group(), null, null, paint, [], { animated, prepared })
    assert.equal(steps.next().value, 'panels', 'prepared views should skip mechanical generation')
    return finishBuild(steps)
  }
  const inspection = open(false, tint)
  const tour = open(true)
  assert.ok(inspection.root.getObjectByName('powerSplit'))
  assert.equal(tour.root.getObjectByName('powerSplit'), undefined)
  assert.ok(hasPart(inspection, 'Pack tray'))
  assert.ok(!hasPart(tour, 'Pack tray'))
  assert.ok(hasPart(tour, 'Battery air intake elbow'))

  const painted = prepared.common.find(b => b.painted)
  const findPaint = view => view.root.children.find(m => m.geometry.attributes.position?.array === painted.xyz)
  const a = findPaint(inspection), b = findPaint(tour)
  assert.equal(a.material.color, tint)
  assert.notEqual(b.material.color, tint)
  assert.notEqual(a.geometry.attributes.position, b.geometry.attributes.position)
  assert.equal(a.geometry.morphAttributes.position[0].array, painted.deltas)
  assert.equal(b.geometry.index.array, painted.index)
  assert.equal(b.geometry.boundingSphere.radius, painted.radius)

  const camera = new PerspectiveCamera(18, 1.5)
  const deck = view => view.root.getObjectByName('cargoDeck').userData.ranges[0]
  const closed = deck(tour).bounds.clone()
  inspection.frame(camera, 0.44, 0.41, 1, { mode: 'all', amount: 0.6 })
  assert.ok(!deck(inspection).bounds.equals(closed))
  assert.ok(deck(tour).bounds.equals(closed))
  tour.dispose()
  inspection.frame(camera, 0.44, 0.41, 1, { mode: 'battery', amount: 1 })
  inspection.root.updateMatrixWorld()
  camera.updateMatrixWorld()
  assert.ok([0, 0.15, -0.17, 0.37, -0.38].some(y => inspection.pick(camera, 0, y)))
  inspection.dispose()
})

test('shared-only preparation builds missing internals and respects a later trail guard change', () => {
  const prepared = transferred(prepareMechanics(false, false))
  assert.equal(prepared.internals, null)
  const open = guard => makeExploded([], new Group(), { guard }, null, null, [], { prepared })
  const stock = open(false)
  assert.ok(stock.root.getObjectByName('powerSplit'))
  assert.ok(hasPart(stock, 'Radiator support splash shield'))
  assert.ok(stock.root.children.some(m => m.geometry.attributes.position?.array === prepared.common[0].xyz))
  stock.dispose()

  const guarded = open(true)
  assert.ok(guarded.root.getObjectByName('powerSplit'))
  assert.ok(guarded.root.getObjectByName('underCover'))
  assert.ok(!hasPart(guarded, 'Radiator support splash shield'))
  guarded.dispose()
})
