import * as T from 'three'
import { addConsole } from './console'
import { batchParts, mix, samples } from './parts'
import { hub, columnTilt } from './steering.js'
import { tabletCenter } from './sightlines.js'
import { drawNavigation, navigationFrame } from '../drive/navigation.js'

// Project the touch targets from the dashboard, including after a turn.
export const switches = {
  ignition: [-0.593, 0.965, 0.195],
  navigation: [-0.6178, 1.219, 0.102],
}

// US SE dash, based on Toyota's 2022 RAV4 SE Hybrid interior photo 018.
// The instrument faces are drawn locally and are illustrative, like the model.
function display(kit, center, width, height, tilt, draw, name = '', resolution = 640) {
  const canvas = document.createElement('canvas')
  canvas.width = resolution
  canvas.height = Math.round((resolution * height) / width)
  const ctx = canvas.getContext('2d')
  const rect = (x, y, w, h, fill) => {
    ctx.fillStyle = fill
    ctx.fillRect(x, y, w, h)
  }
  const label = (value, x, y, size, color = '#f2f8ff') => {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold ' + size + 'px sans-serif'
    ctx.fillStyle = color
    ctx.fillText(value, x, y)
  }
  const stroke = (points, color = '#b1ddff', weight = 2) => {
    ctx.strokeStyle = color
    ctx.lineWidth = weight
    ctx.beginPath()
    points.forEach(([x, y]) => ctx.lineTo(x, y))
    ctx.stroke()
  }
  const surface = { ctx, rect, label, stroke, h: canvas.height }
  const glass = ctx.createLinearGradient(0, 0, 70, canvas.height)
  glass.addColorStop(0, '#191e26')
  glass.addColorStop(0.48, '#0c0f14')
  glass.addColorStop(1, '#080a0d')
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  // The rear camera can temporarily replace the infotainment material.
  const material = new T.MeshBasicMaterial({ map, toneMapped: false })
  const panel = new T.Mesh(new T.PlaneGeometry(width, height), material)
  panel.name = name
  panel.position.set(...center)
  panel.rotation.order = 'ZYX'
  panel.rotation.set(0, Math.PI / 2, tilt)
  kit.body.add(panel)
  // Reuse the same mesh and texture, even when switching cameras or restarting.
  // The fade is a material change. Only new content needs a GPU upload.
  let previousMode, previousHighBeams, previousMinute, previousDrive, previousBlink, previousFrame, previousGear
  return (mode, highBeams, brightness, minute, drive, blink = 0, navigation = null, gear) => {
    const frame = navigation && navigationFrame(navigation)
    const powered = mode !== 'off'
    material.color.setScalar(powered ? brightness : 1)
    if (
      mode === previousMode &&
      highBeams === previousHighBeams &&
      minute === previousMinute &&
      drive === previousDrive &&
      blink === previousBlink &&
      gear === previousGear &&
      frame === previousFrame
    )
      return
    previousMode = mode
    previousHighBeams = highBeams
    previousMinute = minute
    previousDrive = drive
    previousBlink = blink
    previousGear = gear
    previousFrame = frame
    if (!powered) rect(0, 0, canvas.width, canvas.height, glass)
    else if (navigation) drawNavigation(ctx, navigation)
    else draw(surface, mode, drive, blink, gear)
    if (powered && highBeams) highBeamIndicator(ctx, canvas.height * 0.54 - 42)
    map.needsUpdate = true
  }
}

function highBeamIndicator(ctx, y) {
  ctx.save()
  ctx.translate(501, y)
  ctx.scale(0.76, 0.76)
  ctx.strokeStyle = '#5c9feb'
  ctx.shadowColor = '#216ac7'
  ctx.shadowBlur = 2
  ctx.lineCap = 'round'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(-2, -17)
  ctx.bezierCurveTo(38, -17, 38, 17, -2, 17)
  ctx.closePath()
  for (const dy of [-15, -5, 5, 15]) {
    ctx.moveTo(-33, dy)
    ctx.lineTo(-12, dy)
  }
  ctx.stroke()
  ctx.restore()
}

