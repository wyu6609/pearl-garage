import assert from 'node:assert/strict'
import test from 'node:test'
import { Color, Group, PerspectiveCamera } from 'three'
import { ORIGINAL_PAINT } from '../paint.js'
import { makeBodyPaint } from './bodyPaint.js'
import { makeExploded } from './exploded.js'
import { rear } from './liftgate.js'
import { addMirror } from './mirrors.js'
import { batchParts, makeKit } from './parts.js'
import { smokedOptics } from './rearLamps.js'
import { createMirrors } from './reflections.js'
import { seatedEye } from './sightlines.js'
import { addSpoiler } from './spoiler.js'

function fixture() {
  const kit = { ...makeKit(), rear, side: () => 0.85 }
  const { m, box, section } = kit
  const recess = m.paint.clone()
  recess.color.set(0xd2d2d1)
  recess.roughness = 0.63
  section('hatch', () => box(recess, [2.2, 1.07, 0], [0.04, 0.05, 0.4]))
  section('hood', () => box(m.paint, [-1.5, 1, 0], [1, 0.01, 1.5]))
  section('frontLeft', () => {
    box(m.paint, [-0.32, 0.82, 0.9], [1, 0.55, 0.03])
    addMirror(kit, 1)
  })
  addSpoiler(kit, smokedOptics(m))
  return { body: batchParts(kit.body), m, recess }
}

test('sRGB gloss changes only the body finish, preserving local shading and black accessories', () => {
  const { body, m, recess } = fixture()
  const finish = makeBodyPaint(body, () => {})
  const meshes = body.getObjectsByProperty('isMesh', true)
  const others = meshes.filter((mesh) => mesh.material.name !== 'pearl-paint')
  assert.ok(others.some((mesh) => mesh.material.name === 'Gloss black roof spoiler'))
  assert.ok(others.some((mesh) => mesh.material === m.gloss))
  assert.ok(others.some((mesh) => mesh.material === m.smoke))
  const colors = others.map((mesh) => mesh.material.color?.clone())
  const base = m.paint.clone()
  const shade = recess.color.clone()
  const cap = meshes.find((mesh) => mesh.material === m.paint &&
    mesh.geometry.userData.pieces.some(({ assembly }) => assembly === 'gateRoofCap'))
  const lighting = cap.geometry.attributes.color.array.slice()
  const version = m.paint.version
  for (const hex of ['#ff0000', '#0080ff', '#ffffff', '#000000', '#582b7a']) {
    finish.setPaint(hex)
    assert.equal('#' + m.paint.color.getHexString(), hex)
    assert.equal(cap.material, m.paint)
    assert.deepEqual(cap.geometry.attributes.color.array, lighting)
    assert.ok(m.paint.roughness < base.roughness)
    assert.equal(m.paint.version, version)
    assert.deepEqual(recess.color, shade.clone().multiply(finish.tint))
    assert.equal(recess.roughness, 0.63)
    assert.deepEqual(others.map((mesh) => mesh.material.color), colors)
  }
  finish.setPaint(ORIGINAL_PAINT)
  assert.deepEqual(m.paint.color, base.color)
  assert.equal(m.paint.roughness, base.roughness)
  assert.equal(m.paint.metalness, base.metalness)
  assert.deepEqual(recess.color, shade)
})

test('Impact Lab uses stock paint, then restores the last garage color and cached inspection', () => {
  const { body, m } = fixture()
  const finish = makeBodyPaint(body, () => {})
  const view = makeExploded(body.children, new Group(), null, null, finish.tint)
  const ranges = view.root.children.filter((mesh) => mesh.userData.ranges)
  const tinted = ranges.filter((mesh) => mesh.material.color === finish.tint)
  const panels = tinted.flatMap((mesh) => mesh.userData.ranges.map((p) => p.name))
  assert.ok(panels.includes('Stamped inner panel'))
  assert.ok(panels.includes('Stamped cabin floor and center tunnel'))
  for (const side of ['frontLeft', 'frontRight', 'rearLeft', 'rearRight']) {
    assert.ok(tinted.some((mesh) => mesh.name === side))
  }
  assert.ok(!panels.some((name) => /motor|speaker|bolt|lock|pin|beam/i.test(name)))
  const hood = ranges.find((mesh) => mesh.material === m.paint)
  finish.setPaint('#490cbc')
  assert.ok(hood.material.color.equals(new Color('#490cbc')))
  assert.ok(tinted.every((mesh) => mesh.material.color.b > mesh.material.color.r))
  finish.setTesting(true)
  assert.ok(hood.material.color.equals(new Color(ORIGINAL_PAINT)))
  assert.ok(tinted.every((mesh) => mesh.material.color.equals(new Color(0xffffff))))
  finish.setTesting(false)
  assert.ok(hood.material.color.equals(new Color('#490cbc')))
  assert.ok(tinted.every((mesh) => mesh.material.color.b > mesh.material.color.r))
  view.dispose()
})

test('parked mirrors skip offscreen and dragging passes, refresh one at a time and flush for photos', () => {
  const { body } = fixture()
  let glass
  body.traverse(mesh => {
    if (mesh.material?.name === 'rear-facing-mirror') glass = mesh
  })
  const extra = glass.clone()
  extra.material = glass.material.clone()
  glass.parent.add(extra)
  const camera = new PerspectiveCamera(70, 1, 0.01, 20)
  const { center, aim } = glass.material.uniforms
  const target = glass.localToWorld(center.value.clone())
  camera.position.copy(target).addScaledVector(aim.value, 3)
  let draws = 0
  const mirrors = createMirrors(body, new Group(), {
    setRenderTarget() {},
    render() { draws++ },
  })
  const refresh = limit => mirrors.update(camera, {}, false, false, false, false, false, false, limit)
  camera.lookAt(camera.position.clone().add(aim.value))
  assert.equal(refresh(1), false)
  assert.equal(draws, 0)
  camera.lookAt(target)
  assert.equal(refresh(0), true)
  assert.equal(draws, 0)
  assert.equal(refresh(1), true)
  assert.equal(draws, 1)
  assert.equal(refresh(1), false)
  assert.equal(draws, 2)
  refresh(1)
  assert.equal(draws, 2)
  mirrors.setScale(0.5)
  assert.equal(refresh(0), true)
  mirrors.finish(camera)
  assert.equal(draws, 4)
  mirrors.dispose()
})

test('an actual paint change invalidates the parked side mirror once', () => {
  const { body } = fixture()
  const camera = new PerspectiveCamera()
  camera.position.copy(seatedEye)
  let renders = 0
  const mirrors = createMirrors(body, new Group(), {
    setRenderTarget() {},
    render() { renders++ },
  })
  const paint = makeBodyPaint(body, mirrors.invalidate)
  const frame = () => mirrors.update(camera, {}, true, false, false)
  frame()
  assert.equal(renders, 1)
  paint.setPaint(ORIGINAL_PAINT)
  frame()
  assert.equal(renders, 1)
  paint.setPaint('#f90031')
  frame()
  assert.equal(renders, 2)
  paint.setPaint('#F90031')
  frame()
  assert.equal(renders, 2)
  mirrors.dispose()
})
