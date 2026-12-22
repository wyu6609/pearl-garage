import { read, persist } from './storage.js'
import { normalizePaint } from './paint.js'

export const towable = hitch => hitch === 'trailer' || hitch === 'camper'
export const frontLights = ['ditch', 'grille', 'guard']
export const hasPlatform = roof => roof === 'rack' || roof === 'tent'

// A build stores paint and equipment. Cameras, passenger movements,
// open panels, plate text, and service data have independent lifetimes.
export function normalizeBuild(raw) {
  const b = raw ?? {}
  const roof = ['box', 'tent', 'rack'].includes(b.roof) ? b.roof : 'none'
  const hitch = ['bikes', 'spare'].includes(b.hitch) || towable(b.hitch) ? b.hitch : 'none'
  const sport = b.sport === true
  const lamps = Object.fromEntries(frontLights.map(id => [id, b[id] === true]))
  return {
    paint: normalizePaint(b.paint),
    spoiler: b.spoiler === true,
    sport,
    wheels: !sport && b.wheels === true,
    ...lamps,
    roof,
    hitch,
    lit: b.lit !== false || (!hasPlatform(roof) && !frontLights.some(id => lamps[id])),
    stowedBikes: hitch === 'spare' && b.stowedBikes === true,
  }
}

export const buildPresets = [
  { name: 'Original Pearl', build: normalizeBuild() },
  { name: 'Street Sport', build: normalizeBuild({ spoiler: true, sport: true }) },
  {
    name: 'Overland',
    build: normalizeBuild({ spoiler: true, wheels: true, ditch: true, grille: true, guard: true, roof: 'rack', hitch: 'spare' }),
  },
  { name: 'Weekend Explorer', build: normalizeBuild({ spoiler: true, roof: 'tent', hitch: 'bikes' }) },
]

export function sameBuild(a, b) {
  return Object.keys(a).every((key) => a[key] === b[key])
}

export function buildName({ saved, current }) {
  return [...saved, ...buildPresets].find((item) => sameBuild(current, item.build))?.name ?? 'Custom'
}

function cleanName(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
}

function nameTaken(saved, name) {
  return saved.some((item) => item.name.toLowerCase() === name.toLowerCase())
}

// The current setup is always independent of the named snapshots. Only
// explicit saves and replacements can change their equipment.
export function editSaved({ saved, current }, { action, target, name }) {
  const previous = saved.find((item) => item.name === target)
  if (action !== 'save' && !previous) return { error: 'This build is no longer saved.' }
  const others = saved.filter((item) => item !== previous)
  if (action === 'delete') return { saved: others }
  const title = action === 'replace' ? target : cleanName(name)
  if (!title || title.length > 32) return { error: 'Enter a name with 1 to 32 characters.' }
  const updating = action === 'rename' || action === 'replace'
  if (nameTaken(updating ? others : saved, title))
    return { error: 'That name is already in use.' }
  const build = action === 'rename' || action === 'duplicate' ? previous.build : current
  const item = { name: title, build }
  return {
    saved: updating
      ? saved.map((entry) => entry === previous ? item : entry)
      : [item, ...saved],
  }
}

export function readLibrary(raw) {
  const saved = []
  for (const entry of Array.isArray(raw?.saved) ? raw.saved : []) {
    const name = cleanName(entry?.name)
    if (!name || name.length > 32 || nameTaken(saved, name)) continue
    if (!entry.build || typeof entry.build !== 'object' || Array.isArray(entry.build)) continue
    saved.push({ name, build: normalizeBuild(entry.build) })
  }
  // Show the installation sequence unless the saved switch is on.
  const instant = raw?.instant === true
  return { current: normalizeBuild(raw?.current), saved, instant }
}

// With storage blocked or full, retain changes across in-app navigation and
// tell the driver that refreshing will discard the session.
export function createBuildStore(load = read, write = persist) {
  let temporary
  function open() {
    return temporary ?? readLibrary(load('builds', null))
  }
  function save(changes) {
    const { current, instant, saved } = { ...open(), ...changes }
    const library = { current, instant, saved }
    temporary = write('builds', library) ? null : { ...library, temporary: true }
    return temporary ?? library
  }
  return { open, save }
}

export const buildStore = createBuildStore()
