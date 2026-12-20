import React, { useLayoutEffect } from 'react'
import { Minimize, Pause, Play } from 'lucide-react'

// Keep the original canvas mounted so fullscreen never rebuilds the 3D scene.
export function CinemaControls({ stage, controls, trigger, spinning }) {
  useLayoutEffect(() => {
    const screen = stage.current
    const canvas = screen.querySelector('canvas')
    const button = trigger.current
    const viewer = controls.current
    const events = new AbortController()
    const { signal } = events
    let idle
    function reveal() {
      delete screen.dataset.idle
      clearTimeout(idle)
      idle = setTimeout(() => {
        screen.dataset.idle = 'true'
      }, 2300)
    }
    function keyDown(event) {
      reveal()
      if (event.key === 'Escape') viewer.setCinematic(false)
      if (event.code === 'Space' && event.target === canvas && !event.repeat) {
        event.preventDefault()
        viewer.toggle()
      }
    }
    function fullscreenChanged() {
      if (document.fullscreenElement !== screen) viewer.setCinematic(false)
    }

    // Also isolate focus on phones where the browser only permits fullscreen video.
    const background = []
    for (
      let element = screen;
      element && element !== document.body;
      element = element.parentElement
    ) {
      for (const sibling of element.parentElement.children) {
        if (sibling === element || sibling.inert) continue
        sibling.inert = true
        background.push(sibling)
      }
    }
    for (const type of ['pointermove', 'pointerdown', 'focusin', 'wheel']) {
      screen.addEventListener(type, reveal, { signal, passive: true })
    }
    document.addEventListener('keydown', keyDown, { signal })
    document.addEventListener('fullscreenchange', fullscreenChanged, { signal })
    canvas.focus({ preventScroll: true })
    reveal()
    return () => {
      events.abort()
      clearTimeout(idle)
      delete screen.dataset.idle
      for (const sibling of background) sibling.inert = false
      if (document.fullscreenElement === screen) document.exitFullscreen().catch(() => {})
      button?.focus({ preventScroll: true })
    }
  }, [stage, controls, trigger])

  return (
    <div className="cinema-tools">
      <span className="orbit-keyboard" id="cinema-help">
        Space toggles the orbit. Drag to rotate. Press Escape to exit cinematic mode.
      </span>
      <button
        className="icon-btn"
        type="button"
        aria-label={spinning ? 'Pause cinematic orbit' : 'Play cinematic orbit'}
        title={spinning ? 'Pause orbit' : 'Resume orbit'}
        onClick={() => controls.current?.toggle()}
      >
        {spinning ? (
          <Pause size={16} fill="currentColor" />
        ) : (
          <Play size={16} fill="currentColor" />
        )}
      </button>
      <button
        className="icon-btn"
        type="button"
        title="Exit cinematic mode"
        aria-label="Exit cinematic mode"
        onClick={() => controls.current?.setCinematic(false)}
      >
        <Minimize size={19} />
      </button>
    </div>
  )
}
