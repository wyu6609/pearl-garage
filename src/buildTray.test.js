import assert from 'node:assert/strict'
import test from 'node:test'
import { attachTraySwipe, dismissPull } from './buildTray.js'

function fixture(t, reduced = true) {
  globalThis.window = { matchMedia: () => ({ matches: reduced }) }
  t.after(() => { delete globalThis.window })
  const grip = { offsetHeight: 22 }
  const list = { scrollTop: 0 }
  const tray = Object.assign(new EventTarget(), {
    style: {}, dataset: {}, offsetHeight: 400, scrollTop: 0, closed: 0,
    querySelector: () => grip,
    closest: (selector) => selector.includes('.build-body') ? list : null,
    setPointerCapture(id) { this.captured = id },
    animate() { return (this.animation = { cancel() {} }) },
  })
  const detach = attachTraySwipe(tray, () => tray.closed++)
  t.after(detach)
  function send(type, clientY = 0, clientX = 0, extra = {}) {
    const point = { clientX, clientY }
    const event = Object.assign(new Event(type, { cancelable: true }), point, {
      touches: [point], changedTouches: [point], pointerId: 3, pointerType: 'mouse', button: 0, ...extra,
    })
    tray.dispatchEvent(event)
    return event.defaultPrevented
  }
  return { tray, grip, list, send }
}

test('a deliberate pull or quick flick dismisses, but a small or slow nudge stays open', () => {
  assert.equal(dismissPull(100, 800, 400), true)
  assert.equal(dismissPull(55, 300, 200), true)
  assert.equal(dismissPull(45, 60, 400), true)
  assert.equal(dismissPull(45, 300, 400), false)
  assert.equal(dismissPull(15, 10, 400), false)
})

test('taps, native scroll, horizontal movements and reversals keep Accessories open', (t) => {
  const { tray, send } = fixture(t)
  for (const [dy, dx] of [[3, 2], [-20, 0], [10, 40]]) {
    send('touchstart')
    assert.equal(send('touchmove', dy, dx), false)
    send('touchend', dy)
  }
  send('touchstart')
  assert.equal(send('touchmove', 110), true)
  assert.equal(tray.style.transform, 'translateY(110px)')
  send('touchmove', 12)
  send('touchend', 12)
  assert.equal(tray.style.transform, '')
  assert.equal(tray.closed, 0)
})

test('a gesture that scrolls a list to its top requires a fresh pull to close', (t) => {
  const { tray, list, send } = fixture(t)
  for (const container of [list, tray]) {
    container.scrollTop = 20
    send('touchstart')
    container.scrollTop = 0
    assert.equal(send('touchmove', 110), false)
    send('touchend', 110)
  }
  assert.equal(tray.closed, 0)
  send('touchstart')
  send('touchmove', 110)
  send('touchend', 110)
  assert.equal(tray.closed, 1)
})

test('touch cancellation and a second finger abandon even a long pull', (t) => {
  const { tray, send } = fixture(t)
  for (const type of ['touchcancel', 'touchstart', 'touchmove']) {
    send('touchstart')
    send('touchmove', 100)
    send(type, 100, 0, { touches: [{}, {}] })
    send('touchend', 100)
    assert.equal(tray.style.transform, '')
    assert.equal(tray.closed, 0)
  }
})

test('desktop trays and paint inputs never intercept drags', (t) => {
  const { tray, grip, send } = fixture(t)
  for (const desktop of [true, false]) {
    grip.offsetHeight = desktop ? 0 : 22
    tray.closest = (selector) => !desktop && selector.includes('input') ? {} : null
    send('pointerdown')
    assert.equal(send('pointermove', 110), false)
    send('pointerup', 110)
  }
  assert.equal(tray.closed, 0)
  assert.equal(tray.captured, undefined)
})

test('a mouse pull captures the pointer, blocks the stray click and closes after animation', (t) => {
  const { tray, send } = fixture(t, false)
  send('pointerdown')
  send('pointermove', 120)
  assert.equal(tray.captured, 3)
  send('pointerup', 120)
  assert.equal(send('click', 0, 0, { detail: 1 }), true)
  assert.equal(send('click', 0, 0, { detail: 0 }), false)
  assert.equal(tray.closed, 0)
  tray.animation.onfinish()
  assert.equal(tray.closed, 1)
})
