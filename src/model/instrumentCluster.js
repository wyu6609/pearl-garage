import * as T from 'three'
import { BASE_ODO } from '../data.js'
import { read } from '../storage.js'

// 2022 US Hybrid SE combination meter, analog dials and 4.2-inch MID.
// Draw the fixed legends once. Sweep four separate hands in front of the
// dial plate so that fractional mph and pedal changes never repaint a dial.
const unit = 0.00025
const degree = Math.PI / 180
const white = '#f2f9ff',
  ice = '#bce6ff',
  green = '#79ffa8'
const clamp = T.MathUtils.clamp
export const speedAngle = (mph) => 150 + (240 / 140) * clamp(Math.abs(mph), 0, 140)

// Clockwise, in degrees from three o'clock. Zero load is the boundary
// between CHG and ECO, and the last third of the sweep is PWR.
export function hybridAngle(pilot) {
  if (!pilot || (!pilot.mph && !pilot.throttle)) return 180
  const mph = Math.abs(pilot.mph || 0)
  const throttle = pilot.throttle || 0
  if (pilot.braking || !throttle) {
    const brake = Math.max(pilot.brake || 0, -(pilot.load || 0) / 6)
    return 180 - Math.min(1, mph / 5) * (5 + 14 * clamp(brake, 0, 1))
  }
  return 180 + Math.min(143, throttle * 127 + Math.min(mph, 85) * 0.36)
}

function label(ctx, text, x, y, size, color = white, weight = 600) {
  ctx.font = weight + ' ' + size + 'px Arial, sans-serif'
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
}

function arc(ctx, r, start, end, width, color) {
  ctx.beginPath()
  ctx.arc(0, 0, r, start * degree, end * degree)
  ctx.lineWidth = width
  ctx.strokeStyle = color
  ctx.stroke()
}

function tick(ctx, a, r, length, width, color = white) {
  ctx.save()
  ctx.rotate(a * degree)
  ctx.fillStyle = color
  ctx.fillRect(r - length, -width / 2, length, width)
  ctx.restore()
}

function pivot(ctx, r) {
  const cap = ctx.createLinearGradient(0, -r, 0, r)
  cap.addColorStop(0, '#45464f')
  cap.addColorStop(0.39, '#181922')
  cap.addColorStop(0.49, '#04050a')
  cap.addColorStop(0.54, '#13151b')
  cap.addColorStop(1, '#32333a')
  arc(ctx, r, 0, 360, 4, '#03040a')
  ctx.fillStyle = cap
  ctx.fill()
  arc(ctx, r - 1, 195, 330, 1.2, '#717782')
}

function dial(ctx, speed) {
  ctx.save()
  ctx.translate(speed ? 393 : -393, 0)
  const plate = ctx.createRadialGradient(0, -70, 40, 0, 0, 248)
  plate.addColorStop(0, '#22232a')
  plate.addColorStop(0.74, '#0b0d13')
  plate.addColorStop(0.89, '#171921')
  plate.addColorStop(1, '#020408')
  arc(ctx, 244, 0, 360, 11, '#05060b')
  ctx.fillStyle = plate
  ctx.fill()
  const lip = ctx.createLinearGradient(-140, -218, 140, 218)
  for (const [at, color] of [
    [0, '#dce1ef'],
    [0.32, '#474d5d'],
    [0.54, '#b6bdd0'],
    [0.64, '#494b56'],
    [1, '#dbdfeb'],
  ])
    lip.addColorStop(at, color)
  arc(ctx, 239, 0, 360, 7, lip)
  arc(ctx, 234, 0, 360, 2, '#646776')
  const end = speed ? 390 : 324
  ctx.shadowBlur = 8
  ctx.shadowColor = '#5ea9ff'
  arc(ctx, 225, speed ? 150 : 160, end, 4, '#5e7eaa')
  if (!speed) arc(ctx, 225, 180, 252, 4, '#59dbd2')
  if (speed) {
    for (let n = 0; n <= 140; n += 2) {
      tick(ctx, speedAngle(n), 228, n % 10 ? 9 : 20, n % 10 ? 2 : 5)
      if (n % 20) continue
      ctx.save()
      ctx.rotate((speedAngle(n) - 270) * degree)
      label(ctx, n, 0, -180, 32)
      ctx.restore()
    }
    ctx.shadowBlur = 0
    for (let n = 0; n <= 220; n += 10) {
      const a = speedAngle(n / 1.609344)
      tick(ctx, a, 155, 4, 2, ice)
      if (n % 20 || !n) continue
      ctx.save()
      ctx.rotate((a - 270) * degree)
      label(ctx, n, 0, -133, 17)
      ctx.restore()
    }
    label(ctx, 'km/h', 118, 84, 14)
    label(ctx, 'MPH', 117, 130, 19)
  } else {
    for (let a = 160; a <= 324; a += 2) {
      const major = a % 18 === 0 || a === 160
      tick(ctx, a, 228, major ? 20 : 10, major ? 5 : 2, a > 180 && a < 252 ? '#7cf2f2' : white)
    }
    tick(ctx, 150, 228, 18, 5)
    label(ctx, 'OFF', -146, 96, 20)
    label(ctx, 'CHG', -166, 34, 25)
    label(ctx, 'ECO', -142, -95, 26)
    label(ctx, 'PWR', 46, -167, 26)
  }
  ctx.shadowBlur = 0
  pivot(ctx, 45)
  // The two small gauges sit inside the lower half of the main dials.
  ctx.translate(0, 119)
  for (let a = 50; a <= 130; a += 10) tick(ctx, a, 103, a % 20 ? 17 : 8, a % 20 ? 5 : 3)
  if (!speed) arc(ctx, 95, 50, 57, 12, '#ff4846')
  label(ctx, speed ? 'E' : 'C', -45, 61, 25)
  label(ctx, speed ? 'F' : 'H', 45, 61, 25)
  ctx.save()
  ctx.translate(24, 58)
  ctx.lineWidth = 2.7
  ctx.strokeStyle = white
  ctx.stroke(
    new Path2D(
      speed
        ? 'M-8 9H4M-6 9V-9H2V9M-6-2H2M2 0H6V6Q10 10 10 5V-4L6-9'
        : 'M-6 3V-9H-2V3M-1-7H3M-1-3H3M-10 6Q-7 3-4 6T2 6T8 6M-10 11Q-7 8-4 11T2 11T8 11',
    ),
  )
  ctx.restore()
  pivot(ctx, 36)
  ctx.restore()
}

