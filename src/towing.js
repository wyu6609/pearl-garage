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

// Independent reversible clocks for the roll-up door or galley hatch
// and the camper doors. The newest shot blends over the previous one.
export function trailerDoor(camera) {
  const pan = 0.92, roll = 1.68, duration = pan + roll
  let open = false, time = 0, origin, follow = false
  let brakeTime = 0, cabinTime = 0, cabinOpen = false, camper = false
  let sideView = false, sideFirst = false
  const cabinEnd = 1.72
  const cabinPan = 0.76
  const amount = () => ease(time, pan, duration)
  const rear = () => follow ? ease(time, 0, pan) : 0
  const side = () => sideView ? ease(cabinTime, 0, cabinPan) : 0
  const rearWeight = () => rear() * (sideFirst ? 1 - side() : 1)
  const sideWeight = () => side() * (sideFirst ? 1 : 1 - rear())
  function approach(cabin) {
    if (!rear() && !side()) origin = { ...camera }
    sideFirst = cabin
    if (cabin) sideView = true
    else follow = true
  }
  function frame() {
    if (!follow && !sideView) return
    const a = rearWeight(), b = sideWeight()
    const delta = Math.PI - origin.azimuth
    const back = Math.atan2(Math.sin(delta), Math.cos(delta))
    const flank = back - Math.sign(back || 1) * (Math.PI - 1.97)
    camera.azimuth = origin.azimuth + back * a + flank * b
    camera.elevation = origin.elevation + ((camper ? 0.16 : 0.045) - origin.elevation) * a
      + (0.138 - origin.elevation) * b
    camera.zoom = origin.zoom + (1 - origin.zoom) * (a + b)
    if (!time && !open) follow = false
    if (!cabinTime && !cabinOpen) sideView = false
  }
  return {
    get open() { return open },
    get position() { return amount() },
    get focus() { return rearWeight() },
    get cabinOpen() { return cabinOpen },
    get cabinPosition() { return ease(cabinTime, cabinPan, cabinEnd) },
    get sideFocus() { return sideWeight() },
    get busy() { return time !== (open ? duration : 0) || cabinTime !== (cabinOpen ? cabinEnd : 0) },
    get testing() { return brakeTime > 0 },
    testBrakes() {
      brakeTime = brakeTime ? 0 : 3
      if (!time || camper) {
        follow = sideView = false
        Object.assign(camera, { azimuth: 2.19, elevation: 0.18, zoom: 1 })
      }
    },
    clear() {
      time = brakeTime = cabinTime = 0
      open = follow = cabinOpen = sideView = camper = false
    },
    cancelLook() { follow = sideView = false },
    toggle(reduced, audio, camping = false, side = false) {
      camper = camping
      if (side) {
        cabinOpen = !cabinOpen
        if (cabinOpen && !cabinTime) approach(true)
        if (reduced) {
          cabinTime = cabinOpen ? cabinEnd : 0
          frame()
        } else if (cabinOpen) audio?.trailer('unlatch')
        return
      }
      open = !open
      if (open && !time) approach(false)
      if (reduced) {
        time = open ? duration : 0
        frame()
        return
      }
      if (open) audio?.trailer('unlatch')
      if (!camper && time > pan) audio?.trailer('roll', open ? duration - time : time - pan)
    },
    step(dt, audio) {
      brakeTime = Math.max(0, brakeTime - dt)
      const target = open ? duration : 0
      const cabinTarget = cabinOpen ? cabinEnd : 0
      if (cabinTarget !== cabinTime) {
        const before = cabinTime
        cabinTime = cabinOpen ? Math.min(cabinEnd, cabinTime + dt) : Math.max(0, cabinTime - dt)
        if (!cabinOpen && before > cabinPan && cabinTime <= cabinPan) audio?.trailer('latch')
        if (sideView && target === time) frame()
      }
      const active = cabinTime !== cabinTarget || brakeTime > 0
      if (target === time) return active
      const before = time
      time = open ? Math.min(duration, time + dt) : Math.max(0, time - dt)
      if (!camper && before <= pan && time > pan) audio?.trailer('roll', roll)
      if (!open && before > pan && time <= pan) audio?.trailer('latch')
      if (!camper && open && time === duration) audio?.trailer('stop')
      frame()
      return time !== target || active
    },
  }
}
