import { presets } from './drive/trip.js'
import { constrainCabin } from './inspection.js'

export const freeViews = { chase: 'Exterior', cabin: 'Cabin' }

export function nextFreeView(current) {
  return current === 'chase' ? 'cabin' : 'chase'
}

export function freeLookAt(preset) {
  const [azimuth, elevation] = preset === 'cabin' ? presets.cabin : [0, 0]
  return { azimuth, elevation }
}

// Use Drive Mode's drag sensitivity and cabin limits in both input modes.
export function panFreeCamera(look, preset, dx, dy, width, height) {
  if (!(width > 0 && height > 0)) return
  if (preset === 'chase') {
    // Scale by the usable drag length. A phone in portrait should not
    // whip through a quarter turn on a short thumb movement.
    const reach = Math.max(width, 0.64 * height)
    const a = look.azimuth - (dx * Math.PI * 1.42) / reach
    look.azimuth = Math.atan2(Math.sin(a), Math.cos(a))
    const rise = dy / Math.max(height, 0.55 * width)
    look.elevation = Math.max(-0.27, Math.min(0.61, look.elevation + rise))
    look.idle = 0
  } else {
    look.azimuth += (dx * Math.PI * 1.12) / width
    look.elevation += (dy * 1.7) / height
    constrainCabin(look, preset)
  }
}
