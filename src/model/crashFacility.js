import * as T from 'three'

// World metres. Pearl approaches along -X. The barrier face is exactly x=0.
// Bake the fixed steelwork into a single draw, independent of the truss count.
const steel = 0x526273
const dark = 0x202831
const zinc = 0x87929c
const amber = 0xffb819
const safety = '#ffbd19'
const white = 0xe8f1f6
const ink = '#121922'
const floorRotation = -Math.PI / 2

function shop(name) {
  const root = new T.Group()
  root.name = name
  const positions = [],
    colors = [],
    normals = []
  const cube = new T.BoxGeometry()
  const point = new T.Vector3(),
    n = new T.Vector3(),
    rgb = new T.Color()
  const aim = new T.Quaternion(),
    vertical = new T.Vector3(0, 1, 0)
  function box(color, x, y, z, l, h, w, rotation) {
    rgb.setHex(color)
    for (const j of cube.index.array) {
      point.fromBufferAttribute(cube.attributes.position, j)
      point.set(point.x * l, point.y * h, point.z * w)
      n.fromBufferAttribute(cube.attributes.normal, j)
      if (rotation) {
        point.applyQuaternion(rotation)
        n.applyQuaternion(rotation)
      }
      positions.push(point.x + x, point.y + y, point.z + z)
      normals.push(n.x, n.y, n.z)
      colors.push(rgb.r, rgb.g, rgb.b)
    }
  }
  function beam(color, a, b, width) {
    const dir = point.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const length = dir.length()
    aim.setFromUnitVectors(vertical, dir.normalize())
    box(color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, width, length, width, aim)
  }
  function bake() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    root.add(
      new T.Mesh(
        g,
        new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.09 }),
      ),
    )
    positions.length = normals.length = colors.length = 0
    cube.dispose()
    root.traverse((m) => m.layers.set(1))
    return root
  }
  function dispose() {
    const materials = new Set(),
      maps = new Set()
    root.traverse((m) => {
      if (m.isInstancedMesh) m.dispose()
      m.geometry?.dispose()
      if (m.material) materials.add(m.material)
      if (m.material?.map) maps.add(m.material.map)
    })
    for (const m of materials) m.dispose()
    for (const t of maps) t.dispose()
    root.removeFromParent()
  }
  return { root, box, beam, bake, dispose }
}

function paint(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return new T.MeshBasicMaterial({ map, toneMapped: false })
}

function panel(root, material, x, y, z, w, h, yaw = 0, tilt = 0) {
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), material)
  mesh.position.set(x, y, z)
  mesh.rotation.set(tilt, yaw, 0, 'YXZ')
  root.add(mesh)
  return mesh
}

function target(ctx, x, y, r) {
  ctx.fillStyle = ink
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = safety
  for (const a of [0, Math.PI]) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.arc(x, y, r * 0.88, a, a + Math.PI / 2)
    ctx.fill()
  }
}

function chevrons(ctx, x, y, w, h, step) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.fillStyle = safety
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = ink
  for (let u = x - h; u < x + w + h; u += step) {
    ctx.beginPath()
    ctx.moveTo(u, y)
    ctx.lineTo(u + step / 2, y)
    ctx.lineTo(u + step / 2 + h * 0.72, y + h)
    ctx.lineTo(u + h * 0.72, y + h)
    ctx.fill()
  }
  ctx.restore()
}

