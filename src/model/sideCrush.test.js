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
      const scale = sideProfile(mph).peakTime / peakTime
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

for (const side of [1, -1])
  test('structural folds grow past 50 mph and rewind on side ' + side, () => {
    const { m, body, assembly, section, box } = makeKit()
    const members = {}
    function member(name, assemblyKey, x, y, w) {
      const finish = m.paint.clone()
      members[name] = finish
      assembly(assemblyKey, () => box(finish, [x, y, w * side], [0.008, 0.008, 0.008], 0))
    }
    section(side === 1 ? 'frontLeft' : 'frontRight', () => {
      member('skin', 'body', hitX, 0.65, 0.92)
      member('edge', 'body', 0.184, 0.89, 0.9)
      member('mirror', 'mirror', -0.65, 1.22, 0.98)
      const grille = m.black.clone()
      grille.map = new T.Texture()
      members.grille = grille
      assembly('doorCard', () => {
        const speaker = box(grille, [0, 0, 0], [0.02, 0.06, 0.012], 0)
        speaker.geometry.translate(hitX, 0.65, 0.745 * side)
      })
    })
    section(side === 1 ? 'rearLeft' : 'rearRight', () =>
      member('pane', 'doorPane', 0.58, 1.36, 0.76),
    )
    member('post', 'body', 0.18, 0.69, 0.8)
    member('sill', 'chassisThreshold', hitX, 0.31, 0.84)
    member('roof', 'roofSkin', 0.03, 1.61, 0.6)
    member('front', 'body', -1.29, 0.912, 0.93)
    member('rear', 'body', 1.29, 0.912, 0.93)
    member('flare', 'chassisFlare', -1.29, 0.882, 0.96)
    member('seat', 'seats', -0.12, 0.71, 0.39)
    member('back', 'seats', 0.79, 0.74, 0.42)
    member('far', 'body', hitX, 0.65, -0.92)
    batchParts(body)
    const wheel = new T.Group()
    wheel.name = 'steering-wheel'
    wheel.position.z = 0.394
    body.add(wheel)
    const homes = []
    body.traverse((obj) => {
      if (!obj.isMesh) return
      const label = Object.keys(members).find((key) => obj.material === members[key])
      assert.ok(label)
      members[label] = obj
      homes.push([obj, obj.geometry])
    })
    const delta = (mesh) =>
      mesh
        .getVertexPosition(0, new T.Vector3())
        .sub(new T.Vector3().fromBufferAttribute(mesh.geometry.attributes.position, 0))
    const inward = (key) => -side * delta(members[key]).z
    const previous = {}
    for (const mph of [50, 75, 100, 125, 150]) {
      const impact = makeSideCrush(body.children, side, mph)
      const step = (t) => impact.update({ ...sideMotion(t, side, mph), impactTime: t, mph })
      const time = sideProfile(mph).peakTime
      step(time)
      for (const name of [
        'skin',
        'post',
        'sill',
        'front',
        'rear',
        'roof',
        'seat',
        'back',
        'grille',
      ]) {
        const movement = inward(name)
        assert.ok(movement > (previous[name] ?? -1), name + ' failed to fold further at ' + mph)
        previous[name] = movement
      }
      assert.equal(delta(members.far).length(), 0)
      assert.equal(!!impact.root.getObjectByName('mirror')?.visible, mph > 75)
      assert.equal(!!impact.root.getObjectByName('fender')?.visible, mph > 100)
      assert.equal(!!impact.root.getObjectByName('Rear side glass')?.visible, mph >= 80)
      if (mph === 150) {
        assert.ok(Math.abs(inward('skin') - 0.62) < 0.025)
        assert.ok(inward('post') > 0.37 && inward('sill') > 0.37 && inward('roof') > 0.2)
        assert.ok(delta(members.edge).x < -0.06)
        assert.ok(Math.abs(inward('seat') - 0.3) < 0.005 && Math.abs(inward('back') - 0.1) < 0.005)
        assert.ok(Math.abs(wheel.position.z - (side === 1 ? 0.284 : 0.394)) < 0.001)
      }
      const peak = delta(members.skin)
      step(-1)
      assert.equal(delta(members.skin).length(), 0)
      assert.equal(wheel.position.z, 0.394)
      assert.equal(impact.root.visible, false)
      step(time)
      assert.deepEqual(delta(members.skin), peak)
      impact.dispose()
      assert.equal(wheel.position.z, 0.394)
      for (const [obj, home] of homes) assert.equal(obj.geometry, home)
    }
  })
