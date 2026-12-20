import * as T from 'three'
import {
  junctions,
  routeLength,
  highwayLimitMph,
  approachLength,
  bridgeAt,
  narrowsAt,
  narrowsEnd,
  meadowsAt,
  rampZ,
  exitStart,
  exitEnd,
  entryStart,
  entryEnd,
} from './route.js'
import { exitAt, mergeAt } from './tour.js'
import { continuation, deckHeight, loopEnd } from './connector.js'

// Flat-shaded batches for rails, posts and sign structures.
export function hardware() {
  const positions = [],
    colors = [],
    indices = []
  const cube = new T.BoxGeometry(1, 1, 1)
  const { position, normal } = cube.attributes
  const tone = new T.Color()
  function box(x, y, z, length, height, depth, color) {
    const first = positions.length / 3
    tone.setHex(color)
    for (let i = 0; i < position.count; i++) {
      positions.push(
        x + position.getX(i) * length,
        y + position.getY(i) * height,
        z + position.getZ(i) * depth,
      )
      const light = 0.83 + 0.36 * normal.getY(i) - 0.09 * normal.getX(i) + 0.1 * normal.getZ(i)
      colors.push(tone.r * light, tone.g * light, tone.b * light)
    }
    for (const index of cube.index.array) indices.push(first + index)
  }
  function quad(a, b, c, d, color) {
    const first = positions.length / 3
    tone.setHex(color)
    positions.push(...a, ...b, ...c, ...d)
    for (let i = 0; i < 4; i++) colors.push(tone.r, tone.g, tone.b)
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  function build() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.setIndex(indices)
    cube.dispose()
    return new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true, toneMapped: false }),
    )
  }
  return { box, quad, build }
}

function signTexture(surface, type, j) {
  if (type === 'merge')
    return surface(192, 192, (c) => {
      c.translate(96, 96)
      c.rotate(Math.PI / 4)
      c.fillStyle = '#f3bc30'
      c.strokeStyle = '#202226'
      c.lineWidth = 4
      c.beginPath()
      c.roundRect(-63, -63, 126, 126, 6)
      c.fill()
      c.stroke()
      c.rotate(-Math.PI / 4)
      c.lineWidth = 11
      c.beginPath()
      c.moveTo(-10, 56)
      c.lineTo(-10, -41)
      c.moveTo(32, 31)
      c.bezierCurveTo(32, 5, -10, 15, -10, -22)
      c.stroke()
      c.fillStyle = '#202226'
      c.beginPath()
      c.moveTo(-10, -61)
      c.lineTo(-30, -26)
      c.lineTo(10, -26)
      c.fill()
    })
  const limit = type === 'limit'
  return surface(limit ? 192 : 640, 320, (c, w, h) => {
    c.scale(w / 768, h / 384)
    w = 768
    h = 384
    c.fillStyle = limit ? '#efece4' : '#056c56'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = c.fillStyle = limit ? '#202123' : '#f7faf4'
    c.lineWidth = 7
    c.beginPath()
    c.roundRect(10, 10, w - 20, h - 20, 20)
    c.stroke()
    c.textAlign = 'center'
    if (limit) {
      c.scale(2.8, 1)
      c.font = 'bold 58px sans-serif'
      c.fillText('SPEED', 137, 83)
      c.fillText('LIMIT', 137, 142)
      c.font = 'bold 222px sans-serif'
      c.fillText(String(highwayLimitMph), 137, 337)
      return
    }
    if (type === 'exit') {
      c.font = 'bold 82px sans-serif'
      c.fillText('EXIT ' + j.number, 384, 109)
      c.font = 'bold 94px sans-serif'
      c.fillText(j.name, 384, 220, 690)
      c.lineWidth = 17
      c.beginPath()
      c.moveTo(351, 337)
      c.lineTo(421, 270)
      c.moveTo(360, 270)
      c.lineTo(421, 270)
      c.lineTo(421, 331)
      c.stroke()
      return
    }
    c.font = 'bold 48px sans-serif'
    c.fillText('WEST', 449, 94)
    c.fillStyle = '#1d4891'
    c.beginPath()
    c.moveTo(250, 43)
    c.lineTo(347, 43)
    c.quadraticCurveTo(356, 119, 299, 131)
    c.quadraticCurveTo(239, 119, 250, 43)
    c.closePath()
    c.fill()
    c.lineWidth = 4
    c.stroke()
    c.fillStyle = '#c33e35'
    c.fillRect(252, 45, 93, 22)
    c.fillStyle = '#fff'
    c.font = 'bold 13px sans-serif'
    c.fillText('INTERSTATE', 299, 61)
    c.font = 'bold 52px sans-serif'
    c.fillText('80', 299, 111)
    c.font = '600 73px sans-serif'
    c.fillText('Delaware Water Gap', w / 2, 215, 710)
    c.font = '500 48px sans-serif'
    c.fillText('THRU TRAFFIC', w / 2, 277)
    for (const x of [193, 575]) {
      c.beginPath()
      c.moveTo(x, 296)
      c.lineTo(x, 350)
      c.moveTo(x - 26, 325)
      c.lineTo(x, 350)
      c.lineTo(x + 26, 325)
      c.lineWidth = 11
      c.stroke()
    }
  })
}

