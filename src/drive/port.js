import * as T from 'three'
import { hardware } from './interchange.js'

const steel = 0x53616a
const ink = 0x233440
const pearl = 0xdfe2dd
const amber = 0xe8a22f
const containers = [0xa14c39, 0xaf5230, 0x254e75, 0x177d7f, 0xd8d3be, 0x628796, 0x44645b, 0xc47927]

// A flat patch of pavement, a marking or a contact shadow.
function patch({ quad }, x, y, z, l, w, tint) {
  const a = x - l / 2,
    b = x + l / 2,
    c = z - w / 2,
    d = z + w / 2
  quad([a, y, c], [b, y, c], [b, y, d], [a, y, d], tint)
}

function cargo(batch, x, y, z, color, detailed = false) {
  const { box, quad } = batch
  box(x, y + 1.31, z, 12.13, 2.58, 2.44, color)
  if (!detailed) return
  const shade = new T.Color(color).multiplyScalar(0.67).getHex()
  for (let i = -5.5; i <= 5.5; i += 0.69) {
    const a = x + i,
      b = z + 1.225
    quad(
      [a, y + 0.16, b],
      [a + 0.12, y + 0.16, b],
      [a + 0.12, y + 2.45, b],
      [a, y + 2.45, b],
      shade,
    )
  }
  for (const off of [-0.91, -0.15, 0.15, 0.91])
    box(x + 6.08, y + 1.32, z + off, 0.07, 2.47, 0.068, 0xaab2b2)
  box(x - 4.3, y + 1.96, z + 1.23, 2.2, 0.36, 0.02, pearl)
}

// Ship-to-shore crane. The boom runs across the quay, perpendicular to traffic.
function crane(batch, lights, x, hook) {
  const { box, quad } = batch
  const red = 0xbc4d36,
    edge = 0xf88956
  function brace(dx, y, z, v, w, t, color) {
    const a = x + dx,
      offY = ((w - z) * t) / Math.hypot(v - y, w - z),
      offZ = (-(v - y) * t) / Math.hypot(v - y, w - z)
    quad(
      [a, y + offY, z + offZ],
      [a, v + offY, w + offZ],
      [a, v - offY, w - offZ],
      [a, y - offY, z - offZ],
      color,
    )
    quad([a - t, y, z], [a - t, v, w], [a + t, v, w], [a + t, y, z], color)
  }
  for (const dx of [-6, 6]) {
    for (const z of [-35, -58]) {
      box(x + dx, 1.12, z, 4.4, 2, 2.6, steel)
      box(x + dx, 15, z, 2.1, 26, 1.94, red)
      brace(dx, 6, z, 25, -46.5, 0.58, edge)
      brace(dx, 26, z, 46, -54, 0.83, red)
    }
    box(x + dx, 26, -62, 1.2, 1.9, 88, red)
    box(x + dx, 29, -62, 0.88, 0.52, 88, edge)
    for (let j = 0; j < 22; j++)
      brace(dx, 26.5 + 2.4 * (j % 2), -18 - j * 4, 28.9 - 2.4 * (j % 2), -22 - j * 4, 0.21, red)
    for (const z of [-20, -78, -104]) brace(dx, 46, -54, 29, z, 0.15, steel)
    lights.box(x + dx, 47, -54, 0.45, 0.92, 0.45, 0xff3726)
  }
  for (const z of [-35, -58]) box(x, 16, z, 13, 1.8, 1.8, red)
  box(x, 46, -54, 14, 1.2, 1.9, edge)
  box(x, 29, -26, 11, 5.6, 12, pearl)
  box(x, 26, hook, 12, 2.2, 4, steel)
  box(x + 4, 24, hook, 2.3, 2.6, 2.4, amber)
  box(x + 5.18, 24.45, hook, 0.12, 1.18, 2.2, ink)
  const spreader = hook < -62 ? 22.1 : 14.7
  for (const dx of [-4.5, 4.5])
    box(x + dx, (25 + spreader) / 2, hook, 0.13, 25 - spreader, 0.13, steel)
  box(x, spreader, hook, 11.7, 0.48, 2.4, amber)
  cargo(batch, x, spreader - 2.86, hook, 0xad4d3e, true)
  for (const z of [-30, -55, -94]) lights.box(x, 25, z, 6, 0.28, 0.65, 0xffdfad)
}

