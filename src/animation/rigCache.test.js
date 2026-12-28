import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene } from 'three'
import { finishBuild } from '../viewerLoading.js'
import { createRigCache } from './rigCache.js'

test('cancel, reenter and dispose leave only one pair of live rigs', () => {
  const cache = createRigCache()
  const a = new Scene(), b = new Scene()
  const first = cache.acquire(a)
  assert.equal(first.next().done, false)
  assert.equal(first.next().done, false)
  first.return()
  cache.release(a)
  const second = cache.acquire(b)
  assert.equal(second.next().value[0], 68)
  const { power, chassis } = second.next().value
  b.add(power.root, chassis.root)
  assert.throws(() => cache.acquire(a).next(), /in use/)
  cache.release(a)
  assert.equal(b.children.length, 2)
  power.update('shaft', 18, .25)
  chassis.update('disc', 123, .2)
  cache.release(b)
  assert.equal(b.children.length, 0)
  const again = finishBuild(cache.acquire(a))
  assert.equal(again.power, power)
  assert.equal(again.chassis, chassis)
  a.add(power.root, chassis.root)
  let released = 0
  power.root.getObjectByProperty('isMesh', true).geometry.addEventListener('dispose', () => released++)
  cache.dispose()
  cache.dispose()
  assert.equal(released, 1)
  assert.equal(a.children.length, 0)
  assert.throws(() => cache.acquire(a).next(), /disposed/)
})

test('context loss during an interrupted build prevents further allocations', () => {
  const cache = createRigCache()
  const steps = cache.acquire(new Scene())
  steps.next()
  cache.dispose()
  assert.throws(() => steps.next(), /disposed/)
})
