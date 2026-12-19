import React, { useEffect, useRef, useState } from 'react'
import { Minus, Pause, Play, Plus, RotateCcw, Volume2, VolumeX, Power } from 'lucide-react'
import { Photo } from './ui'
import { createHybrid } from './hybrid'
import './viewer.css'

const initial = { azimuth: 0.64, elevation: 0.082, zoom: 1 }
const minZoom = 0.76
const maxZoom = 1.9
const clamp = (x, low, high) => Math.max(low, Math.min(high, x))

// Keep input and animation off React's render path. A still model needs no render loop.
function connectViewer(canvas, scene, update, fail) {
  const camera = { ...initial }
  const fingers = new Map()
  const events = new AbortController()
  let frame,
    lastTime,
    spinning = false,
    ready = false

  const hybrid = createHybrid(() => {
    publish()
    requestDraw()
  })
  function publish() {
    update({ ready, spinning, zoom: camera.zoom, ...hybrid.state() })
  }
  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(draw)
  }
  function draw(time) {
    frame = null
    if (!canvas.clientWidth || !canvas.clientHeight) return
    const elapsed = lastTime ? Math.max(0, (time - lastTime) * 0.001) : 0
    const dt = Math.min(0.15, elapsed)
    if (spinning) camera.azimuth += Math.min(0.1, dt) * 0.38
    lastTime = time
    let exhaust = false
    try {
      exhaust = scene.draw(camera.azimuth, camera.elevation, camera.zoom, hybrid.frame(time, dt))
    } catch {
      fail()
      return
    }
    if (!ready) {
      ready = true
      publish()
    }
    if (spinning || exhaust || hybrid.state().mode === 'gas') requestDraw()
  }
  function spin(value) {
    if (spinning === value) return
    spinning = value
    lastTime = null
    publish()
    if (spinning) requestDraw()
  }
  function adjust(horizontal, vertical, zoomFactor = 1) {
    spin(false)
    camera.azimuth += horizontal
    camera.elevation = clamp(camera.elevation + vertical, 0.035, 0.97)
    const zoom = clamp(camera.zoom * zoomFactor, minZoom, maxZoom)
    if (zoom !== camera.zoom) {
      camera.zoom = zoom
      publish()
    }
    requestDraw()
  }
  function reset() {
    spin(false)
    Object.assign(camera, initial)
    publish()
    requestDraw()
  }

  function on(type, handler, options = {}) {
    canvas.addEventListener(type, handler, { ...options, signal: events.signal })
  }
  function separation() {
    const [a, b] = fingers.values()
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
  }
  on('pointerdown', (e) => {
    if (e.button !== 0 || fingers.size >= 2) return
    spin(false)
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  })
  on('pointermove', (e) => {
    const pointer = fingers.get(e.pointerId)
    if (!pointer) return
    const distance = fingers.size === 2 ? separation() : 0
    const dx = e.clientX - pointer.x
    const dy = e.clientY - pointer.y
    pointer.x = e.clientX
    pointer.y = e.clientY
    if (distance) adjust(0, 0, separation() / distance)
    else adjust((-dx * Math.PI * 1.5) / canvas.clientWidth, dy / canvas.clientHeight)
  })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    on(event, (e) => fingers.delete(e.pointerId))
  }
  on(
    'wheel',
    (e) => {
      e.preventDefault()
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1)
      adjust(0, 0, Math.exp(-clamp(delta, -160, 160) * 0.0018))
    },
    { passive: false },
  )
  const shortcuts = {
    ArrowLeft: () => adjust(-Math.PI / 12, 0),
    ArrowRight: () => adjust(Math.PI / 12, 0),
    ArrowUp: () => adjust(0, 0.08),
    ArrowDown: () => adjust(0, -0.08),
    '+': () => adjust(0, 0, 1.2),
    '=': () => adjust(0, 0, 1.2),
    '-': () => adjust(0, 0, 1 / 1.2),
    Home: reset,
  }
  on('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !Object.hasOwn(shortcuts, e.key)) return
    e.preventDefault()
    shortcuts[e.key]()
  })
  on('webglcontextlost', fail)
  const resize = new ResizeObserver(requestDraw)
  resize.observe(canvas)
  requestDraw()
  return {
    reset,
    toggle: () => spin(!spinning),
    hybrid,
    zoomIn: shortcuts['+'],
    zoomOut: shortcuts['-'],
    dispose() {
      events.abort()
      resize.disconnect()
      cancelAnimationFrame(frame)
      hybrid.dispose()
      scene.dispose()
    },
  }
}