const white = 0xeeeade
const median = 6.33
const shoulder = -5.49
const rail = -8.34

// Paint each ribbon with the same sampled centreline as the moving cars.
// The outside stripes start on the highway shoulder and follow the diverge.
function ramp({ box, quad }, junction, dir) {
  const path = []
  const start = dir > 0 ? exitStart : entryEnd
  const end = dir > 0 ? exitEnd : entryStart
  for (let s = start; s !== end; s += dir * 2) {
    path.push({ s, z: rampZ(s), y: 0, d: s * dir })
  }
  const elevated = junction.loop && dir === 1
  const length = elevated ? loopEnd : junction.loop ? 350 : 272
  for (let m = 0; m < length; m += 2)
    path.push({ ...continuation(junction, dir, m), d: m + end * dir })
  path.push({ ...continuation(junction, dir, length), d: length + end * dir })
  const edge = path.map(({ s, z, y }, i) => {
    const before = path[Math.max(i - 1, 0)]
    const after = path[Math.min(i + 1, path.length - 1)]
    const ds = after.s - before.s,
      dz = after.z - before.z
    const k = dir / Math.hypot(ds, dz)
    // Hold the outside rail at the main shoulder until the auxiliary
    // lane is wide enough to carry it, avoiding a step into the traffic.
    return (lateral, height) => {
      const lateralZ = z + lateral * ds * k
      return [
        -s + lateral * dz * k,
        y + height,
        path[i].d < -150 && lateral < -2 ? Math.min(lateralZ, rail + lateral + 2.97) : lateralZ,
      ]
    }
  })
  for (let i = 1; i < edge.length; i++) {
    const a = edge[i - 1],
      b = edge[i]
    function ribbon(l1, h1, l2, h2, color) {
      quad(a(l1, h1), b(l1, h1), b(l2, h2), a(l2, h2), color)
    }
    const { d, y } = path[i]
    // Keep overlapping auxiliary asphalt just below the highway.
    ribbon(-3.19, -0.009, 3.13, -0.009, 0x585b60)
    ribbon(-1.91, 0.017, -1.75, 0.017, white)
    if (d > -150) ribbon(1.75, 0.017, 1.91, 0.017, white)
    for (const side of [-1, 1]) {
      if (side === 1 && d <= -84) continue
      const e = side * 2.97
      ribbon(e, 0.42, e, 0.74, 0x92999f)
      ribbon(e - side * 0.014, 0.54, e - side * 0.014, 0.62, 0x757e86)
      ribbon(e, 0.74, e - side * 0.09, 0.76, 0xd2d6d6)
      if (i % 2 === 0) {
        const [x, h, z] = b(e + side * 0.06, 0.39)
        box(x, h, z, 0.13, 0.8, 0.13, 0x666e70)
        if (i % 8 === 0) box(x, h + 0.44, z, 0.08, 0.13, 0.08, 0xffffe6)
      }
      if (y > 0.02) {
        ribbon(e, -0.015, e, -0.68, 0x9a998f)
        ribbon(side * 2.77, -0.68, side * 2.77, -1.1, 0x486658)
      }
    }
    if (y > 0.02) {
      ribbon(-3, -0.68, 3, -0.68, 0x5d5f60)
      if (i % 10 === 0 && y > 1.25) {
        const { s, z } = path[i]
        box(-s, (y - 0.65) / 2, z, 1.35, y - 0.65, 1.35, 0x999891)
      }
    }
  }
  // The chevron gore separates through traffic from each slip lane.
  for (let u = 116; u >= 85; u -= 4) {
    const x = dir * u,
      inner = rampZ(u - 2) + 2.07
    quad(
      [x, 0.02, -5.64],
      [x - dir * 0.52, 0.02, -5.64],
      [x - dir * 2.52, 0.02, inner],
      [x - dir * 2, 0.02, inner],
      white,
    )
  }
  for (let u = 150; u < 235; u += 5) box(dir * (u + 1.12), 0.01, shoulder, 2.24, 0.008, 0.19, white)
  // Short crash cushions protect the ends of the divided rails.
  for (let i = 0; i < 3; i++) {
    box(dir * (83 + i * 0.95), 0.41, rail, 0.92, 0.82, 0.84, 0xf5bb2c)
    box(dir * (83.38 + i * 0.95), 0.41, rail, 0.17, 0.83, 0.86, 0x313236)
  }
}

