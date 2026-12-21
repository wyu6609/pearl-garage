import {
  approachLength as cityExit,
  bridgeAt,
  centralAt,
  coneyAt,
  downtownAt,
  exitAt,
  harborEnd,
  harborStart,
  jerseyAt,
  junctions,
  meadowsAt,
  mergeAt,
  narrowsAt,
  narrowsEnd,
  onRampAt,
  palisadesAt,
  parkwayAt,
  portAt,
  routeLength,
  shoreAt,
  suburbsAt,
  tunnelAt,
  turnAt,
  walkAt,
} from './route.js'
import { tourZ, turns } from './tour.js'
import { ease } from '../rack.js'
import { freeMapFrame } from '../freeDrive.js'
import { drawFreeNavigation } from './freeNavigation.js'

// The trip odometer is the map's position source. The head unit stays
// usable offline, including in the tunnel and on a second lap.
const park = cityExit + centralAt
const tunnel = cityExit + tunnelAt
const nj = cityExit + jerseyAt
const waterfront = cityExit + walkAt
const blocks = cityExit + turnAt
const merge = cityExit + mergeAt
const split = cityExit + exitAt
const ramp = cityExit + onRampAt
const coastline = [
  [narrowsEnd, parkwayAt, 92, 'water'],
  [parkwayAt + 980, parkwayAt + 1630, 65, 'green'],
  [park, tunnel - 50, 61, 'green'],
  [waterfront, blocks, 79, 'water'],
  [shoreAt, shoreAt + 2450, 86, 'water'],
  [portAt, portAt + 1070, 130, 'water'],
  [meadowsAt, meadowsAt + 2260, 158, 'green'],
  [palisadesAt, palisadesAt + 3400, 115, 'water'],
]

// Map cues are keyed to the same station numbers as the signs, ramps,
// traffic signals and bridges. The second column names the arriving road.
const approach = [
  [0, 'I-80 W'],
  [harborStart, 'NY Harbor'],
  [narrowsAt, 'Verrazzano Br'],
  [narrowsEnd, 'Belt Pkwy'],
  [coneyAt, 'Coney Island'],
  [parkwayAt, 'Ocean Pkwy'],
  [parkwayAt + 1050, 'Prospect Park'],
  [parkwayAt + 1630, 'Brooklyn Heights'],
  [bridgeAt - 365, 'Brooklyn Br'],
  [harborEnd, 'Lower Manhattan'],
  [downtownAt, 'One World Trade'],
]
const downtown = [
  [split, 'Midtown', 'exit'],
  [park, 'Central Park S'],
  [park + 970, 'Columbus Circle'],
  [tunnel, 'Holland Tunnel'],
  [nj, 'Jersey City'],
  [waterfront, 'Exchange Place'],
  [waterfront + 680, 'Liberty State Park'],
  [blocks, 'Jersey City'],
  ...turns.map(({ at, direction }) => [
    blocks + at,
    direction > 0 ? 'Left turn' : 'Right turn',
    direction > 0 ? 'left' : 'right',
  ]),
  [cityExit + suburbsAt, 'Westfield'],
  [ramp, 'I-80 ramp'],
  [merge, 'I-80 W', 'merge'],
]
const highway = [
  [shoreAt, 'Sandy Hook'],
  [shoreAt + 1110, 'Jersey Shore'],
  [shoreAt + 2450, 'NJ Turnpike'],
  [portAt, 'Port Newark'],
  [portAt + 1100, 'Newark Airport'],
  [portAt + 2300, 'NJ Turnpike'],
  [meadowsAt, 'Meadowlands'],
  [meadowsAt + 2450, 'Fort Lee'],
  [palisadesAt, 'Palisades'],
  [palisadesAt + 3400, 'I-80 W'],
  [routeLength + harborStart, 'NY Harbor'],
]
const guided = [...approach, ...downtown, ...highway]
const bypass = [...approach, [cityExit, 'I-80 W'], ...highway]
const lap = (d) => ((d % routeLength) + routeLength) % routeLength