function clock() {
  const time = new Date()
  return (time.getHours() % 12 || 12) + ':' + String(time.getMinutes()).padStart(2, '0')
}

function homeScreen({ ctx, rect, label, h }, mode, driving) {
  const gradient = ctx.createLinearGradient(0, 0, 0, h)
  gradient.addColorStop(0, '#090e1e')
  gradient.addColorStop(0.83, '#123667')
  gradient.addColorStop(1, '#072347')
  rect(0, 0, 640, h, gradient)
  label('Menu', 45, 23, 23)
  label(clock(), 438, 24, 29)
  for (let i = 0; i < 4; i++) rect(560 + i * 9, 32 - i * 6, 6, 4 + i * 6, '#e7f3ff')
  rect(605, 14, 22, 17, '#e6f3ff')
  rect(0, 44, 640, 3, '#538ad1')
  const titles = ['Audio', 'Phone', 'Apps', 'Projection', 'Info', 'Setup']
  const glyphs = ['♫', '', '▦', '▣', 'ⓘ', '⚙︎']
  titles.forEach((name, i) => {
    const x = 32 + 143 * (i % 4),
      y = 70 + 139 * Math.floor(i / 4)
    const bg = ctx.createLinearGradient(0, y, 0, y + 127)
    bg.addColorStop(0, '#000818')
    bg.addColorStop(0.55, '#021430')
    bg.addColorStop(1, '#074fa1')
    rect(x - 2, y - 2, 133, 131, '#336daf')
    rect(x, y, 129, 127, bg)
    if (name === 'Phone') {
      ctx.save()
      ctx.translate(x + 43, y + 24)
      ctx.fillStyle = '#b6e2ff'
      const handset = new Path2D(
        'M3 1 L13 1 L19 13 L13 19 Q18 29 28 33 L34 27 L46 33 L45 43 Q42 48 31 44 Q6 35 0 11 Q-1 4 3 1',
      )
      ctx.fill(handset)
      ctx.restore()
    } else label(glyphs[i], x + 65, y + 46, 51, '#b6e2ff')
    label(name, x + 65, y + 99, 20)
  })
  // Fill the two remaining menu positions with the hybrid's power state.
  const ev = mode === 'ev'
  const accent = ev ? '#7cfff0' : '#ffbf74'
  rect(316, 207, 276, 131, ev ? '#297e99' : '#b77944')
  rect(319, 210, 270, 125, ev ? '#093c50' : '#492b1c')
  const status = driving
    ? ev
      ? 'Electric drive'
      : 'Hybrid drive'
    : ev
      ? 'Electric standby'
      : 'Engine running'
  label(ev ? 'EV' : driving ? 'HYBRID' : 'ENGINE', 454, 257, ev ? 61 : 46, accent)
  label(status, 454, 307, 23)
  label('Display', 545, h - 21, 19, '#97ceff')
}
// A backlit shortcut on the upper-left bezel. Both faces live on the
// physical key, so the icon turns and scales with the head unit.
function navigationKey({ ctx, rect }, mode, active) {
  const dark = active ? '#03569c' : '#142438'
  rect(0, 0, 120, 80, dark)
  ctx.strokeStyle = active ? '#82e4ff' : '#6396c2'
  ctx.lineWidth = 5
  ctx.strokeRect(2, 2, 116, 76)
  ctx.fillStyle = '#effaff'
  if (active) {
    for (const x of [35, 63]) for (const y of [16, 43]) rect(x, y, 22, 21, '#effaff')
  } else {
    ctx.beginPath()
    ctx.moveTo(83, 10)
    ctx.lineTo(62, 70)
    ctx.lineTo(53, 42)
    ctx.lineTo(24, 32)
    ctx.closePath()
    ctx.fill()
  }
}

