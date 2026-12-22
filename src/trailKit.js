import { ease } from './rack.js'
import { frontLights } from './builds.js'

const poweredMounts = [...frontLights, 'roof']

// All work on one mount follows a single reversible clock. Installed parts
// on the other mounts stay in their finished pose while the clock runs.
const wheelStart = 0.78
const wheelSeconds = 7.4
// Both wheel sequences have bare hubs and identical jack heights here.
const bareHubs = wheelStart + wheelSeconds * 0.45
// Pause the wheel tools for one quick pass across all four castings.
// Both directions, including direct KO2 swaps, meet at the same bare hubs.
export const paintDuration = 1.3
const afterPaint = (time) => time > bareHubs ? time + paintDuration : time
const serviceTime = (time) => time <= bareHubs ? time : Math.max(bareHubs, time - paintDuration)
const lowerAt = 15.1
const loweredAt = 16.55
export const sportDuration = afterPaint(17.65)
const fraction = (t, from, duration) => Math.max(0, Math.min(1, (t - from) / duration))

export function sportPose(clock, installing = true) {
  const time = serviceTime(clock)
  const spray = fraction(clock, bareHubs, paintDuration)
  return {
    sport: true,
    spray,
    sprayingGray: spray > 0 && spray < 1 && !installing,
    wheels: fraction(time, wheelStart, wheelSeconds),
    aero: fraction(time, 8.9, 5.15),
    tint: ease(time, 8.55, 9.58),
    // Keep the car at working height until the last diffuser fin is fitted.
    drop: ease(time, lowerAt, loweredAt),
  }
}

const wheelCues = [
  [0.87, 'lift', 'fit'],
  [3.39, 'fit'],
  [wheelStart + 0.56 * wheelSeconds, 'lock'],
  [5.74, 'fit'],
  [7.44, 'fit', 'lift'],
]
for (let i = 0; i < 5; i++) {
  wheelCues.push(
    [wheelStart + (0.14 + i * 0.04) * wheelSeconds, 'loosen', 'tighten'],
    [wheelStart + (0.7 + i * 0.04) * wheelSeconds, 'tighten', 'loosen'],
  )
}

// Angle, elevation, focal point, minimum width and height, close-up blend.
// Keep the same composition on portrait and landscape screens.
const socket = [1.045, 0.14, -1.345, 0.52, 0.93, 1.36, 1.07, 1]
const exchange = [1.29, 0.28, 0, 0.72, 0.68, 6.42, 2.92, 1]
const spacer = [0.97, 0.17, -1.345, 0.49, 0.95, 0.89, 0.7, 1]
const caliper = [0.89, 0.105, -1.456, 0.48, 0.974, 0.61, 0.46, 1]
const hitch = [2.49, 0.105, 2.42, 0.42, 0.04, 2.36, 1.28, 1]
const roll = [2.88, 0.18, 2.62, 0.73, 0.38, 2.94, 1.85, 1]
const flange = [2.69, 0.14, 2.565, 0.92, 0.125, 1.24, 0.95, 1]
const hinge = [1.07, 0.07, -1.095, 1.269, 0.58, 0.53, 0.38, 1]
const cowl = [0.97, 0.26, -1.12, 1.255, 0.6, 0.6, 0.42, 1]
const pods = [0.19, 0.19, -1.13, 1.26, 0, 2.3, 1.36, 1]
const grille = [0.07, 0.092, -2.24, 0.874, 0, 0.93, 0.4, 1]
const hoop = [0.34, 0.126, -2.36, 0.46, 0, 2.28, 1.03, 1]
const shackles = [0.105, 0.048, -2.37, 0.416, 0, 1.4, 0.72, 1]
const platform = [0.96, 0.49, 0.31, 1.87, 0, 3.72, 2.04, 1]
const sidePack = [1.83, 0.22, 1.12, 1.61, 0.73, 2.17, 1.38, 1]
const frontLip = [0.53, 0.14, -2.04, 0.54, 0.04, 2.85, 1.55, 1]
const skirt = [1.44, 0.075, 0, 0.32, 0.85, 3.68, 1.34, 1]
const diffuser = [2.82, 0.056, 2.08, 0.33, 0, 2.72, 1.38, 1]
const stance = [1.26, 0.055, 0, 0.79, 0, 5.52, 2.15, 1]
const liftgate = [2.53, 0.29, 1.91, 1.69, 0, 2.18, 1.13, 1]
const withdrawalShots = [
  [0.94, socket],
  [3.04, socket],
  [3.75, exchange],
  [3.9, exchange],
]
const fittingShots = [
  // Show the adapter sliding onto the exposed studs, not just its final pose.
  [4.47, spacer],
  [5.13, spacer],
  [5.73, socket],
  [7.35, socket],
  [8.12, exchange],
]