function shadow(ctx, x, z, w, h, strength) {
  ctx.save()
  ctx.translate(x, z)
  ctx.scale(w, h)
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  g.addColorStop(0, 'rgba(5,10,19,' + strength + ')')
  g.addColorStop(0.52, 'rgba(5,10,19,' + strength * 0.64 + ')')
  g.addColorStop(1, 'rgba(5,10,19,0)')
  ctx.fillStyle = g
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

// Exterior in the open training area. Its origin is the centre of the
// threshold, with no posts or fixtures within 3.18 m of the lane centre.
export function makeCrashGarage() {
  const { root, box, bake, dispose } = shop('Crash test garage')
  const sign = paint(1024, 192, (ctx, w, h) => {
    ctx.fillStyle = safety
    ctx.fillRect(0, 0, w, h)
    target(ctx, 105, 96, 70)
    ctx.fillStyle = ink
    ctx.font = '900 139px Arial, sans-serif'
    ctx.fillText('CRASH TEST', 217, 145, 771)
  })
  const warning = paint(384, 40, (ctx, w, h) => chevrons(ctx, 0, 0, w, h, 64))
  const entry = paint(512, 1024, (ctx, w, h) => {
    const fade = ctx.createLinearGradient(0, 0, 0, h)
    fade.addColorStop(0, '#1a2029')
    fade.addColorStop(0.44, '#384351')
    fade.addColorStop(1, '#53606c')
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, w, h)
    for (const i of [0, 1]) {
      const side = i === 0 ? 0 : w - 17
      ctx.fillStyle = safety
      ctx.fillRect(side, 0, 17, h)
      for (let j = 0; j < 19; j++) {
        ctx.fillStyle = ink
        ctx.fillRect(side, j * 52, 17, 26)
      }
      ctx.fillStyle = '#bcc6cf'
      ctx.fillRect(i === 0 ? 76 : w - 80, 0, 4, h)
    }
    ctx.strokeStyle = safety
    ctx.lineWidth = 17
    for (const y of [515, 666, 817]) {
      ctx.beginPath()
      ctx.moveTo(134, y + 56)
      ctx.lineTo(256, y)
      ctx.lineTo(378, y + 56)
      ctx.stroke()
    }
    ctx.fillStyle = '#f4f8fc'
    ctx.textAlign = 'center'
    ctx.font = '900 56px Arial, sans-serif'
    ctx.fillText('ENTER', 256, 961)
  })
  // Let the markings fade with the course when parking. Draw the
  // approach above the grid and under the vehicle's contact shadow.
  for (const m of [entry, warning, sign]) m.transparent = true
  entry.depthWrite = false
  panel(root, entry, 1, 0.004, 0, 7.88, 18, Math.PI / 2, floorRotation).renderOrder = -0.9
  box(dark, -4, 2.8, -3.8, 8, 5.6, 0.4)
  box(dark, -4, 2.8, 3.8, 8, 5.6, 0.4)
  box(dark, -7.9, 2.8, 0, 0.2, 5.6, 8)
  box(steel, -4, 5.64, 0, 8, 0.16, 8)
  box(dark, -3.94, 5.77, 0, 7.88, 0.1, 7.92)
  box(dark, -0.32, 4.78, 0, 0.65, 1.97, 7.95)
  panel(root, sign, 0.014, 4.87, 0, 7.68, 1.44, Math.PI / 2)
  panel(root, warning, 0.014, 3.9, 0, 6.36, 0.22, Math.PI / 2)
  for (const s of [-1, 1]) {
    box(steel, -0.29, 1.93, s * 3.59, 0.58, 3.86, 0.82)
    box(amber, -0.27, 1.91, s * 3.29, 0.57, 3.82, 0.2)
    box(white, 0.02, 1.89, s * 3.28, 0.025, 3.56, 0.069)
    for (let i = 0; i < 9; i++) box(steel, -0.5 - i * 0.88, 2.77, s * 3.967, 0.085, 5.55, 0.06)
    box(dark, -4, 4.37, s * 3.98, 7.6, 1.66, 0.04)
    panel(root, sign, -4, 4.37, s * 4.01, 7.36, 1.38, s > 0 ? 0 : Math.PI)
    box(amber, -4, 0.24, s * 3.93, 7.95, 0.47, 0.14)
    for (let i = 0; i < 3; i++) {
      box(steel, -1.5 - i * 2.4, 1.92, s * 3.53, 0.25, 3.84, 0.14)
      box(white, -1.5 - i * 2.4, 2.04, s * 3.43, 0.09, 2.8, 0.07)
    }
    for (let j = 0; j < 5; j++)
      box(j % 2 ? dark : amber, 0.035, 0.18 + j * 0.31, s * 3.68, 0.082, 0.31, 0.28)
  }
  for (let i = 0; i < 5; i++) {
    box(dark, -0.84 - i * 1.58, 3.93, 0, 0.28, 0.23, 7.25)
    box(white, -0.84 - i * 1.58, 3.77, 0, 0.11, 0.09, 5.85)
  }
  box(steel, -7.73, 1.91, 0, 0.1, 3.82, 6.06)
  for (let i = 0; i < 17; i++) box(dark, -7.67, 0.15 + i * 0.222, 0, 0.03, 0.025, 6.06)
  panel(root, warning, -7.64, 0.54, 0, 6, 0.54, Math.PI / 2)
  return { root: bake(), dispose }
}

