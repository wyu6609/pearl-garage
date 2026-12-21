import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { hub } from './steering.js'
import { makeCrashDummy } from './crashDummy.js'

test('dummy starts at the wheel, loads the belt, flexes and rebounds without losing its anchors', () => {
  const { root, update, dispose } = makeCrashDummy()
  const grips = root.children.filter((part) => part.name === 'ATD grip')
  const head = root.getObjectByName('ATD head')
  const belt = root.getObjectByName('ATD shoulder restraint').geometry.attributes.position
  const vertex = (i) => new T.Vector3().fromBufferAttribute(belt, i)
  const anchor = (i) => vertex(i).lerp(vertex(i + 1), 0.5)
  const seat = [anchor(0), anchor(belt.count - 2)]
  const temple = () => head.localToWorld(new T.Vector3(0.006, 0.101, 0.086))
  const rest = temple()
  assert.equal(grips.length, 2)
  for (const [i, grip] of grips.entries()) {
    const contact = grip.localToWorld(new T.Vector3(-0.061, 0.03, 0))
    const side = i === 0 ? 1 : -1
    assert.ok(
      contact.distanceTo(new T.Vector3(hub.x - 0.016, hub.y + 0.052, hub.z + side * 0.166)) < 0.015,
    )
  }
  const center = anchor(36)
  update({ impactTime: 0.096 })
  assert.ok(temple().x < rest.x - 0.12)
  assert.ok(anchor(36).x < center.x - 0.045)
  assert.ok(anchor(0).distanceTo(seat[0]) < 1e-6)
  assert.ok(anchor(belt.count - 2).distanceTo(seat[1]) < 1e-6)
  update({ impactTime: 0.227 })
  assert.ok(temple().x > rest.x)
  update({ impactTime: -3 })
  assert.deepEqual(temple(), rest)
  dispose()
})

test('airbag deploys from the wheel, compresses, vents and resets on replay', () => {
  const { root, update, dispose } = makeCrashDummy()
  const airbag = root.getObjectByName('ATD driver airbag')
  const size = (impactTime) => {
    update({ impactTime })
    assert.ok(airbag.geometry.attributes.normal.array.every(Number.isFinite))
    return new T.Box3()
      .setFromBufferAttribute(airbag.geometry.attributes.position)
      .getSize(new T.Vector3())
  }
  size(0.012)
  assert.equal(airbag.visible, false)
  const full = size(0.041)
  assert.equal(airbag.visible, true)
  assert.ok(full.z > 0.55)
  assert.ok(size(0.096).x < full.x)
  assert.ok(size(0.46).z < full.z * 0.73)
  size(-1)
  assert.equal(airbag.visible, false)
  assert.deepEqual(size(0.041), full)
  const body = new T.Group()
  body.add(root)
  const disposed = new Set()
  root.children.forEach((p) => p.geometry.addEventListener('dispose', () => disposed.add(p)))
  dispose()
  assert.equal(disposed.size, root.children.length)
  assert.equal(body.children.length, 0)
})
