import React, { useEffect } from 'react'
import { Layers3, Minus, Plus, RotateCcw, X, Scan } from 'lucide-react'
import './exploded.css'

const tabs = {
  all: ['Whole car'],
  engine: ['Engine', ['engineCore', 'Inline four'], ['transaxle', 'Transaxle']],
  hybrid: ['Hybrid', ['battery', 'Battery'], ['rear', 'Rear drive'], ['inverter', 'Inverter']],
  underside: [
    'Underside',
    ['suspension', 'Suspension'],
    ['exhaust', 'Exhaust'],
    ['floor', 'Tank & shields'],
  ],
}

export function ExplodedControls({ state, controls, stage, trigger }) {
  useEffect(() => {
    const canvas = stage.current.querySelector('canvas')
    const button = trigger.current
    canvas.focus({ preventScroll: true })
    function key(event) {
      if (event.key === 'Escape') controls.current?.endInspection()
      if (event.key !== 'Tab') return
      const items = stage.current.querySelectorAll(
        'canvas, .exploded-tools button:not([disabled]), .exploded-tools input',
      )
      const first = items[0],
        last = items[items.length - 1]
      if (
        (event.shiftKey && document.activeElement === first) ||
        (!event.shiftKey && document.activeElement === last)
      ) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus({ preventScroll: true })
      }
    }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      button?.focus({ preventScroll: true })
    }
  }, [])
  const { mode, amount, target, part } = state
  const level = Math.round(amount * 100)
  const group = Object.keys(tabs).find(
    (k) => k === mode || tabs[k].slice(1).some(([id]) => id === mode),
  )
  const change = (id) => controls.current.inspectSystem(id)
  return (
    <div className="exploded-tools">
      <div className="assembly-head">
        <h2>
          <Layers3 size={21} aria-hidden="true" /> Exploded view
        </h2>
        <div role="group" className="assembly-tabs" aria-label="Vehicle systems">
          {Object.entries(tabs).map(([id, [label]]) => (
            <button type="button" key={id} aria-pressed={group === id} onClick={() => change(id)}>
              {label}
            </button>
          ))}
        </div>
        <button
          className="assembly-done"
          type="button"
          onClick={() => controls.current.endInspection()}
        >
          <X size={17} /> Done
        </button>
      </div>
      {group !== 'all' && (
        <div role="group" className="assembly-detail" aria-label="Inspect components">
          {[[group, 'Overview'], ...tabs[group].slice(1)].map(([id, label]) => (
            <button type="button" key={id} aria-pressed={mode === id} onClick={() => change(id)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="assembly-foot">
        <div id="part-help" role="status" aria-live="polite" className={part ? 'part-label' : ''}>
          {part ? (
            <>
              <i />
              {part}
            </>
          ) : (
            'Drag to rotate · Tap a part to identify it'
          )}
        </div>
        <div className="assembly-strip">
          <button
            type="button"
            className="assembly-action"
            onClick={() => controls.current.separate(target ? 0 : 1, true)}
          >
            {target ? <RotateCcw size={16} /> : <Layers3 size={16} />}
            {target ? 'Assemble' : 'Explode'}
          </button>
          <label>
            <input
              aria-label="Part separation"
              type="range"
              min="0"
              max="100"
              step="1"
              value={level}
              onChange={(e) => controls.current.separate(Number(e.target.value) / 100, false)}
            />
            <span>{level}%</span>
          </label>
          <div className="assembly-zoom">
            <button type="button" aria-label="Zoom out" onClick={() => controls.current.zoomOut()}>
              <Minus size={17} />
            </button>
            <button
              type="button"
              aria-label="Fit to view"
              title="Fit to view"
              onClick={() => change(mode)}
            >
              <Scan size={17} />
            </button>
            <button type="button" aria-label="Zoom in" onClick={() => controls.current.zoomIn()}>
              <Plus size={17} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