export function guidance(drive) {
  const s = lap(drive.distance)
  // Traffic can keep Pearl on the expressway on a later lap. Retain the
  // ramp behind her just after merging so the map doesn't jump.
  const local =
    !!drive.tour ||
    s < cityExit ||
    (s >= merge && drive.lastCityLap === Math.floor(drive.distance / routeLength))
  const steps = local ? guided : bypass
  const index = steps.findIndex(([at]) => at > s)
  const [at, name, action = 'straight'] = steps[index]
  const current = steps[index - 1]
  const bend = turns.find((t) => Math.abs(s - blocks - t.at) < 19)
  const active = bend && drive.turnLight?.at === bend.at
  const next = active ? bend.name : name
  const remaining = active ? Math.max(0, blocks + bend.at - s) : at - s
  const feet = remaining / 0.3048
  const distance =
    feet < 40
      ? 'Now'
      : feet < 1000
        ? Math.round(feet / 10) * 10 + ' ft'
        : (feet / 5280).toFixed(1) + ' mi'
  const street = ['left', 'right'].includes(current[2]) ? 'Jersey City' : current[1]
  return {
    s,
    local,
    street,
    next,
    distance,
    action: active ? (bend.direction > 0 ? 'left' : 'right') : action,
    light: active ? (drive.turnLight.green ? 'Go' : 'Stop') : null,
  }
}

const nightMode = (d) => d.conditions.night > 0.45 || d.cover > 0.55
export function navigationFrame(d) {
  if (d.free) return freeMapFrame(d)
  // Stay below ten texture uploads a second. At a standstill only the
  // signal, lighting or clock can invalidate the screen.
  const tick = d.speed ? Math.floor(d.elapsed * (d.reduced ? 3 : 8)) : 'stop' + d.distance
  return tick + '/' + nightMode(d) + '/' + (d.turnLight?.green ?? '-')
}

const day = {
  land: '#e8e6df',
  road: '#ffffff',
  rim: '#cdcac3',
  water: '#93d8f3',
  green: '#acd8a3',
  block: '#d9d6cf',
  highway: '#ffe099',
  past: '#93a7bc',
  route: '#1461ed',
  edge: '#0d42b2',
  panel: '#123840',
}
const night = {
  land: '#202b40',
  road: '#495a73',
  rim: '#162337',
  water: '#0a4368',
  green: '#20534d',
  block: '#2c394e',
  highway: '#827460',
  past: '#647891',
  route: '#37b9ff',
  edge: '#095aa4',
  panel: '#10383e',
}

// A rolling vector street map, in metres. Curve the otherwise straight
// highway gently on the diagram, keeping the real avenue bends and lane
// offsets. The shape and the street grid repeat at the same point as Drive.
function roadX(s, local) {
  const a = (2 * Math.PI * s) / routeLength
  const cityWeight = ease(s, cityExit - 360, cityExit - 80) * (1 - ease(s, merge + 45, merge + 370))
  const bend = 53 * Math.sin(18 * a + 0.6) + 19 * Math.sin(46 * a - 1.3)
  return (1 - cityWeight) * bend - (local ? tourZ(s - cityExit) : 0)
}