const hallStart = -116
const hallEnd = 120
const hallLength = hallEnd - hallStart
const hallMid = (hallStart + hallEnd) / 2
const cameraStations = [0.8, 5.7, 11.8, 30]

function concrete(ctx, w, h) {
  const gradient = ctx.createLinearGradient(0, 0, 0, h)
  gradient.addColorStop(0, '#35404c')
  gradient.addColorStop(0.25, '#778593')
  gradient.addColorStop(0.45, '#96a2ab')
  gradient.addColorStop(1, '#566373')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, w, h)
  // Seed the aggregate and tyre wear so replays match exactly.
  let seed = 821
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 80000; i++) {
    ctx.fillStyle = i % 2 ? '#f0f4fc10' : '#1a283210'
    ctx.fillRect(random() * w, random() * h, random() * 6, random() * 3)
  }
  ctx.scale(w / 60, h / 25)
  ctx.translate(10, 11)
  ctx.fillStyle = '#16273952'
  for (let x = -9; x < 50; x += 4) ctx.fillRect(x, -11, 0.025, 25)
  for (let z = -10; z < 14; z += 4) ctx.fillRect(-10, z, 60, 0.025)

  for (const s of [-1, 1]) {
    for (let i = 0; i < 60; i++) {
      const z = s * (0.59 + random() * 0.45)
      ctx.fillStyle = '#0b162309'
      const x = -10 + random() * 60
      const length = random() * 25
      const depth = 0.02 + random() * 0.07
      ctx.fillRect(x, z, length, depth)
      if (x + length > 50) ctx.fillRect(x - 60, z, length, depth)
    }
    ctx.fillStyle = '#f9fbff'
    ctx.fillRect(-10, 1.48 * s, 60, 0.07)
    ctx.fillStyle = safety
    ctx.fillRect(-10, 2.49 * s, 60, 0.084)
    for (let x = -10; x < 50; x++) {
      ctx.fillStyle = '#e7eef6'
      ctx.fillRect(x, 1.97 * s, 0.042, 0.2 * s)
      for (let i = 1; i < 5; i++) ctx.fillRect(x + i * 0.2, 1.97 * s, 0.025, 0.09 * s)
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? ink : '#eff7ff'
        ctx.fillRect(x + i * 0.25, 1.56 * s, 0.25, 0.22 * s)
      }
    }
  }
}

// One 60 m repeat retains the 40 texels/m concrete and registration
// scales throughout. Unique contact shadows stay with their fixtures.
function track({ root, box }) {
  const slab = paint(2400, 1000, concrete)
  slab.map.wrapS = T.RepeatWrapping
  slab.map.repeat.x = hallLength / 60
  slab.map.offset.x = (hallStart + 10) / 60
  panel(root, slab, hallMid, -0.006, 1.5, hallLength, 25, 0, floorRotation)
  box(dark, hallEnd / 2, -0.013, 0, hallEnd, 0.028, 0.116)
  for (const s of [-1, 1]) box(zinc, hallEnd / 2, -0.006, s * 0.089, hallEnd, 0.023, 0.046)
}

function contact(root, x, z, length, width, draw) {
  const shade = paint(Math.round(length * 24), Math.round(width * 24), (ctx, w, h) => {
    ctx.translate(w / 2, h / 2)
    ctx.scale(w / length, h / width)
    draw(ctx)
  })
  shade.transparent = true
  shade.depthWrite = false
  shade.polygonOffset = true
  shade.polygonOffsetFactor = -1
  shade.polygonOffsetUnits = -1
  panel(root, shade, x, -0.005, z, length, width, 0, floorRotation).renderOrder = -1
}

