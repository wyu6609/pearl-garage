import test from 'node:test'
import assert from 'node:assert/strict'
import { BufferGeometry, Group, Material } from 'three'
import { loadingProgress, runStartup, finishBuild } from './viewerLoading.js'
import { assembleExploded } from './model/exploded.js'

const garage = ['viewer', 'studio', 'shell', 'cabin', 'trim', 'surfaces', 'geometry', 'wheels', 'render']
const inspector = ['parts', 'bay', 'engine', 'hybrid', 'chassis', 'wiring', 'doors', 'grouping', 'panels', 'equipment', 'draw']

test('both views and direct inspection reserve 100% for the first drawn frame', () => {
  function progress(keys, direct = false) {
    const labels = []
    return keys.map(key => {
      const { detail, percent, recent } = loadingProgress(key, keys === inspector, direct)
      assert.deepEqual(recent, labels.slice(-2))
      assert.ok(detail && !labels.includes(detail))
      labels.push(detail)
      return percent
    })
  }
  for (const path of [progress(garage), progress(inspector), [...progress(garage, true), ...progress(inspector, true)]]) {
    let last = 0
    for (const percent of path) {
      assert.ok(percent > last && percent < 100)
      last = percent
    }
  }
})

test('abandoning the real inspection build releases its completed batches', (t) => {
  const steps = assembleExploded([], new Group())
  for (const stage of inspector.slice(3)) {
    assert.deepEqual(steps.next(), { value: stage, done: false })
  }
  const geometry = t.mock.method(BufferGeometry.prototype, 'dispose')
  const material = t.mock.method(Material.prototype, 'dispose')
  steps.return()
  assert.ok(geometry.mock.callCount() > 0)
  assert.ok(material.mock.callCount() > 0)
  assert.ok(steps.next().done)
})

function frames(t) {
  const queue = new Set()
  const { requestAnimationFrame, cancelAnimationFrame } = globalThis
  globalThis.requestAnimationFrame = callback => {
    queue.add(callback)
    return callback
  }
  globalThis.cancelAnimationFrame = callback => queue.delete(callback)
  t.after(() => {
    if (requestAnimationFrame) globalThis.requestAnimationFrame = requestAnimationFrame
    else delete globalThis.requestAnimationFrame
    if (cancelAnimationFrame) globalThis.cancelAnimationFrame = cancelAnimationFrame
    else delete globalThis.cancelAnimationFrame
  })
  return () => {
    const [callback] = queue
    if (callback) {
      queue.delete(callback)
      callback()
    }
    return queue.size
  }
}

test('startup yields to paint, completes once and returns the same result as a synchronous build', t => {
  const tick = frames(t)
  function* build() {
    yield 'wheels'
    return 'scene'
  }
  const log = []
  runStartup(build(), stage => log.push(stage), result => log.push(result), assert.fail)
  assert.deepEqual(log, [])
  assert.equal(tick(), 1)
  assert.deepEqual(log, ['wheels'])
  assert.equal(tick(), 0)
  assert.deepEqual(log, ['wheels', finishBuild(build())])
})

test('navigation cancels the next frame and runs cleanup exactly once', t => {
  const tick = frames(t)
  let disposed = 0
  function* build() {
    try {
      yield 'studio'
      assert.fail('advanced a cancelled build')
    } finally {
      disposed++
    }
  }
  const cancel = runStartup(build(), () => {}, assert.fail, assert.fail)
  tick()
  cancel()
  cancel()
  assert.equal(tick(), 0)
  assert.equal(disposed, 1)
})

test('prepared views can finish several cheap setup stages in one frame', t => {
  const tick = frames(t)
  function* build() {
    yield 'panels'
    yield 'draw'
    return 'scene'
  }
  const log = []
  runStartup(build(), step => log.push(step), result => log.push(result), assert.fail, 6)
  assert.equal(tick(), 0)
  assert.deepEqual(log, ['scene'])
})

test('a scene failure reaches the fallback without scheduling more work', t => {
  const tick = frames(t)
  const error = new Error('WebGL unavailable')
  function* build() { throw error }
  const errors = []
  runStartup(build(), assert.fail, assert.fail, e => errors.push(e))
  assert.equal(tick(), 0)
  assert.deepEqual(errors, [error])
})
