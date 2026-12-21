import { ease } from './rack.js'

// The lift, tools, wheels, camera and sound all follow this reversible clock.
const wheelStart = 0.78
const wheelSeconds = 7.4
const hitchStart = 8.95
const roofStart = 13
export const trailDuration = 17.5
const fraction = (t, from, duration) => Math.max(0, Math.min(1, (t - from) / duration))

export function trailPose(time) {
  return {
    wheels: fraction(time, wheelStart, wheelSeconds),
    carrier: fraction(time, hitchStart, 3.35),
    roof: fraction(time, roofStart, 3.35),
  }
}

const cues = [
  [0.87, 'lift', 'fit'],
  [3.39, 'fit', 'fit'],
  [4.92, 'lock', 'lock'],
  [5.74, 'fit', 'fit'],
  [7.44, 'fit', 'lift'],
  [9.89, 'lock', 'lock'],
  [12.15, 'fit', 'fit'],
  [14.2, 'lock', 'lock'],
  [15.7, 'lock', 'lock'],
  [16.14, 'power', 'power'],
]
for (let i = 0; i < 5; i++) {
  for (const p of [0.14, 0.7]) {
    const fastening = p > 0.5
    cues.push([
      wheelStart + (p + i * 0.04) * wheelSeconds,
      fastening ? 'tighten' : 'loosen',
      fastening ? 'loosen' : 'tighten',
    ])
  }
}

function caption(t, installing, lit) {
  const { wheels, carrier, roof } = trailPose(t)
  if (t > 16.34) {
    if (!lit) return installing ? 'Securing the roof gear' : 'Releasing the roof gear'
    return installing ? 'Off-road lights on' : 'Disconnecting lights'
  }
  if (roof > 0.76) return installing ? 'Locking the side fuel pack' : 'Releasing the side fuel pack'
  if (roof > 0.57) return installing ? 'Loading camp gear and Starlink' : 'Unloading camp gear'
  if (roof > 0) return installing ? 'Fitting Prinsu rack and lights' : 'Removing rack and lights'
  if (carrier > 0.49) return installing ? 'Mounting the KO2 spare' : 'Unloading the spare'
  if (t > 8.2) return installing ? 'Locking the 2-inch hitch mount' : 'Removing the carrier'
  if (wheels > 0.88) return installing ? 'Settling the 2-inch lift' : 'Raising Pearl'
  if (wheels > 0.68) return installing ? 'Torquing the lug nuts' : 'Loosening the lug nuts'
  if (wheels > 0.56) return installing ? 'Fitting BFGoodrich KO2s' : 'Removing the KO2s'
  if (wheels > 0.435) return installing ? 'Fitting 1-inch wheel spacers' : 'Removing wheel spacers'
  if (wheels > 0.32) return installing ? 'Removing the SE wheels' : 'Refitting the SE wheels'
  if (wheels > 0.12) return installing ? 'Loosening the lug nuts' : 'Torquing the lug nuts'
  return installing ? 'Raising Pearl' : 'Lowering Pearl'
}

// Keyframes are in vehicle space. Specify minimum width AND height so the
// close-ups cover the working parts on narrow phones and wide desktops.
const socket = [1.045, 0.14, -1.345, 0.52, 0.93, 1.36, 1.07, 1]
const exchange = [1.29, 0.28, 0, 0.72, 0.68, 6.42, 2.92, 1]
const hitch = [2.64, 0.21, 2.46, 0.79, 0.08, 3.4, 2.13, 1]
const platform = [0.96, 0.49, 0.31, 1.87, 0, 3.72, 2.04, 1]
const sidePack = [1.83, 0.22, 1.12, 1.61, 0.73, 2.17, 1.38, 1]
const final = [0.88, 0.205, 0, 0, 0, 0, 0, 0]
const shots = [
  [0.94, socket],
  [3.04, socket],
  [3.85, exchange],
  [4.1, exchange],
  [4.8, socket],
  [7.35, socket],
  [8.12, exchange],
  [9.35, hitch],
  [12.16, hitch],
  [13.75, platform],
  [14.93, platform],
  [15.9, sidePack],
  [16.23, sidePack],
]