function impactWall(root, box, beam) {
  contact(root, -1, 0, 7.1, 6.1, (ctx) => {
    shadow(ctx, 0, 0, 3.52, 3.05, 0.85)
    shadow(ctx, 0, 0, 2.37, 2.32, 0.85)
  })
  box(steel, -1.23, 0.78, 0, 2.34, 1.56, 3.4)
  box(dark, -0.035, 0.78, 0, 0.06, 1.56, 3.4)
  const side = paint(768, 512, (ctx, w, h) => {
    ctx.fillStyle = ink
    ctx.fillRect(0, 0, w, h)
    chevrons(ctx, 0, 0, w, 136, 155)
    chevrons(ctx, 0, h - 136, w, 136, 155)
    ctx.fillStyle = 'white'
    ctx.font = '900 89px Arial, sans-serif'
    ctx.fillText('RIGID', 45, 268)
    ctx.fillStyle = safety
    ctx.font = 'bold 44px monospace'
    ctx.fillText('BARRIER 01', 48, 332)
    target(ctx, 528, 256, 93)
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 ? ink : 'white'
      ctx.fillRect(713, i * 32, 55, 32)
    }
  })
  const face = paint(1024, 472, (ctx, w, h) => {
    ctx.fillStyle = '#56606a'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#687381'
      ctx.fillRect(i * 256 + 2, 4, 252, 464)
      for (const y of [19, 452]) {
        ctx.fillStyle = ink
        for (let j = 0; j < 3; j++) ctx.fillRect(i * 256 + 31 + j * 93, y, 10, 10)
      }
    }
    for (const x of [0, w - 70]) {
      for (let j = 0; j < 8; j++) {
        ctx.fillStyle = j % 2 ? ink : safety
        ctx.fillRect(x, (j * h) / 8, 70, h / 8)
      }
      for (const y of [95, 377]) target(ctx, x ? 864 : 160, y, 52)
    }
    ctx.fillStyle = '#eef0f4'
    ctx.fillRect(w / 2 - 4, 0, 8, h)
  })
  panel(root, face, 0, 0.78, 0, 3.4, 1.56, Math.PI / 2)
  for (const s of [-1, 1]) {
    panel(root, side, -1.2, 0.78, 1.705 * s, 2.39, 1.56, s === 1 ? 0 : Math.PI)
    for (let i = 0; i < 3; i++) box(zinc, -2.41, 0.78, s * (0.42 + i * 0.49), 0.08, 1.56, 0.1)
    beam(zinc, [-3.49, 0.1, s * 1.39], [-2.44, 1.33, s * 1.39], 0.24)
  }
  box(dark, -2.94, 0.095, 0, 1.26, 0.19, 3.21)
}

function serviceDoor(box, x) {
  box(dark, x, 1.21, -10.58, 1.39, 2.42, 0.29)
  box(0x495a6d, x, 1.14, -10.4, 1.18, 2.28, 0.13)
  box(0x92b0be, x, 1.62, -10.32, 0.67, 0.43, 0.04)
  box(zinc, x, 1.07, -10.28, 1, 0.06, 0.06)
  box(0x3ea681, x, 2.54, -10.35, 0.48, 0.19, 0.18)
  for (const side of [-1, 1]) {
    box(steel, x + side * 1.35, 0.8, -10.48, 0.38, 1.6, 0.45)
    box(dark, x + side * 1.35, 1.31, -10.245, 0.24, 0.3, 0.032)
  }
}

function truss(box, beam, x, extended = false) {
  box(steel, x, 4.7, -10.65, 0.24, 9.4, 0.42)
  // Shallow bracing on the opposite wall preserves camera clearance.
  box(steel, x, 4.7, 13.78, 0.22, 9.4, 0.4)
  box(white, x, 4.86, 13.54, 2.65, 0.081, 0.12)
  for (const s of [-1, 1]) beam(steel, [x, 8.23, 13.72], [x + s * 2.81, 5.48, 13.72], 0.112)
  box(steel, x, 8.34, 1.5, 0.19, 0.27, 25)
  for (let i = 0; i < 12; i++) {
    beam(steel, [x, 8.4 + (i % 2), -10.5 + 2 * i], [x, 9.4 - (i % 2), -8.5 + 2 * i], 0.1)
  }
  for (const z of [-7, -3, 3, 7]) {
    box(steel, x, 8.03, z, 4.8, 0.19, 0.83)
    box(white, x, 7.91, z, 4.54, 0.06, 0.61)
  }
  if (!extended && x === 3) box(white, 2.42, 4.86, -10.34, 2.25, 0.081, 0.12)
  else box(white, x, 4.86, -10.34, 2.65, 0.081, 0.12)
}