function terminal(batch, lights, random) {
  const { box, quad } = batch
  const pick = () => containers[Math.floor(random() * containers.length)]
  patch(batch, -600, 0, -37, 960, 50, 0x868787)
  patch(batch, -600, 0.022, -146, 960, 168, 0x467688)
  for (let i = 0; i < 225; i++)
    patch(
      batch,
      -130 - random() * 940,
      0.047,
      -64 - random() * 152,
      3 + random() * 13,
      0.19 + random() * 0.74,
      i % 2 ? 0x65939c : 0x3d687c,
    )
  box(-600, 0.3, -61, 960, 0.6, 2.3, steel)
  for (let x = -142; x > -1070; x -= 12.6) {
    // Breaks in the stacks provide views of the ship and the cranes.
    const near = x > -342 || x < -866 || Math.abs(x + 492) < 27 || Math.abs(x + 720) < 25
    if (!near) continue
    const h = 1 + Math.floor(random() * 4)
    patch(batch, x, 0.022, -22, 12.6, 5.4, steel)
    for (let j = 0; j < h; j++) cargo(batch, x, 2.64 * j, -22, pick(), j === 0)
    if (x > -342 || x < -866) for (let j = 0; j < 5; j++) cargo(batch, x, 2.64 * j, -43, pick())
  }
  for (const [x, z] of [
    [-400, -43],
    [-610, -78],
    [-820, -52],
  ])
    crane(batch, lights, x, z)
  // Moored containership with a raked bow, stacked cargo and bridge wings.
  box(-599, 2, -85, 248, 4, 32, 0x8a3a2b)
  box(-599, 5.45, -85, 248, 4.4, 32, ink)
  box(-599, 7.63, -85, 248, 0.36, 32.6, pearl)
  for (const side of [-1, 1]) {
    const p = -85 + side * 16
    quad([-723, 0.04, p], [-723, 7.7, p], [-757, 8.7, -85], [-744, 0.04, -85], ink)
  }
  box(-497, 13, -85, 16, 11, 23, pearl)
  box(-497, 19.2, -85, 17, 2.5, 30, ink)
  box(-497, 20.7, -85, 18, 0.64, 31, pearl)
  box(-497, 24, -85, 0.48, 8, 0.48, pearl)
  box(-485, 15, -85, 5.4, 16, 8, 0xa45032)
  box(-485, 22.9, -85, 5.48, 2.2, 8.12, ink)
  for (let x = -518; x > -719; x -= 12.5) {
    const h = 2 + Math.floor(3 * random())
    for (let j = 0; j < h; j++) cargo(batch, x, 7.85 + j * 2.64, -71, pick())
    box(x, 7.8 + h * 1.32, -86, 12.1, h * 2.64, 26, pick())
  }
  for (let x = -127; x > -1080; x -= 58) {
    box(x, 8, -15, 0.18, 16, 0.18, steel)
    box(x, 16, -15, 0.6, 0.7, 4, steel)
    lights.box(x, 15.68, -15, 0.74, 0.32, 3.84, 0xffedcb)
  }
}

