import React from 'react'
import { Camera, RotateCcw, Volume2, VolumeX, X } from 'lucide-react'
import './crashTest.css'

export function CrashTestHUD({ test, controls, sound, soundLabel }) {
  const { phase, driverView, count, speed, impactTime, rate } = test
  const done = phase === 'result'
  const label = done
    ? 'Test complete'
    : phase === 'impact'
      ? 'Impact'
      : phase === 'launch'
        ? 'Launch'
        : 'Stand by'
  const camera = driverView ? 'Trackside' : 'Dummy cam'
  return (
    <>
      <div className="lab-bar">
        <div className="lab-title">
          <i className="lab-target" aria-hidden="true" /> Impact lab
        </div>
        <div className="lab-controls">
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
      {done && (
        <div className="lab-inspect-hint" aria-hidden="true">
          Drag to inspect <span>· Scroll to zoom</span>
          <span>· Pinch to zoom</span>
        </div>
      )}
      <div className="lab-readout">
        <div className="lab-data">
          <div className="lab-label" role="status">
            {label}
          </div>
          <div className="lab-display">
            {count ? (
              <>
                <b>{count}</b> <span>35 mph frontal test</span>
              </>
            ) : (
              <>
                <b>{done ? 35 : Math.round(Math.abs(speed) / 0.44704)}</b>
                <span>{done ? 'mph at impact' : 'mph'}</span>
                {phase === 'impact' && <small>+{Math.round(impactTime * 1000)} ms</small>}
              </>
            )}
          </div>
        </div>
        <div className="lab-sight">
          {rate < 1 && <span className="lab-rate">1/{Math.round(1 / rate)} speed</span>}
          <div className="lab-controls">
            <button
              type="button"
              onClick={() => controls.current.toggleTestCamera()}
              title={camera + ' (V)'}
            >
              <Camera size={16} aria-hidden="true" />
              {camera}
            </button>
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
    </>
  )
}
