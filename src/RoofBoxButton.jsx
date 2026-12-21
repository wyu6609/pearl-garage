import React from 'react'

export function RoofBoxButton({ active, onClick }) {
  return (
    <button
      type="button"
      className="roof-button"
      aria-label="Roof box"
      aria-pressed={!!active}
      title={
        active
          ? 'Remove Thule Motion 3 L roof box and crossbars'
          : 'Install crossbars and Thule Motion 3 L roof box'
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
        <path d="M2 10.5C4.5 7 10 5.5 16 5.5c3.8 0 5.4 1.2 6 4.5l-.7 2.1a2 2 0 0 1-1.9 1.4H4.6a2 2 0 0 1-1.9-1.4Z" />
        <path d="M2 10.5 22 10M7.5 13.5l-1 4.5m10-4.5 1 4.5M2 19q10-2.5 20 0" />
      </svg>
    </button>
  )
}