function freight() {
  const cars = hardware(),
    { box } = cars
  for (let i = 0; i < 17; i++) {
    const x = -15 * i
    box(x, 1.09, 0, 14.94, 0.49, 3.16, steel)
    for (const dx of [-4.8, 4.8]) {
      box(x + dx, 0.6, 0, 3.1, 0.87, 2.9, ink)
      for (const axle of [-0.94, 0.94]) box(x + dx + axle, 0.57, 0, 0.67, 0.62, 3.09, steel)
    }
    if (i) {
      cargo(cars, x, 1.34, 0, containers[i % 8])
      if (i % 4) cargo(cars, x, 3.98, 0, containers[(i * 5 + 2) % 8])
    } else {
      box(-1, 2.92, 0, 11.8, 3.25, 2.85, 0xd07424)
      box(4.1, 3.12, 0, 4.6, 3.65, 3.12, amber)
      box(4.1, 4.07, 0, 4.76, 1.16, 3.15, ink)
      box(4.1, 4.95, 0, 4.91, 0.34, 3.38, steel)
      box(6.55, 2.29, 0, 1.57, 1.83, 3.03, 0xda6324)
      box(-0.26, 1.78, 0, 13.6, 0.4, 3.21, 0xffd465)
      for (let j = 0; j < 9; j++) box(-5.8 + j * 0.73, 3.76, 0, 0.49, 1.23, 2.96, steel)
    }
  }
  return cars.build()
}

// Horizontal body of revolution. Each station is [longitudinal, radius, height].
function hull(batch, stations, z, palette) {
  const point = ([x, r, y], i) => [
    x,
    y + r * Math.cos((i * Math.PI) / 6),
    z + r * Math.sin((i * Math.PI) / 6),
  ]
  for (let i = 0; i < 12; i++) {
    for (let j = 1; j < stations.length; j++) {
      const a = stations[j - 1],
        b = stations[j]
      batch.quad(
        point(a, i),
        point(a, i + 1),
        point(b, i + 1),
        point(b, i),
        palette[Math.min(i, 11 - i)],
      )
    }
  }
}

function airliner() {
  const body = hardware(),
    lights = hardware()
  const { box, quad } = body
  const navy = 0x193f6b,
    sky = 0x42b3cc
  hull(
    body,
    [
      [-20, 0, -0.44],
      [-19, 1, -0.36],
      [-16, 1.86, 0],
      [-13, 2, 0],
      [10, 2, 0],
      [16, 1.28, 0.52],
      [20, 0.24, 1],
      [20, 0, 1],
    ],
    0,
    [0xf5f7fb, 0xf0f2f4, 0xdde2e5, 0xd3d9df, 0x39668c, navy],
  )
  for (const side of [-1, 1]) {
    const wing = (x, y, z) => [x, y, z * side]
    quad(
      wing(-4.6, -0.66, 1.4),
      wing(5.4, -0.66, 1.4),
      wing(9, 0.48, 18),
      wing(7.5, 0.48, 18),
      0xb8c6cf,
    )
    quad(
      wing(-4.6, -0.66, 1.4),
      wing(-4.6, -1.24, 1.4),
      wing(7.5, 0.38, 18),
      wing(7.5, 0.48, 18),
      0x8796a6,
    )
    quad(
      wing(7.5, 0.48, 18),
      wing(9, 0.48, 18),
      wing(9.6, 2.18, 18.57),
      wing(8.84, 2.18, 18.57),
      sky,
    )
    quad(wing(12.6, 0.9, 0.2), wing(17.7, 0.9, 0.2), wing(19.7, 1.56, 7), wing(18, 1.56, 7), navy)
    quad(
      wing(-18.44, 0.62, 0.08),
      wing(-16.84, 1.36, 0.08),
      wing(-15.4, 1.27, 1.5),
      wing(-17.55, 0.59, 1.38),
      ink,
    )
    const z = 6 * side
    box(-1, -1.21, z, 3, 0.86, 0.66, steel)
    hull(
      body,
      [
        [-4.2, 0, -2.25],
        [-4.2, 1, -2.25],
      ],
      z,
      [ink, ink, ink, ink, ink, ink],
    )
    hull(
      body,
      [
        [-4.24, 1.07, -2.25],
        [-3.75, 1.23, -2.25],
        [-1, 1.18, -2.25],
        [0.6, 0.74, -2.25],
        [0.6, 0, -2.25],
      ],
      z,
      [0x488ca9, 0x316e99, 0x284d7b, navy, navy, ink],
    )
    for (let i = 0; i < 34; i++) box(-12.67 + 0.67 * i, 0.4, 1.96 * side, 0.28, 0.36, 0.056, ink)
    for (const x of [-13, 9]) box(x, 0.26, 1.99 * side, 0.72, 1.7, 0.058, 0xb0c0cd)
    lights.box(8.81, 2.18, side * 18.57, 0.47, 0.23, 0.25, side > 0 ? 0x2aff94 : 0xff3826)
  }
  quad([9, 1, 0], [18, 1, 0], [19, 8.4, 0], [16.38, 8.4, 0], navy)
  quad([13.1, 5.08, 0.02], [18.52, 4.71, 0.02], [18.91, 7.7, 0.02], [14.58, 6.58, 0.02], sky)
  lights.box(17.85, 8.48, 0, 0.44, 0.21, 0.29, 0xff2b21)
  const gear = hardware()
  for (const [x, z] of [
    [-13, 0],
    [3, -2.3],
    [3, 2.3],
  ]) {
    gear.box(x, -2.5, z, 0.26, 3.2, 0.24, steel)
    gear.box(x, -4.14, z, 1.08, 0.88, 1.23, ink)
  }
  const jet = body.build(),
    wheels = gear.build(),
    markers = lights.build()
  jet.add(wheels, markers)
  return { jet, wheels, markers }
}