function bridge({ box }, loop) {
  const x = loop ? -2.25 : 0
  const start = loop ? continuation({ loop }, 1, loopEnd).z : -240
  const span = 240 - start
  const centre = (start + 240) / 2
  const w = loop ? 6.24 : 12.6
  const h = deckHeight
  const steel = loop ? 0x57736e : 0x435971
  box(x, h - 0.24, centre, w, 0.46, span, 0xb6b4a7)
  box(x, h - 0.013, centre, w - 0.45, 0.024, span, 0x55595b)
  for (const side of [-1, 1]) {
    const edge = x + side * (w / 2 - 0.16)
    box(edge, h + 0.35, centre, 0.31, 0.71, span, 0xbbb7a9)
    box(edge, h + 0.78, centre, 0.19, 0.17, span, 0xe2dfd4)
    box(edge, h + 1.19, centre, 0.072, 0.08, span, 0x7a8586)
    box(x + side * (loop ? 1.83 : 4.1), h + 0.01, centre, 0.16, 0.014, span, white)
    if (!loop) box(x + side * 0.13, h + 0.01, centre, 0.1, 0.014, span, 0xfbd151)
    for (let z = start; z < 240; z += 4) box(edge, h + 0.98, z, 0.074, 0.52, 0.076, 0x6b7174)
  }
  const n = loop ? 3 : 6
  for (let i = 0; i < n; i++) {
    const bx = x + w * ((i + 0.5) / n - 0.5)
    box(bx, h - 0.98, centre, 0.26, 1.04, span, steel)
    for (const y of [h - 0.54, h - 1.5]) box(bx, y, centre, 0.63, 0.15, span, steel)
  }
  for (const z of [
    -222, -194, -166, -138, -110, -81, -61, -33, -11, 22, 46, 70, 94, 118, 142, 166, 190, 214, 238,
  ]) {
    if (z < start) continue
    box(x, 2.61, z, loop ? 1.55 : 3.2, 5.3, 1.56, 0xa2a096)
    box(x, 5.39, z, w - 0.36, 1, 2.18, 0xbcb7ac)
    box(x, 4.74, z, w * 0.48, 0.36, 1.86, 0xb0ada2)
    box(x, 0.29, z, w * 0.46, 0.63, 2.38, 0xa39f92)
  }
}

