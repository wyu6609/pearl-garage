import React, { useLayoutEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  Gamepad2,
  Maximize,
  Minimize,
  Pause,
  Play,
  CircleParking,
  LoaderCircle,
  Volume2,
  VolumeX,
  Sun,
  Moon,
  Sunrise,
  Sunset,
  Cloud,
  CloudSun,
  CloudMoon,
  CloudRain,
  CloudFog,
  Map,
  X,
} from 'lucide-react'
import { ScenicMap } from './ScenicMap'
import './drive.css'

const weatherIcons = { Overcast: Cloud, Rain: CloudRain, Fog: CloudFog }

function Conditions({ localTime, weather, night, twilight, morning }) {
  const daylight = twilight ? (morning ? Sunrise : Sunset) : night ? Moon : Sun
  const Icon =
    weather === 'Partly cloudy'
      ? night
        ? CloudMoon
        : CloudSun
      : (weatherIcons[weather] ?? daylight)
  const description = 'Simulated weather, ' + weather.toLowerCase()
  return (
    <small className="drive-weather" title={description}>
      <Icon size={17} role="img" aria-label={description} />
      {localTime}
    </small>
  )
}

function Wheel() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="19"
      height="19"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.75" />
      <circle cx="12" cy="12" r="2.25" />
      <path
        d="M2.4 10.5Q12 8 21.6 10.5M2.4 12.5Q11 13 10 21.5M21.6 12.5Q13 13 14 21.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}
export function DriveButton({
  root,
  trigger,
  toggle,
  open,
  start,
  load,
  startFree,
  mode,
  cabin,
  sound,
  audioError,
}) {
  const busy = load === 'loading'
  const status =
    mode === 'gas' ? 'Engine on' : mode !== 'off' ? 'EV ready' : cabin ? 'Hybrid off' : ''
  return (
    <div className="drive-entry" ref={root}>
      <button
        type="button"
        ref={trigger}
        aria-label="Drive modes"
        aria-describedby={status ? 'hybrid-status' : undefined}
        aria-expanded={open}
        aria-controls={open ? 'drive-modes' : undefined}
        aria-busy={busy}
        aria-disabled={busy}
        onClick={busy ? undefined : toggle}
      >
        {busy ? <LoaderCircle size={18} /> : <Wheel />}
        {busy ? 'Loading' : 'Drive'}
        <span id="hybrid-status" role="status" data-mode={mode}>
          {status}
        </span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div id="drive-modes" role="group" aria-label="Choose a drive">
          <button type="button" aria-label="Drive" onClick={start}>
            <Wheel />
            <span>
              Drive<small>Scenic loop</small>
            </span>
          </button>
          <button type="button" aria-label="Free drive" onClick={startFree}>
            <Gamepad2 size={20} aria-hidden="true" />
            <span>
              Free drive<small>Practice &amp; crash lab</small>
            </span>
          </button>
          {mode !== 'off' && !audioError && (
            <small
              className="drive-note"
              title={sound ? 'Four-cylinder simulation with Toyota Prius C recordings' : undefined}
            >
              {sound ? '2.5L simulation' : 'Simulated idle'}
            </small>
          )}
        </div>
      )}
      {load === 'error' && !open && (
        <span role="alert">Road unavailable. Reload the page to retry.</span>
      )}
      {audioError && !open && load !== 'error' && <span role="status">Sound unavailable</span>}
    </div>
  )
}