function tower(batch, lights, x, z) {
  const { box } = batch
  box(x, 18, z, 6, 36, 6, 0xa6a29a)
  box(x, 18, z + 3, 2, 36, 0.3, steel)
  box(x, 33, z, 9, 5, 9, 0xc7c3bb)
  box(x, 36, z, 13.2, 1.3, 13.2, steel)
  box(x, 38.5, z, 13, 4, 13, 0x2b5264)
  box(x, 40.7, z, 15, 0.94, 15, pearl)
  box(x, 41.6, z, 8, 1, 8, steel)
  for (const dx of [-6.5, -3.25, 0, 3.25, 6.5]) {
    box(x + dx, 38, z + 6.54, 0.22, 4.6, 0.2, steel)
    box(x + 6.54, 38, z + dx, 0.2, 4.6, 0.22, steel)
  }
  for (const dx of [-3, 1, 2]) {
    box(x + dx, 44, z, 0.14, 6, 0.14, ink)
    lights.box(x + dx, 47, z, 0.24, 0.57, 0.24, 0xff2417)
  }
  lights.box(x, 37, z, 13.12, 0.39, 13.12, 0xffcd7c)
}

function airport(batch, lights) {
  const { box } = batch
  patch(batch, -1655, 0.015, -64, 1070, 43, 0x4e5256)
  patch(batch, -1655, 0, -139, 1070, 107, 0x8d9395)
  for (const z of [-43, -85]) patch(batch, -1655, 0.04, z, 1068, 0.32, pearl)
  for (let x = -1135; x > -2180; x -= 30) {
    patch(batch, x, 0.052, -64, 15, 0.47, pearl)
    for (const z of [-42, -86]) lights.box(x, 0.17, z, 0.44, 0.38, 0.62, 0xffe3a3)
    lights.box(x, 0.18, -101, 0.51, 0.4, 0.52, 0x558bff)
  }
  for (let x = -1160; x > -2160; x -= 248) {
    patch(batch, x, 0.033, -30, 22, 21, 0x656760)
    patch(batch, x, 0.052, -30, 0.29, 21, amber)
    for (const z of [-52, -76]) patch(batch, x, 0.061, z, 34, 3, pearl)
  }
  tower(batch, lights, -1420, -117)
  for (const x of [-1245, -1600, -1820, -2070]) {
    box(x, 9, -163, 162, 18, 52, 0xb3b9bd)
    box(x, 18.32, -163, 165, 1, 55, pearl)
    box(x, 11.63, -136.6, 159, 5, 0.86, 0x355368)
    lights.box(x, 13.9, -136, 158, 0.54, 0.25, 0xfde1aa)
    for (let i = -3; i <= 3; i++) {
      const gate = x + i * 21
      box(gate, 5, -131, 4, 4, 14, 0x778594)
      box(gate + 3, 5, -124, 10, 3, 3, pearl)
      box(gate + 7, 4, -124, 3, 7, 4, steel)
    }
  }
  // Low approach-light racks and amber runway distance boards.
  for (let x = -1140; x > -2180; x -= 68) {
    box(x, 1.06, -32, 0.16, 2.12, 0.16, steel)
    box(x, 2, -32, 0.34, 0.49, 4.9, 0xa63e2b)
    for (let i = -2; i <= 2; i++) lights.box(x, 2.39, -32 + i, 0.27, 0.31, 0.33, 0xffb455)
  }
}