function instrumentFace({ ctx, rect, label, stroke, h }, mode, driveMph, blink, gear) {
  const ev = mode === 'ev'
  const mph = driveMph ?? 0
  const speedAngle = ((mph / 120) * 1.46 - 0.23) * Math.PI
  const powerAngle = (ev ? -0.28 : 0.44) + mph * 0.013
  rect(0, 0, 640, h, '#090d12')
  const cy = h * 0.54
  ;[139, 501].forEach((cx, i) => {
    const radial = (angle, r) => [cx - r * Math.cos(angle), cy - r * Math.sin(angle)]
    for (const [r, c, w] of [
      [97, '#35465c', 7],
      [91, '#98cbff', 2],
      [85, '#1e76df', 3],
    ]) {
      ctx.strokeStyle = c
      ctx.lineWidth = w
      ctx.beginPath()
      ctx.arc(cx, cy, r, Math.PI * 0.77, Math.PI * 2.23)
      ctx.stroke()
    }
    for (let n = 0; n <= 60; n++) {
      const a = ((n / 60) * 1.46 - 0.23) * Math.PI
      stroke([radial(a, 92), radial(a, n % 5 ? 88 : 81)], '#e4f3ff', n % 5 ? 1 : 3)
      if (i && !(n % 10)) label(String(2 * n), ...radial(a, 64), 14)
    }
    stroke([[cx, cy], radial(i ? speedAngle : powerAngle, 81)], '#f2ffff', 4)
    label(
      i ? 'MPH' : ev ? 'EV' : 'ECO',
      cx,
      cy + 23,
      i ? 13 : 25,
      i ? '#88b7ed' : ev ? '#63ffbd' : '#ffbc74',
    )
  })
  label('CHG', 72, cy + 28, 11)
  label('PWR', 194, cy - 41, 11)
  label('READY', 138, cy + 53, 17, '#6befa7')
  label(gear, 276, cy - 76, 18)
  label(clock(), 349, cy - 76, 14)
  if (blink) {
    // Mirror the driver's left arrow across the cluster for a right turn.
    ctx.save()
    ctx.translate(320 - blink * 85, cy - 76)
    ctx.scale(blink, 1)
    ctx.fillStyle = '#66ff98'
    ctx.shadowColor = '#18e869'
    ctx.shadowBlur = 5
    ctx.beginPath()
    ctx.moveTo(-21, 0)
    ctx.lineTo(-2, -16)
    ctx.lineTo(-2, -7)
    ctx.lineTo(19, -7)
    ctx.lineTo(19, 7)
    ctx.lineTo(-2, 7)
    ctx.lineTo(-2, 16)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  label(String(mph), 320, cy - 9, 57)
  label('MPH', 320, cy + 28, 14)
  stroke(
    [
      [263, cy + 47],
      [377, cy + 47],
    ],
    '#4598de',
  )
  for (let n = 0; n < 8; n++) rect(278 + 11 * n, cy + 62, 8, 14, n < 6 ? '#9cecfb' : '#2b4357')
}
function climateFace({ label, rect, stroke, h }) {
  rect(0, 0, 640, h, '#0c1015')
  for (const s of [-1, 1]) {
    const x = 320 + 226 * s
    label('70', x, 51, 57, '#dceaff')
    stroke(
      [
        [x + 49 * s, 17],
        [x + 59 * s, 43],
      ],
      '#f23232',
      6,
    )
    stroke(
      [
        [x + 61 * s, 47],
        [x + 63 * s, 80],
      ],
      '#34a1ff',
      6,
    )
  }
  for (let i = 0; i < 5; i++) rect(234 + 19 * i, 62 - i * 7, 16, 8 + i * 7, '#deedff')
  label('AUTO', 385, 52, 22)
  rect(9, 96, 622, 2, '#485466')
  ;['SYNC', 'FRONT', 'REAR', 'OFF', 'FAN', 'MODE', 'A/C'].forEach((v, i) =>
    label(v, 48 + i * 90, 122, 18),
  )
  rect(23, 147, 45, 5, '#b9da65')
  rect(565, 147, 45, 5, '#b9da65')
}

export function addDashboard(kit) {
  const { m, box, grid, line, strip, patch } = kit
  const rubber = m.black,
    satin = m.dark,
    piano = m.gloss
  const trim = new T.MeshStandardMaterial({
    color: 0xbfc2c5,
    metalness: 0.54,
    roughness: 0.32,
    side: T.DoubleSide,
  })
  const pad = new T.MeshStandardMaterial({
    color: 0x35383e,
    metalness: 0.03,
    roughness: 0.72,
    side: T.DoubleSide,
  })
  const thread = new T.MeshStandardMaterial({
    color: 0x3970ad,
    roughness: 0.73,
    side: T.DoubleSide,
  })
  const knob = (mat, x, y, z, r, depth, angle = 0) => {
    const shape = new T.CylinderGeometry(r, r, depth, 28)
    shape.rotateZ(angle - Math.PI / 2)
    const mesh = new T.Mesh(shape, mat)
    mesh.position.set(x, y, z)
    kit.body.add(mesh)
    return mesh
  }
  // Local stitched and sculpted sections follow the width of the dash.
  const shelf = (mat, sections, widths) => {
    for (let i = 1; i < sections.length; i++) {
      const a = sections[i - 1],
        b = sections[i]
      grid(mat, 32, 1, (u, v) => {
        const z = mix(...widths, u)
        const sweep = (Math.abs(z) / 0.735) ** 4
        return [mix(a[0], b[0], v) + 0.035 * sweep, mix(a[1], b[1], v) - 0.012 * sweep, z]
      })
    }
  }
  // Leave room below the knee bolster for the two suspended pedal arms.
  box(rubber, [-0.893, 0.892, 0], [0.221, 0.489, 1.466], 0.042)
  box(rubber, [-0.893, 0.571, -0.297], [0.221, 0.299, 0.872], 0.032)
  shelf(
    pad,
    [
      [-1.101, 1.124],
      [-1.032, 1.15],
      [-0.82, 1.159],
      [-0.738, 1.153],
      [-0.704, 1.145],
      [-0.69, 1.13],
      [-0.682, 1.073],
      [-0.639, 1.026],
      [-0.629, 1.013],
      [-0.633, 0.995],
      [-0.654, 0.978],
      [-0.812, 0.96],
    ],
    [-0.735, 0.735],
  )
  box(satin, [-0.726, 0.779, -0.447], [0.161, 0.223, 0.558], 0.023)
  box(rubber, [-0.636, 0.794, -0.437], [0.022, 0.134, 0.484], 0.011)
  box(pad, [-0.631, 0.791, -0.437], [0.021, 0.131, 0.479], 0.01)
  box(rubber, [-0.618, 0.835, -0.293], [0.01, 0.022, 0.089], 0.004)
  box(satin, [-0.612, 0.839, -0.293], [0.012, 0.009, 0.079], 0.004)
  shelf(
    rubber,
    [
      [-0.788, 0.973],
      [-0.752, 0.903],
      [-0.652, 0.894],
      [-0.649, 0.882],
    ],
    [-0.702, -0.14],
  )
  // Close the ends of the dash against the door openings.
  for (const s of [-1, 1]) {
    patch(
      satin,
      [
        [-0.993, 1.135],
        [-0.782, 1.146],
        [-0.67, 1.12],
        [-0.597, 1.005],
        [-0.626, 0.97],
        [-0.716, 0.959],
        [-0.712, 0.896],
        [-0.652, 0.89],
        [-0.658, 0.69],
        [-0.813, 0.68],
        [-0.982, 0.68],
      ].map(([x, y]) => [x, y, s * 0.736]),
    )
    box(satin, [-0.703, 0.922, s * 0.706], [0.114, 0.115, 0.057], 0.016)
  }
  for (const s of [-1, 1]) {
    const path = (offset) =>
      samples(40, (u) => {
        const z = s * mix(0.145, 0.723, u),
          q = (z / 0.735) ** 4
        return [-0.627 + 0.035 * q, 1.014 - 0.012 * q + offset, z]
      })
    line(satin, path(-0.005), 0.0026)
    line(thread, path(0), 0.00125)
    // Outer silver-trimmed vents with inset adjustable vanes.
    const z = s * 0.643
    box(trim, [-0.673, 1.091, z], [0.045, 0.075, 0.171], 0.019)
    box(rubber, [-0.659, 1.092, z], [0.037, 0.059, 0.149], 0.016)
    for (let j = -1; j <= 1; j++) box(satin, [-0.64, 1.09 + j * 0.014, z], [0.009, 0.003, 0.118], 0)
    for (let j = -2; j <= 2; j++)
      box(m.seam, [-0.642, 1.09, z + j * 0.022], [0.004, 0.043, 0.002], 0)
    box(m.gunmetal, [-0.635, 1.09, z], [0.01, 0.009, 0.044], 0.003)
    box(satin, [-0.648, 1.09, s * 0.718], [0.01, 0.038, 0.012])
    for (let i = 0; i < 5; i++)
      box(m.gunmetal, [-0.641, 1.076 + i * 0.007, s * 0.718], [0.005, 0.002, 0.011], 0)
    // Corner defroster slots.
    for (let i = 0; i < 5; i++)
      box(rubber, [-0.9 + i * 0.011, 1.152, s * 0.608], [0.005, 0.003, 0.102], 0)
  }
  strip(
    trim,
    [
      [-0.683, 1.075, -0.129],
      [-0.671, 1.121, -0.17],
      [-0.664, 1.121, -0.536],
      [-0.653, 1.064, -0.602],
    ],
    [
      [-0.678, 1.068, -0.129],
      [-0.665, 1.109, -0.17],
      [-0.658, 1.109, -0.536],
      [-0.652, 1.055, -0.602],
    ],
  )
  box(satin, [-0.681, 0.811, 0.449], [0.169, 0.274, 0.565], 0.022)
  box(pad, [-0.623, 0.853, 0.408], [0.108, 0.181, 0.421], 0.031)
  // The instrument binnacle arches around the combination meter.
  const c = hub.z
  const arch = [
    [-0.203, 1.022],
    [-0.196, 1.121],
    [-0.175, 1.166],
    [-0.111, 1.2],
    [-0.084, 1.208],
    [0.086, 1.208],
    [0.111, 1.2],
    [0.173, 1.166],
    [0.196, 1.121],
    [0.2, 1.022],
  ]
  const frame = (x, k, dy) => arch.map(([z, y]) => [x, dy + 1.022 + (y - 1.022) * k, c + k * z])
  const a = frame(-0.957, 0.79, -0.022),
    b = frame(-0.604, 1, 0),
    d = frame(-0.589, 0.96, 0),
    e = frame(-0.626, 0.916, 0.001)
  strip(satin, a, b)
  strip(pad, b, d)
  strip(rubber, d, e)
  patch(rubber, e)
  const cluster = display(kit, [-0.622, 1.108, c], 0.315, 0.111, 0, instrumentFace)
  const illumination = satin.clone()
  const indicator = rubber.clone()
  illumination.emissive.setHex(0x509aff)
  indicator.emissive.setHex(0xff851d)
  // Blue-ringed power switch.
  knob(trim, -0.618, 0.965, 0.195, 0.021, 0.023)
  knob(illumination, -0.604, 0.965, 0.195, 0.018, 0.008)
  knob(piano, -0.598, 0.965, 0.195, 0.015, 0.007)
  line(
    m.chrome,
    samples(18, (t) => [
      -0.593,
      0.965 + 0.006 * Math.cos(0.58 + 5.1 * t),
      0.195 + 0.006 * Math.sin(0.58 + 5.1 * t),
    ]),
    0.00085,
  )
  line(
    m.chrome,
    [
      [-0.593, 0.965, 0.195],
      [-0.593, 0.972, 0.195],
    ],
    0.00085,
  )
  // Tablet, shortcut keys and two rotary encoders above the central vents.
  box(satin, [-0.713, 1.13, 0], [0.11, 0.162, 0.294], 0.014)
  box(trim, [-0.659, 1.177, 0], [0.046, 0.161, 0.292], 0.009)
  box(piano, [-0.654, 1.177, 0], [0.046, 0.157, 0.286], 0.009)
  box(m.gunmetal, [-0.63, 1.176, 0], [0.008, 0.131, 0.245], 0.003)
  box(satin, [-0.628, 1.176, 0], [0.009, 0.127, 0.241], 0.003)
  const infotainment = display(kit, tabletCenter, 0.171, 0.103, 0, homeScreen, 'Infotainment')
  const shortcut = display(
    kit,
    switches.navigation,
    0.027,
    0.018,
    0,
    navigationKey,
    'Navigation key',
    120,
  )
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const y = 1.219 - i * 0.019
      box(piano, [-0.622, y, s * 0.102], [0.007, 0.014, 0.024])
      if (s === 1 && i === 0) continue
      box(trim, [-0.618, y, s * 0.102], [0.0008, 0.0014, 0.012], 0)
    }
    knob(trim, -0.62, 1.133, s * 0.103, 0.012, 0.012)
    knob(piano, -0.614, 1.133, s * 0.103, 0.0102, 0.015)
  }
  box(rubber, [-0.652, 1.07, 0], [0.072, 0.061, 0.284], 0.013)
  for (const s of [-1, 1]) {
    for (let j = 1; j <= 6; j++)
      box(m.seam, [-0.616, 1.069, s * (0.019 + 0.016 * j)], [0.012, 0.043, 0.003], 0)
    for (let j = -1; j <= 1; j++)
      box(satin, [-0.611, 1.069 + j * 0.014, s * 0.074], [0.016, 0.003, 0.108], 0)
    box(m.gunmetal, [-0.601, 1.069, s * 0.078], [0.008, 0.007, 0.036])
  }
  box(m.seam, [-0.613, 1.068, 0], [0.023, 0.042, 0.035], 0.005)
  line(
    m.red,
    [
      [-0.599, 1.079, 0],
      [-0.599, 1.061, 0.01],
      [-0.599, 1.061, -0.01],
      [-0.599, 1.079, 0],
    ],
    0.0015,
  )
  // Two-zone climate controls and accessory switch bank.
  box(satin, [-0.688, 0.9, 0], [0.207, 0.176, 0.286], 0.029)
  box(piano, [-0.602, 0.957, 0], [0.051, 0.076, 0.278], 0.019)
  const climate = display(kit, [-0.575, 0.958, 0], 0.169, 0.044, 0, climateFace)
  for (const s of [-1, 1]) {
    const z = s * 0.109
    knob(trim, -0.58, 0.956, z, 0.034, 0.033)
    knob(satin, -0.564, 0.956, z, 0.029, 0.035)
    knob(trim, -0.545, 0.956, z, 0.027, 0.006)
    knob(piano, -0.541, 0.956, z, 0.024, 0.008)
    box(m.seam, [-0.536, 0.956, z], [0.003, 0.002, 0.044], 0)
    box(m.chrome, [-0.536, 0.965, z], [0.002, 0.0025, 0.012], 0)
    for (let i = 0; i < 2; i++)
      box(m.seam, [-0.581, 0.895, s * (0.068 + 0.033 * i)], [0.017, 0.027, 0.026])
  }
  box(rubber, [-0.578, 0.894, 0], [0.023, 0.036, 0.101])
  box(indicator, [-0.565, 0.894, 0.018], [0.002, 0.004, 0.033], 0)

  steeringWheel()
  const updateConsole = addConsole(kit, { pad, trim, thread, knob })
  return (
    mode,
    poweredSeconds,
    highBeams,
    driveMph = null,
    blink = 0,
    navigation = null,
    gear = driveMph === null ? 'P' : 'D',
  ) => {
    const powered = mode !== 'off'
    const minute = powered ? Math.floor(Date.now() / 60000) : 0
    const brightness = powered ? T.MathUtils.smoothstep(poweredSeconds, 0, 0.28) : 0
    const tablet = powered ? T.MathUtils.smoothstep(poweredSeconds, 0.09, 0.42) : 0
    illumination.emissiveIntensity = brightness * 1.5
    indicator.emissiveIntensity = brightness
    const driving = powered && driveMph !== null
    updateConsole(powered ? gear : null)
    // Only the cluster refreshes on speed, signal or gear changes.
    cluster(
      mode,
      highBeams,
      brightness,
      minute,
      driving ? Math.round(Math.abs(driveMph)) : null,
      driving ? blink : 0,
      null,
      gear,
    )
    climate(powered ? 'on' : 'off', false, brightness, 0)
    infotainment(mode, false, tablet, minute, driving, 0, navigation)
    shortcut(driving ? 'on' : 'off', false, tablet, 0, !!navigation)
    return powered && poweredSeconds < 0.42
  }
  function steeringWheel() {
    const tilt = columnTilt
    const p = (z, y, x = 0) => [
      hub.x + x * Math.cos(tilt) - y * Math.sin(tilt),
      hub.y + y * Math.cos(tilt) + x * Math.sin(tilt),
      c + z,
    ]
    const circle = (r, x) =>
      samples(76, (u) => p(r * Math.cos(2 * Math.PI * u), r * Math.sin(2 * Math.PI * u), x))
    knob(rubber, ...p(0, 0, -0.107), 0.064, 0.169, tilt)
    // The switches on the column stay fixed as the wheel turns.
    for (const s of [-1, 1]) {
      const rim = (pts) => pts.map(([z, y, x]) => p(z * s, y, x))
      line(
        rubber,
        rim([
          [0.046, 0.012, -0.095],
          [0.119, 0.013, -0.086],
          [0.164, 0.018, -0.081],
        ]),
        0.008,
      )
      line(
        satin,
        rim([
          [0.126, 0.015, -0.085],
          [s > 0 ? 0.221 : 0.181, 0.022, -0.08],
        ]),
        0.013,
      )
    }
    const first = kit.body.children.length
    const ring = new T.Mesh(new T.TorusGeometry(0.174, 0.018, 12, 84), pad)
    ring.geometry.rotateY(Math.PI / 2).rotateZ(tilt)
    ring.position.set(...p(0, 0))
    kit.body.add(ring)
    line(satin, circle(0.158, 0.006), 0.0022)
    for (const s of [-1, 1]) {
      const rim = (pts) => pts.map(([z, y, x]) => p(z * s, y, x))
      // Side grips and thumb switches
      line(
        satin,
        samples(20, (t) =>
          p(s * 0.174 * Math.cos(t * 1.2 - 0.6), 0.174 * Math.sin(t * 1.2 - 0.6), 0),
        ),
        0.019,
      )
      const controls = (relief) =>
        rim([
          [0.056, 0.039, relief],
          [0.123, 0.029, relief],
          [0.153, 0.012, relief],
          [0.164, -0.029, relief],
          [0.066, -0.041, relief],
          [0.056, 0.039, relief],
        ])
      strip(satin, controls(-0.025), controls(0.015))
      patch(m.seam, controls(0.015))
      knob(rubber, ...p(s * 0.116, 0.004, 0.017), 0.022, 0.006, tilt)
      knob(m.seam, ...p(s * 0.116, 0.004, 0.021), 0.02, 0.005, tilt)
      knob(satin, ...p(s * 0.116, 0.004, 0.025), 0.008, 0.004, tilt)
      for (let j = 0; j < 4; j++) {
        const a = (j * Math.PI) / 2
        knob(
          trim,
          ...p(s * 0.116 + 0.014 * Math.cos(a), 0.004 + 0.014 * Math.sin(a), 0.024),
          0.00145,
          0.001,
          tilt,
        )
      }
      line(
        rubber,
        rim([
          [0.068, -0.017, 0.017],
          [0.156, -0.017, 0.017],
        ]),
        0.0017,
      )
      for (let j = 0; j < 3; j++) {
        box(
          pad,
          p(s * (0.086 + 0.025 * j), -0.026, 0.017),
          [0.004, 0.012, 0.022],
          0.001,
        ).rotation.z = tilt
        line(
          trim,
          [p(s * (0.083 + 0.025 * j), -0.026, 0.02), p(s * (0.09 + 0.025 * j), -0.026, 0.02)],
          0.0009,
        )
      }
    }
    const spoke = (pts) => pts.map(([z, y]) => p(z, y, 0.014))
    const outside = spoke([
      [-0.08, -0.042],
      [-0.034, -0.162],
      [-0.025, -0.17],
      [0.025, -0.17],
      [0.034, -0.162],
      [0.08, -0.042],
    ])
    const inside = spoke([
      [-0.064, -0.042],
      [-0.021, -0.146],
      [-0.015, -0.153],
      [0.015, -0.153],
      [0.021, -0.146],
      [0.064, -0.042],
    ])
    patch(satin, inside)
    strip(trim, outside, inside)
    const airbag = (scale, x) =>
      [
        [0, -0.096],
        [0.038, -0.094],
        [0.079, -0.035],
        [0.087, -0.018],
        [0.087, 0.012],
        [0.078, 0.041],
        [0.071, 0.048],
        [0.052, 0.052],
        [-0.052, 0.052],
        [-0.071, 0.048],
        [-0.078, 0.041],
        [-0.087, 0.012],
        [-0.087, -0.018],
        [-0.079, -0.035],
        [-0.038, -0.094],
        [0, -0.096],
      ].map(([z, y]) => p(z * scale, y * scale, x))
    strip(rubber, airbag(1, -0.018), airbag(1, 0.033))
    strip(m.gunmetal, airbag(1, 0.033), airbag(0.967, 0.037))
    strip(pad, airbag(0.967, 0.037), airbag(0.91, 0.045))
    patch(pad, airbag(0.91, 0.045))
    knob(satin, ...p(0, 0, 0.046), 0.032, 0.005, tilt).geometry.scale(1, 0.73, 1)
    for (const [w, h, v, r] of [
      [0.033, 0.022, 0, 0.0026],
      [0.009, 0.019, -0.001, 0.0023],
      [0.023, 0.008, 0.009, 0.0022],
    ]) {
      const points = samples(
        32,
        (t) =>
          new T.Vector3(
            ...p(w * Math.cos(t * Math.PI * 2), v + h * Math.sin(t * Math.PI * 2), 0.051),
          ),
      )
      const emblem = new T.TubeGeometry(
        new T.CatmullRomCurve3(points.slice(0, -1), true),
        32,
        r,
        6,
        true,
      )
      kit.body.add(new T.Mesh(emblem, m.badge))
    }
    // Batch the rim, horn and spokes around the tilted steering axis.
    const rim = new T.Group()
    rim.add(...kit.body.children.slice(first))
    batchParts(rim)
    const wheel = new T.Group()
    wheel.name = 'steering-wheel'
    wheel.position.copy(hub)
    rim.position.copy(hub).negate()
    wheel.add(rim)
    kit.body.add(wheel)
  }
}
