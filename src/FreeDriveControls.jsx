import React, { useLayoutEffect, useRef } from 'react'
import {
  CircleParking,
  Map,
  X,
  Navigation2,
  Scan,
  Minimize2,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { drawFreeNavigation } from './drive/freeNavigation.js'
import { gpsErrorFrame } from './freeDrive.js'
import './freeDrive.css'

const driveKeys = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright'])
const clamp = (n) => Math.max(-1, Math.min(1, n))

function FreeMap({ frame }) {
  const map = useRef(null)
  useLayoutEffect(() => {
    drawFreeNavigation(map.current.getContext('2d'), frame)
  }, [frame])
  return <canvas className="free-drive-map" ref={map} width="640" height="386" aria-hidden="true" />
}

export function FreeDriveControls({
  controls,
  stage,
  trigger,
  mph,
  gear,
  sound,
  preset,
  monitor,
  gpsFrame,
  remark,
  parking,
}) {
  const hud = useRef(null)
  const stick = useRef(null)
  const gps = useRef(null)

  useLayoutEffect(() => {
    const overlay = hud.current
    const pad = stick.current
    const viewer = controls.current
    const button = trigger.current
    const background = []
    const keys = new Set()
    const events = new AbortController()
    const { signal } = events
    let drag = null

    for (let node = overlay; node && node !== document.body; node = node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling === node || sibling.inert) continue
        background.push(sibling)
        sibling.inert = true
      }
    }
    overlay.focus({ preventScroll: true })

    function send() {
      const up = keys.has('w') || keys.has('arrowup')
      const down = keys.has('s') || keys.has('arrowdown')
      const left = keys.has('a') || keys.has('arrowleft')
      const right = keys.has('d') || keys.has('arrowright')
      viewer.freeInput(clamp(up - down + (drag?.gas ?? 0)), clamp(right - left + (drag?.turn ?? 0)))
    }
    function release() {
      const id = drag?.id
      drag = null
      pad.hidden = true
      if (id !== undefined && overlay.hasPointerCapture(id)) overlay.releasePointerCapture(id)
      send()
    }
    function stop() {
      keys.clear()
      release()
    }
    function keyboard(event) {
      const key = event.key.toLowerCase()
      const down = event.type === 'keydown'
      if (down && (event.metaKey || event.altKey || event.ctrlKey)) return
      if (down && key === 'escape') {
        event.preventDefault()
        if (event.repeat) return
        if (gps.current?.getAttribute('aria-expanded') === 'true') viewer.toggleFreeMonitor()
        else viewer.endFreeDrive()
      } else if (
        down &&
        (key === 'g' ||
          (key === 'enter' && !event.target.closest('button') && overlay.dataset.view === 'cabin'))
      ) {
        event.preventDefault()
        if (!event.repeat && (key !== 'g' || !gps.current.disabled)) viewer.toggleFreeMonitor()
      } else if (down && (key === 'v' || key === 'c')) {
        event.preventDefault()
        if (!event.repeat) viewer.setFreeView(key === 'c' ? 'cabin' : undefined)
      } else if (down && key === 'tab') {
        event.preventDefault()
        const buttons = [...overlay.querySelectorAll('button:enabled')]
        const index = buttons.indexOf(document.activeElement)
        const next = event.shiftKey
          ? index <= 0
            ? buttons.length - 1
            : index - 1
          : (index + 1) % buttons.length
        buttons[next].focus({ preventScroll: true })
      } else if (driveKeys.has(key)) {
        event.preventDefault()
        if (event.repeat) return
        if (down) keys.add(key)
        else keys.delete(key)
        send()
      }
    }
    function start(event) {
      if (event.button !== 0 || drag || event.target.closest('button')) return
      event.preventDefault()
      const { left, top, width, height } = stage.current.getBoundingClientRect()
      const radius = Math.max(46, Math.min(76, Math.min(width, height) * 0.14))
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, radius }
      overlay.setPointerCapture(drag.id)
      pad.style.left = drag.x - left + 'px'
      pad.style.top = drag.y - top + 'px'
      pad.style.width = radius * 2 + 'px'
    }
    function move(event) {
      if (event.pointerId !== drag?.id) return
      const x = event.clientX - drag.x
      const y = event.clientY - drag.y
      const { radius } = drag
      // Ignore tap jitter. Independent axes allow full acceleration while steering.
      const axis = (v) => Math.sign(v) * Math.min(1, Math.max(0, Math.abs(v) - 7) / (radius - 7))
      drag.gas = axis(-y)
      drag.turn = axis(x)
      if (pad.hidden && !drag.gas && !drag.turn) return
      const scale = Math.min(1, radius / Math.hypot(x, y))
      pad.hidden = false
      pad.firstElementChild.style.transform = 'translate(' + x * scale + 'px,' + y * scale + 'px)'
      send()
    }
    function end(event) {
      if (event.pointerId !== drag?.id) return
      if (event.type === 'pointercancel') return stop()
      if (
        event.type === 'pointerup' &&
        pad.hidden &&
        Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 7
      )
        viewer.toggleFreeMonitor(event)
      release()
    }

    window.addEventListener('keydown', keyboard, { capture: true, signal })
    window.addEventListener('keyup', keyboard, { capture: true, signal })
    window.addEventListener('blur', stop, { signal })
    window.addEventListener('pagehide', stop, { signal })
    document.addEventListener('visibilitychange', stop, { signal })
    overlay.addEventListener('pointerdown', start, { signal })
    overlay.addEventListener('pointermove', move, { signal })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      overlay.addEventListener(type, end, { signal })
    }
    overlay.addEventListener('contextmenu', (event) => event.preventDefault(), { signal })
    return () => {
      events.abort()
      stop()
      for (const sibling of background) sibling.inert = false
      queueMicrotask(() => {
        if (!overlay.isConnected) (trigger.current || button)?.focus({ preventScroll: true })
      })
    }
  }, [controls, stage, trigger])

  const soundLabel = sound ? 'Mute sound' : 'Unmute sound'
  const canMap = !parking && gear !== 'R'
  const mapOpen = canMap && monitor
  const gpsLabel = mapOpen ? 'Close GPS' : 'Show GPS'
  return (
    <div
      ref={hud}
      className="free-drive-hud"
      data-view={preset}
      data-wide={preset === 'cabin' && !monitor && gear !== 'R'}
      data-parking={parking}
      role="dialog"
      aria-modal="true"
      aria-label="Free drive"
      aria-describedby="free-drive-help"
      tabIndex={-1}
    >
      <p className="orbit-keyboard" id="free-drive-help">
        Drag anywhere, or use WASD or the arrow keys. Up accelerates, down brakes then reverses.
        Move left or right to steer. Release to coast. Press C for cabin or V to cycle views. Tap
        the speedometer or press G for GPS. The slalom is to the left. Practice parallel parking on
        the right. Tap the cabin display to zoom in. Escape closes GPS or parks.
      </p>
      <div className="orbit-keyboard" role="status">
        {gpsFrame != null &&
          (gpsFrame < gpsErrorFrame ? 'Searching for GPS' : 'GPS not found. Map loading error.')}
      </div>
      {mapOpen && preset !== 'cabin' && <FreeMap frame={gpsFrame} />}
      <div className="free-drive-top">
        <div className="free-drive-title">
          <Navigation2 size={17} aria-hidden="true" />
          {parking ? 'Parking' : 'Free drive'}
        </div>
        {!parking && (
          <div
            className="free-drive-actions free-drive-views"
            role="group"
            aria-label="Camera view"
          >
            {Object.entries({ chase: 'Exterior', cabin: 'Cabin', pedals: 'Pedals' }).map(
              ([key, label]) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={key === preset}
                  title={label + (key === 'cabin' ? ' (C)' : ' (V to cycle)')}
                  onClick={() => controls.current.setFreeView(key)}
                >
                  {label}
                </button>
              ),
            )}
          </div>
        )}
        <div className="free-drive-actions">
          <button
            type="button"
            aria-label={soundLabel}
            title={soundLabel}
            onClick={() => controls.current.toggleFreeSound()}
          >
            {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          {!parking && (
            <button
              type="button"
              aria-label="Reset to start"
              title="Reset to start"
              onClick={() => controls.current.resetFreeDrive()}
            >
              <RotateCcw size={17} />
            </button>
          )}
          <button
            type="button"
            className="free-drive-park"
            title={parking ? 'Skip parking (Esc)' : 'Park (Esc)'}
            onClick={() => controls.current.endFreeDrive()}
          >
            <CircleParking size={18} aria-hidden="true" />
            {parking ? 'Skip' : 'Park'}
          </button>
        </div>
      </div>
      {remark && (
        <div className="drive-remark" role="status" aria-atomic="true">
          <b>{remark.speaker}</b>
          <span>{remark.text}</span>
        </div>
      )}
      <div className="free-drive-bottom">
        <button
          ref={gps}
          type="button"
          className="free-drive-speed"
          disabled={!canMap}
          aria-expanded={canMap ? mapOpen : undefined}
          title={canMap ? gpsLabel + ' (G)' : undefined}
          onClick={() => controls.current.toggleFreeMonitor()}
        >
          <b>{Math.round(mph)}</b> mph <span>{gear}</span>
          {canMap &&
            (mapOpen ? (
              <X size={18} aria-label={gpsLabel} />
            ) : (
              <Map size={17} aria-label={gpsLabel} />
            ))}
        </button>
        {!parking &&
          (preset === 'cabin' && gear === 'R' ? (
            <div className="free-drive-actions">
              <button
                type="button"
                className="free-drive-monitor"
                aria-pressed={monitor}
                onClick={() => controls.current.toggleFreeMonitor()}
              >
                {monitor ? <Minimize2 size={17} /> : <Scan size={17} />}
                {monitor ? 'Back to cabin' : 'Rear camera'}
              </button>
            </div>
          ) : (
            <div className="free-drive-help" aria-hidden="true">
              <span>WASD, arrows or drag</span>
              <span>Drag ↑ to go</span> · ↓ Brake / reverse · ← → Steer
            </div>
          ))}
      </div>
      <div ref={stick} className="free-drive-stick" aria-hidden="true" hidden>
        <i />
      </div>
    </div>
  )
}
