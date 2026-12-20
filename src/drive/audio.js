import { roadMix } from './entrance.js'

// The Drive click unlocks the same context that plays the greeting. The
// highway mix has its own output and sources so it can be retired on Park.
export function createDriveAudio(lanes, onError, ctx) {
  const sources = []
  const controller = new AbortController()
  let active,
    disposed = false,
    suspension
  const gain = (volume, destination) => {
    const node = ctx.createGain()
    node.gain.value = volume
    node.connect(destination)
    return node
  }
  const filter = (type, hz, q, destination) => {
    const node = ctx.createBiquadFilter()
    node.type = type
    node.frequency.value = hz
    node.Q.value = q
    node.connect(destination)
    return node
  }
  const master = gain(0, ctx.destination)
  const outside = filter('lowpass', 5500, 0, master)
  const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1
  function loop(buffer, destination, offset = 0) {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.connect(destination)
    source.start(0, offset)
    sources.push(source)
    return source
  }
  function pan(value, destination) {
    const p = ctx.createStereoPanner()
    p.pan.value = value
    p.connect(destination)
    return p
  }
  function band(hz, q, level, destination) {
    const node = filter('bandpass', hz, q, gain(level, destination))
    loop(noise, node, Math.random() * noise.duration)
    return node.frequency
  }

  // Filter independent left/right tire textures through the cabin together.
  const tires = gain(0, outside)
  const air = gain(0, outside)
  // Reuse the existing road noise buffer for wet tires and a softer roof hiss.
  const shower = gain(0, outside)
  band(2550, 0.75, 0.067, shower)
  band(620, 1.2, 0.072, shower)
  for (const side of [-0.68, 0.68]) {
    const tread = pan(side, tires)
    band(116, 0.85, 0.25, tread)
    band(625, 1.15, 0.067, tread)
    band(1180, 0.6, 0.051, pan(side, air))
  }
  // A very soft electric motor during pull-away. Pitch the existing four-
  // cylinder recording up under load, then back down as the e-CVT settles.
  const motor = ctx.createOscillator()
  const electric = gain(0, master)
  motor.connect(electric)
  motor.start()
  sources.push(motor)
  const engine = gain(0, master)
  const intake = filter('lowpass', 710, 0, engine)
  let idle
  fetch(import.meta.env.BASE_URL + 'audio/idle.mp3?mix=2', { signal: controller.signal })
    .then((r) => {
      if (!r.ok) throw Error('Missing engine recording')
      return r.arrayBuffer()
    })
    .then((data) => ctx.decodeAudioData(data))
    .then((buffer) => {
      if (!disposed) idle = loop(buffer, intake)
    })
    .catch(() => {
      if (!disposed) onError()
    })

  // Fixed cost even after thousands of overtakes. Track the nearest car in
  // each lane. Attenuation falls to zero before the next slot takes over.
  const voices = lanes.map((lane) => {
    const panner = pan(0, outside)
    const bus = gain(0, panner)
    return {
      lane,
      pan: panner.pan,
      volume: bus.gain,
      spray: band(960, 0.9, 0.27, bus),
      body: band(235, 2.6, 0.55, bus),
    }
  })
  function pass(voice, camera, velocity, now) {
    const ear = camera.position
    let closest,
      dx = 17
    for (const spot of voice.lane) {
      if (!spot.car?.visible || spot.y > 4 || Math.abs(spot.car.position.z - ear.z) > 20) continue
      const x = spot.car.position.x - ear.x
      if (Math.abs(x) < Math.abs(dx)) {
        closest = spot
        dx = x
      }
    }
    if (!closest) {
      voice.volume.setTargetAtTime(0, now, 0.055)
      return
    }
    const dz = closest.car.position.z - ear.z
    const range = Math.hypot(dx, dz, 2)
    const right = camera.matrixWorld.elements
    const direction = (dx * right[0] + dz * right[2]) / range
    const radial = ((velocity - closest.speed) * dx) / range
    const doppler = 343 / (343 + radial)
    const size = Math.min(1.3, closest.car.userData.radius / 0.337)
    const near = 1 - (dx / 17) ** 2
    const strength = near * near * Math.min(1.18, 5.8 / range) * size
    voice.volume.setTargetAtTime(strength, now, 0.034)
    voice.pan.setTargetAtTime(0.83 * direction, now, 0.04)
    voice.spray.setTargetAtTime(((920 + 320 * near) * doppler) / size, now, 0.035)
    voice.body.setTargetAtTime((215 * doppler) / size, now, 0.035)
  }

  // Two damped impacts across a pavement joint, separated by the wheelbase.
  const impact = gain(0, master)
  band(85, 1.5, 1.45, impact)
  band(350, 0.85, 0.32, impact)
  let nextJoint
  function bump(distance, velocity, now) {
    nextJoint ??= distance + 45 + Math.random() * 55
    if (distance < nextJoint || velocity < 6) return
    nextJoint = distance + 110 + Math.random() * 165
    const strength = ((0.46 + Math.random() * 0.46) * velocity) / 22.352
    for (const axle of [0, 1]) {
      const t = now + (axle * 2.69) / velocity
      impact.gain.setValueAtTime(0, t)
      impact.gain.linearRampToValueAtTime(strength * (axle ? 0.76 : 1), t + 0.006)
      impact.gain.exponentialRampToValueAtTime(0.0001, t + 0.114)
    }
  }

  // Relay click on both edges, quieter outside the cabin. Keep one filtered
  // noise source rather than scheduling a new sample on every flash.
  const relay = gain(0, master)
  const pitch = band(1350, 3.5, 1, relay)
  let revealing = true,
    last = -1,
    lit = false
  function update(
    { mph, distance, elapsed, preset, blink, load: acceleration, intro, conditions },
    camera,
  ) {
    if (!active || disposed || elapsed - last < 1 / 40) return
    last = elapsed
    const now = ctx.currentTime
    // Bring in passing cars and the road as the gray grid disappears.
    if (intro || revealing) {
      revealing = !!intro
      master.gain.setTargetAtTime(
        intro ? 0.82 * roadMix(intro.time, intro.parking) : 0.82,
        now,
        0.045,
      )
    }
    const speed = mph / 50
    const load = elapsed < 7.5 ? Math.sin(Math.PI * speed) : Math.max(-0.45, acceleration / 3)
    const cabin = preset === 'cabin' || preset === 'driver' || preset === 'pedals'
    if (lit !== !!blink) {
      lit = !!blink
      pitch.value = lit ? 1450 : 980
      relay.gain.setValueAtTime(cabin ? 0.38 : 0.17, now)
      relay.gain.exponentialRampToValueAtTime(0.0001, now + 0.057)
    }
    outside.frequency.setTargetAtTime(cabin ? 930 : 5500, now, 0.09)
    shower.gain.setTargetAtTime(conditions.rain * (0.45 + 0.55 * speed), now, 0.18)
    tires.gain.setTargetAtTime(speed * (0.89 + 0.07 * Math.sin(distance * 0.17)), now, 0.1)
    air.gain.setTargetAtTime(speed ** 2 * (cabin ? 0.35 : 0.8), now, 0.1)
    motor.frequency.setTargetAtTime(320 + mph * 9, now, 0.12)
    electric.gain.setTargetAtTime(0.0035 * Math.max(0, 1 - mph / 18), now, 0.16)
    if (idle) {
      idle.playbackRate.setTargetAtTime(
        (1200 + 340 * speed + 980 * load + 28 * Math.sin(elapsed * 0.91)) / 1110,
        now,
        0.22,
      )
      engine.gain.setTargetAtTime(mph < 10 ? 0 : (cabin ? 0.48 : 0.67) + 0.35 * load, now, 0.19)
    }
    const velocity = mph * 0.44704
    for (const voice of voices) pass(voice, camera, velocity, now)
    bump(distance, velocity, now)
  }
  function fade(volume, duration) {
    const now = ctx.currentTime
    const current = master.gain.value
    master.gain.cancelScheduledValues(now)
    master.gain.setValueAtTime(current, now)
    master.gain.linearRampToValueAtTime(volume, now + duration)
  }
  function setActive(enabled) {
    if (disposed || active === enabled) return
    active = enabled
    clearTimeout(suspension)
    if (active) {
      last = -1
      ctx.resume().catch(() => {
        if (!disposed && active) onError()
      })
      if (!revealing) fade(0.82, 0.15)
    } else {
      fade(0, 0.035)
      impact.gain.cancelScheduledValues(ctx.currentTime)
      impact.gain.value = 0
      suspension = setTimeout(() => ctx.suspend().catch(() => {}), 55)
    }
  }
  function close() {
    if (disposed) return
    disposed = true
    clearTimeout(suspension)
    controller.abort()
    fade(0, 0.025)
    for (const source of sources) source.stop(ctx.currentTime + 0.03)
    setTimeout(() => master.disconnect(), 40)
  }
  // The last frame of pavement can disappear between two audio updates.
  function silenceRoad() {
    revealing = true
    fade(0, 0.06)
  }
  return { update, setActive, silenceRoad, close }
}
