import test from 'node:test'
import assert from 'node:assert/strict'
import { createHybrid } from './hybrid.js'

test('hybrid sound defaults on, respects mute, and suspends during inspection, trips and hidden tabs', async (t) => {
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
  const create = (inspecting = false) => createHybrid(() => {}, { createAudio: audio, inspecting })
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
  hybrid.setInspecting(true)
  assert.equal(log.at(-1), 'pause')
  const duringInspection = log.length
  for (const event of ['pointerup', 'click', 'keydown', 'visibilitychange']) {
    doc.dispatchEvent(new Event(event))
  }
  assert.deepEqual(log.slice(duringInspection), ['pause'])
  assert.equal(hybrid.state().sound, true)
  hybrid.setInspecting(false)
  assert.equal(log.at(-1), 'resume')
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
  hybrid.dispose()
  // A deep link must not start a restored engine, even with prior activation.
  window.navigator = { userActivation: { hasBeenActive: true } }
  const entering = log.length
  hybrid = create(true)
  doc.dispatchEvent(new Event('click'))
  assert.deepEqual(log.slice(entering), [])
  hybrid.setInspecting(false)
  assert.deepEqual(log.slice(entering), ['created'])
  await Promise.resolve()
  hybrid.togglePower()
  assert.equal(log.at(-1), 'off')
  hybrid.setInspecting(true)
  assert.equal(log.at(-1), 'closed')
})
