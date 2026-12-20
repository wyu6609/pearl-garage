import React, { useEffect, useRef, useState } from 'react'
import {
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Volume2,
  VolumeX,
  Power,
  ChevronDown,
} from 'lucide-react'
import { Photo } from './ui'
import { createHybrid } from './hybrid'
import { cameras, createPanels, allPanels, panels, doors, isHeadlamp } from './inspection'
import './viewer.css'

const views = { exterior: 'Exterior', cabin: 'Cabin', hood: 'Engine', hatch: 'Trunk' }
const angles = {
  exterior: [0.035, 1.44],
  cabin: [-1.51, 1.51],
  hood: [0.39, 1.22],
  hatch: [-0.07, 0.38],
}
const minZoom = 0.76
const maxZoom = (view) => (view === 'cabin' ? 3.8 : 1.9)
const clamp = (x, low, high) => Math.max(low, Math.min(high, x))

// Keep input and animation off React's render path. A still model needs no render loop.
function connectViewer(canvas, scene, markers, update, fail) {
  let view = 'exterior'
  const assembly = createPanels()
  const camera = { azimuth: cameras.exterior[0], elevation: cameras.exterior[1], zoom: 1 }
  let exteriorCamera, cabinCamera
  const fingers = new Map()
  const events = new AbortController()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  let switches = []
  let frame,
    lastTime,
    spinning = true,
    ready = false

  const hybrid = createHybrid(() => {
    publish()
    requestDraw()
  })
  function placeSwitches() {
    switches = view === 'cabin' ? scene.locateControls() : []
    for (const target of switches) {
      const icon = markers[target.name]
      if (!icon) continue
      icon.hidden = !target.visible
      if (target.visible)
        icon.style.transform =
          'translate3d(' + target.x + 'px,' + target.y + 'px,0) translate(-50%,-50%)'
    }
  }
  function switchAt(x, y, touch) {
    const rect = canvas.getBoundingClientRect()
    const radius = touch ? 22 : Math.max(13, 12 * camera.zoom)
    for (const target of switches) {
      if (!target.visible) continue
      const distance = Math.hypot(x - rect.left - target.x, y - rect.top - target.y)
      if (distance <= radius) return target.name
    }
    if (
      scene.consoleAt(
        (2 * (x - rect.left)) / rect.width - 1,
        1 - (2 * (y - rect.top)) / rect.height,
      )
    )
      return 'console'
    return null
  }
  function highlight(name) {
    canvas.style.cursor = name ? 'pointer' : ''
    canvas.title =
      name === 'console'
        ? cabinCamera
          ? 'Return to cabin'
          : 'Inspect center console'
        : name
          ? markers[name].dataset.label
          : ''
    for (const key in markers) markers[key].classList.toggle('pointed', key === name)
  }
  function publish() {
    update({
      ready,
      spinning,
      consoleView: !!cabinCamera,
      view,
      opened: { ...assembly.targets },
      zoom: camera.zoom,
      ...hybrid.state(),
    })
  }
  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(draw)
  }
  function draw(time) {
    frame = null
    if (document.hidden || !canvas.clientWidth || !canvas.clientHeight) return
    const elapsed = lastTime ? Math.max(0, (time - lastTime) * 0.001) : 0
    const dt = Math.min(0.15, elapsed)
    if (spinning) camera.azimuth += Math.min(0.1, dt) * 0.38
    lastTime = time
    const moving = assembly.step(time)
    let animating = false
    try {
      animating = scene.draw(camera.azimuth, camera.elevation, camera.zoom, {
        ...hybrid.frame(time, dt),
        view,
        opened: assembly.positions,
      })
      placeSwitches()
    } catch {
      fail()
      return
    }
    if (!ready) {
      ready = true
      publish()
    }
    const idling = hybrid.state().mode === 'gas' && (view !== 'cabin' || !reduced.matches)
    if (moving || spinning || animating || idling) requestDraw()
  }
  function spin(value) {
    if (spinning === value) return
    if (value && view !== 'exterior') focus('exterior')
    spinning = value
    lastTime = null
    publish()
    if (spinning) requestDraw()
  }
  function adjust(horizontal, vertical, zoomFactor = 1) {
    spin(false)
    camera.azimuth += horizontal
    if (view !== 'exterior' && view !== 'cabin') {
      const a = cameras[view][0]
      camera.azimuth = clamp(camera.azimuth, a - 0.64, a + 0.64)
    }
    camera.elevation = clamp(camera.elevation + vertical, ...(angles[view] || [-0.09, 0.54]))
    const zoom = clamp(camera.zoom * zoomFactor, minZoom, maxZoom(view))
    if (zoom !== camera.zoom) {
      camera.zoom = zoom
      publish()
    }
    requestDraw()
  }
  function focus(name, { raised = false, restore } = {}) {
    spin(false)
    highlight(null)
    if (isHeadlamp(name)) exteriorCamera = { ...camera }
    cabinCamera = undefined
    view = name
    camera.azimuth = cameras[name][0]
    camera.elevation = raised ? 0.21 : cameras[name][1]
    camera.zoom = 1
    if (restore) Object.assign(camera, restore)
    publish()
    requestDraw()
  }
  function group(keys, open) {
    for (const key of keys) assembly.set(key, open)
    focus('exterior', { raised: open })
  }
  function reset() {
    group(allPanels, false)
  }
  function inspect(key) {
    if (key === 'exterior' && isHeadlamp(view))
      return focus('exterior', { restore: exteriorCamera })
    if (!panels[key]) return focus(key)
    const close = view === key && assembly.targets[key]
    assembly.set(key, !close)
    focus(close ? 'exterior' : key)
  }
  function inspectConsole() {
    if (view !== 'cabin') return
    if (cabinCamera) return focus('cabin', { restore: cabinCamera })
    cabinCamera = { ...camera }
    camera.azimuth = 0
    camera.elevation = -1.002
    camera.zoom = Math.min(
      maxZoom(view),
      Math.max(2.05, (3.29 * canvas.clientHeight) / canvas.clientWidth),
    )
    highlight(null)
    publish()
    requestDraw()
  }
  function tap(x, y, touch) {
    if (isHeadlamp(view)) return inspect('exterior')
    if (view === 'cabin') {
      const target = switchAt(x, y, touch)
      if (target === 'ignition') hybrid.togglePower()
      else if (target === 'console' || cabinCamera) inspectConsole()
      return
    }
    const rect = canvas.getBoundingClientRect()
    const key = scene.panelAt(
      (2 * (x - rect.left)) / rect.width - 1,
      1 - (2 * (y - rect.top)) / rect.height,
      touch && view === 'exterior',
    )
    if (!key) return
    if (isHeadlamp(key)) {
      if (view === 'exterior') inspect(key)
      return
    }
    assembly.set(key, !assembly.targets[key])
    if (key === view && !assembly.targets[key]) return focus('exterior')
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
    for (const pointer of fingers.values()) pointer.tappable = false
    fingers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      tappable: fingers.size === 0,
    })
  })
  on('pointermove', (e) => {
    const pointer = fingers.get(e.pointerId)
    if (!pointer) {
      if (view === 'cabin' && e.pointerType === 'mouse')
        highlight(switchAt(e.clientX, e.clientY, false))
      return
    }
    if (pointer.tappable) {
      if (Math.hypot(pointer.startX - e.clientX, pointer.startY - e.clientY) < 6) return
      pointer.tappable = false
      highlight(null)
    }
    const distance = fingers.size === 2 ? separation() : 0
    const dx = e.clientX - pointer.x
    const dy = e.clientY - pointer.y
    pointer.x = e.clientX
    pointer.y = e.clientY
    if (distance) adjust(0, 0, separation() / distance)
    else if (view === 'cabin')
      adjust((dx * Math.PI * 1.12) / canvas.clientWidth, (dy * 1.7) / canvas.clientHeight)
    else adjust((-dx * Math.PI * 1.5) / canvas.clientWidth, dy / canvas.clientHeight)
  })
  on('pointerup', (e) => {
    const pointer = fingers.get(e.pointerId)
    fingers.delete(e.pointerId)
    if (pointer?.tappable && Math.hypot(pointer.startX - e.clientX, pointer.startY - e.clientY) < 6)
      tap(e.clientX, e.clientY, e.pointerType !== 'mouse')
  })
  on('pointerleave', () => highlight(null))
  for (const event of ['pointercancel', 'lostpointercapture']) {
    on(event, (e) => fingers.delete(e.pointerId))
  }
  on(
    'wheel',
    (e) => {
      e.preventDefault()
      const delta =
        e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1)
      adjust(0, 0, Math.exp(-clamp(delta, -160, 160) * 0.0018))
    },
    { passive: false },
  )
  const shortcuts = {
    ArrowLeft: () => adjust(((view === 'cabin' ? 1 : -1) * Math.PI) / 12, 0),
    ArrowRight: () => adjust(((view === 'cabin' ? -1 : 1) * Math.PI) / 12, 0),
    ArrowUp: () => adjust(0, 0.08),
    ArrowDown: () => adjust(0, -0.08),
    '+': () => adjust(0, 0, 1.2),
    '=': () => adjust(0, 0, 1.2),
    '-': () => adjust(0, 0, 1 / 1.2),
    l: () => {
      if (isHeadlamp(view)) inspect('exterior')
      else if (view === 'exterior') inspect(Math.sin(camera.azimuth) < 0 ? 'lampRight' : 'lampLeft')
    },
    c: inspectConsole,
    Home: reset,
  }
  on('keydown', (e) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
    if (e.ctrlKey || e.metaKey || e.altKey || !Object.hasOwn(shortcuts, key)) return
    if ((key === 'l' || key === 'c') && e.repeat) return
    e.preventDefault()
    shortcuts[key]()
  })
  on('webglcontextlost', fail)
  const resize = new ResizeObserver(requestDraw)
  resize.observe(canvas)
  requestDraw()
  return {
    reset,
    group,
    inspect,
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

function ViewSelector({ controls, view, opened }) {
  const [menu, setMenu] = useState(false)
  const box = useRef(null)
  const trigger = useRef(null)
  const allOpen = allPanels.every((key) => opened[key])
  const allDoors = doors.every((key) => opened[key])
  const isDoor = doors.includes(view)
  useEffect(() => {
    if (!menu) return
    const outside = (e) => {
      if (!box.current.contains(e.target)) setMenu(false)
    }
    const escape = (e) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      setMenu(false)
      trigger.current.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [menu])
  function select(key) {
    controls.current.inspect(key)
    setMenu(false)
    if (doors.includes(key)) trigger.current.focus()
  }
  return (
    <>
      <button
        className="panel-master"
        title={allOpen ? 'Close doors, hood and liftgate' : 'Open doors, hood and liftgate'}
        onClick={() => controls.current.group(allPanels, !allOpen)}
      >
        {allOpen ? 'Close all' : 'Open all'}
      </button>
      <div className="view-selector" role="group" aria-label="Explore Pearl">
        {Object.entries(views).map(([key, label]) => (
          <button
            key={key}
            aria-pressed={view === key || (key === 'exterior' && isHeadlamp(view))}
            onClick={() => select(key)}
          >
            {label}
          </button>
        ))}
        <div ref={box} className="door-picker">
          <button
            ref={trigger}
            aria-expanded={menu}
            aria-controls={menu ? 'door-menu' : undefined}
            aria-pressed={isDoor}
            onClick={() => setMenu(!menu)}
          >
            Doors
            <ChevronDown size={14} />
          </button>
          {menu && (
            <div className="door-menu" role="group" aria-label="Inspect a door" id="door-menu">
              {doors.map((key) => (
                <button key={key} aria-pressed={!!opened[key]} onClick={() => select(key)}>
                  {panels[key].label}
                  <small>{view === key ? 'Close' : opened[key] ? 'View' : 'Open'}</small>
                </button>
              ))}
              <button
                onClick={() => {
                  controls.current.group(doors, !allDoors)
                  setMenu(false)
                  trigger.current.focus()
                }}
              >
                {allDoors ? 'Close' : 'Open'} four doors
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  )
}

function Guidance({ view, consoleView }) {
  if (consoleView) return 'Center console · Tap to return to the cabin'
  if (isHeadlamp(view))
    return (
      <>
        <span className="orbit-mouse">Bi-LED headlight · Drag to inspect · Click to return</span>
        <span className="orbit-touch">Bi-LED headlight · Swipe to inspect · Tap to return</span>
      </>
    )
  if (view === 'hood')
    return <span className="orange-cables">Orange cables carry high-voltage power</span>
  if (view === 'hatch') return 'Cargo area · Tap Trunk again to close'
  if (doors.includes(view)) return panels[view].label + ' door · Tap the door to close'
  if (view === 'cabin')
    return (
      <>
        <span className="orbit-mouse">Click the ignition or shifter · Drag to look around</span>
        <span className="orbit-touch">Tap ignition or shifter · Swipe to look around</span>
      </>
    )
  return (
    <>
      <span className="orbit-mouse">
        Click a headlight or panel · Drag to rotate · Scroll to zoom
      </span>
      <span className="orbit-touch">Tap a light or panel · Swipe to turn · Pinch to zoom</span>
    </>
  )
}

function LampIcon() {
  return (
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
  )
}

export function PearlViewer() {
  const canvas = useRef(null)
  const dashboard = useRef(null)
  const controls = useRef(null)
  const [
    {
      ready,
      spinning,
      consoleView,
      view,
      opened,
      zoom,
      unavailable,
      drl,
      highBeams,
      mode,
      sound,
      audioError,
    },
    setState,
  ] = useState({})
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
        const markers = Object.fromEntries(
          [...dashboard.current.children].map((el) => [el.dataset.control, el]),
        )
        controls.current = connectViewer(canvas.current, scene, markers, setState, fail)
      })
      .catch(fail)
    return disconnect
  }, [])

  return (
    <>
      <div
        className="orbit-stage"
        data-mode={mode}
        data-drl={drl}
        data-high-beams={highBeams}
        data-view={view}
      >
        {!unavailable && (
          <canvas
            ref={canvas}
            tabIndex={ready ? 0 : -1}
            role="application"
            aria-label="Pearl, a 2022 Toyota RAV4 Hybrid SE in 3D"
            aria-describedby="orbit-help"
          />
        )}
        <div className="cabin-switches" aria-hidden="true" ref={dashboard}>
          <span data-control="ignition" data-label="Start or stop hybrid" data-on={mode !== 'off'}>
            <Power />
          </span>
        </div>
        {ready && (
          <div className="engine-status" data-mode={mode} role="status" aria-atomic="true">
            {mode === 'off' && view === 'cabin' && (
              <span className="drive-mode">
                <i />
                Hybrid off
              </span>
            )}
            {mode !== 'off' && (
              <span className="drive-mode">
                <i />
                {mode === 'gas' ? 'Engine running' : 'Hybrid ready · EV'}
              </span>
            )}
            {view !== 'cabin' && audioError && <span>Sound unavailable</span>}
            {view !== 'cabin' && !audioError && mode !== 'off' && (
              <span
                title={
                  sound ? 'Four-cylinder simulation with Toyota Prius C recordings' : undefined
                }
              >
                {sound ? '2.5L simulation' : 'Simulated idle'}
              </span>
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
          <ViewSelector controls={controls} view={view} opened={opened} />
          <p id="orbit-help" className="orbit-status" aria-live="polite">
            <span className="orbit-guide">
              <Guidance view={view} consoleView={consoleView} />
            </span>
            <span className="orbit-keyboard">
              {view === 'exterior' && 'L inspects a headlight. '}
              {isHeadlamp(view) && 'L returns to the exterior. '}
              {view === 'cabin' && 'C toggles the center console close-up. '}
              Arrow keys rotate and tilt. Plus and minus zoom. Home resets the view.
            </span>
          </p>
          <div className="viewer-controls">
            <div className="hybrid-tools" role="group" aria-label="Simulated vehicle controls">
              <button
                type="button"
                className="beam-switch"
                aria-label="High beams"
                aria-pressed={highBeams}
                disabled={mode === 'off'}
                title={mode === 'off' ? 'Turn on Hybrid to use high beams' : 'Toggle high beams'}
                onClick={() => controls.current?.hybrid.toggleHighBeams()}
              >
                <LampIcon />
                High beams
              </button>
              <button
                type="button"
                className="engine-switch"
                aria-label="Hybrid power"
                aria-pressed={mode !== 'off'}
                title="Switch hybrid power and cabin displays on or off"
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
                  disabled={zoom >= maxZoom(view)}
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
