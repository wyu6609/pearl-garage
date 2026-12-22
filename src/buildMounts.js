import { frontLights, normalizeBuild, towable } from './builds.js'
import { allPanels } from './inspection.js'

// Leave unrelated hinges interactive while a fitting owns part of the car.
export function canToggleAccessoryPanel(key, trail, carrier) {
  if (!allPanels.includes(key)) return false
  if (key === 'hood') return trail.moving !== 'ditch' && trail.moving !== 'grille'
  if (key === 'hatch') return !carrier.boarding && trail.moving !== 'carrier'
  return !carrier.controlsDoor(key)
}

// Persist the destination, never half-fitted hardware or the current camera.
// A replacement takes over only after the existing rack has come off.
export function captureBuild(trail, carrier, roof, paint) {
  const gear = trail.config
  const next = trail.replacement
  const payload = roof.active ? 'box' : roof.tent ? 'tent' : 'none'
  const bikes = carrier.active || trail.stowedBikes || next === 'bike'
  return normalizeBuild({
    paint,
    spoiler: !!gear.spoiler,
    sport: gear.sport,
    wheels: gear.wheels,
    ditch: gear.ditch,
    grille: gear.grille,
    guard: gear.guard,
    roof: gear.roof ? 'rack' : next === 'tent' || next === 'box' ? next : payload,
    hitch: gear.camper ? 'camper' : gear.trailer ? 'trailer' : gear.carrier ? 'spare' : bikes ? 'bikes' : 'none',
    stowedBikes: !!gear.carrier && trail.stowedBikes,
    lit: trail.lit,
  })
}

export function isInstalling(trail, carrier, roof) {
  return trail.busy || carrier.boarding || roof.installing
}

function fitPayload(item, roof) {
  if (item === 'box') roof.toggle(false)
  if (item === 'tent') roof.toggleTent(false)
  if (roof.installing) roof.finishInstall()
}

export function skipInstall(trail, carrier, roof) {
  const next = trail.finish()
  if (next === 'bike') carrier.toggle(false)
  if (carrier.boarding) carrier.finish()
  fitPayload(next, roof)
}

export function applyBuild(raw, trail, carrier, roof) {
  const build = normalizeBuild(raw)
  trail.clear()
  carrier.clear()
  roof.clear()
  if (!build.spoiler) trail.toggle('spoiler', true)
  for (const id of ['sport', 'wheels', ...frontLights]) {
    if (build[id]) trail.toggle(id, true)
  }
  if (build.roof === 'rack') trail.toggle('roof', true)
  else fitPayload(build.roof, roof)
  if (!build.lit) trail.toggleLights()

  // Fit bikes first so the spare remembers what to restore when removed.
  // Finish before stepping the clock to leave the user's camera untouched.
  if (build.hitch === 'bikes' || build.stowedBikes) {
    carrier.toggle(false)
    carrier.finish()
  }
  if (build.hitch === 'spare') trail.toggle('carrier', true)
  if (towable(build.hitch)) trail.toggle(build.hitch, true)
}