function streets(ctx, g, colors, scale) {
  const { s, local } = g
  const color = colors
  const low = s - 620,
    high = s + 620
  const stroke = (style, width) => {
    ctx.strokeStyle = style
    ctx.lineWidth = width
    ctx.stroke()
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  // Vary the length and orientation of blocks across the visible area.
  // All layouts stay anchored to the ground as the vehicle advances.
  ctx.save()
  ctx.translate(0, s)
  const chunk = 420
  for (let row = Math.floor(low / chunk); row <= Math.floor(high / chunk); row++) {
    const y = -row * chunk
    const loopRow = ((row % 74) + 74) % 74
    const urban = loopRow >= 7 && loopRow <= 29
    const w = urban ? 78 : 115
    const h = urban ? 70 : 105
    const tilt = 0.12 + 0.19 * Math.sin(loopRow * 2.33)
    ctx.save()
    ctx.beginPath()
    ctx.rect(-850, y - chunk, 1700, chunk)
    ctx.clip()
    ctx.translate(0, y)
    ctx.rotate(tilt)
    ctx.beginPath()
    for (let x = -7; x <= 7; x++) {
      for (let k = -4; k <= (urban ? 10 : 8); k++) {
        const px = w * x + 31,
          py = -k * h
        const lot = Math.abs(29 * x + 43 * k + loopRow * 13) % 23
        if (lot < (urban ? 2 : 6)) {
          ctx.fillStyle = color.green
          ctx.fillRect(px, py, w, h)
        } else {
          ctx.fillStyle = color.block
          ctx.fillRect(px + 13, py + 11, w - 26, h * 0.34)
          ctx.fillRect(px + 13, py + h * 0.61, w * 0.42, h * 0.23)
        }
        ctx.rect(px, py, w, h)
      }
    }
    stroke(color.rim, 10)
    stroke(color.road, 7)
    ctx.restore()
  }
  for (const [from, to, offset, key] of coastline) {
    if (high < from || low > to) continue
    ctx.fillStyle = color[key]
    ctx.beginPath()
    ctx.moveTo(900, -from)
    for (let t = from; t <= to; t += 30)
      ctx.lineTo(roadX(t, true) + offset + 11 * Math.sin(t / 54) + 5 * Math.cos(t / 23), -t)
    ctx.lineTo(900, -to)
    ctx.fill()
  }
  for (const [from, to] of [
    [harborStart, narrowsEnd],
    [bridgeAt - 365, harborEnd],
    [tunnel, nj],
  ]) {
    if (high < from || low > to) continue
    ctx.fillStyle = color.water
    ctx.beginPath()
    for (const dir of [1, -1]) {
      for (let i = -18; i <= 18; i++) {
        const x = dir * i * 44
        ctx.lineTo(x, -(dir > 0 ? from : to) + x * 0.13 + 9 * Math.sin(x * 0.04))
      }
    }
    ctx.fill()
  }
  // Both legs of each junction and the highway's entrance/exit ramps.
  for (const { at } of junctions) {
    const center = at + Math.round((s - at) / routeLength) * routeLength
    if (Math.abs(s - center) > 610) continue
    const x = roadX(center, false)
    ctx.beginPath()
    ctx.moveTo(x - 670, -center + 102)
    ctx.lineTo(x + 670, -center - 102)
    for (const side of [-1, 1]) {
      const t = center + side * 180
      ctx.moveTo(roadX(t, false), -t)
      ctx.bezierCurveTo(
        x + 40,
        -center - side * 70,
        x + 88,
        -center - side * 66,
        x + 88,
        -center - 14,
      )
      ctx.moveTo(x, -center - side * 77)
      ctx.bezierCurveTo(x - 97, -center - side * 155, x - 108, -center + 47, x, -center)
    }
    stroke(color.rim, 17)
    stroke(color.highway, 11)
  }
  if (local && s > cityExit - 600 && s < merge + 640) {
    ctx.beginPath()
    ctx.moveTo(0, -cityExit + 410)
    ctx.lineTo(0, -merge - 410)
    stroke(color.rim, 26)
    stroke(color.highway, 19)
    for (const turn of turns) {
      const t = blocks + turn.at
      if (Math.abs(s - t) > 550) continue
      for (const sign of [-1, 1]) {
        ctx.beginPath()
        const x = 90 - turn.z
        ctx.moveTo(x - 122, -t - sign * 122)
        ctx.lineTo(x + 122, -t + sign * 122)
        stroke(color.rim, 16)
        stroke(color.road, 12)
      }
    }
  }
  ctx.restore()

  const route = (from, to) => {
    ctx.beginPath()
    for (let t = from; t < to; t += 6) ctx.lineTo(roadX(t, local), s - t)
    ctx.lineTo(roadX(to, local), s - to)
  }
  route(low, high)
  stroke(color.rim, 39 / scale)
  stroke(color.road, 34 / scale)
  stroke(color.past, 19 / scale)
  route(s, high)
  stroke(color.edge, 26 / scale)
  stroke(color.route, 18 / scale)
}

function arrow(ctx, action) {
  const turn = action === 'left' || action === 'right'
  ctx.save()
  if (action === 'right' || action === 'exit') ctx.scale(-1, 1)
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 10
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  if (turn) {
    ctx.moveTo(17, 26)
    ctx.lineTo(17, 1)
    ctx.quadraticCurveTo(17, -11, 5, -11)
    ctx.lineTo(-22, -11)
    ctx.moveTo(-6, -27)
    ctx.lineTo(-22, -11)
    ctx.lineTo(-6, 5)
  } else if (action === 'merge' || action === 'exit') {
    ctx.moveTo(19, 27)
    ctx.lineTo(19, 17)
    ctx.lineTo(-18, -21)
    ctx.moveTo(-18, 3)
    ctx.lineTo(-18, -21)
    ctx.lineTo(5, -21)
  } else {
    ctx.moveTo(0, 26)
    ctx.lineTo(0, -26)
    ctx.moveTo(-21, -5)
    ctx.lineTo(0, -26)
    ctx.lineTo(21, -5)
  }
  ctx.stroke()
  ctx.restore()
}

export function drawNavigation(ctx, drive) {
  if (drive.free) return drawFreeNavigation(ctx, freeMapFrame(drive))
  const g = guidance(drive)
  const { s, local } = g
  const colors = nightMode(drive) ? night : day
  const zoom = 1.36 - 0.54 * ease(drive.mph, 16, 56)
  const x = roadX(s, local)
  const heading = Math.atan((roadX(s + 2, local) - roadX(s - 2, local)) / 4)
  ctx.save()
  ctx.fillStyle = colors.land
  ctx.fillRect(0, 0, 640, 386)
  ctx.save()
  ctx.translate(320, 242)
  ctx.rotate(-heading)
  ctx.scale(zoom, zoom)
  ctx.translate(-x, 0)
  streets(ctx, g, colors, zoom)
  ctx.restore()

  const pill = (x, y, w, h, r, fill) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    ctx.fill()
  }
  function type(text, x, y, size, width, align = 'center', fill = '#fff') {
    ctx.font = 'bold ' + size + 'px sans-serif'
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.fillStyle = fill
    ctx.fillText(text, x, y, width)
  }
  // The chevron stays fixed while the route moves and turns underneath it.
  ctx.save()
  ctx.translate(320, 242)
  ctx.beginPath()
  ctx.arc(0, 0, 54, 0, 2 * Math.PI)
  ctx.fillStyle = '#3097ff55'
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(0, -44)
  ctx.lineTo(36, 34)
  ctx.lineTo(0, 19)
  ctx.lineTo(-36, 34)
  ctx.closePath()
  ctx.lineJoin = 'round'
  ctx.lineWidth = 15
  ctx.strokeStyle = '#103765'
  ctx.stroke()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 9
  ctx.stroke()
  ctx.fillStyle = '#107afa'
  ctx.fill()
  ctx.restore()

  // The navigation card stays legible on a small, obliquely viewed panel.
  pill(
    12,
    12,
    280,
    107,
    16,
    g.light === 'Stop' ? '#a82e35' : g.light === 'Go' ? '#047249' : colors.panel,
  )
  ctx.save()
  ctx.translate(56, 62)
  arrow(ctx, g.action)
  ctx.restore()
  type(g.light || g.distance, 102, 46, 43, 176, 'left')
  type(g.next, 102, 90, 27, 178, 'left', '#d5f9f4')
  pill(509, 13, 119, 55, 27, '#132237ef')
  type(drive.conditions.localTime.split(' ')[0], 568, 43, 31, 103)
  ctx.font = 'bold 32px sans-serif'
  const width = Math.min(420, ctx.measureText(g.street).width + 57)
  pill(320 - width / 2, 317, width, 57, 26, '#132237ef')
  type(g.street, 320, 348, 32, width - 32)
  ctx.restore()
}