export function DriveControls({
  companion,
  stage,
  controls,
  trigger,
  preset,
  paused,
  entering,
  parking,
  greeting,
  remark,
  mph,
  driveStation,
  localTime,
  weather,
  night,
  twilight,
  morning,
  gas,
  brake,
  action,
  sound,
  soundError,
}) {
  const mapToggle = useRef(null)
  const [mapOpen, setMapOpen] = useState(false)
  const [full, setFull] = useState(false)
  useLayoutEffect(() => {
    const el = stage.current
    const button = trigger.current
    const viewer = controls.current
    const canvas = el.querySelector('canvas')
    const keys = (event) => {
      if (event.repeat || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey)
        return
      if (event.key === 'Escape') {
        if (mapToggle.current?.getAttribute('aria-expanded') === 'true') {
          event.preventDefault()
          setMapOpen(false)
        } else if (el.dataset.full === 'true') setFull(false)
        else viewer.park()
      } else if (event.code === 'Space' && event.target === canvas) {
        event.preventDefault()
        viewer.pauseDrive()
      }
    }
    canvas.focus({ preventScroll: true })
    const resize = () => setFull(document.fullscreenElement === el)
    el.addEventListener('keydown', keys)
    document.addEventListener('fullscreenchange', resize)
    return () => {
      el.removeEventListener('keydown', keys)
      document.removeEventListener('fullscreenchange', resize)
      if (document.fullscreenElement === el) document.exitFullscreen().catch(() => {})
      // Let React remove the driving state and restore the controls first.
      queueMicrotask(() => {
        if (button?.isConnected && !button.closest('[data-driving="true"]'))
          button.focus({ preventScroll: true })
      })
    }
  }, [controls, stage, trigger])
  useLayoutEffect(() => {
    const screen = stage.current
    screen.dataset.full = String(full)
    const background = []
    if (full) {
      // Provide an equivalent expanded view on phones without element fullscreen.
      for (let node = screen; node && node !== document.body; node = node.parentElement) {
        for (const sibling of node.parentElement.children) {
          if (sibling === node || sibling.inert) continue
          background.push(sibling)
          sibling.inert = true
        }
      }
    }
    return () => {
      delete screen.dataset.full
      for (const sibling of background) sibling.inert = false
    }
  }, [full, stage])

  function expand() {
    if (full) {
      setFull(false)
      if (document.fullscreenElement === stage.current) document.exitFullscreen().catch(() => {})
    } else {
      setFull(true)
      if (document.fullscreenEnabled) stage.current.requestFullscreen?.().catch(() => {})
    }
  }
  return (
    <div className="drive-hud" data-entering={entering}>
      <p id="drive-help" className="orbit-keyboard">
        {parking ? (
          'Pearl is parking. Space pauses or resumes. Skip returns to the garage.'
        ) : entering ? (
          'Your driver is approaching Pearl. Space pauses or resumes. Skip starts driving immediately. Escape parks.'
        ) : (
          <>
            Highway, city and suburban drive. Drag to look around. Space pauses or resumes. Home
            resets the chase camera. Select the speedometer to toggle the map. Escape closes the map
            or exits. In Cabin, tap the upper-left infotainment key or press G for GPS. Tap the map
            or press Enter for a closer look. Tap a mirror or press L, M or R to check traffic. Tap
            again or repeat the key to face forward. Tap a visible door panel to open or close it.
          </>
        )}
      </p>
      {entering ? (
        <div role="status" className="drive-greeting">
          {greeting && <strong>{greeting}</strong>}
        </div>
      ) : (
        <button
          type="button"
          className="drive-meter"
          ref={mapToggle}
          aria-expanded={mapOpen}
          aria-controls={mapOpen ? 'drive-map' : undefined}
          title={mapOpen ? 'Close route map' : 'Show route map'}
          onClick={() => setMapOpen((open) => !open)}
        >
          <span className="drive-speed">
            <strong>{mph}</strong>
            <span>MPH</span>
          </span>
          <span className="drive-info">
            <b>{paused ? 'Paused' : action}</b>
            {weather && localTime && (
              <Conditions
                localTime={localTime}
                weather={weather}
                night={night}
                twilight={twilight}
                morning={morning}
              />
            )}
          </span>
          {mapOpen ? (
            <X size={18} aria-label="Close route map" />
          ) : (
            <Map size={17} aria-label="Show route map" />
          )}
        </button>
      )}
      {!entering && mapOpen && <ScenicMap distance={driveStation} />}
      {!entering && remark && (
        <div role="status" aria-atomic="true" className="drive-remark" data-nearby={!!remark.pan}>
          <b>{remark.speaker}</b>
          <span>{remark.text}</span>
        </div>
      )}
      {!entering && preset === 'pedals' && (
        <div className="pedal-pressure" aria-label="Pedal travel" role="group">
          {[
            ['Brake', brake],
            ['Gas', gas],
          ].map(([label, percent]) => (
            <div key={label}>
              {label} <b>{percent}%</b>
              <span>
                <i style={{ transform: 'scaleX(' + percent / 100 + ')' }} />
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="drive-actions">
        {soundError && (
          <span role="status" className="drive-sound-error">
            Sound unavailable. Try again.
          </span>
        )}
        <button
          type="button"
          aria-label={paused ? 'Resume drive' : 'Pause drive'}
          title={paused ? 'Resume' : 'Pause'}
          onClick={() => controls.current.pauseDrive()}
        >
          {paused ? (
            <Play size={17} fill="currentColor" />
          ) : (
            <Pause size={16} fill="currentColor" />
          )}
        </button>
        <button
          type="button"
          aria-label="Drive sound"
          aria-pressed={!!sound}
          title={sound ? 'Mute sounds' : 'Enable sounds'}
          onClick={() => controls.current.toggleDriveSound()}
        >
          {sound ? <Volume2 size={19} /> : <VolumeX size={19} />}
        </button>
        {entering ? (
          <button
            type="button"
            className="skip-intro"
            aria-label={parking ? 'Skip parking' : 'Skip intro'}
            onClick={() => controls.current.skipIntro()}
          >
            Skip
          </button>
        ) : (
          <button
            type="button"
            aria-label={full ? 'Exit fullscreen' : 'Fullscreen drive'}
            title={full ? 'Exit fullscreen' : 'Fullscreen'}
            onClick={expand}
          >
            {full ? <Minimize size={18} /> : <Maximize size={18} />}
          </button>
        )}
        {!parking && (
          <button
            type="button"
            aria-label="Park"
            title="Return to garage"
            onClick={() => controls.current.park()}
          >
            <CircleParking size={17} /> Park
          </button>
        )}
      </div>
      {!entering && (
        <div className="drive-views" role="group" aria-label="Drive camera">
          {['Chase', 'Front', 'Cabin', 'Driver', 'Pedals'].map((name) => (
            <button
              type="button"
              key={name}
              aria-label={name + ' view'}
              title={
                name === 'Cabin'
                  ? 'Tap a mirror to zoom in or a visible door panel to open or close it.'
                  : name === 'Driver'
                    ? companion
                      ? 'See both riders'
                      : 'See the driver from the passenger side'
                    : name + ' view'
              }
              aria-pressed={preset === name.toLowerCase()}
              onClick={() => controls.current.setDriveView(name.toLowerCase())}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