function mid(ctx, mph, gear, ev, blink, beams, time, range, miles) {
  ctx.clearRect(-180, -198, 360, 396)
  const screen = ctx.createLinearGradient(0, -195, 0, 195)
  screen.addColorStop(0, '#101620')
  screen.addColorStop(0.42, '#192637')
  screen.addColorStop(1, '#0c1420')
  ctx.fillStyle = screen
  ctx.fillRect(-105, -190, 210, 380)
  ctx.shadowBlur = 6
  ctx.shadowColor = '#97c8f5'
  ctx.strokeStyle = white
  ctx.lineWidth = 3
  ctx.stroke(new Path2D('M-8-161L-36-129H-28L-8-161M8-161L36-129H28L8-161'))
  if (ev) {
    ctx.fillStyle = green
    ctx.fill(
      new Path2D(
        'M-97-142L-90-146L-84-154H-62L-56-146L-50-144V-133H-55V-130H-62V-133H-86V-130H-93V-133H-97Z',
      ),
    )
    label(ctx, 'EV', -74, -142, 15, '#053626', 800)
  }
  label(ctx, 'Outside', -68, -107, 16, ice)
  label(ctx, '72°F', -61, -86, 24)
  label(ctx, time, 58, -87, 26)
  label(ctx, mph, -21, -14, mph >= 100 ? 70 : 78, white, 500)
  label(ctx, 'MPH', 68, 3, 20)
  label(ctx, 'Distance to Empty', 0, 61, 20, ice)
  label(ctx, range, -12, 92, 26)
  label(ctx, 'miles', 39, 94, 16, ice)
  ctx.fillStyle = '#90b0d0'
  ctx.fillRect(-91, 126, 182, 2)
  label(ctx, gear, -82, 159, 31)
  label(ctx, 'ODO', -35, 160, 16, ice)
  label(ctx, miles, 27, 159, miles >= 100000 ? 21 : 24)
  label(ctx, 'mi', 81, 161, 16, ice)
  ctx.shadowBlur = 0
  if (blink) {
    ctx.save()
    ctx.translate(-142 * blink, -145)
    ctx.scale(blink, 1)
    ctx.fillStyle = green
    ctx.fill(new Path2D('M-23 0L-2-16V-7H19V7H-2V16Z'))
    ctx.restore()
  }
  if (beams) {
    ctx.strokeStyle = '#6badff'
    ctx.lineWidth = 4
    ctx.stroke(
      new Path2D('M139-124C170-124 170-95 139-95ZM116-122H133M116-114H133M116-106H133M116-98H133'),
    )
  }
}

