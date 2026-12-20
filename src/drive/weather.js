// The local clock controls sunlight. Weather has its own random stream
// and uses the trip clock, so a pause freezes the forecast and rainfall.
const forecasts = [
  { name: 'Clear', weight: 4, cloud: 0, rain: 0, mist: 0 },
  { name: 'Overcast', weight: 2, cloud: 1, rain: 0, mist: 0 },
  { name: 'Rain', weight: 3, cloud: 1, rain: 1, mist: 0 },
  { name: 'Fog', weight: 1, cloud: 0.77, rain: 0, mist: 1 },
]
const transition = 14
const mix = (a, b, t) => a + (b - a) * t
function smooth(t) {
  t = Math.max(0, Math.min(1, t))
  return t * t * (3 - 2 * t)
}

function localSky(state, timestamp) {
  const now = new Date(timestamp)
  const h = now.getHours(),
    m = now.getMinutes()
  const hour = h + m / 60 + now.getSeconds() / 3600
  state.hour = hour
  state.morning = h < 12
  state.localTime =
    (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (state.morning ? ' AM' : ' PM')
  state.night = 1 - smooth(hour - 5.5) + smooth(hour - 17.5)
  state.twilight = 4 * state.night * (1 - state.night)
  state.sample = Math.floor(timestamp / 1000)
}

function random(state) {
  state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0
  return state.seed / 4294967296
}

function choose(value, previous) {
  let total = 0
  for (const f of forecasts) if (f.name !== previous?.name) total += f.weight
  let pick = value * total
  for (const f of forecasts) {
    if (f.name === previous?.name) continue
    pick -= f.weight
    if (pick < 0) return f
  }
}

export function createConditions(timestamp = Date.now(), roll = Math.random()) {
  const current = choose(roll)
  const state = { seed: Math.floor(roll * 4294967296), current, next: current, changeAt: 0 }
  localSky(state, timestamp)
  updateConditions(state, 0, timestamp)
  return state
}

export function updateConditions(state, elapsed, timestamp = Date.now()) {
  if (state.sample !== Math.floor(timestamp / 1000)) localSky(state, timestamp)
  // At highway playback speed this is roughly 65-100 seconds between
  // changes. Pick a different sky and blend it in over about ten seconds.
  while (elapsed >= state.changeAt) {
    state.current = state.next
    state.next = choose(random(state), state.current)
    state.changeAt += 90 + 50 * random(state)
  }
  const t = smooth(1 - (state.changeAt - elapsed) / transition)
  const { current, next } = state
  state.weather = (t < 0.5 ? current : next).name
  state.cloud = mix(current.cloud, next.cloud, t)
  state.rain = mix(current.rain, next.rain, t)
  state.mist = mix(current.mist, next.mist, t)
}