// Place highway fittings in the same coordinate system so the gaps in the
// lights and guardrail travel with the bridges, even across the route seam.
function furniture({ box }, end, at, poles, from, to) {
  // The long waterfront section includes the city exit. Split its rail and
  // edge stripe where the Midtown exit and return lane meet the highway.
  function shoulderRuns(gap) {
    const start = approachLength - at
    if (start < 0 || start > end) return [[235, end]]
    return [
      [235, start + exitAt],
      [start + exitAt + gap, start + mergeAt - gap],
      [start + mergeAt, end],
    ]
  }
  // Clip the long ribbons to this batch. Keep all posts on their original
  // grid so consecutive batches never double up reflectors or light poles.
  for (const [start, stop] of [[-300, -235], [-84, 84], ...shoulderRuns(118)]) {
    const lo = Math.max(from, start),
      hi = Math.min(to, stop)
    if (hi <= lo) continue
    const x = from - (lo + hi) / 2,
      len = hi - lo
    box(x, 0.589, rail, len, 0.32, 0.06, 0x899196)
    for (const y of [0.48, 0.69]) box(x, y, rail + 0.045, len, 0.085, 0.054, 0xc3c8cb)
    for (let i = Math.ceil((lo - start) / 3.81); start + i * 3.81 < hi; i++) {
      const post = from - (start + i * 3.81)
      box(post, 0.39, rail - 0.11, 0.145, 0.78, 0.15, 0x666b6b)
      if (i % 4 === 0) box(post, 0.83, rail, 0.08, 0.19, 0.08, 0xfff4d6)
    }
  }
  for (const [start, stop] of [[-300, -235], [-150, 150], ...shoulderRuns(76)]) {
    const lo = Math.max(from, start),
      hi = Math.min(to, stop)
    if (hi > lo) box(from - (lo + hi) / 2, 0.012, shoulder, hi - lo, 0.009, 0.15, white)
  }
  for (let i = Math.ceil(from / 45.72); i * 45.72 < to; i++) {
    if (!i) continue
    const x = from - i * 45.72
    const lap = T.MathUtils.euclideanModulo(at + i * 45.72, routeLength)
    if (
      (lap >= narrowsAt && lap <= narrowsEnd) ||
      Math.abs(lap - bridgeAt) <= 365 ||
      Math.abs(lap - (meadowsAt + 530)) <= 15 ||
      Math.abs(lap - (meadowsAt + 1960)) <= 15
    )
      continue
    poles.push(lap)
    box(x, 4.94, median, 0.112, 9, 0.112, 0x8b949a)
    box(x, 9.45, median, 0.086, 0.086, 4.5, 0xc3cace)
    for (const side of [-1, 1]) {
      box(x, 9.42, median + 2.22 * side, 0.28, 0.133, 0.69, 0x72797c)
      box(x, 9.347, median + 2.22 * side, 0.24, 0.019, 0.62, 0xf6f0e4)
      box(x, 0.66, median + side * 0.188, 0.16, 0.085, 0.045, 0xffc940)
    }
  }
}

