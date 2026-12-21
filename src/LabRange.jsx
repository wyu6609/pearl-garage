import React, { useRef } from 'react'

// Touch is reserved for camera gestures on the full-screen stage. Keep native
// focus, keyboard and mouse behavior, and explicitly own each slider drag so
// the thumb still follows a finger outside its narrow track on mobile.
export function LabRange({ onChange, ...props }) {
  const finger = useRef(null)

  function slide(event) {
    if (finger.current !== event.pointerId) return
    const input = event.currentTarget
    const { left, width } = input.getBoundingClientRect()
    if (!width) return
    const inset = Math.min(10, width / 4)
    const portion = Math.max(0, Math.min(1, (event.clientX - left - inset) / (width - 2 * inset)))
    // Round to a valid tick before writing through React's tracked value
    // setter. This also keeps arrow keys in sync after a touch gesture.
    const min = Number(input.min)
    const delta = portion * (Number(input.max) - min)
    const step = Number(input.step || 1)
    input.value = String(min + (step ? Math.round(delta / step) * step : delta))
    onChange(event)
  }

  function release(event) {
    if (event.pointerId === finger.current) finger.current = null
  }

  return (
    <input
      {...props}
      type="range"
      onChange={onChange}
      onPointerDown={(event) => {
        if (event.pointerType === 'mouse' || finger.current !== null) return
        event.preventDefault()
        finger.current = event.pointerId
        event.currentTarget.setPointerCapture(event.pointerId)
        slide(event)
      }}
      onPointerMove={slide}
      onPointerUp={(event) => {
        slide(event)
        release(event)
      }}
      onPointerCancel={release}
      onLostPointerCapture={release}
    />
  )
}
