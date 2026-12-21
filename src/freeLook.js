import { presets } from './drive/trip.js'
import { constrainCabin } from './inspection.js'

export function freeLookAt(preset) {
  const [azimuth, elevation] = preset === 'chase' ? [0, 0] : presets[preset]
  return { azimuth, elevation }
}

// Use Drive Mode's drag sensitivity and cabin limits in both input modes.
export function panFreeCamera(look, preset, dx, dy, width, height) {
  if (!(width > 0 && height > 0)) return
  if (preset === 'chase') {
    const a = look.azimuth - (dx * Math.PI * 1.5) / width
    look.azimuth = Math.atan2(Math.sin(a), Math.cos(a))
    look.elevation = Math.max(-0.26, Math.min(0.65, look.elevation + dy / height))
  } else {
    look.azimuth += (dx * Math.PI * 1.12) / width
    look.elevation += (dy * 1.7) / height
    constrainCabin(look, preset)
  }
}
