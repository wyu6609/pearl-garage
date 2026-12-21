import React, { useCallback, useState } from 'react'
import {
  Camera,
  ChevronDown,
  Star,
  Users,
  Focus,
  Pause,
  Play,
  StepBack,
  StepForward,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { contactTime, minMph, maxMph } from './crashTest.js'
import { buckleStep, frontLimit, intrusionStep, travelStep } from './model/labReport.js'
import './crashTest.css'

const impacts = [
  [0, 'Frontal', 'Barrier'],
  [1, 'Driver side', 'T-bone'],
  [-1, 'Passenger side', 'T-bone'],
]

function Diagram({ side }) {
  return (
    <svg className="lab-diagram" aria-hidden="true" viewBox="0 0 92 46" fill="none">
      <g transform={side ? 'translate(46 23)' : 'translate(24 23) rotate(90)'}>
        <rect x="-9" y="-20" width="18" height="40" rx="6" fill="#eef2f7" />
        <path
          d="M-7 -10Q0 -13 7 -10L5 -4H-5ZM-6 12H6L7 15H-7ZM-7 -7L-6 -3V10H-7ZM7 -7L6 -3V10H7Z"
          fill="#323c49"
        />
        <rect x="-4" y="-2" width="8" height="5" rx="1" fill="#667688" />
      </g>
      {side ? (
        <g transform={side > 0 ? '' : 'translate(92) scale(-1 1)'}>
          <rect x="0" y="14" width="20" height="18" rx="4" fill="#ffc638" />
          <path d="M8 16Q12 23 8 30L4 28V18Z" fill="#252932" />
          <path d="M23 23H33M28 18L33 23L28 28" stroke="#ffc638" strokeWidth="2.5" />
        </g>
      ) : (
        <>
          <path d="M51 23H68M62 17L68 23L62 29" stroke="#ffc638" strokeWidth="2.5" />
          <path d="M81 2V44" stroke="#ffc638" strokeWidth="12" />
          <path
            d="M75 12L87 3M75 24L87 15M75 36L87 27M80 44L87 39"
            stroke="#222936"
            strokeWidth="4"
          />
        </>
      )}
    </svg>
  )
}

function TestPicker({ controls, initialMph }) {
  const [value, setValue] = useState(String(initialMph))
  const mph = Number(value)
  const valid = Number.isInteger(mph) && mph >= minMph && mph <= maxMph
  const edit = (e) => setValue(e.currentTarget.value)
  return (
    <div className="lab-picker" role="group" aria-label="Choose a crash test">
      <div className="lab-speed">
        <label htmlFor="lab-mph">
          Impact speed
          <small id="lab-limits">
            {valid ? 'Lab range' : 'Enter a whole number'} · {minMph} to {maxMph} mph
          </small>
        </label>
        <input
          type="range"
          min={minMph}
          max={maxMph}
          value={valid ? mph : initialMph}
          onChange={edit}
          aria-label="Adjust impact speed"
          aria-valuetext={mph + ' mph'}
        />
        <div className="lab-speed-input">
          <input
            id="lab-mph"
            type="number"
            min={minMph}
            max={maxMph}
            step={1}
            inputMode="numeric"
            enterKeyHint="done"
            autoComplete="off"
            aria-label="Impact speed"
            aria-describedby="lab-limits"
            aria-invalid={!valid}
            value={value}
            onChange={edit}
            onFocus={(e) => e.currentTarget.select()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && valid) e.currentTarget.blur()
            }}
          />
          <span>mph</span>
        </div>
      </div>
      {impacts.map(([side, title, description]) => (
        <button
          key={side}
          type="button"
          disabled={!valid}
          onClick={() => controls.current.chooseCrashTest(side, mph)}
        >
          <Diagram side={side} />
          <strong>{title}</strong>
          <span>
            {description}
            {valid && ' · ' + mph + ' mph'}
          </span>
        </button>
      ))}
    </div>
  )
}

function Timeline({ test, controls }) {
  const seek = (value) => controls.current.scrubLab(value)
  return (
    <div className="lab-scrub" role="group" aria-label="Frame controls">
      <button
        type="button"
        aria-label="Previous frame"
        title="Previous frame (,)"
        disabled={test.elapsed <= 0}
        onClick={() => controls.current.scrubLab(null, -1)}
      >
        <StepBack size={17} />
      </button>
      <input
        type="range"
        aria-label="Crash timeline"
        min={0}
        max={test.finish}
        step="any"
        value={test.elapsed}
        aria-valuetext={
          test.phase === 'impact'
            ? Math.round(test.impactTime * 1000) + ' ms after contact'
            : test.elapsed.toFixed(2) + ' seconds'
        }
        onChange={(e) => seek(Number(e.currentTarget.value))}
      />
      <button
        type="button"
        aria-label="Next frame"
        title="Next frame (.)"
        disabled={test.elapsed >= test.finish}
        onClick={() => controls.current.scrubLab(null, 1)}
      >
        <StepForward size={17} />
      </button>
      <button type="button" onClick={() => seek(contactTime)} title="Go to first contact">
        Contact
      </button>
    </div>
  )
}

function Balcony({ controls }) {
  const [hidden, hide] = useState(false)
  const monitor = useCallback((node) => controls.current?.labMonitor(node), [controls])
  return (
    <button
      type="button"
      className="lab-balcony"
      ref={hidden ? null : monitor}
      aria-label={hidden ? 'Show balcony' : 'Hide balcony'}
      aria-expanded={!hidden}
      onClick={() => hide(!hidden)}
    >
      <span>
        <Users size={13} aria-hidden="true" /> Balcony
      </span>
    </button>
  )
}

