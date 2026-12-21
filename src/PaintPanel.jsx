import React, { useState } from 'react'
import { Check, Pipette, RotateCcw } from 'lucide-react'
import { ORIGINAL_PAINT, paints, paintIsLight, paintName, paintRGB, parsePaint, withChannel } from './paint.js'

const channels = ['Red', 'Green', 'Blue']

// Retain partial text only while editing. An incomplete hex code should
// never flash white on the preview or overwrite the last valid finish.
function PaintField({ label, value, onEdit, hex = false }) {
  const [draft, setDraft] = useState(null)
  const invalid = draft !== null && !(hex ? parsePaint(draft) : /^\d{1,3}$/.test(draft) && Number(draft) <= 255)
  function edit(text) {
    setDraft(text)
    if (hex) {
      const parsed = parsePaint(text)
      if (parsed) onEdit(parsed)
    } else if (/^\d{1,3}$/.test(text) && Number(text) <= 255) {
      onEdit(Number(text))
    }
  }
  return (
    <input className={hex ? 'paint-code' : 'paint-byte'}
      type={hex ? 'text' : 'number'} inputMode={hex ? 'text' : 'numeric'}
      min={hex ? undefined : 0} max={hex ? undefined : 255}
      autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done"
      aria-label={label} aria-invalid={invalid || undefined}
      title={hex ? 'Six-digit hex color' : label + ' (0 to 255)'}
      value={draft ?? value}
      onFocus={(event) => event.target.select()}
      onChange={(event) => edit(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
      }}
      onBlur={() => {
        if (!hex && invalid && draft && Number.isFinite(Number(draft)))
          onEdit(Math.max(0, Math.min(255, Math.round(Number(draft)))))
        setDraft(null)
      }}
    />
  )
}

export function PaintPanel({ paint, controls }) {
  const { setPaint, savePaint } = controls
  const values = paintRGB(paint)
  return (
    <div className="paint-studio" role="group" aria-label="Gloss body paint">
      <div className="paint-current">
        <label className="paint-picker paint-finish" title="Choose a custom color"
          style={{ '--paint': paint, color: paintIsLight(paint) ? '#17191c' : 'white' }}>
          <Pipette size={18} aria-hidden="true" />
          <input type="color" aria-label="Custom paint color" value={paint}
            onChange={(e) => setPaint(e.target.value, true)} onBlur={savePaint} />
        </label>
        <div className="paint-label">
          <strong>{paintName(paint)}</strong>
          <small>Gloss paint</small>
        </div>
        <PaintField label="Hex color" value={paint.toUpperCase()} hex onEdit={setPaint} />
        <button type="button" className="paint-reset" title="Restore Blizzard Pearl"
          aria-label="Reset paint to Blizzard Pearl" disabled={paint === ORIGINAL_PAINT}
          onClick={() => setPaint(ORIGINAL_PAINT)}>
          <RotateCcw size={17} aria-hidden="true" />
        </button>
      </div>
      <div className="paint-palette" role="group" aria-label="Paint swatches">
        {paints.map(([hex, name]) => (
          <button type="button" key={hex} title={name} aria-label={name}
            aria-pressed={hex === paint} onClick={() => setPaint(hex)}>
            <span className="paint-finish" style={{ '--paint': hex, color: paintIsLight(hex) ? '#111' : 'white' }}>
              {hex === paint && <Check size={16} strokeWidth={3} aria-hidden="true" />}
            </span>
          </button>
        ))}
      </div>
      <div className="paint-mix" role="group" aria-label="RGB channels">
        {channels.map((name, index) => {
          const update = (value, dragging) => setPaint(withChannel(paint, index, value), dragging)
          return (
            <div className="paint-channel" key={name}>
              <label htmlFor={'paint-' + name}>{name[0]}</label>
              <input type="range" min="0" max="255" step="1" id={'paint-' + name}
                aria-label={name} value={values[index]} style={{
                  '--start': withChannel(paint, index, 0),
                  '--end': withChannel(paint, index, 255),
                  '--paint': paint,
                }}
                onChange={(e) => update(e.target.valueAsNumber, true)}
                onPointerUp={savePaint} onPointerCancel={savePaint} onBlur={savePaint} onKeyUp={savePaint} />
              <PaintField label={name + ' value'} value={values[index]} onEdit={update} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