// The central 60 m retains its unique equipment. Reuse one detailed
// two-truss section for all 15 additional bays in a single draw.
function extensionBays() {
  const { box, beam, bake } = shop('High bay')
  for (const x of [-3, 3]) truss(box, beam, x, true)
  serviceDoor(box, 0)
  for (let x = -5; x < 6; x += 2) {
    box(steel, x, 5.9, -8.99, 0.051, 1.08, 0.05)
    beam(steel, [x, 4.12, -10.63], [x, 5.21, -9.07], 0.088)
  }
  for (let x = -5.9; x < 6; x += 1.5) {
    box(steel, x, 6.35, -10.78, 0.07, 1.55, 0.18)
    box(0x607689, x + 0.67, 6.94, -10.81, 1.26, 0.076, 0.1)
  }
  const template = bake().children[0]
  const sections = new T.InstancedMesh(template.geometry, template.material, 15)
  sections.name = 'Launch and runout bays'
  const pose = new T.Matrix4()
  let index = 0
  for (const [from, to, n] of [
    [hallStart, -10, 9],
    [50, hallEnd, 6],
  ]) {
    const length = (to - from) / n
    pose.makeScale(length / 12, 1, 1)
    for (let i = 0; i < n; i++) {
      pose.setPosition(from + length * (i + 0.5), 0, 0)
      sections.setMatrixAt(index++, pose)
    }
  }
  return sections
}

// Opposite the impact cameras: a service gantry, access doors and a
// pair of roller shutters. Their bases stay outside the painted run-up.
function serviceArea(box, beam) {
  for (const x of [-6, 12, 24, 36, 48]) serviceDoor(box, x)
  for (const x of [hallStart, hallEnd]) {
    const side = x < 0 ? 1 : -1
    box(steel, x + side * 0.27, 2.31, 0, 0.3, 4.62, 5.63)
    for (let i = 0; i < 22; i++) box(dark, x + side * 0.43, 0.1 + i * 0.21, 0, 0.02, 0.025, 5.6)
    for (const z of [-2.86, 2.86]) {
      box(dark, x + side * 0.46, 2.33, z, 0.21, 4.66, 0.22)
      for (let i = 0; i < 6; i++)
        box(i % 2 ? dark : amber, x + side * 0.83, 0.12 + i * 0.24, z, 0.18, 0.24, 0.18)
    }
    box(zinc, x + side * 0.32, 4.75, 0, 0.48, 0.28, 6)
    box(white, x + side * 0.58, 4.72, 0, 0.04, 0.08, 4.2)
  }
  box(dark, hallMid, 5.26, -9.94, hallLength, 0.2, 1.86)
  box(steel, hallMid, 5.3, -8.96, hallLength, 0.13, 0.12)
  for (const y of [5.9, 6.42]) box(amber, hallMid, y, -8.99, hallLength, 0.046, 0.045)
  for (let x = -9; x < 50; x += 2) {
    box(steel, x, 5.9, -8.99, 0.051, 1.08, 0.05)
    if (x !== 5 && x !== 7) beam(steel, [x, 4.12, -10.63], [x, 5.21, -9.07], 0.088)
  }
  for (let x = -7; x < 50; x += 6) {
    if (x === 5) continue // Keep the gallery approach clear.
    box(dark, x, 1.09, -7.64, 0.074, 2.18, 0.09)
    box(zinc, x, 1.92, -7.64, 0.76, 0.69, 0.15)
    for (const i of [-1, 1]) box(white, x, 1.92 + i * 0.16, -7.53, 0.62, 0.24, 0.089)
    box(dark, x, 0.054, -7.64, 0.53, 0.108, 0.38)
  }
}