// The short lead-in and tail on each track move the camera before handling
// the part, and allow time to see the finished installation.
const drawbar = [2.06, 0.25, 2.51, 0.34, 0, 1.19, 0.82, 1]
const coupling = [1.33, 0.28, 2.54, 0.42, 0, 1.48, 0.97, 1]
const towSide = [1.52, 0.18, 3.91, 1.04, 0, 6.9, 3.1, 1]
const tracks = {
  trailer: {
    start: 0.85,
    seconds: 8,
    duration: 10.45,
    fitRate: 1.55,
    removalRate: 1.85,
    angle: 2.18,
    shots: [
      [0.84, drawbar], [2.69, drawbar],
      [3.68, towSide], [5.42, towSide],
      [6.27, coupling], [7.22, coupling],
      [7.92, drawbar], [8.98, drawbar],
    ],
    cues: [
      [0.89, 'slide', null, 1.376], [2.266, null, 'slide', 1.376],
      [2.4, 'pin'], [2.69, 'clip'],
      [2.85, 'wheels', null, 3.36], [6.21, null, 'wheels', 3.36],
      [7.19, 'couple', 'release'], [7.85, 'chains'], [8.58, 'plug', 'unplug'],
    ],
  },
  spoiler: {
    start: 0.86,
    seconds: 1.35,
    duration: 3.24,
    angle: 2.42,
    shots: [[0.78, liftgate], [2.37, liftgate]],
    cues: [[2.18, 'fit', 'loosen']],
  },
  wheels: {
    start: wheelStart,
    seconds: wheelSeconds,
    duration: 9.35,
    angle: 1.08,
    shots: [...withdrawalShots, ...fittingShots],
    cues: wheelCues,
  },
  sport: {
    start: wheelStart,
    seconds: wheelSeconds,
    duration: sportDuration,
    angle: 0.88,
    shots: [
      ...withdrawalShots,
      [bareHubs + 0.21, caliper],
      [bareHubs + paintDuration - 0.21, caliper],
      ...[
        ...fittingShots,
        [8.99, frontLip], [10.43, frontLip],
        [11.24, skirt], [12.02, skirt],
        [12.94, diffuser], [14.01, diffuser],
        [lowerAt, stance], [loweredAt + 0.2, stance],
      ].map(([at, shot]) => [afterPaint(at), shot]),
    ],
    cues: [
      ...[...wheelCues, [9.4, 'lock'], [10.6, 'fit'], [12.1, 'fit'], [13.92, 'lock']]
        .map(([at, ...cue]) => [afterPaint(at), ...cue]),
      [bareHubs + 0.21, 'spray', null, paintDuration - 0.42],
      [bareHubs + paintDuration - 0.21, null, 'spray', paintDuration - 0.42],
    ],
  },
  carrier: {
    start: 0.84,
    seconds: 8,
    duration: 10.14,
    angle: 2.37,
    shots: [
      [0.91, hitch],
      [2.54, hitch],
      [3.25, roll],
      [4.96, roll],
      [5.52, flange],
      [8.18, flange],
      [8.93, roll],
    ],
    cues: [
      [2.04, 'fit'],
      [2.48, 'lock'],
      [2.8, 'lock'],
      [3.4, 'lock'],
      [5.16, 'fit'],
      ...Array.from({ length: 5 }, (_, i) => [5.48 + i * 0.64, 'tighten', 'loosen']),
      [8.8, 'lock'],
    ],
  },
  grille: {
    start: 0.65,
    seconds: 3,
    duration: 4.3,
    angle: 0.29,
    shots: [[0.7, grille], [3.7, grille]],
    cues: [
      [1.22, 'lock'],
      ...[0.35, 0.51, 0.67, 0.83].map(at => [0.65 + at * 3, 'clip']),
      [3.32, 'power'],
    ],
  },
  guard: {
    start: 0.65,
    seconds: 4.2,
    duration: 5.5,
    angle: 0.48,
    shots: [[0.67, hoop], [2.46, hoop], [3.21, shackles], [4.86, shackles]],
    cues: [
      [1.34, 'lock'], [2.54, 'fit'], [2.76, 'tighten', 'loosen'],
      [2.92, 'tighten', 'loosen'], [3.36, 'lock'], [3.67, 'lock'],
      [3.82, 'lock'], [4.32, 'clip'], [4.61, 'power'],
    ],
  },
  ditch: {
    start: 0.72,
    seconds: 6.8,
    duration: 8.38,
    angle: 0.58,
    shots: [
      [1.32, hinge],
      [2.76, hinge],
      [3.54, cowl],
      [6.15, cowl],
      [6.98, pods],
      [7.6, pods],
    ],
    cues: [
      [1.74, 'fit'],
      [2.15, 'tighten', 'loosen'],
      [2.42, 'tighten', 'loosen'],
      [3.51, 'lock'],
      [4.46, 'tighten', 'loosen'],
      [4.8, 'tighten', 'loosen'],
      [5.48, 'fit'],
      [6.09, 'lock'],
      [6.43, 'lock'],
      [7.05, 'power'],
    ],
  },
  roof: {
    start: 0.78,
    seconds: 7.3,
    duration: 9.35,
    angle: 1.23,
    shots: [
      [0.86, platform],
      [5.66, platform],
      [6.41, sidePack],
      [8.07, sidePack],
    ],
    cues: [
      [1.8, 'lock'],
      [3.19, 'fit'],
      [3.99, 'tighten', 'loosen'],
      [5.16, 'lock'],
      [6.33, 'tighten', 'loosen'],
      [7.58, 'fit'],
      [7.84, 'power'],
      [8.06, 'lock'],
    ],
  },
}

