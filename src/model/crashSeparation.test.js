import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { crushAtContact, frontalProfile, nose } from '../crashTest.js'
import { sideMotion, sideProfile } from '../sideMotion.js'
import { makeCrashSeparation } from './crashSeparation.js'

function part(geometry) {
  const group = new T.Group()
  group.add(new T.Mesh(geometry, new T.MeshStandardMaterial()))
  return group
}

test('torn hood springs free, turns and lands clear of both the floor and barrier on every seek', () => {
  const scene = new T.Scene()
  const impact = makeCrashSeparation(150)
  scene.add(impact.root)
  const time = frontalProfile(150).pulse * 0.86
  const crush = crushAtContact(time, 150)
  const hood = part(
    new T.PlaneGeometry(0.44, 0.65, 9, 14).rotateX(-Math.PI / 2).translate(-0.39, 1.15, -0.325),
  )
  impact.add('hood', hood, time, crush, -1)
  assert.ok(hood.getObjectByName('Torn hem'))
  let released = 0
  for (const mesh of hood.children) {
    mesh.geometry.addEventListener('dispose', () => released++)
    mesh.material.addEventListener('dispose', () => released++)
  }
  function show(age) {
    const x = nose - crush + 0.35 * T.MathUtils.smoothstep(age, 0, 0.68)
    impact.update({ impactTime: time + age, x })
    const box = new T.Box3().setFromObject(hood, true)
    assert.ok(box.min.y >= 0 && box.min.x >= -x)
    return box
  }
  impact.update({ impactTime: time - 0.0001, x: nose - crush })
  assert.equal(hood.visible, false)
  const y = show(0).max.y
  assert.ok(hood.visible)
  const launch = hood.quaternion.clone()
  assert.ok(show(0.32).max.y > y + 0.38)
  assert.ok(launch.angleTo(hood.quaternion) > 0.5)
  const midway = hood.matrixWorld.clone()
  for (let i = 0; i < 170; i++) show(i / 83)
  const box = show(2.1)
  assert.ok(box.max.z < -1.1 && box.min.y < 0.015)
  const resting = hood.matrixWorld.clone()
  show(0.32)
  assert.ok(hood.matrixWorld.equals(midway))
  show(2.1)
  assert.ok(hood.matrixWorld.equals(resting))
  impact.dispose()
  assert.equal(released, 4)
  assert.equal(scene.children.length, 0)
})

test('side mirror inherits lateral motion, then rests in lab coordinates while Pearl slides', () => {
  for (const side of [1, -1]) {
    const mph = 150
    const impact = makeCrashSeparation(mph, side)
    const time = sideProfile(mph).peakTime * 0.58
    const initial = sideMotion(time, side, mph)
    const mirror = part(
      new T.BoxGeometry(0.17, 0.108, 0.21).translate(-0.83, 1.17, side * (1.05 - initial.shift)),
    )
    impact.add('mirror', mirror, time, initial.intrusion, side)
    function show(t) {
      const pose = sideMotion(t, side, mph)
      impact.update({ impactTime: t, ...pose })
      assert.ok(new T.Box3().setFromObject(mirror, true).min.y >= 0)
      return mirror.position.z - side * pose.shift
    }
    const start = show(time)
    assert.ok(Math.abs(mirror.position.z - 1.05 * side) < 1e-6)
    assert.ok((start - show(time + 0.15)) * side > 0.9)
    const rest = show(4)
    assert.ok(Math.abs(show(5) - rest) < 0.01)
    assert.ok(show(time) === start)
    impact.dispose()
  }
})