function mixShot(a, b, f) {
  return a.map((v, i) => v + (b[i] - v) * f)
}

export function trailSequence(camera, carrier, roof) {
  let time = 0
  let active = false
  let lit = true
  let saved, replacement, shot, origin, destination
  const busy = () => time !== (active ? trailDuration : 0)

  // Only one receiver and one set of roof rails are available. Restore the
  // previous loadout in travel position when the package comes back off.
  function stow() {
    saved = { bikes: carrier.active, top: roof.tent ? 'tent' : roof.active ? 'box' : null }
    carrier.clear()
    roof.clear()
  }
  function restore() {
    if (!saved) return
    if (saved.bikes && replacement !== 'bike') {
      carrier.toggle(false)
      carrier.finish()
    }
    if (saved.top && (!replacement || replacement === 'bike')) {
      if (saved.top === 'tent') roof.toggleTent(false)
      else roof.toggle(false)
      roof.finish()
    }
    saved = null
  }
  function cancelLook() {
    origin = destination = shot = null
  }
  function finish() {
    time = active ? trailDuration : 0
    cancelLook()
    if (!active) restore()
    const next = replacement
    replacement = null
    return next
  }
  function toggle(reduced, next = null) {
    const moving = busy()
    active = !next && !active
    replacement = next
    if (active && !saved) {
      lit = true
      stow()
    }
    if (reduced || !busy()) return finish()
    if (next) return cancelLook()
    if (moving) return
    const [a] = active ? socket : final
    const angle = camera.azimuth - a
    const home = [
      a + Math.atan2(Math.sin(angle), Math.cos(angle)),
      camera.elevation,
      0,
      0,
      0,
      0,
      0,
      0,
      camera.zoom,
    ]
    origin = active ? home : final
    destination = active ? final : home
  }
  function frame() {
    if (!origin) return
    let from = origin,
      start = 0
    for (const [end, to] of [...shots, [trailDuration, destination]]) {
      if (time <= end) {
        const f = ease(time, start, end)
        const [a, e, x, y, z, width, height, weight] = mixShot(from.slice(0, 8), to, f)
        camera.azimuth = a
        camera.elevation = e
        camera.zoom = (from[8] ?? 1) * (1 - f) + (to[8] ?? 1) * f
        // The underlying whole-car composition handles the two endpoints.
        const target = !from[7] ? to : !to[7] ? from : null
        shot = target
          ? {
              x: target[2],
              y: target[3],
              z: target[4],
              width: target[5],
              height: target[6],
              weight,
            }
          : { x, y, z, width, height, weight }
        return
      }
      start = end
      from = to
    }
  }
  function step(dt, blocked, sound) {
    if (!busy() || blocked) return
    const before = time
    time = active
      ? Math.min(trailDuration, time + dt)
      : Math.max(0, time - dt * (replacement ? 5 : 1.42))
    if (sound && !replacement) {
      for (const [at, on, off] of cues) {
        if (on === 'power' && !lit) continue
        const crossed = active ? before < at && time >= at : time < at && before >= at
        if (crossed) sound.trail(active ? on : off)
      }
    }
    frame()
    if (!busy()) return finish()
  }
  return {
    toggle,
    step,
    finish,
    cancelLook,
    clear() {
      saved = null
      active = false
      finish()
    },
    toggleLights() {
      lit = !lit
    },
    get active() {
      return active
    },
    get lit() {
      return lit
    },
    get busy() {
      return busy()
    },
    get fitted() {
      return active || time > 0
    },
    get pose() {
      return time ? { ...trailPose(time), lit, shot } : null
    },
    get caption() {
      if (replacement) return 'Removing off-road kit'
      if (busy()) return caption(time, active, lit)
      return active ? '2-inch lift · BFGoodrich All-Terrain T/A KO2' : ''
    },
    get rackState() {
      return busy() ? 'moving' : active ? 'loaded' : null
    },
  }
}