// The observation camera looks through the gap between the two inner
// stanchions. Local origin is the observers' standing mark on the deck.
function observationDeck() {
  const { root, box, beam, bake } = shop('Observation balcony')
  root.position.set(5.7, 2.85, -8.55)
  const rail = 0.53
  box(dark, 0, -0.132, -0.884, 4.02, 0.25, 2.91)
  box(0x687784, 0, -0.032, -0.884, 3.99, 0.064, 2.9)
  box(zinc, 0, -0.244, 0.57, 4.03, 0.028, 0.036)
  box(steel, 0, 0.058, rail, 4.01, 0.116, 0.053)
  box(amber, 0, 0.108, rail + 0.028, 4.01, 0.021, 0.01)
  for (const s of [-1, 1]) {
    const x = s * 1.8
    // Column base plates and diagonal brackets beneath the overhang.
    box(steel, x, -1.54, -0.47, 0.156, 2.58, 0.156)
    box(zinc, x, -2.812, -0.47, 0.35, 0.076, 0.35)
    box(steel, x, -0.327, -0.86, 0.19, 0.14, 2.88)
    beam(steel, [x, -1.085, -0.48], [x, -0.39, 0.396], 0.108)
    beam(steel, [x, -1.54, -0.47], [x, -0.39, -2.13], 0.108)
    box(amber, x, -2.636, -0.47, 0.168, 0.256, 0.168)
    for (const z of [rail, -0.77, -2.01]) box(steel, s * 1.961, 0.505, z, 0.062, 1.01, 0.062)
    for (const y of [0.112, 0.51, 1.015])
      box(y > 0.9 ? amber : steel, s * 1.961, y, -0.76, 0.059, 0.05, 2.58)
    for (const d of [1.116, 1.94]) {
      box(steel, s * d, 0.549, rail, 0.045, 0.895, 0.048)
      for (const y of [0.215, 0.852]) {
        box(zinc, s * d, y, rail + 0.03, 0.11, 0.051, 0.023)
        box(dark, s * d, y, rail + 0.046, 0.019, 0.019, 0.011)
      }
    }
    // Return the transverse truss around the control-room opening.
    beam(steel, [x, 1.32, -2.02], [x, 2.34, -0.53], 0.098)
    box(steel, x, 1.13, -2.106, 0.1, 2.26, 0.2)
    box(white, 1.479 * s, -0.276, 0.394, 0.52, 0.024, 0.081)
    box(amber, s * 1.74, 0.001, -0.78, 0.045, 0.002, 2.26)
  }
  box(zinc, 0, 0.989, rail, 3.975, 0.052, 0.066)
  box(amber, 0, 1.02, rail, 3.975, 0.027, 0.067)
  const glass = paint(768, 176, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#c9eefb10')
    g.addColorStop(0.6, '#a2d7f11a')
    g.addColorStop(1, '#36537557')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#defaff8c'
    for (const x of [164, 603]) ctx.fillRect(x, 0, 1.3, h)
    ctx.fillStyle = '#eaf8ff87'
    for (let x = 0; x < w; x += 22) ctx.fillRect(x, h - 20, 7, 3)
  })
  glass.transparent = true
  glass.depthWrite = false
  glass.side = T.DoubleSide
  glass.forceSinglePass = true
  panel(root, glass, 0, 0.54, rail, 3.91, 0.86)
  const sign = paint(1024, 92, (ctx, w, h) => {
    ctx.fillStyle = ink
    ctx.fillRect(0, 0, w, h)
    for (const x of [0, 822]) chevrons(ctx, x, 0, 202, h, 76)
    ctx.fillStyle = 'white'
    ctx.font = 'bold 61px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('OBSERVATION', 512, 68)
  })
  panel(root, sign, 0, -0.128, 0.576, 2.15, 0.193)
  // Smoked observation window, instrument racks and recessed strip lights.
  // The centre stays low contrast behind faces in the reaction camera.
  const window = paint(1024, 448, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#152231')
    g.addColorStop(0.21, '#51697b')
    g.addColorStop(0.72, '#344c5c')
    g.addColorStop(1, '#1b2a39')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    for (const offset of [0, 746]) {
      ctx.save()
      ctx.translate(offset === 0 ? -82 : 82, 0)
      ctx.fillStyle = '#243341'
      ctx.fillRect(offset + 5, 124, 265, 350)
      for (let i = 0; i < 6; i++) {
        const y = 141 + i * 47
        ctx.fillStyle = '#162633'
        ctx.fillRect(offset + 18, y, 237, 34)
        ctx.fillStyle = '#52687b'
        ctx.fillRect(offset + 67, y + 10, 164, 4)
        for (let j = 0; j < 8; j++) {
          ctx.fillStyle = (i + j) % 3 ? '#7398ab' : i % 2 ? '#e1b55a' : '#80c6ba'
          ctx.fillRect(offset + 81 + j * 18, y + 19, 9, 4)
        }
      }
      ctx.restore()
    }
    ctx.fillStyle = '#b6d7eb12'
    for (let i = 0; i < 4; i++) ctx.fillRect(296 + i * 144, 22, 1.4, h)
    ctx.fillStyle = '#b8dcea44'
    ctx.fillRect(0, 0, w, 12)
  })
  box(dark, 0, 1.108, -2.203, 3.58, 2.195, 0.191)
  panel(root, window, 0, 1.418, -2.104, 3.476, 1.52)
  for (const x of [-1.75, -1.14, 1.14, 1.75]) box(steel, x, 1.415, -2.07, 0.04, 1.55, 0.06)
  box(zinc, 0, 0.64, -2.07, 3.54, 0.049, 0.099)
  box(zinc, 1.316, 0.438, -2.042, 0.164, 0.025, 0.078)
  box(steel, 1.14, 0.32, -2.07, 0.04, 0.64, 0.06)
  box(dark, 0, 2.247, -1.04, 3.52, 0.074, 0.18)
  box(white, 0, 2.198, -1.04, 3.19, 0.024, 0.106)
  return bake()
}

