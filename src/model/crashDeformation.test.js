import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {
  nose,
  crushAtContact,
  createCrashTest,
  advanceCrashTest,
  contactTime,
} from '../crashTest.js'
import { addNose } from './nose.js'
import { makeKit, batchParts } from './parts.js'
import { makeCrashDeformation } from './crashDeformation.js'

function fixture() {
  const { m, box, assembly, section, body } = makeKit()
  assembly('frontBumperCover', () => box(m.paint, [-2.23, 0.7, 0], [0.12, 0.26, 1.64]))
  assembly('rearBumperCover', () => box(m.paint, [2.23, 0.7, 0], [0.12, 0.26, 1.64]))
  for (const side of [-1, 1]) {
    assembly('lampCover', () => box(m.smoke, [-2.05, 0.95, 0.71 * side], [0.15, 0.12, 0.22]))
    assembly('frontBumperSideInsert', () =>
      box(m.black, [-2.09, 0.55, 0.74 * side], [0.08, 0.19, 0.08]),
    )
  }
  section('hood', () => assembly('body', () => box(m.paint, [-1.68, 1.15, 0], [0.05, 0.04, 0.18])))
  batchParts(body)
  const plates = [-2.31, 2.31].map((x) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(0.3, 0.14))
    mesh.position.set(x, 0.5, 0)
    mesh.userData.plate = true
    body.add(mesh)
    return mesh
  })
  const meshes = []
  body.traverse((obj) => {
    if (obj.isMesh) meshes.push([obj, obj.geometry])
  })
  const impact = makeCrashDeformation(body.children)
  function show(t, run = 1) {
    const crush = crushAtContact(t)
    const x = nose - crush + Math.min(0.35, Math.max(0, t - 0.079))
    impact.update({ run, impactTime: t, x, crush })
    return x
  }
  return {
    impact,
    show,
    plates,
    meshes,
    hood: body.getObjectByName('hood').children[0].children[0],
  }
}

test('crush is local to the nose, peaks against the barrier and resets on replay and exit', () => {
  const { impact, show, plates, meshes, hood } = fixture()
  const v = new T.Vector3()
  show(-1)
  const start = hood.getVertexPosition(0, v).y
  show(0.025)
  const mid = hood.getVertexPosition(0, v).y
  const x = show(0.079)
  const peak = hood.getVertexPosition(0, v).y
  assert.ok(start < mid && mid < peak && peak > start + 0.3)
  assert.ok(plates[0].position.x >= -x && plates[0].position.x < -1.6)
  assert.equal(plates[1].position.x, 2.31)
  for (const [mesh, home] of meshes) {
    if (!mesh.morphTargetInfluences?.length) continue
    const { position } = home.attributes
    for (let i = 0; i < position.count; i++) {
      mesh.getVertexPosition(i, v)
      if (position.getX(i) > 0) assert.equal(v.x, position.getX(i))
      assert.ok(v.x * Math.cos(0.03) - v.y * Math.sin(0.03) >= -x)
    }
  }
  show(-1, 2)
  assert.equal(impact.root.visible, false)
  assert.equal(hood.getVertexPosition(0, v).y, start)
  assert.equal(plates[0].position.x, -2.31)
  show(0.5, 2)
  impact.dispose()
  assert.equal(plates[0].position.x, -2.31)
  for (const [mesh, home] of meshes) assert.equal(mesh.geometry, home)
})

test('fragments release in sequence, respect wall and ground and settle independent of frame rate', () => {
  const { impact, show, meshes } = fixture()
  const lamp = impact.root.getObjectByName('lampCover left')
  const insert = impact.root.getObjectByName('frontBumperSideInsert left')
  const [fixedLamp] = meshes.find(([o]) => o.geometry.userData.pieces?.[0].assembly === 'lampCover')
  show(0.01)
  assert.equal(lamp.visible, false)
  assert.ok(fixedLamp.geometry.drawRange.count > 0)
  show(0.03)
  assert.equal(lamp.visible, true)
  assert.equal(fixedLamp.geometry.drawRange.count, 0)
  assert.equal(insert.visible, false)
  for (let tick = 5; tick <= 160; tick++) {
    const x = show(tick / 100)
    for (const fragment of [lamp, insert]) {
      assert.equal(fragment.visible, true)
      const { min } = new T.Box3().setFromObject(fragment)
      assert.ok(min.y >= 0 && min.x >= -x)
    }
  }
  const rest = lamp.position.clone()
  show(3.4)
  assert.deepEqual(lamp.position, rest)
  show(-1, 2)
  assert.ok(fixedLamp.geometry.drawRange.count > 0)
  show(2, 2)
  assert.deepEqual(lamp.position, rest)
  impact.dispose()
})

test('production fascia releases the original triangles exactly once, then restores the complete nose', () => {
  const kit = makeKit()
  kit.front = (_, z) => -2.16 + 0.16 * (z / 0.82) ** 3.6
  kit.side = () => 0.91
  addNose(kit)
  batchParts(kit.body)
  const originals = kit.body.children.map((mesh) => [mesh, mesh.geometry])
  const impact = makeCrashDeformation(kit.body.children)
  const pieces = [
    'lampCarrier left',
    'frontBumperCover left',
    'frontBumperChin left',
    'frontBumperChin right',
    'grilleWing',
    'grille',
    'lampCover left',
    'lampCover right',
    'lampMarker left',
    'lampMarker right',
    'frontBumperSideInsert left',
    'frontBumperSideInsert right',
  ].map((name) => {
    const piece = impact.root.getObjectByName(name)
    assert.ok(piece?.children.length, name)
    return piece
  })
  const removed = () =>
    originals.reduce(
      (total, [mesh, home]) =>
        total + Math.max(0, home.attributes.position.count - mesh.geometry.drawRange.count),
      0,
    )
  const run = createCrashTest(1)
  impact.update(run)
  assert.equal(removed(), 0)
  for (const elapsed of [
    0.1, 0.5, 0.89, 1.24, 1.54, 1.7, 2, 2.5, 3, 3.6, 4, 4.28, 4.72, 5.6, 6.5, 7,
  ]) {
    advanceCrashTest(run, contactTime + elapsed - run.elapsed)
    impact.update(run)
    const loose = pieces.filter((piece) => piece.visible)
    if (elapsed < 0.4) assert.equal(loose.length, 0)
    if (elapsed >= 1.7) assert.equal(loose.length, pieces.length)
    let vertices = 0
    for (const piece of loose) {
      const { min } = new T.Box3().setFromObject(piece, true)
      assert.ok(
        min.y >= 0 && min.x >= -run.x,
        piece.name + ' intersects floor or wall at ' + elapsed + 's',
      )
      for (const mesh of piece.children) vertices += mesh.geometry.attributes.position.count
    }
    assert.equal(removed(), vertices)
  }
  assert.ok(removed() > 1000)
  assert.ok(pieces.flatMap((p) => p.children).length < 100)
  impact.update(createCrashTest(2))
  assert.equal(removed(), 0)
  assert.equal(impact.root.visible, false)
  impact.dispose()
  for (const [mesh, home] of originals) assert.equal(mesh.geometry, home)
})
