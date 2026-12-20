import React, { useLayoutEffect, useRef, useState } from 'react'
import { Shuffle, RotateCcw } from 'lucide-react'
import { Modal } from './ui'
import { read } from './storage'
import { plateStates, randomPlate } from './plateNumbers.js'
import { drawPlate } from './plateArt.js'
import './plateEditor.css'

const sample = { state: 'NJ', number: 'SAMPLE' }
const custom = /^[A-Z0-9]{1,7}$/

export function savedPlate() {
  const plate = read('plate', null)
  return plate &&
    typeof plate.state === 'string' &&
    Object.hasOwn(plateStates, plate.state) &&
    typeof plate.number === 'string' &&
    custom.test(plate.number)
    ? plate
    : sample
}

export function PlateEditor({ value, close, save }) {
  const [state, choose] = useState(value.state)
  const [drafts, setDrafts] = useState({ [value.state]: value.number })
  const preview = useRef(null)
  const number = drafts[state]
  const spec = plateStates[state]
  useLayoutEffect(() => {
    drawPlate(preview.current, { state, number })
  }, [state, number])

  function edit(text) {
    setDrafts({ ...drafts, [state]: text })
  }
  function select(code) {
    if (!Object.hasOwn(drafts, code)) setDrafts({ ...drafts, [code]: randomPlate(code) })
    choose(code)
  }

  return (
    <Modal title="License plate" className="plate-editor" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (custom.test(number)) save({ state, number })
        }}
      >
        <div className="plate-states" role="group" aria-label="State">
          {Object.entries(plateStates).map(([code, plate]) => (
            <button
              key={code}
              type="button"
              aria-pressed={state === code}
              aria-label={plate.name}
              onClick={() => select(code)}
            >
              <span>{plate.name}</span>
              <b>{code}</b>
            </button>
          ))}
        </div>
        <div className="plate-proof">
          <canvas
            ref={preview}
            width="1024"
            height="512"
            role="img"
            aria-label={spec.name + ' plate ' + number}
          />
        </div>
        <div className="plate-field">
          <label htmlFor="plate-number">Plate number</label>
          <button type="button" className="plate-random" onClick={() => edit(randomPlate(state))}>
            <Shuffle size={16} aria-hidden="true" /> Randomize
          </button>
        </div>
        <input
          id="plate-number"
          value={number}
          placeholder={spec.example}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          aria-describedby="plate-help"
          onChange={(e) =>
            edit(
              e.target.value
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, '')
                .slice(0, 7),
            )
          }
        />
        <p id="plate-help">
          <span>1 to 7 letters or digits</span>
          <span>Standard · {spec.example}</span>
        </p>
        <div className="actions">
          <button
            type="button"
            className="secondary"
            onClick={() => {
              choose(sample.state)
              setDrafts({ [sample.state]: sample.number })
            }}
          >
            <RotateCcw size={15} aria-hidden="true" /> Restore sample
          </button>
          <button type="submit" disabled={!number} className="primary">
            Save plate
          </button>
        </div>
      </form>
    </Modal>
  )
}
