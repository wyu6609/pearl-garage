// Downward swipes can start on the grip, tabs or a list already at its top.
// Decide the direction once so scrolling back to the top never dismisses it.
export function trayPull(start, point) {
  const dx = Math.abs(point.clientX - start.x)
  const dy = point.clientY - start.y
  if (!start.dragging && Math.max(dx, Math.abs(dy)) < 7) return 'wait'
  if (!start.dragging && dy <= dx * 1.2) return 'scroll'
  return Math.max(0, dy)
}

export function dismissPull(distance, elapsed, height) {
  return distance >= Math.min(88, height * 0.23) ||
    (distance >= 38 && distance >= 0.6 * elapsed)
}

export function attachTraySwipe(tray, close) {
  const grip = tray.querySelector('.build-grip')
  const events = new AbortController()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  let pull, animation, swallowed = false

  function start(event, point, id) {
    if (animation || !grip.offsetHeight || event.target.closest('input, label, select, textarea')) return
    const list = event.target.closest('.build-body, .build-form, .vehicle-specs')
    if (tray.scrollTop > 0 || list?.scrollTop > 0) return
    pull = { x: point.clientX, y: point.clientY, time: event.timeStamp, id, dragging: false }
  }
  function move(event, point) {
    const distance = trayPull(pull, point)
    if (distance === 'wait') return
    if (distance === 'scroll' || !event.cancelable) return finish(false)
    event.preventDefault()
    if (!pull.dragging) {
      if (pull.id != null) tray.setPointerCapture(pull.id)
      pull.dragging = swallowed = true
      tray.dataset.pulling = ''
    }
    tray.style.transform = 'translateY(' + distance + 'px)'
  }
  function finish(dismiss) {
    const dragging = pull?.dragging
    pull = null
    if (!dragging) return
    delete tray.dataset.pulling
    const transform = tray.style.transform
    tray.style.transform = ''
    if (reduced.matches) {
      if (dismiss) close()
      return
    }
    animation = tray.animate(
      [{ transform }, { transform: dismiss ? 'translateY(calc(100% + 30px))' : 'translateY(0)' }],
      { duration: dismiss ? 170 : 195, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' },
    )
    animation.onfinish = () => {
      animation.cancel()
      animation = null
      if (dismiss) close()
    }
  }
  function end(event, point) {
    finish(dismissPull(point.clientY - pull.y, event.timeStamp - pull.time, tray.offsetHeight))
  }
  const on = (name, handler, options) =>
    tray.addEventListener(name, handler, { signal: events.signal, ...options })
  // Allow native vertical scrolling inside the tray until a downward pull
  // wins. A pointer-only listener would be cancelled by Safari on scroll.
  on('touchstart', (event) => {
    if (event.touches.length !== 1) return finish(false)
    start(event, event.touches[0], null)
  }, { passive: true })
  on('touchmove', (event) => {
    if (event.touches.length !== 1) return finish(false)
    if (pull?.id === null) move(event, event.touches[0])
  }, { passive: false })
  on('touchend', (event) => {
    if (pull?.id === null) end(event, event.changedTouches[0])
  })
  on('touchcancel', () => finish(false))
  on('pointerdown', (event) => {
    swallowed = false
    if (event.pointerType !== 'touch' && event.button === 0) start(event, event, event.pointerId)
  })
  on('pointermove', (event) => {
    if (event.pointerId === pull?.id) move(event, event)
  })
  on('pointerup', (event) => {
    if (event.pointerId === pull?.id) end(event, event)
  })
  for (const type of ['pointercancel', 'lostpointercapture']) {
    on(type, (event) => {
      if (event.pointerId === pull?.id) finish(false)
    })
  }
  on('click', (event) => {
    if (!swallowed || !event.detail) return
    event.preventDefault()
    event.stopPropagation()
  }, { capture: true })
  return () => {
    events.abort()
    animation?.cancel()
  }
}