function industry(batch, lights, start, end) {
  const { box, quad } = batch
  for (let x = -start - 90; x > -end + 70; x -= 180) {
    patch(batch, x, 0.008, 83, 171, 93, 0x858889)
    box(x, 6, 83, 124, 12, 51, 0xb6afa4)
    box(x, 12, 83, 125, 1, 52, pearl)
    box(x, 9, 57.44, 122, 1.83, 0.22, steel)
    for (let dx = -53; dx < 60; dx += 10) {
      box(x + dx, 3, 57, 5, 6, 0.96, steel)
      lights.box(x + dx, 6.59, 56.47, 2, 0.34, 0.16, 0xffcc80)
    }
    for (let i = 0; i < 2; i++) {
      const h = i ? 22 : 16,
        a = x + 72,
        z = 56 + i * 25
      const p = (k, y) => [
        a + 10 * Math.cos((Math.PI * k) / 8),
        y,
        z + 10 * Math.sin((Math.PI * k) / 8),
      ]
      for (let j = 0; j < 16; j++) {
        quad(
          p(j, 0),
          p(j, h),
          p(j + 1, h),
          p(j + 1, 0),
          [0xb8bdbe, 0xbac0c1, 0xcdd0cd, 0xd9dbd8, 0xdce1df, 0xe0e2df, 0xd3d6d4, 0xbfc1bf][
            Math.floor(j / 2)
          ],
        )
        quad(p(j, h), [a, h + 2, z], [a, h + 2, z], p(j + 1, h), pearl)
      }
    }
  }
  for (const x of [-start - 309, -start - 346, -end + 143]) {
    for (let i = 0; i < 7; i++)
      box(x, 3.5 + i * 7, 116, 4.8 - i * 0.34, 7, 4.8 - i * 0.34, i % 2 ? 0xab543c : pearl)
    lights.box(x, 49.6, 116, 0.52, 1.2, 0.52, 0xff3726)
  }
}

function turnpikeSign(batch, x, top, bottom) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 320
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#076049'
  ctx.fillRect(0, 0, 768, 320)
  ctx.strokeStyle = ctx.fillStyle = '#f7faf4'
  ctx.lineWidth = 7
  ctx.strokeRect(11, 11, 746, 298)
  ctx.textAlign = 'center'
  ctx.font = 'bold 59px Arial, sans-serif'
  ctx.fillText(top, 384, 98, 690)
  ctx.font = 'bold 96px Arial, sans-serif'
  ctx.fillText(bottom, 384, 236, 690)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const plate = new T.Mesh(
    new T.PlaneGeometry(8.4, 3.5),
    new T.MeshBasicMaterial({ map, toneMapped: false }),
  )
  plate.rotation.y = Math.PI / 2
  plate.position.set(x + 0.16, 4, -15.3)
  batch.box(x, 4, -15.3, 0.24, 3.55, 8.46, steel)
  for (const z of [-18, -12.6]) batch.box(x, 1.23, z, 0.16, 2.46, 0.19, steel)
  return plate
}