function caption(id, t, p, installing, lit) {
  if (id === 'trailer') {
    if (p > 0.92) return installing ? 'Connecting the 4-flat harness' : 'Unplugging the harness'
    if (p > 0.8) return installing ? 'Crossing the safety chains' : 'Unhooking the chains'
    if (p > 0.67) return installing ? 'Locking the coupler' : 'Releasing the coupler'
    if (p > 0.25) return installing ? 'Aligning the trailer' : 'Rolling the trailer away'
    return installing ? 'Fitting the 2-inch ball mount' : 'Removing the ball mount'
  }
  if (id === 'spoiler') return installing ? 'Fitting the roof spoiler' : 'Removing the roof spoiler'
  if (id === 'grille') {
    if (p < 0.2) return installing ? 'Routing the grille harness' : 'Removing the grille harness'
    if (p < 0.85) return installing ? 'Clipping in four amber LEDs' : 'Unclipping the grille lights'
    if (!lit) return installing ? 'Connecting the grille lights' : 'Unplugging the grille lights'
    return installing ? 'Amber grille lights on' : 'Switching off the grille lights'
  }
  if (id === 'guard') {
    if (p < 0.18) return installing ? 'Fitting the guard brackets' : 'Removing the brackets'
    if (p < 0.46) return installing ? 'Seating the bull guard' : 'Lifting off the bull guard'
    if (p < 0.55) return installing ? 'Torquing the guard bolts' : 'Loosening the guard bolts'
    if (p < 0.65) return installing ? 'Fitting the skid plate' : 'Removing the skid plate'
    if (p < 0.76) return installing ? 'Pinning the red shackles' : 'Releasing the shackles'
    if (p > 0.91 && lit) return installing ? 'Guard lights on' : 'Switching off the guard lights'
    return installing ? 'Fitting both LED pods' : 'Releasing the LED pods'
  }
  if (id === 'ditch') {
    if (lit && p > 0.92) return installing ? 'Ditch lights on' : 'Disconnecting ditch lights'
    if (p > 0.76) return installing ? 'Aiming the ditch lights' : 'Releasing pivot bolts'
    if (p > 0.54) return installing ? 'Seating both LED pods' : 'Removing the LED pods'
    if (p > 0.41) return installing ? 'Securing the swivels' : 'Removing the swivels'
    if (p > 0.3) return installing ? 'Closing the hood' : 'Opening the hood'
    return installing ? 'Bolting brackets under the hood' : 'Removing hood brackets'
  }
  if (id === 'roof') {
    if (p > 0.8) return installing ? 'Locking the side fuel pack' : 'Releasing the side fuel pack'
    if (p > 0.68) return installing ? 'Securing the window panel' : 'Unbolting the window panel'
    if (p > 0.55) return installing ? 'Loading camp gear and Starlink' : 'Unloading camp gear'
    if (p > 0.4) return installing ? 'Mounting the flood bar' : 'Releasing the flood bar'
    return installing ? 'Seating the Prinsu rack' : 'Removing the Prinsu rack'
  }
  if (id === 'carrier') {
    if (p > 0.94) return installing ? 'Fitting the hub camera' : 'Removing the hub camera'
    if (p > 0.54) return installing ? 'Torquing the spare in a star pattern' : 'Loosening the spare'
    if (p > 0.24) return installing ? 'Mounting the KO2 spare' : 'Unloading the spare'
    return installing ? 'Locking the 2-inch hitch mount' : 'Removing the carrier'
  }
  const sport = id === 'sport'
  if (sport) {
    if (t > bareHubs && t < bareHubs + paintDuration)
      return installing ? 'Spraying the calipers blue' : 'Spraying the calipers gray'
    t = serviceTime(t)
    p = fraction(t, wheelStart, wheelSeconds)
  }
  if (sport && t > 8.15) {
    if (t > 14.05) return installing ? 'Lowering Pearl on air suspension' : 'Raising Pearl for service'
    if (t > 12.18) return installing ? 'Fitting rear skirts and diffuser' : 'Removing rear aero'
    if (t > 10.7) return installing ? 'Securing side skirts' : 'Removing side skirts'
    if (t > 9.58)
      return installing ? 'Bolting on the front splitter' : 'Removing the front splitter'
    return installing ? 'Smoking the headlight lenses' : 'Restoring clear lenses'
  }
  if (p > 0.88)
    return !installing
      ? 'Raising Pearl'
      : sport
        ? 'Removing the jacks'
        : 'Settling the 2-inch lift'
  if (p > 0.68) return installing ? 'Torquing the lug nuts' : 'Loosening the lug nuts'
  if (sport && p > 0.56)
    return installing ? 'Fitting 22-inch Sport wheels' : 'Removing 22-inch Sport wheels'
  if (p > 0.56) return installing ? 'Fitting BFGoodrich KO2s' : 'Removing the KO2s'
  if (p > 0.435)
    return (installing ? 'Fitting ' : 'Removing ') + (sport ? '2' : '1') + '-inch wheel spacers'
  if (p > 0.32) return installing ? 'Removing the SE wheels' : 'Refitting the SE wheels'
  if (p > 0.12) return installing ? 'Loosening the lug nuts' : 'Torquing the lug nuts'
  return installing ? 'Raising Pearl' : 'Lowering Pearl'
}