function SafetyReport({ test, kind }) {
  const [open, setOpen] = useState(true)
  const { travel, bags, deformation, stars } = test.report
  return (
    <section className="lab-report" aria-label="Simulated safety report">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        aria-controls="lab-results"
      >
        <strong>Simulated safety report</strong>
        <span className="lab-stars" role="img" aria-label={stars + ' out of 5 game stars'}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Star
              key={n}
              size={15}
              aria-hidden="true"
              stroke="none"
              fill={n <= stars ? '#ffc638' : '#48505c'}
            />
          ))}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div id="lab-results" hidden={!open}>
        <div className="lab-result-type">
          <Diagram side={test.side} />
          <div>
            <strong>
              {kind} · {test.mph} mph
            </strong>
            <p>
              {deformation} mm {test.side ? 'door intrusion' : 'nose crush'} · {bags} airbags
            </p>
          </div>
        </div>
        <h3>Peak head movement</h3>
        <dl>
          {['Driver', 'Passenger', 'Rear left', 'Rear right'].map((label, i) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{travel[i]} mm</dd>
              <span aria-hidden="true">
                <i style={{ width: Math.min(100, travel[i] / 3.5) + '%' }} />
              </span>
            </div>
          ))}
        </dl>
        <p className="lab-rating-note">
          The game deducts one star per {travelStep} mm of average head movement and per{' '}
          {test.side
            ? `${intrusionStep} mm of door intrusion`
            : `${buckleStep} mm of nose crush beyond ${frontLimit} mm`}
          . This score cannot predict real safety.
        </p>
      </div>
    </section>
  )
}

export function CrashTestHUD({ test, controls, sound, soundLabel }) {
  const { phase, driverView, count, speed, impactTime, rate } = test
  const ready = phase === 'ready'
  const kind = test.side ? (test.side > 0 ? 'Driver side' : 'Passenger side') : 'Frontal'
  const done = phase === 'result'
  const label =
    test.paused && !done
      ? 'Paused'
      : done
        ? 'Test complete'
        : phase === 'impact'
          ? 'Impact'
          : phase === 'launch'
            ? 'Launch'
            : 'Stand by'
  const camera = driverView ? 'Trackside' : 'Dummy cam'
  return (
    <>
      {!driverView && !done && <Balcony controls={controls} />}
      {done && test.report && <SafetyReport test={test} kind={kind} />}
      {driverView && (
        <div className="lab-rows" aria-hidden="true">
          <span>Front row</span>
          <span>Rear row</span>
        </div>
      )}
      <div className="lab-bar">
        <div className="lab-title">
          <i className="lab-target" aria-hidden="true" /> Impact lab
        </div>
        <div className="lab-controls">
          {!ready && (
            <button type="button" onClick={() => controls.current.labMenu()}>
              Tests
            </button>
          )}
          <button
            type="button"
            aria-label={soundLabel}
            title={soundLabel}
            onClick={() => controls.current.toggleFreeSound()}
          >
            {sound ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>
          <button
            type="button"
            aria-label="Back to Free Drive"
            title="Back to Free Drive (Esc)"
            onClick={() => controls.current.leaveCrashTest()}
          >
            <X size={20} />
          </button>
        </div>
      </div>
      {test.inspect || test.rearLook ? (
        <button
          className="lab-inspect-hint lab-auto"
          type="button"
          onClick={() => controls.current.resetLabCamera()}
          title="Reset camera (Home)"
        >
          <Focus size={15} aria-hidden="true" />
          {driverView ? 'Reset view' : 'Auto camera'}
        </button>
      ) : (
        !driverView &&
        !done &&
        (ready || phase === 'countdown' || test.paused) && (
          <div className="lab-inspect-hint" aria-hidden="true">
            Drag to rotate <span>· Scroll to zoom</span>
            <span>· Pinch to zoom</span>
          </div>
        )
      )}
      {test.paused && <Timeline test={test} controls={controls} />}
      {ready ? (
        <TestPicker controls={controls} initialMph={test.mph} />
      ) : (
        <div className="lab-readout">
          <div className="lab-data">
            <div className="lab-label" role="status">
              {label}
            </div>
            <div className="lab-display">
              {count ? (
                <>
                  <b>{count}</b>{' '}
                  <span>
                    {kind} · {test.mph} mph
                  </span>
                </>
              ) : (
                <>
                  <b>{done ? test.mph : Math.round(Math.abs(speed) / 0.44704)}</b>
                  <span>{done ? 'mph at impact' : 'mph'}</span>
                  {phase === 'impact' && <small>+{Math.round(impactTime * 1000)} ms</small>}
                </>
              )}
            </div>
          </div>
          <div className="lab-sight">
            {!test.paused && rate < 1 && (
              <span className="lab-rate">1/{Math.round(1 / rate)} speed</span>
            )}
            <div className="lab-controls">
              <button
                type="button"
                onClick={() => controls.current.toggleTestCamera()}
                title={camera + ' (V)'}
              >
                <Camera size={16} aria-hidden="true" />
                {camera}
              </button>
              {!done && (
                <button
                  type="button"
                  className="lab-pause"
                  aria-label={test.paused ? 'Resume test' : 'Pause test'}
                  title={test.paused ? 'Resume (Space)' : 'Pause (Space)'}
                  onClick={() => controls.current.pauseLab()}
                >
                  {test.paused ? (
                    <Play size={18} fill="currentColor" />
                  ) : (
                    <Pause size={18} fill="currentColor" />
                  )}
                </button>
              )}
              {done && (
                <button
                  type="button"
                  className="lab-replay"
                  onClick={() => controls.current.replayCrashTest()}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  Replay
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