export function makePort(nursery) {
  const group = new T.Group()
  let seed = 912
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const blocks = []
  for (const port of [true, false]) {
    const batch = hardware(),
      lights = hardware()
    if (port) {
      terminal(batch, lights, random)
      industry(batch, lights, 120, 1200)
      patch(batch, -675, 0.015, 29, 1090, 5, 0x67605b)
      for (const z of [28.24, 29.76]) batch.box(-675, 0.18, z, 1090, 0.19, 0.18, 0xb8b1a7)
      for (let x = -130; x > -1220; x -= 2.1) patch(batch, x, 0.054, 29, 0.34, 3.45, 0x423735)
    } else {
      airport(batch, lights)
      industry(batch, lights, 1200, 2200)
    }
    const sign = port
      ? turnpikeSign(batch, -125, 'NJ TURNPIKE', 'Port Newark')
      : turnpikeSign(batch, -1121, 'NEWARK LIBERTY', 'EWR Airport')
    const solid = batch.build(),
      glow = lights.build()
    group.add(sign, solid, glow)
    blocks.push({ solid, glow, sign })
  }
  const train = freight(),
    { jet, wheels, markers } = airliner()
  group.add(train, jet)
  const tint = new T.Color(),
    warm = new T.Color(0xffd1ac),
    nightTint = new T.Color(0x506785)
  let trainStart, departure
  function update(
    localDistance,
    { night = 0, twilight = 0, cloud = 0, rain = 0 } = {},
    time = 0,
    reduced = false,
  ) {
    tint
      .setHex(0xffffff)
      .lerp(warm, twilight * (1 - cloud))
      .lerp(nightTint, night)
      .multiplyScalar(1 - 0.31 * cloud - 0.1 * rain)
    const brightness = 0.72 + 0.52 * twilight + 0.82 * night
    blocks.forEach(({ solid, glow, sign }, index) => {
      solid.visible =
        glow.visible =
        sign.visible =
          index ? localDistance > 610 : localDistance < 1720
      solid.material.color.copy(tint)
      glow.material.color.setScalar(brightness)
      sign.material.color.setScalar(1 - 0.35 * night - 0.2 * cloud)
    })
    // Start each pass while the vehicle is still well outside the driver's view.
    if (localDistance < 30) trainStart = undefined
    else trainStart ??= time
    train.position.set(
      -950 + (reduced ? 215 : Math.min(780, Math.max(0, time - (trainStart ?? time)) * 12)),
      0,
      29,
    )
    train.visible = Math.abs(localDistance + train.position.x - 120) < 635
    train.material.color.copy(tint)

    // Accelerate along the runway, rotate, then retract the gear after liftoff.
    if (localDistance < 1170) departure = undefined
    else departure ??= time
    const elapsed = reduced ? 0 : Math.max(0, time - (departure ?? time))
    const roll = Math.min(elapsed, 10),
      air = Math.max(0, elapsed - 10)
    const distance = 1160 + roll * (26 + 2 * roll) + 66 * air
    const pitch = T.MathUtils.smoothstep(elapsed, 8.9, 11.6)
    jet.visible = distance < 2180 && Math.abs(distance - localDistance) < 540
    jet.position.set(-distance, 4.6 + pitch * 0.66 + air * 11, -64)
    jet.rotation.z = -pitch * 0.166
    wheels.visible = air < 2.4
    wheels.position.y = 3 * T.MathUtils.smoothstep(air, 1.3, 2.4)
    markers.material.color.setScalar(brightness)
    jet.material.color.copy(tint)
    wheels.material.color.copy(tint)
  }
  return { group, update }
}
