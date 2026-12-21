import { garageBase } from '../routes.js'
import { ease } from '../rack.js'
import { engineMix } from './trip.js'
import { highwayLimitMph } from './route.js'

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
  const road = gain(0, master)
  const outside = filter('lowpass', 5500, 0, road)
  const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1
  function loop(buffer, destination, offset = 0, padding = 0) {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    if (padding) {
      source.loopStart = padding
      source.loopEnd = buffer.duration - padding
    }
    source.connect(destination)
    source.start(0, offset + padding)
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
  // A low wash of idling traffic stays audible through a red light.
  const city = gain(0, outside)
  band(107, 1.8, 0.14, pan(0.48, city))
  band(176, 1.9, 0.09, pan(-0.55, city))
  band(540, 1.2, 0.021, city)
  // Leave the slow electric roll quiet. The engine fades independently
  // of the moving road so selecting Drive or Park never plays a tone.
  const engine = gain(0, master)
  const intake = filter('lowpass', 710, 0, engine)
  async function recording(file) {
    const response = await fetch(garageBase + 'audio/' + file, {
      signal: controller.signal,
    })
    if (!response.ok) throw Error('Missing recording ' + file)
    return ctx.decodeAudioData(await response.arrayBuffer())
  }
  let idle
  recording('idle.mp3?mix=2')
    .then((buffer) => {
      if (!disposed) idle = loop(buffer, intake)
    })
    .catch(() => {
      if (!disposed) onError()
    })

  // Preload once on entering Free Drive. Keep one fixed-pitch loop behind
  // the exterior filter so the same sound is muffled inside the cabin.
  let speaker,
    loading = false,
    requested,
    playing = 0
  function mixReverse() {
    if (!speaker || playing === requested) return
    playing = requested
    speaker.gain.setTargetAtTime(playing, ctx.currentTime, playing ? 0.067 : 0.032)
  }
  function reverseSound(inReverse, cabin) {
    const previous = requested
    requested = inReverse ? (cabin ? 0.108 : 0.15) : 0
    if (speaker) return mixReverse()
    const enteredReverse = inReverse && previous === 0
    if (loading || (previous !== undefined && !enteredReverse)) return
    loading = true
    recording('reverse.wav')
      .then((buffer) => {
        if (disposed) return
        speaker = gain(0, outside)
        // 125 ms of wrapped audio on both ends protects the seam when
        // decoding to the device's sample rate.
        loop(buffer, speaker, 0, 0.125)
        mixReverse()
      })
      .catch(() => {
        // A missing warning track must not disable the engine or voices.
        // Retry on the next shift to R, never every animation frame.
        loading = false
      })
  }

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
    voice.volume.setTargetAtTime(strength * ease(Math.abs(closest.speed), 0, 7), now, 0.034)
    voice.pan.setTargetAtTime(0.83 * direction, now, 0.04)
    voice.spray.setTargetAtTime(((920 + 320 * near) * doppler) / size, now, 0.035)
    voice.body.setTargetAtTime((215 * doppler) / size, now, 0.035)
  }

  // Front and rear tires can meet a joint only 75 ms apart at 80 mph.
  // Give each axle its own envelope so the second hit never cuts the
  // first one off mid-wave. Both taps share the same low road rumble.
  const axles = [gain(0, road), gain(0, road)]
  const joint = filter('lowpass', 285, 0, axles[0])
  joint.connect(axles[1])
  band(85, 1.5, 0.86, joint)
  band(205, 0.85, 0.18, joint)
  function pulse(node, t, peak, rise, tail) {
    const level = node.gain
    level.setValueAtTime(0, t)
    level.linearRampToValueAtTime(peak, t + rise)
    level.exponentialRampToValueAtTime(0.0001, t + tail)
    level.linearRampToValueAtTime(0, t + tail + 0.01)
  }
  let nextJoint
  function bump(distance, velocity, now) {
    nextJoint ??= distance + 45 + Math.random() * 55
    if (distance < nextJoint || velocity < 6) return
    nextJoint = distance + 110 + Math.random() * 165
    const strength = ((0.46 + Math.random() * 0.46) * velocity) / (highwayLimitMph * 0.44704)
    pulse(axles[0], now, strength, 0.018, 0.148)
    pulse(axles[1], now + 2.69 / velocity, strength * 0.76, 0.018, 0.148)
  }

  // The dash relay is inside the cabin. Ease in one soft pulse per
  // flash rather than snapping the gain open on both signal edges.
  const relay = gain(0, road)
  band(690, 2.4, 1, relay)
  let revealing = true,
    last = -1,
    lit = false,
    rollingElectric = true
  function update(drive, camera, roadLevel) {
    if (!active || disposed) return
    const { mph, distance, elapsed, preset, blink, load: acceleration, intro, conditions } = drive
    const cabin = preset === 'cabin' || preset === 'driver' || preset === 'pedals'
    // Gear changes and Reset can arrive before the next road audio tick.
    // Keep the speaker on while stopped in R, even with the pedal released.
    if (drive.free) reverseSound(drive.gear === 'R', cabin)
    // The electric transition and the final stop take priority over
    // throttling the more expensive passing-car audio updates.
    const gas = engineMix(drive)
    if (elapsed === last || (mph > 0 && elapsed - last < 1 / 40 && rollingElectric === (gas === 0)))
      return
    rollingElectric = gas === 0
    last = elapsed
    const now = ctx.currentTime
    // Bring in passing cars and the road as the gray grid disappears.
    if (intro || revealing) {
      revealing = !!intro
      road.gain.setTargetAtTime(roadLevel, now, 0.045)
    }
    const speed = mph / highwayLimitMph
    const load =
      !drive.free && elapsed < 7.5 && !drive.braking
        ? Math.sin(Math.PI * speed)
        : Math.max(-0.45, acceleration / 3)
    if (idle) {
      idle.playbackRate.setTargetAtTime(
        (1200 + 340 * speed + 980 * load + 28 * Math.sin(elapsed * 0.91)) / 1110,
        now,
        0.22,
      )
      const level = (cabin ? 0.48 : 0.67) + 0.35 * load
      // A short power ramp absorbs the pedal change at the end of braking.
      engine.gain.setTargetAtTime(level * Math.sin((gas * Math.PI) / 2), now, gas ? 0.16 : 0.065)
    }
    if (!roadLevel) return
    if (blink && !lit && cabin) pulse(relay, now, 0.062, 0.012, 0.078)
    lit = !!blink
    const tunnel = drive.cover ?? 0
    outside.frequency.setTargetAtTime((cabin ? 930 : 5500) * (1 - 0.4 * tunnel), now, 0.09)
    const bustle = drive.routeLabel === 'Midtown' ? 0.86 + 0.14 * Math.sin(1.3 * elapsed) : 0
    city.gain.setTargetAtTime(bustle, now, 0.82)
    shower.gain.setTargetAtTime(conditions.rain * (1 - tunnel) * (0.45 + 0.55 * speed), now, 0.18)
    tires.gain.setTargetAtTime(
      speed * (0.89 + 0.45 * tunnel + 0.07 * Math.sin(distance * 0.17)),
      now,
      0.1,
    )
    air.gain.setTargetAtTime(speed ** 2 * (cabin ? 0.35 : 0.8), now, 0.1)
    const velocity = mph * 0.44704
    for (const voice of voices) pass(voice, camera, velocity, now)
    if (!drive.free) bump(distance, velocity, now)
  }
  function fade(volume, duration) {
    const now = ctx.currentTime
    const current = master.gain.value
    master.gain.cancelScheduledValues(now)
    master.gain.setValueAtTime(current, now)
    master.gain.linearRampToValueAtTime(volume, now + duration)
  }
  function setActive(enabled, keepContext = false) {
    if (disposed || active === enabled) return
    active = enabled
    clearTimeout(suspension)
    if (active) {
      last = -1
      ctx.resume().catch(() => {
        if (!disposed && active) onError()
      })
      fade(0.82, 0.15)
    } else {
      fade(0, 0.035)
      for (const node of [...axles, relay]) {
        const level = node.gain
        const now = ctx.currentTime
        const current = level.value
        level.cancelScheduledValues(now)
        level.setValueAtTime(current, now)
        level.linearRampToValueAtTime(0, now + 0.02)
      }
      // Crash lab cues use this context while the road mix is silent.
      if (!keepContext) suspension = setTimeout(() => ctx.suspend().catch(() => {}), 55)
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
    road.gain.setTargetAtTime(0, ctx.currentTime, 0.015)
  }
  return { update, setActive, silenceRoad, close }
}
