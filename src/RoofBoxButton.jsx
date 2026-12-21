import React from 'react'
import { boxModel } from './roofKit.js'

export function RoofBoxButton({ active, open, onClick }) {
  return (
    <button
      type="button"
      className="roof-button"
      aria-label="Roof box"
      aria-pressed={!!active}
      aria-expanded={active ? open : undefined}
      title={
        active
          ? `${open ? 'Close' : 'Open'} ${boxModel} roof box`
          : `Install crossbars and ${boxModel} roof box`
      }
      onClick={onClick}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M1.6 10.5C5 7.6 10 6.8 16.6 6.8c2.7 0 4.7.6 5.8 1.6l-.2 1.9-2.5 2.9H4l-1.8-.8Z" />
        <path d="M2 10.5 22 10M7.5 13.5l-1 4.5m10-4.5 1 4.5M2 19q10-2.5 20 0" />
      </svg>
      Roof box
      <small>{active ? (open ? 'Close' : 'Open') : 'Install'}</small>
    </button>
  )
}
