import test from 'node:test'
import assert from 'node:assert/strict'
import { createHybrid } from './hybrid.js'

test('hybrid sound defaults on, respects mute, and suspends during trips and hidden tabs', async (t) => {
  const doc = new EventTarget()
  globalThis.document = doc
  globalThis.window = { matchMedia: () => ({ matches: false }) }
  const log = []
  function audio() {
    log.push('created')
    return {
      loaded: Promise.resolve(),
      setActive: (active) => log.push(active ? 'resume' : 'pause'),
      cue: (cue) => log.push(cue),
      close: () => log.push('closed'),
      powerDown: () => log.push('off'),
    }
  }
  const create = () => createHybrid(() => {}, audio)
  let hybrid = create()
  t.after(() => {
    hybrid.dispose()
    delete globalThis.window
    delete globalThis.document
  })
  assert.equal(hybrid.state().sound, true)
  assert.equal(hybrid.state().mode, 'off')
  doc.dispatchEvent(new Event('pointerup'))
  assert.deepEqual(log, [])
  hybrid.togglePower()
  await Promise.resolve()
  assert.deepEqual(log, ['created', 'ready'])
  hybrid.setDriving(true)
  doc.dispatchEvent(new Event('keydown'))
  assert.equal(log.at(-1), 'pause')
  doc.hidden = true
  doc.dispatchEvent(new Event('visibilitychange'))
  hybrid.setDriving(false)
  assert.equal(log.at(-1), 'pause')
  doc.hidden = false
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(log.at(-1), 'resume')
  assert.equal(hybrid.state().sound, true)
  hybrid.togglePower()
  assert.equal(log.at(-1), 'off')
  assert.equal(hybrid.state().sound, true)
  hybrid.togglePower()
  hybrid.toggleSound()
  await Promise.resolve()
  assert.equal(log.at(-1), 'closed')
  hybrid.dispose()
  hybrid = create()
  assert.equal(hybrid.state().mode, 'ev')
  assert.equal(hybrid.state().sound, false)
  doc.dispatchEvent(new Event('click'))
  assert.equal(log.at(-1), 'closed')
  hybrid.toggleSound()
  assert.equal(hybrid.state().sound, true)
  hybrid.dispose()
  hybrid = create()
  const before = log.length
  assert.equal(hybrid.state().sound, true)
  doc.dispatchEvent(new Event('pointerup'))
  assert.deepEqual(log.slice(before), ['created'])
  hybrid.togglePower()
})
