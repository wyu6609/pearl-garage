import assert from 'node:assert/strict'
import test from 'node:test'
import { createViewPreparation, idleBuild, preparationMode } from './viewPreparation.js'

const desktop = { tier: 'High', recommended: 'High', mobile: false }
const mobile = { ...desktop, mobile: true }

test('only high-tier desktops retain animation and body geometry', () => {
  assert.equal(preparationMode(desktop, {}), 'full')
  for (const profile of [mobile, { ...desktop, tier: 'Medium' }, { ...desktop, recommended: 'Medium' }])
    assert.equal(preparationMode(profile, {}), 'shared')
  for (const profile of [{ ...desktop, tier: 'Low' }, { ...desktop, recommended: 'Low' }])
    assert.equal(preparationMode(profile, {}), 'off')
  for (const connection of [{ saveData: true }, { effectiveType: '3g' }, { downlink: 1 }])
    assert.equal(preparationMode(desktop, { connection }), 'off')
  assert.equal(preparationMode(desktop, { onLine: false }), 'off')
})

function setup(t, profile = desktop) {
  const messages = []
  let stops = 0
  const worker = {
    postMessage: data => messages.push(data),
    send(kind, value) { this.onmessage({ data: { kind, value } }) },
    terminate() { stops++ },
  }
  const prep = createViewPreparation(profile, () => worker)
  t.after(() => prep.dispose())
  return { prep, messages, worker, stops: () => stops }
}

test('one worker unlocks inspection independently and lends moving parts once', async t => {
  const { prep, worker, messages, stops } = setup(t)
  prep.start(true)
  prep.start(false)
  assert.deepEqual(messages, [{ guard: true, full: true, animate: true }])
  const inspection = prep.wait()
  let ready = false
  const animation = prep.wait(true).then(() => { ready = true })
  const parts = {}, rigs = {}
  worker.send('mechanics', parts)
  await inspection
  assert.equal(prep.mechanics, parts)
  assert.equal(ready, false)
  worker.send('motion', rigs)
  await animation
  assert.equal(prep.takeMotion(), rigs)
  assert.equal(prep.takeMotion(), undefined)
  assert.equal(stops(), 1)
  prep.bodyCache.set('paint', {})
  prep.dispose()
  worker.send('mechanics', {})
  assert.equal(prep.mechanics, undefined)
  assert.equal(prep.bodyCache.size, 0)
  assert.equal(stops(), 1)
})

test('a phone releases the worker as soon as shared parts arrive', async t => {
  const { prep, worker, messages, stops } = setup(t, mobile)
  prep.start(false)
  const tour = prep.wait(true)
  worker.send('mechanics', {})
  await tour
  assert.deepEqual(messages, [{ guard: false, full: false, animate: false }])
  assert.equal(prep.bodyCache, undefined)
  assert.equal(stops(), 1)
})

test('opening a tour before idle skips duplicate motion work when back in Park', async t => {
  const { prep, messages, worker, stops } = setup(t)
  await prep.wait(true)
  assert.equal(prep.takeMotion(), undefined)
  prep.start(false)
  assert.deepEqual(messages, [{ guard: false, full: true, animate: false }])
  worker.send('mechanics', {})
  assert.equal(stops(), 1)
})

test('blocked, failed or abandoned preparation always releases foreground callers', async t => {
  const blocked = createViewPreparation(desktop, () => { throw Error('No worker') })
  blocked.start(false)
  await blocked.wait(true)
  blocked.dispose()
  for (const stop of ['onerror', 'onmessageerror', 'failed', 'dispose']) {
    const { prep, worker, stops } = setup(t)
    prep.start(false)
    const done = Promise.all([prep.wait(), prep.wait(true)])
    if (stop === 'dispose') prep.dispose()
    else if (stop === 'failed') worker.send('failed')
    else worker[stop]()
    await done
    assert.equal(stops(), 1)
    assert.equal(prep.mechanics, undefined)
  }
})

test('a slow second stage times out without throwing away the shared parts', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { prep, worker, stops } = setup(t)
  prep.start(false)
  const waiting = prep.wait(true)
  t.mock.timers.tick(1300)
  const parts = {}
  worker.send('mechanics', parts)
  await Promise.resolve()
  t.mock.timers.tick(250)
  assert.equal(stops(), 0)
  t.mock.timers.tick(1250)
  await waiting
  assert.equal(prep.mechanics, parts)
  assert.equal(stops(), 1)
})

test('an interrupted idle slice cancels its next callback and closes the generator', t => {
  const previous = globalThis.window
  t.after(() => {
    if (previous) globalThis.window = previous
    else delete globalThis.window
  })
  const work = new Set()
  globalThis.window = {
    requestIdleCallback(fn) { work.add(fn); return fn },
    cancelIdleCallback(fn) { work.delete(fn) },
  }
  let closed = 0
  function* panels() {
    try {
      yield
      assert.fail('ran after cancellation')
    } finally {
      closed++
    }
  }
  const stop = idleBuild(panels())
  const [tick] = work
  work.delete(tick)
  tick({ timeRemaining: () => 0 })
  assert.equal(work.size, 1)
  stop()
  assert.equal(closed, 1)
  assert.equal(work.size, 0)
})