// Tapered, edge-lit pointers start at the rim of each pivot.
function blade(small) {
  const points = [],
    colors = [],
    indices = []
  for (const [x, half] of small
    ? [
        [35, 6],
        [80, 4.5],
        [105, 2],
      ]
    : [
        [44, 7],
        [156, 5.5],
        [230, 2],
      ]) {
    const k = points.length / 3
    for (const [f, c] of [
      [-1, 0x236ef5],
      [-0.5, 0xefffff],
      [0.5, 0xf6ffff],
      [1, 0x2870ff],
    ]) {
      points.push(x * unit, half * f * unit, 0)
      colors.push(...new T.Color(c).toArray())
    }
    if (k) for (let i = k; i < k + 3; i++) indices.push(i - 4, i, i + 1, i + 1, i - 3, i - 4)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  return g
}

export function addInstruments(body, center, clock) {
  const root = new T.Group()
  root.name = 'Hybrid combination meter'
  root.position.set(-0.623, 1.099, center)
  root.rotation.y = Math.PI / 2
  body.add(root)
  function panel(name, w, h, depth) {
    const surface = document.createElement('canvas')
    surface.width = w
    surface.height = h
    const ctx = surface.getContext('2d')
    ctx.translate(w / 2, h / 2)
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    const map = new T.CanvasTexture(surface)
    map.anisotropy = 4
    map.colorSpace = T.SRGBColorSpace
    const material = new T.MeshBasicMaterial({
      map,
      toneMapped: false,
      alphaTest: 0.04,
      transparent: depth > 0,
      depthWrite: depth === 0,
    })
    const mesh = new T.Mesh(new T.PlaneGeometry(w * unit, h * unit), material)
    mesh.position.z = depth
    mesh.name = name
    root.add(mesh)
    return { ctx, material, map, mesh }
  }
  const face = panel('Analog dials', 1320, 506, 0)
  dial(face.ctx, false)
  dial(face.ctx, true)
  const info = panel('Multi-information display', 360, 396, 0.0006)
  info.mesh.position.y = 0.021
  const ready = panel('Hybrid system ready', 190, 54, 0.0006)
  ready.mesh.position.set(-350 * unit, -57 * unit, 0.0006)
  ready.ctx.shadowBlur = 8
  ready.ctx.shadowColor = '#28ee82'
  label(ready.ctx, 'READY', -43, 8, 19, green)
  ready.ctx.strokeStyle = green
  ready.ctx.lineWidth = 2
  ready.ctx.strokeRect(-81, -6, 76, 26)
  label(ready.ctx, 'BSM', 63, -8, 17, green)
  const park = panel('Parking brake', 86, 48, 0.0006)
  park.mesh.position.set(375 * unit, 83 * unit, 0.0006)
  park.ctx.shadowBlur = 9
  park.ctx.shadowColor = '#ff1421'
  label(park.ctx, 'PARK', 0, 0, 20, '#ff9e97')
  const longHand = blade(false)
  const shortHand = blade(true)
  const material = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  function needle(name, x, small = false) {
    const mesh = new T.Mesh(small ? shortHand : longHand, material)
    mesh.name = name
    mesh.position.set(x * unit, small ? -119 * unit : 0, 0.0017)
    root.add(mesh)
    return mesh
  }
  const speed = needle('Speedometer needle', 393)
  const power = needle('Hybrid power needle', -393)
  const fuel = needle('Fuel needle', 393, true)
  const coolant = needle('Coolant needle', -393, true)
  let previous = '',
    lastMinute,
    miles,
    angle = 180,
    last = 0,
    lastDistance = 0,
    trip = 0
  return (mode, highBeams, brightness, minute, gear, pilot) => {
    const powered = mode !== 'off'
    const mph = Math.abs(pilot?.mph || 0)
    const demand = hybridAngle(pilot)
    const time = pilot?.elapsed ?? 0
    const dt = time - last
    // Free Drive has a signed wheel counter. Reversing still consumes
    // simulated range. Trips never write to the garage odometer.
    const distance = pilot?.wheelDistance ?? pilot?.distance ?? 0
    if (!pilot || dt < 0) trip = 0
    else trip += Math.abs(distance - lastDistance)
    lastDistance = distance
    const traveled = Math.floor(trip / 1609.344)
    const range = Math.max(0, 346 - traveled)
    if (pilot?.elapsed == null || pilot.reduced || dt < 0 || dt > 1) angle = demand
    else angle += (demand - angle) * (1 - Math.exp(-dt * 11))
    last = time
    power.rotation.z = -(150 + (angle - 150) * brightness) * degree
    speed.rotation.z = -speedAngle(mph * brightness) * degree
    coolant.rotation.z = -(130 - 40 * brightness) * degree
    fuel.rotation.z = -(130 - (80 * brightness * range) / 500) * degree
    face.material.color.setScalar(0.046 + 0.954 * brightness)
    material.color.setScalar(0.05 + 0.95 * brightness)
    info.mesh.visible = ready.mesh.visible = powered
    park.mesh.visible = powered && gear === 'P'
    info.material.color.setScalar(brightness)
    ready.material.color.setScalar(brightness)
    park.material.color.setScalar(brightness)
    if (!powered) {
      previous = ''
      return
    }
    if (lastMinute !== minute || !previous) {
      const saved = read('odo', null)?.miles
      miles = Number.isFinite(saved) ? Math.round(saved) : BASE_ODO
      lastMinute = minute
    }
    const rounded = Math.round(mph),
      blink = pilot?.blink || 0
    const key = [rounded, gear, mode, blink, highBeams, minute, traveled].join('/')
    if (previous === key) return
    previous = key
    mid(info.ctx, rounded, gear, mode === 'ev', blink, highBeams, clock(), range, miles + traveled)
    info.map.needsUpdate = true
  }
}
