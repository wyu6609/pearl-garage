// The four door hinges rotate around the vertical axis. Hood and liftgate
// rotate around the transverse axis. Left is the US driver's side (+Z).
export const panels = {
  frontLeft: { label: 'Driver', pivot: [-0.826, 0, 0.825], axis: 'y', angle: -1.15 },
  frontRight: { label: 'Passenger', pivot: [-0.826, 0, -0.825], axis: 'y', angle: 1.15 },
  rearLeft: { label: 'Rear left', pivot: [0.22, 0, 0.822], axis: 'y', angle: -1.15 },
  rearRight: { label: 'Rear right', pivot: [0.22, 0, -0.822], axis: 'y', angle: 1.15 },
  hood: { label: 'Hood', pivot: [-1.059, 1.161, 0], axis: 'z', angle: -1.07 },
  hatch: { label: 'Liftgate', pivot: [1.69, 1.623, 0], axis: 'z', angle: 1.45 },
}
export const allPanels = Object.keys(panels)
export const doors = allPanels.filter((key) => panels[key].axis === 'y')
// Headlamps have inspection cameras but no hinges or open/closed state.
export const isHeadlamp = (view) => view === 'lampLeft' || view === 'lampRight'
// A seated look around is distinct from an exterior orbit. Clamp the
// input itself so reversing a drag at either stop immediately works.
const turn = (82 * Math.PI) / 180
export function constrainCabin(camera, preset, consoleView = false) {
  const limits =
    preset === 'driver'
      ? [2.1, 3.17, -0.53, 0.26]
      : preset === 'pedals'
        ? [-1.255, -0.355, -0.65, 0.18]
        : consoleView
          ? [-0.55, 0.55, -1.35, -0.6]
          : [-turn, turn, preset ? -0.72 : -1.06, preset ? 0.52 : 0.98]
  camera.azimuth = Math.min(limits[1], Math.max(limits[0], camera.azimuth))
  camera.elevation = Math.min(limits[3], Math.max(limits[2], camera.elevation))
}

export const cameras = {
  exterior: [0.64, 0.082],
  lampLeft: [0.52, 0.105],
  lampRight: [-0.52, 0.105],
  cabin: [-0.16, -0.393],
  hood: [0.015, 0.778],
  hatch: [Math.PI, 0.115],
  frontLeft: [1.804, 0.206],
  frontRight: [-1.804, 0.206],
  rearLeft: [1.8, 0.215],
  rearRight: [-1.8, 0.215],
}
export function createPanels(onMove = () => {}, rackState = () => 'empty') {
  const positions = {},
    targets = {},
    transitions = {}
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let rackTilt = 0

  // Use one reversible chain for the hitch and liftgate. In either direction
  // the door can only move while the loaded carrier is fully tipped away.
  function begin(key, start) {
    const open = targets[key]
    const hatch = key === 'hatch'
    const state = hatch && open ? rackState() : 'empty'
    if (state === 'moving') {
      transitions[key] = { waiting: true }
      return
    }
    const tilt =
      hatch && (open ? state === 'loaded' && rackTilt < 1 : !positions.hatch && rackTilt > 0)
    const from = tilt ? rackTilt : positions[key] || 0
    const to = Number(open)
    if (from === to) {
      delete transitions[key]
      return
    }
    const fullTravel = tilt ? 950 : hatch ? (open ? 1650 : 1550) : key === 'hood' ? 780 : 620
    const duration = fullTravel * Math.abs(to - from)
    transitions[key] = { from, to, start, duration, tilt }
    if (!tilt) onMove(key, open, motion.matches ? 0 : duration / 1000, from)
  }
  function set(key, open) {
    if (!!targets[key] === open) return
    targets[key] = open
    begin(key, performance.now())
  }
  function step(time) {
    let moving = false
    for (const key in transitions) {
      if (transitions[key].waiting) begin(key, time)
      while (transitions[key] && !transitions[key].waiting) {
        const { from, to, start, duration, tilt } = transitions[key]
        const t = motion.matches ? 1 : Math.max(0, Math.min(1, (time - start) / duration))
        const value = t === 1 ? to : from + (to - from) * t * t * (3 - 2 * t)
        if (tilt) rackTilt = value
        else positions[key] = value
        if (t < 1) break
        delete transitions[key]
        if (key === 'hatch') begin(key, start + duration)
      }
      if (transitions[key]) moving = true
    }
    return moving
  }
  return {
    positions,
    targets,
    set,
    step,
    // An instant fitting cannot wait for a moving liftgate to clear the hitch.
    closeImmediately(keys) {
      for (const key of keys) {
        delete transitions[key]
        positions[key] = 0
        targets[key] = false
        if (key === 'hatch') rackTilt = 0
      }
    },
    get rackTilt() {
      return rackTilt
    },
  }
}
