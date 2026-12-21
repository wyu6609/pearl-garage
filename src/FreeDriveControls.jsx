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
import { freeViews } from './freeLook.js'
import './freeDrive.css'
import { CrashTestHUD } from './CrashTestHUD'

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
  arriving,
  test,
  staged,
}) {
  const hud = useRef(null)
  const stick = useRef(null)
  const gps = useRef(null)
  const setupBack = useRef(null)
  const cancelInputs = useRef(null)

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
    let look = null
    let pinch = null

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
      // Two opposing keys are a brake command, including when reversing.
      const brakeOnly = keys.has(' ') || (up && down)
      viewer.freeInput(
        clamp(up - down + (drag?.gas ?? 0)),
        clamp(right - left + (drag?.turn ?? 0)),
        brakeOnly,
      )
    }
    function releaseDrive() {
      const id = drag?.id
      drag = null
      pad.hidden = true
      if (id !== undefined && overlay.hasPointerCapture(id)) overlay.releasePointerCapture(id)
      send()
    }
    function releaseLook() {
      const id = look?.id
      const second = pinch?.id
      viewer.freeLooking(false)
      look = null
      pinch = null
      if (second !== undefined && overlay.hasPointerCapture(second))
        overlay.releasePointerCapture(second)
      if (id !== undefined && overlay.hasPointerCapture(id)) overlay.releasePointerCapture(id)
    }
    function stop() {
      keys.clear()
      releaseDrive()
      releaseLook()
    }
    cancelInputs.current = stop
    function keyboard(event) {
      const key = event.key.toLowerCase()
      const down = event.type === 'keydown'
      if (down && (event.metaKey || event.altKey || event.ctrlKey)) return
      if (overlay.dataset.test && key !== 'tab') {
        if (
          event.target.matches('input[type="range"]') &&
          (key.startsWith('arrow') || key === 'home' || key === 'end')
        )
          return
        if (down && (key === 'k' || (key === ' ' && !event.target.closest('button')))) {
          event.preventDefault()
          if (!event.repeat) viewer.pauseLab()
          return
        }
        if (down && (key === ',' || key === '.')) {
          event.preventDefault()
          viewer.scrubLab(null, key === ',' ? -1 : 1)
          return
        }
        if (down && key === 'home') {
          event.preventDefault()
          viewer.resetLabCamera()
          return
        }
        if (down && (key.startsWith('arrow') || ['+', '=', '-'].includes(key))) {
          event.preventDefault()
          if (key.startsWith('arrow'))
            viewer.freeLook(
              30 * ((key === 'arrowright') - (key === 'arrowleft')),
              24 * ((key === 'arrowdown') - (key === 'arrowup')),
            )
          else viewer.freeZoom(key === '-' ? 1 / 1.12 : 1.12)
          return
        }
        if (key === 'escape' || key === 'c' || key === 'v' || driveKeys.has(key)) {
          event.preventDefault()
          if (!down || event.repeat) return
          if (key === 'escape') {
            if (overlay.dataset.test !== 'ready') viewer.labMenu()
            else if (setupBack.current) setupBack.current.click()
            else viewer.leaveCrashTest()
          }
          if (key === 'v' || key === 'c') viewer.toggleTestCamera()
        }
        return
      }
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
      } else if (down && key === 'home') {
        event.preventDefault()
        if (!event.repeat) viewer.resetFreeLook()
      } else if (down && key === 'tab') {
        event.preventDefault()
        const buttons = [...overlay.querySelectorAll('button:enabled,input:enabled')].filter(
          (el) => el.getClientRects().length,
        )
        const index = buttons.indexOf(document.activeElement)
        const next = event.shiftKey
          ? index <= 0
            ? buttons.length - 1
            : index - 1
          : (index + 1) % buttons.length
        buttons[next].focus({ preventScroll: true })
      } else if (
        driveKeys.has(key) ||
        (key === ' ' && (!down || !event.target.closest('button')))
      ) {
        event.preventDefault()
        if (event.repeat) return
        if (down) {
          if (driveKeys.has(key) && event.target.closest('button'))
            overlay.focus({ preventScroll: true })
          keys.add(key)
        } else keys.delete(key)
        send()
      }
    }
    function rearPane(event) {
      if (overlay.dataset.split !== 'true') return false
      const { left, top, width, height } = overlay.getBoundingClientRect()
      return width >= height * 1.38
        ? event.clientX > left + width / 2
        : event.clientY > top + height / 2
    }
    function start(event) {
      const inspecting = !!overlay.dataset.test
      if (
        event.button !== 0 ||
        overlay.dataset.parking === 'true' ||
        event.target.closest('button,input,.lab-chooser,.lab-picker,.lab-report,.lab-scrub')
      )
        return
      const { left, top, width, height } = stage.current.getBoundingClientRect()
      // Assign a role at pointer-down, so crossing the middle of the screen
      // cannot interrupt the other finger. Mouse always looks; keys drive.
      const cameraGesture =
        inspecting || event.pointerType === 'mouse' || event.clientY < top + height / 2
      event.preventDefault()
      if (cameraGesture) {
        if (look) {
          if (event.pointerType !== 'touch' || pinch) return
          pinch = { id: event.pointerId, x: event.clientX, y: event.clientY, rear: look.rear }
          look.moved = true
          overlay.setPointerCapture(pinch.id)
          return
        }
        viewer.freeLooking(true)
        look = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          moved: false,
          rear: rearPane(event),
        }
        overlay.setPointerCapture(look.id)
        return
      }
      if (drag) return
      const radius = Math.max(46, Math.min(76, Math.min(width, height) * 0.14))
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, radius }
      overlay.setPointerCapture(drag.id)
      pad.style.left = drag.x - left + 'px'
      pad.style.top = drag.y - top + 'px'
      pad.style.width = radius * 2 + 'px'
      pad.firstElementChild.style.transform = 'translate(0px,0px)'
      pad.hidden = false
    }
    function move(event) {
      if (pinch && look && (event.pointerId === pinch.id || event.pointerId === look.id)) {
        const before = Math.max(1, Math.hypot(pinch.x - look.x, pinch.y - look.y))
        const point = event.pointerId === pinch.id ? pinch : look
        point.x = event.clientX
        point.y = event.clientY
        viewer.freeZoom(
          Math.max(1, Math.hypot(pinch.x - look.x, pinch.y - look.y)) / before,
          look.rear,
        )
        return
      }
      if (event.pointerId === look?.id) {
        const dx = event.clientX - look.x
        const dy = event.clientY - look.y
        if (!look.moved && Math.hypot(dx, dy) < 4) return
        look.moved = true
        look.x = event.clientX
        look.y = event.clientY
        viewer.freeLook(dx, dy, look.rear)
        return
      }
      if (event.pointerId !== drag?.id) return
      const x = event.clientX - drag.x
      const y = event.clientY - drag.y
      const { radius } = drag
      // Ignore tap jitter. Independent axes allow full acceleration while steering.
      const axis = (v, deadZone) =>
        Math.sign(v) * Math.min(1, Math.max(0, Math.abs(v) - deadZone) / (radius - deadZone))
      drag.gas = axis(-y, 7)
      drag.turn = axis(x, 4)
      if (drag.turn || Math.hypot(x, y) >= 7) drag.moved = true
      const scale = Math.min(1, radius / Math.hypot(x, y))
      pad.firstElementChild.style.transform = 'translate(' + x * scale + 'px,' + y * scale + 'px)'
      send()
    }
    function end(event) {
      if (event.pointerId === pinch?.id) {
        pinch = null
        return
      }
      if (event.pointerId === look?.id) {
        const tap =
          event.type === 'pointerup' &&
          !look.moved &&
          Math.hypot(event.clientX - look.x, event.clientY - look.y) < 4
        if (pinch) {
          // Continue looking with the remaining finger after a pinch.
          look = { ...pinch, moved: true }
          pinch = null
          return
        }
        releaseLook()
        if (tap && !drag) viewer.tapFreeCabin(event)
      } else if (event.pointerId === drag?.id) {
        const tap =
          event.type === 'pointerup' &&
          !drag.moved &&
          Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 7
        releaseDrive()
        if (tap && !look) viewer.tapFreeCabin(event)
      }
    }

    window.addEventListener('keydown', keyboard, { capture: true, signal })
    window.addEventListener('keyup', keyboard, { capture: true, signal })
    window.addEventListener('blur', stop, { signal })
    window.addEventListener('pagehide', stop, { signal })
    document.addEventListener('visibilitychange', stop, { signal })
    overlay.addEventListener(
      'wheel',
      (event) => {
        if (
          event.ctrlKey ||
          event.metaKey ||
          event.target.closest('.lab-speed,.lab-scrub,.lab-chooser,.lab-report')
        )
          return
        event.preventDefault()
        const delta =
          event.deltaY *
          (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? overlay.clientHeight : 1)
        viewer.freeZoom(Math.exp(-Math.max(-160, Math.min(160, delta)) * 0.0018), rearPane(event))
      },
      { passive: false, signal },
    )
    overlay.addEventListener('pointerdown', start, { signal })
    overlay.addEventListener('pointermove', move, { signal })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      overlay.addEventListener(type, end, { signal })
    }
    // Keep pull-to-refresh off the driving surface without cancelling slider drags.
    overlay.addEventListener(
      'touchmove',
      (event) => {
        if (event.cancelable && !event.target.closest('input,.lab-scrub,.lab-chooser,.lab-report'))
          event.preventDefault()
      },
      { passive: false, signal },
    )
    overlay.addEventListener('contextmenu', (event) => event.preventDefault(), { signal })
    return () => {
      events.abort()
      cancelInputs.current = null
      stop()
      for (const sibling of background) sibling.inert = false
      queueMicrotask(() => {
        if (!overlay.isConnected) (trigger.current || button)?.focus({ preventScroll: true })
      })
    }
  }, [controls, stage, trigger])

  const testing = !!test
  useLayoutEffect(() => {
    cancelInputs.current?.()
    hud.current.focus({ preventScroll: true })
  }, [parking, testing, test?.run])

  const soundLabel = sound ? 'Mute sound' : 'Unmute sound'
  const canMap = !parking && gear !== 'R'
  const mapOpen = canMap && monitor
  const gpsLabel = mapOpen ? 'Close GPS' : 'Show GPS'
  return (
    <div
      ref={hud}
      className="free-drive-hud"
      data-view={preset}
      data-test={test?.phase ?? ''}
      data-split={test?.driverView || false}
      data-paused={test?.paused || false}
      data-parking={parking}
      role="dialog"
      aria-modal="true"
      aria-label={testing ? 'Crash test' : 'Free drive'}
      aria-describedby="free-drive-help"
      tabIndex={-1}
    >
      <p className="orbit-keyboard" id="free-drive-help">
        {test ? (
          'Choose an impact, structural or avoidance test and select its conditions. Drag the scene or use arrow keys to rotate. Pinch, scroll or use plus and minus to zoom. Home resets the camera. V switches views. Space pauses or resumes. Comma and period step one frame at a time. Escape returns to the test list. On the list, Escape returns to Free Drive.'
        ) : (
          <>
            Hold and drag the mouse to look. Drive with WASD or the arrow keys. On touchscreens,
            drag the upper half to look and the lower half for the analog stick. Both work together.
            Pinch the top half or use the mouse wheel to zoom. Up accelerates, down brakes then
            reverses, Space brakes and left or right steers. Release to coast. Press Home or
            reselect a view to center the camera. Press C for cabin or V to cycle views. Tap the
            speedometer or press G for GPS. Follow the checkers for the circuit. Slalom and bay
            parking are left, parallel parking is right. Reset repairs the car. Tap the cabin
            display to zoom in or a visible door panel to open or close it.
            Escape closes GPS or parks. Drive into the yellow crash test garage
            left of the start, or use Crash test when stopped to line up.
          </>
        )}
      </p>
      {test ? (
        <CrashTestHUD
          test={test}
          controls={controls}
          sound={sound}
          soundLabel={soundLabel}
          setupBack={setupBack}
        />
      ) : (
        <>
          <div className="orbit-keyboard" role="status">
            {gpsFrame != null &&
              (gpsFrame < gpsErrorFrame
                ? 'Searching for GPS'
                : 'GPS not found. Map loading error.')}
          </div>
          {mapOpen && preset !== 'cabin' && <FreeMap frame={gpsFrame} />}
          <div className="free-drive-top">
            <div className="free-drive-title">
              <Navigation2 size={17} aria-hidden="true" />
              {arriving ? 'Entering impact lab' : parking ? 'Parking' : 'Free drive'}
            </div>
            {!parking && (
              <div
                className="free-drive-actions free-drive-views"
                role="group"
                aria-label="Camera view"
              >
                {Object.entries(freeViews).map(([key, label]) => (
                  <button
                    type="button"
                    key={key}
                    aria-pressed={key === preset}
                    title={label + (key === 'cabin' ? ' (C)' : ' (V to cycle)')}
                    onClick={() => controls.current.setFreeView(key)}
                  >
                    {label}
                  </button>
                ))}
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
                title={
                  arriving ? 'Cancel entry (Esc)' : parking ? 'Skip parking (Esc)' : 'Park (Esc)'
                }
                onClick={() => controls.current.endFreeDrive()}
              >
                <CircleParking size={18} aria-hidden="true" />
                {arriving ? 'Cancel' : parking ? 'Skip' : 'Park'}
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
            <div className="lab-approach">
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
                !monitor &&
                gear !== 'R' &&
                (staged ? (
                  <div className="lab-hint" role="status">
                    Drive forward to enter
                  </div>
                ) : (
                  mph === 0 && (
                    <button
                      type="button"
                      className="lab-shortcut"
                      title="Line up outside the crash test garage"
                      onClick={() => {
                        cancelInputs.current?.()
                        hud.current.focus({ preventScroll: true })
                        controls.current.stageCrashTest()
                      }}
                    >
                      <i className="lab-target" aria-hidden="true" /> Crash test
                    </button>
                  )
                ))}
            </div>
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
                  <span>Drag to look · Arrows to drive · Scroll to zoom</span>
                  <span>Top to look or pinch · Bottom to drive</span>
                </div>
              ))}
          </div>
        </>
      )}
      <div ref={stick} className="free-drive-stick" aria-hidden="true" hidden>
        <i />
      </div>
    </div>
  )
}