function instruments({ root, box, beam }) {
  // Instrument tripods, each with its own aim point on the test lane.
  for (const x of cameraStations) {
    const z = -3.38
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3
      beam(zinc, [x, 1.1, z], [x + Math.cos(a) * 0.42, 0.02, z + Math.sin(a) * 0.42], 0.039)
    }
    box(dark, x, 1.13, z, 0.27, 0.14, 0.24)
    box(amber, x, 1.35, z, 0.36, 0.31, 0.38)
    box(dark, x, 1.35, z + 0.24, 0.21, 0.19, 0.12)
    box(0x31516a, x, 1.35, z + 0.31, 0.14, 0.14, 0.04)
    box(white, x, 1.61, z, 0.48, 0.14, 0.24)
  }
  contact(root, 15, -3.38, 34, 1.5, (ctx) => {
    for (const x of cameraStations) shadow(ctx, x - 15, 0, 1.18, 0.73, 0.52)
  })
  const lamps = [0, 1, 2].map(() => new T.MeshBasicMaterial({ toneMapped: false }))
  function signal({ box, root }, x, z) {
    box(dark, x, 1.02, z, 0.09, 2.04, 0.09)
    box(amber, x, 0.08, z, 0.49, 0.16, 0.42)
    box(dark, x, 2.28, z, 0.53, 1.32, 0.26)
    for (let i = 0; i < 3; i++) {
      const lens = new T.Mesh(new T.SphereGeometry(0.152, 14, 10), lamps[i])
      lens.position.set(x, 2.67 - i * 0.389, z + 0.12)
      root.add(lens)
    }
  }
  signal({ box, root }, 0.04, -2.86)
  const start = shop('Launch signal')
  signal(start, -1.35, -2.75) // Clear all tripod legs as the release point moves.
  for (const s of [-1, 1]) start.box(white, -2.4, -0.005, 0.797 * s, 0.11, 0.005, 1.404)
  root.add(start.bake())
  return { lamps, start: start.root }
}

