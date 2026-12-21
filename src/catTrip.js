import { meowDuration, meowMouth } from './catAudio.js'
import { ease } from './rack.js'

// Calls use the same clock as the four jaws. A delayed reply is part of the
// group, not a setTimeout that might fire after the driver leaves the page.
export function createCatTrip(speak, random = Math.random) {
  const state = { time: 0, index: 0, focus: 0, mouths: [0, 0, 0, 0], panic: 0, reduced: false }
  const calls = Array(4).fill(null)
  const queue = []
  let zoom = 0
  let selected = null
  let source = 'quiet'
  let fast = false
  let last = -1
  let next = Infinity
  let cooldown = 0

  function select(index) {
    selected = index
    if (index == null) return
    state.index = index
    // Avoid overlapping greetings if a visitor taps several carriers in succession.
    if (cooldown <= 0) {
      queue.length = 0
      queue.push({ index, delay: 0.14 })
      next = 13 + random() * 6
    }
  }

  function step(dt, { hatch, travelling, mph, quiet, reduced, inspecting, rack }) {
    state.reduced = reduced
    state.time += dt
    if (!inspecting) {
      selected = null
      zoom = 0
    }
    const target = selected == null ? 0 : 1
    const duration = rack ? 0.8 : 0.45
    zoom = reduced ? target : Math.max(0, Math.min(1, zoom + ((target ? 1 : -1) * dt) / duration))
    state.focus = ease(zoom)

    const mode = travelling ? 'trip' : hatch ? 'hatch' : 'quiet'
    if (mode !== source) {
      source = mode
      queue.length = 0
      calls.fill(null)
      next = hatch ? 0.68 : travelling ? 6 + 5 * random() : Infinity
      fast = false
      cooldown = 0
    }
    // Hysteresis avoids retriggering a chorus at the speed threshold.
    const speeding = mode === 'trip' && mph >= (fast ? 26 : 32)
    if (speeding !== fast) {
      fast = speeding
      queue.length = 0
      next = fast ? 0.28 : 8 + 6 * random()
    }
    const worry = travelling ? ease(mph, 23, 39) : 0
    state.panic += (worry - state.panic) * (1 - Math.exp(-dt * 4))
    cooldown -= dt
    if (!quiet) {
      next -= dt
      if (next <= 0 && !queue.length && cooldown <= 0) {
        const first = (last + 1 + Math.floor(random() * (last < 0 ? 4 : 3))) % 4
        const count = fast ? 2 + Math.floor(random() * 3) : random() < 0.45 ? 2 : 1
        const direction = random() < 0.5 ? 1 : 3
        let delay = 0
        for (let i = 0; i < count; i++) {
          queue.push({ index: (first + direction * i) % 4, delay })
          delay = fast ? 0.46 + 0.3 * random() : 0.96 + 0.44 * random()
        }
        next = fast ? 10 + 8 * random() : 17 + 15 * random()
      }
      if (queue.length && (queue[0].delay -= dt) <= 0) {
        const { index } = queue.shift()
        const panic = fast ? Math.max(0.6, state.panic) : 0
        calls[index] = { start: state.time, panic }
        cooldown = meowDuration(index, panic) + 0.35
        last = index
        speak(index, panic)
      }
    } else {
      // Leave room for driver dialogue. Never replay a backlog of replies.
      queue.length = 0
    }
    state.mouths.fill(0)
    for (const [index, call] of calls.entries()) {
      if (!call) continue
      const elapsed = state.time - call.start
      if (elapsed > meowDuration(index, call.panic)) calls[index] = null
      else if (!reduced) state.mouths[index] = meowMouth(index, call.panic, elapsed)
    }
    return state
  }

  return {
    select,
    step,
    get selected() {
      return selected
    },
  }
}