export function PearlViewer() {
  const canvas = useRef(null)
  const controls = useRef(null)
  const [{ ready, spinning, zoom, unavailable, drl, mode, sound, audioError }, setState] = useState({})
  useEffect(() => {
    let closed = false
    function disconnect() {
      closed = true
      controls.current?.dispose()
      controls.current = null
    }
    function fail() {
      if (closed) return
      disconnect()
      setState({ unavailable: true })
    }
    import('./scene')
      .then(({ createScene }) => {
        if (closed) return
        const scene = createScene(canvas.current)
        controls.current = connectViewer(canvas.current, scene, setState, fail)
      })
      .catch(fail)
    return disconnect
  }, [])

  return (
    <>
      <div className="orbit-stage">
        {!unavailable && (
          <canvas
            ref={canvas}
            tabIndex={ready ? 0 : -1}
            role="application"
            aria-label="Pearl, a 2022 Toyota RAV4 Hybrid SE in 3D"
            aria-describedby="orbit-help"
          />
        )}
        {ready && (
          <div className="engine-status" data-mode={mode} role="status" aria-atomic="true">
            {mode !== 'off' && (
              <span className="drive-mode">
                <i />
                {mode === 'gas' ? 'Engine running' : 'EV · Engine off'}
              </span>
            )}
            {audioError ? (
              <span>Sound unavailable</span>
            ) : (
              mode !== 'off' && (
                <span
                  title={sound ? 'Four-cylinder simulation with Toyota Prius C recordings' : undefined}
                >
                  {sound ? '2.5L simulation' : 'Simulated idle'}
                </span>
              )
            )}
          </div>
        )}
        {!ready && (
          <div className="orbit-photo">
            <Photo name="pearl" alt="Pearl, a white RAV4 Hybrid with black trim" />
          </div>
        )}
      </div>
      {!ready ? (
        <p role="status" className="orbit-status">
          {unavailable
            ? 'This 3D view is unavailable. Showing Pearl’s original photo.'
            : 'Loading 3D view…'}
        </p>
      ) : (
        <>
          <p id="orbit-help" className="orbit-status">
            <span className="orbit-mouse">Drag to rotate · Scroll to zoom</span>
            <span className="orbit-touch">Swipe to rotate · Pinch to zoom</span>
            <span className="orbit-keyboard">
              Arrow keys rotate and tilt. Plus and minus zoom. Home resets the view.
            </span>
          </p>
          <div className="viewer-controls">
            <div className="hybrid-tools" role="group" aria-label="Simulated vehicle controls">
              <button
                type="button"
                className="drl-switch"
                aria-label="Daytime running lights"
                aria-pressed={drl}
                title="Daytime running lights"
                onClick={() => controls.current?.hybrid.toggleDrl()}
              >
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 4c6.3.4 10 3.1 10 8s-3.7 7.6-10 8c-2.7-4.7-2.7-11.3 0-16Z M2 6h5 M1 10h5 M1 14h5 M2 18h5" />
                </svg>
                DRLs
              </button>
              <button
                type="button"
                className="engine-switch"
                aria-label="Simulate hybrid idle"
                aria-pressed={mode !== 'off'}
                title="Simulate hybrid idle"
                onClick={() => controls.current?.hybrid.togglePower()}
              >
                <Power size={17} /> Hybrid
              </button>
              <button
                type="button"
                className="sound-switch"
                aria-label="Hybrid sound"
                aria-pressed={sound}
                title={sound ? 'Mute' : 'Play hybrid sound'}
                onClick={() => controls.current?.hybrid.toggleSound()}
              >
                {sound ? <Volume2 size={18} /> : <VolumeX size={18} />} Sound
              </button>
            </div>
            <div className="orbit-tools" role="group" aria-label="3D view controls">
              <button className="primary" onClick={() => controls.current?.toggle()}>
                {spinning ? (
                  <Pause size={15} fill="currentColor" />
                ) : (
                  <Play size={15} fill="currentColor" />
                )}
                {spinning ? 'Pause' : 'Auto-spin'}
              </button>
              <div className="orbit-zoom">
                <button
                  className="icon-btn"
                  aria-label="Zoom out"
                  title="Zoom out"
                  disabled={zoom <= minZoom}
                  onClick={() => controls.current?.zoomOut()}
                >
                  <Minus size={18} />
                </button>
                <button
                  className="icon-btn"
                  aria-label="Zoom in"
                  title="Zoom in"
                  disabled={zoom >= maxZoom}
                  onClick={() => controls.current?.zoomIn()}
                >
                  <Plus size={18} />
                </button>
              </div>
              <button
                className="secondary"
                title="Reset view"
                aria-label="Reset view"
                onClick={() => controls.current?.reset()}
              >
                <RotateCcw size={17} />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </>
      )}
    </>
  )
}