export function makeCrashFacility() {
  const { root, box, beam, bake, dispose } = shop('Pearl impact lab')
  track({ root, box })
  // Keep the barrier separate for the post-test inspection camera.
  const barrier = shop('Impact barrier')
  impactWall(barrier.root, barrier.box, barrier.beam)
  root.add(barrier.bake())
  serviceArea(box, beam)
  root.add(observationDeck())

  // High bay and glazed observation gallery. Keep the near side clear
  // for the dolly that follows the car during the launch and impact.
  box(dark, hallMid, 9.62, 1.5, hallLength, 0.12, 25)
  box(dark, hallMid, 4.8, -11.07, hallLength, 9.6, 0.14)
  box(dark, hallMid, 4.8, 14.07, hallLength, 9.6, 0.14)
  for (const x of [hallStart, hallEnd]) {
    box(0x323f4d, x, 4.8, 1.5, 0.2, 9.6, 25)
    for (let z = -10; z <= 14; z += 4) box(steel, x, 4.8, z, 0.6, 9.6, 0.26)
    box(zinc, x, 0.61, 1.5, 0.34, 1.22, 25)
    box(amber, x, 1.28, 1.5, 0.43, 0.13, 25)
  }
  box(0x465361, hallMid, 0.78, 13.93, hallLength, 1.56, 0.13)
  box(amber, hallMid, 1.51, 13.83, hallLength, 0.089, 0.09)
  box(steel, hallMid, 5.47, 13.73, hallLength, 0.09, 0.22)
  box(0x465361, hallMid, 0.78, -10.93, hallLength, 1.56, 0.13)
  box(amber, hallMid, 1.51, -10.83, hallLength, 0.089, 0.09)
  box(0x384b5c, hallMid, 6.35, -10.91, hallLength, 1.48, 0.1)
  for (let x = -9; x < 50; x += 1.5) {
    box(steel, x, 6.35, -10.78, 0.07, 1.55, 0.18)
    box(0x607689, x + 0.67, 6.94, -10.81, 1.26, 0.076, 0.1)
  }
  for (let x = -9; x < 50; x += 6) truss(box, beam, x)
  root.add(extensionBays())
  for (const y of [5.47, 7.21, 7.48]) box(steel, hallMid, y, -10.52, hallLength, 0.09, 0.22)
  const title = paint(1536, 256, (ctx, w, h) => {
    ctx.fillStyle = ink
    ctx.fillRect(0, 0, w, h)
    target(ctx, 132, 128, 96)
    ctx.font = '900 144px Arial, sans-serif'
    ctx.fillStyle = 'white'
    ctx.fillText('PEARL', 266, 177, 480)
    ctx.fillStyle = safety
    ctx.fillText('IMPACT LAB', 777, 177, 725)
  })
  const bay = paint(512, 256, (ctx, w, h) => {
    ctx.fillStyle = safety
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = ink
    ctx.font = '900 127px Arial, sans-serif'
    ctx.fillText('BAY 01', 34, 171, 444)
  })
  panel(root, title, 1.52, 3.42, -10.37, 4.26, 0.71)
  for (const x of [-96, -57, -22, 41.7, 78, 110])
    panel(root, title, x, x === 41.7 ? 3.08 : 3.49, -10.37, 9.42, 1.57)
  for (const x of [14.64, 29.4]) panel(root, bay, x, 3.39, -10.37, 3.61, 1.805)
  panel(root, bay, hallStart + 0.35, 3.45, -6.32, 4.62, 2.31, Math.PI / 2)

  // Fade this rig independently when inspecting from across the rail.
  const rig = shop('Test instruments')
  const { lamps, start } = instruments(rig)
  root.add(rig.bake())
  function update(test) {
    // The striker approaches the perpendicular impact station 12.58 m
    // farther up the same tow rail than the frontal test car.
    start.position.x = (test.towStart ?? 34) + (test.side ? 12.58 : 0)
    for (let i = 0; i < 3; i++) {
      const lit = test.phase === 'countdown' ? i < 4 - test.count : test.phase === 'launch'
      lamps[i].color.setHex(lit ? (test.phase === 'launch' ? 0x47ff86 : 0xff2515) : 0x47252a)
    }
  }
  return { root: bake(), barrier: barrier.root, instruments: rig.root, update, dispose }
}
