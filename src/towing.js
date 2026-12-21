import { ease } from './rack.js'

// One powered 4-flat converter. Each side shares its stop and indicator
// circuit, so a flashing turn interrupts braking on just that side.
export function trailerSignals(on, drive, hazards, connected) {
  const light = (side) => Number(connected && (hazards || (on &&
    (drive?.blink === side || (!!drive?.braking && drive.signal !== side)))))
  return { running: Number(connected && on), left: light(1), right: light(-1) }
}

// Single axle with a hitch behind Pearl's rear axle. Integrate against
// signed distance (also in reverse), not frame rate or road speed alone.
export const ballX = 2.58
export const axle = 2.54
export function trailerMotion() {
  let previous, angle = 0, distance = 0
  return (car) => {
    const travel = car?.wheelDistance ?? car?.distance ?? 0
    const yaw = car?.yaw ?? 0
    const move = travel - (previous?.travel ?? travel)
    const delta = yaw - (previous?.yaw ?? yaw)
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
    if (!car || !previous || previous.car !== car || Math.abs(move) > 9) {
      angle = distance = 0
    } else {
      const n = Math.ceil(Math.abs(move) / 0.1 + Math.abs(turn) / 0.04)
      for (let i = 0; i < n; i++) {
        const lateral = (ballX - 1.345) * turn
        distance += (move * Math.cos(angle) - lateral * Math.sin(angle)) / n
        angle -= (turn + (move * Math.sin(angle) + lateral * Math.cos(angle)) / axle) / n
        angle = Math.min(1, Math.max(-1, angle))
      }
    }
    previous = car && { travel, yaw, car }
    return { yaw: angle, distance }
  }
}

// The standing door has a short approach shot, then slides over the
// ceiling. Reversing during travel retraces the same hinge positions.
export function trailerDoor(camera) {
  const pan = 0.92, roll = 1.68, duration = pan + roll
  let open = false, time = 0, origin, follow = false
  let brakeTime = 0
  const amount = () => ease(time, pan, duration)
  function frame() {
    if (!follow) return
    const t = ease(time, 0, pan)
    const delta = Math.PI - origin.azimuth
    camera.azimuth = origin.azimuth + Math.atan2(Math.sin(delta), Math.cos(delta)) * t
    camera.elevation = origin.elevation + (0.045 - origin.elevation) * t
    camera.zoom = origin.zoom + (1 - origin.zoom) * t
  }
  return {
    get open() { return open },
    get position() { return amount() },
    get focus() { return follow ? ease(time, 0, pan) : 0 },
    get busy() { return time !== (open ? duration : 0) },
    get testing() { return brakeTime > 0 },
    testBrakes() {
      brakeTime = brakeTime ? 0 : 3
      if (!time) Object.assign(camera, { azimuth: 2.19, elevation: 0.18, zoom: 1 })
    },
    clear() {
      time = brakeTime = 0
      open = follow = false
    },
    cancelLook() { follow = false },
    toggle(reduced, audio) {
      open = !open
      if (open && !time) {
        origin = { ...camera }
        follow = true
      }
      if (reduced) {
        time = open ? duration : 0
        frame()
        return
      }
      if (open) audio?.trailer('unlatch')
      if (time > pan) audio?.trailer('roll', open ? duration - time : time - pan)
    },
    step(dt, audio) {
      brakeTime = Math.max(0, brakeTime - dt)
      const target = open ? duration : 0
      if (target === time) return brakeTime > 0
      const before = time
      time = open ? Math.min(duration, time + dt) : Math.max(0, time - dt)
      if (before <= pan && time > pan) audio?.trailer('roll', roll)
      if (!open && before > pan && time <= pan) audio?.trailer('latch')
      if (open && time === duration) audio?.trailer('stop')
      frame()
      return time !== target || brakeTime > 0
    },
  }
}