export function trailSequence(camera, carrier, roof) {
  const selected = new Set(['spoiler'])
  let job, savedBikes, shot
  let lit = true
  const hasLights = () => roof?.tent || poweredMounts.some(id => selected.has(id))
  const fittingPhase = () => job.phase === job.id ? job.installing : !job.installing
  const progress = (id) => {
    if (job?.phase !== id) return Number(selected.has(id))
    return fraction(job.time, tracks[id].start, tracks[id].seconds)
  }
  function cancelLook() {
    if (job) job.origin = null
    shot = null
  }
  function finish() {
    if (!job) return null
    const { id, next } = job
    cancelLook()
    job = null
    // Only the hitch spare temporarily stows its displaced accessory.
    if (id === 'carrier' && !selected.has(id)) {
      if (savedBikes && !next) {
        carrier.toggle(true)
        carrier.finish()
      }
      savedBikes = false
    }
    return next
  }
  function toggle(id, reduced, next = null) {
    if (job && job.id !== id) finish()
    const installing = !selected.has(id) && !next
    const other = id === 'wheels' ? 'sport' : id === 'sport' ? 'wheels' : null
    const outgoing = selected.has(other) ? other : null
    if (installing) {
      if (outgoing) selected.delete(outgoing)
      if (!job && id === 'carrier') {
        savedBikes = carrier.active
        carrier.clear()
      }
      if (poweredMounts.includes(id) && !hasLights()) lit = true
      // The gear load and the tent use alternate fits of the same Prinsu platform.
      if (!job && id === 'roof') roof.clear()
      selected.add(id)
    } else {
      selected.delete(id)
      if (job?.outgoing) selected.add(job.outgoing)
    }
    if (job) {
      // Reverse at the current pose, including the wrench and camera.
      job.installing = installing
      job.next = next
    } else {
      const track = tracks[id]
      const final = [track.angle, 0.205, 0, 0, 0, 0, 0, 0]
      const first = outgoing
        ? tracks[outgoing].shots.at(-1)
        : installing
          ? track.shots[0]
          : track.shots.at(-1)
      const angle = first[1][0]
      const delta = camera.azimuth - angle
      const home = [
        angle + Math.atan2(Math.sin(delta), Math.cos(delta)),
        camera.elevation,
        0,
        0,
        0,
        0,
        0,
        0,
        camera.zoom,
      ]
      job = {
        id,
        installing,
        next,
        outgoing,
        phase: outgoing || id,
        time: outgoing ? tracks[outgoing].duration : installing ? 0 : track.duration,
        origin: installing ? home : final,
        destination: installing ? final : home,
      }
    }
    if (reduced || (!job.outgoing && job.time === (installing ? tracks[id].duration : 0)))
      return finish()
    if (next) cancelLook()
  }
  function frame() {
    const { origin, time, phase } = job
    const track = tracks[phase]
    const destination = phase === job.outgoing ? origin : job.destination
    if (!origin) return
    let from = origin,
      start = 0
    for (const [end, to] of [...track.shots, [track.duration, destination]]) {
      if (time <= end) {
        const f = ease(time, start, end)
        const [a, e, x, y, z, width, height, weight] = from.map((v, i) => v + (to[i] - v) * f)
        camera.azimuth = a
        camera.elevation = e
        camera.zoom = (from[8] ?? 1) * (1 - f) + (to[8] ?? 1) * f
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
    if (!job || blocked) return
    const { phase, outgoing, next, time: before } = job
    const track = tracks[phase]
    const installing = fittingPhase()
    const end = installing ? track.duration : outgoing ? bareHubs : 0
    const rate = installing ? track.fitRate ?? 1 : next ? 5 : track.removalRate ?? 1.42
    const time = installing ? Math.min(end, before + dt * rate) : Math.max(end, before - dt * rate)
    job.time = time
    if (sound && !next) {
      for (const [at, on, off = on, length] of track.cues) {
        if (on === 'power' && !lit) continue
        const crossed = installing ? before < at && time >= at : time < at && before >= at
        if (!crossed) continue
        const cue = installing ? on : off
        if (!cue) continue
        const duration = length && length / rate
        if (phase === 'trailer') sound.trailer(cue, duration)
        else sound.trail(cue, duration)
      }
    }
    frame()
    if (time !== end) return
    if (!outgoing || installing) return finish()
    // A direct Sport/KO2 swap runs half of each sequence. Never show the
    // factory tires in between, or lower Pearl until all five studs are tight.
    job.phase = phase === outgoing ? job.id : outgoing
    const remaining = dt - (before - end) / rate
    if (remaining > 0) return step(remaining, false, sound)
  }
  return {
    toggle,
    step,
    finish,
    cancelLook,
    clear() {
      selected.clear()
      selected.add('spoiler')
      savedBikes = job = shot = null
      lit = true
    },
    toggleTent(reduced, keepPower = false) {
      if (!keepPower && !hasLights()) lit = true
      roof.toggleTent(reduced)
    },
    toggleLights() {
      lit = !lit
    },
    get config() {
      return Object.fromEntries([...selected].map((id) => [id, true]))
    },
    get moving() {
      return job?.id
    },
    get replacement() {
      return job?.next
    },
    get stowedBikes() {
      return !!savedBikes
    },
    get lit() {
      return lit
    },
    get busy() {
      return !!job
    },
    get pose() {
      // Only Pearl's default build needs no accessory adjustments.
      if (!job && selected.size === 1 && selected.has('spoiler') &&
        !roof?.tent && !(roof?.time && roof.kind === 'tent')) return null
      const wheelJob = job?.phase === 'sport' || job?.phase === 'wheels'
      const sport = wheelJob ? job.phase === 'sport' : selected.has('sport')
      const ditch = progress('ditch')
      return {
        ...(sport
          ? sportPose(wheelJob ? job.time : sportDuration, !wheelJob || fittingPhase())
          : { wheels: progress('wheels') }),
        exchange: !!job?.outgoing,
        spoiler: progress('spoiler'),
        carrier: progress('carrier'),
        trailer: progress('trailer'),
        trailerJob: job?.id === 'trailer',
        roof: progress('roof'),
        grille: progress('grille'),
        guard: progress('guard'),
        ditch,
        // Expose the hinge bolts first. This uses the same clock on removal.
        hood: ease(ditch, 0, 0.09) * (1 - ease(ditch, 0.3, 0.41)),
        lit,
        shot,
        wheelJob,
      }
    },
    get caption() {
      if (job) {
        return caption(job.phase, job.time, progress(job.phase), fittingPhase(), lit)
      }
      if (selected.has('sport'))
        return 'Sport · 22″ gloss black wheels · 2-inch spacers'
      if (selected.has('wheels')) return '2-inch lift · BFGoodrich KO2 · 1-inch spacers'
      return ''
    },
    get rackState() {
      return job?.id === 'carrier' ? 'moving' : selected.has('carrier') ? 'loaded' : null
    },
  }
}