function signs(group, { box }, texture, j) {
  function board(x, y, z, w, h, map) {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, toneMapped: false }),
    )
    mesh.rotation.y = Math.PI / 2
    mesh.position.set(x + 0.078, y, z)
    box(x, y, z, 0.139, h + 0.056, w + 0.056, 0x707679)
    group.add(mesh)
  }
  for (const z of [median, -8.7]) {
    box(251, 3.32, z, 0.24, 6.64, 0.25, 0x969c9f)
    box(251, 0.32, z, 0.55, 0.64, 0.52, 0x89898a)
  }
  for (const y of [5.88, 6.62]) box(251, y, -1.185, 0.26, 0.15, 15.42, 0xb2b6b8)
  for (let i = 0; i < 20; i++) box(251, 6.25, 6.2 - 0.77 * i, 0.12, 0.76, 0.1, 0x959b9d)
  board(251.26, 7.11, 1.83, 7.11, 3.27, texture('west'))
  const exit = texture('exit', j)
  board(251.26, 7.11, -5.1, 6.26, 3.27, exit)
  for (const z of [-7.93, -9.56]) box(76, 1.25, z, 0.11, 2.58, 0.095, 0x959b9d)
  board(76.11, 2.5, -8.75, 3.16, 1.58, exit)
  box(-49, 1.28, -8.87, 0.094, 2.58, 0.094, 0x999c9c)
  const warning = new T.Mesh(
    new T.PlaneGeometry(1.77, 1.77),
    new T.MeshBasicMaterial({
      map: texture('merge'),
      toneMapped: false,
      alphaTest: 0.5,
      side: T.DoubleSide,
    }),
  )
  warning.rotation.y = Math.PI / 2
  warning.position.set(-48.91, 2.54, -8.87)
  group.add(warning)
  box(-302, 0.97, -9, 0.08, 2, 0.09, 0xa2a2a2)
  board(-301.88, 2.1, -9, 0.84, 1.18, texture('limit'))
}

// Geometries for the two ramp types are shared across the entire route.
// Only junctions within the fog distance of the camera reach the renderer.
export function interchanges(parent, surface, poles = []) {
  const cache = new Map()
  function texture(type, j) {
    const key = j?.number || type
    if (!cache.has(key)) cache.set(key, signTexture(surface, type, j))
    return cache.get(key)
  }
  const ramps = new Map()
  const shade = surface(128, 8, (c, w, h) => {
    const blend = c.createLinearGradient(0, 0, w, 0)
    blend.addColorStop(0, 'transparent')
    blend.addColorStop(0.09, '#121d29')
    blend.addColorStop(0.91, '#121d29')
    blend.addColorStop(1, 'transparent')
    c.fillStyle = blend
    c.fillRect(0, 0, w, h)
  })
  const shadowMaterial = new T.MeshBasicMaterial({
    map: shade,
    toneMapped: false,
    opacity: 0.47,
    depthWrite: false,
    transparent: true,
  })
  const sections = []
  function register(group, at, start, end) {
    parent.add(group)
    sections.push({ group, at, start, end })
  }
  junctions.forEach((j, i) => {
    const group = new T.Group()
    const next = junctions[i + 1]?.at ?? junctions[0].at + routeLength
    const end = next - j.at - 300
    // Cull roadside fittings separately from each interchange. Local batch
    // origins keep the long approach and the lap seam at full precision.
    const count = Math.ceil((next - j.at) / 640)
    const width = (next - j.at) / count
    for (let n = 0; n < count; n++) {
      const from = Math.round(n * width) - 300
      const to = Math.round((n + 1) * width) - 300
      const batch = hardware()
      furniture(batch, end, j.at, poles, from, to)
      const mesh = batch.build()
      mesh.name = 'Highway rail and lighting'
      register(mesh, j.at + from, 0, to - from)
    }
    const details = hardware()
    signs(group, details, texture, j)
    group.add(details.build())
    if (!ramps.has(j.loop)) {
      const structure = hardware()
      ramp(structure, j, 1)
      ramp(structure, j, -1)
      bridge(structure, j.loop)
      ramps.set(j.loop, structure.build())
    }
    group.add(ramps.get(j.loop).clone())
    const shadow = new T.Mesh(new T.PlaneGeometry(j.loop ? 8.25 : 15, 136), shadowMaterial)
    shadow.rotation.x = -Math.PI / 2
    shadow.position.set(j.loop ? -3.4 : -1.25, 0.026, -10)
    group.add(shadow)
    register(group, j.at, -300, 310)
  })
  return (distance) => {
    for (const { group, at, start, end } of sections) {
      const x =
        T.MathUtils.euclideanModulo(distance - at + routeLength / 2, routeLength) - routeLength / 2
      group.position.x = x
      group.visible = x > start - 270 && x < end + 270
    }
  }
}
