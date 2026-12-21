import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { PI, sin, cos, abs } = Math
const { smoothstep } = T.MathUtils
const sides = [-1, 1]
const linen = 0xf2dfbb
const ink = 0x252731
const brass = 0xcca76b
const walnut = 0x834727
const strap = 0xed7022

// Tile the weave and wood grain in physical space, including the rounded
// edges of the drawer fronts, without adding a draw call for every joint.
function surface(wood) {
  const n = 128
  const pixels = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const u = (i % n) * 2 * PI / n
    const v = Math.floor(i / n) * 2 * PI / n
    const ring = 14 * v + 2 * sin(2 * u + sin(v)) + 3 * sin(u - v)
    const value = wood
      ? 221 + 13 * sin(ring) + 10 * cos(2 * ring) + 5 * cos(41 * v)
      : 209 + 16 * sin(32 * u) * cos(32 * v) + 19 * ((i ^ (i >> 7)) & 1)
    pixels.set([value, value, value, 255], i * 4)
  }
  const map = new T.DataTexture(pixels, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

// One atlas for the room stickers. The outward normal of each label is +X.
function labels() {
  const canvas = globalThis.document?.createElement('canvas')
  if (!canvas) return null
  canvas.width = 384
  canvas.height = 640
  const c = canvas.getContext('2d')
  for (const [i, room] of ['LINENS', 'BOOKS', 'KITCHEN', 'FRAGILE'].entries()) {
    c.fillStyle = '#fff5da'
    c.fillRect(0, 0, 384, 160)
    c.fillStyle = ['#4c7e75', '#395473', '#cd7622', '#b83527'][i]
    c.fillRect(0, 0, 384, 35)
    c.font = 'bold 23px sans-serif'
    c.fillStyle = 'white'
    c.fillText('MOVE   /   0' + (i + 1), 14, 26)
    c.fillStyle = '#28242a'
    c.font = '900 62px sans-serif'
    c.fillText(room, 12, 105, 298)
    for (const x of [328, 356]) {
      c.fillRect(x, 68, 8, 52)
      c.beginPath()
      c.moveTo(x - 9, 75)
      c.lineTo(x + 4, 49)
      c.lineTo(x + 17, 75)
      c.fill()
    }
    c.fillRect(320, 125, 51, 7)
    for (let x = 15; x < 152; x += 6) c.fillRect(x, 119, x % 5 + 1, 23)
    c.translate(0, 160)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// Dimensions in mm from the ball centreline, with the loading deck at 480.
// Bake the soft falloff towards the nose and under the cargo into the tint.
function batch(group, name, options = {}) {
  const pieces = []
  function add(paint, geometry, x, y, z) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (g !== geometry) geometry.dispose()
    g.translate(x, y, z)
    const { position, uv } = g.attributes
    const color = new T.Color()
    if (typeof paint !== 'function') color.setHex(paint)
    const rgb = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
    for (let i = 0; i < position.count; i++) {
      const a = position.getX(i), b = position.getY(i), c = position.getZ(i)
      if (typeof paint === 'function') color.setHex(paint(a, b, c))
      const shade = (0.42 + 0.58 * smoothstep(a, 1700, 3310)) *
        (0.47 + 0.53 * smoothstep(b, 480, 660)) * (1 - 0.29 * smoothstep(abs(c), 500, 670))
      rgb.setXYZ(i, color.r * shade, color.g * shade, color.b * shade)
      if (options.map?.isDataTexture) {
        const scale = name === 'Walnut' ? 465 : 172
        uv.setXY(i, (c + a * 0.68) / scale, (b + a * 0.35) / scale)
      }
    }
    g.setAttribute('color', rgb)
    pieces.push(g)
  }
  function box(paint, x, y, z, length, height, width, r = 0, tilt = 0) {
    const g = r ? new RoundedBoxGeometry(length, height, width, 1, r) : new T.BoxGeometry(length, height, width)
    add(paint, g.rotateZ(tilt), x, y, z)
  }
  function finish() {
    if (!pieces.length) return
    const geometry = mergeGeometries(pieces)
    for (const g of pieces) g.dispose()
    geometry.scale(0.001, 0.001, 0.001)
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, ...options }))
    mesh.name = name
    group.add(mesh)
  }
  return { add, box, finish }
}

const shell = 0xe6e9ee
const graphite = 0x181c24
const cyan = 0x43e6ff
const violet = 0xac74ff

function cable(batch, color, radius, ...path) {
  const curve = new T.CatmullRomCurve3(path.map(v => new T.Vector3(...v)))
  batch.add(color, new T.TubeGeometry(curve, 16, radius, 6), 0, 0, 0)
}

// Side-facing dual-chamber case. The motherboard sits well behind the
// tinted panel so an orbit reveals the fans, heat sink and two coolant lines.
function tower({ cases, glass, trim, hardware, fabric }) {
  const axle = (paint, x, y, z, r, d) =>
    cases.add(paint, new T.CylinderGeometry(r, r, d, 20).rotateZ(PI / 2), x, y, z)
  const ring = (color, x, y, z, r, t) =>
    trim.add(color, new T.TorusGeometry(r, t, 6, 36).rotateY(PI / 2), x, y, z)
  function fan(y, z, rim) {
    cases.box(0x353c49, 3196, y, z, 24, 116, 116, 7)
    axle(ink, 3211, y, z, 53, 8)
    for (let i = 0; i < 9; i++) {
      const blade = new T.BoxGeometry(4, 18, 36).rotateX(0.44).translate(0, 0, 29)
      cases.add(0x617090, blade.rotateX(2 * PI * i / 9), 3219, y, z)
    }
    axle(graphite, 3224, y, z, 18, 9)
    ring(rim, 3223, y, z, 49, 5)
    ring(rim, 3229, y, z, 14, 2)
  }

  // Two foam end blocks hold the tower upright behind the lower webbing.
  fabric.box(0x3b4351, 3235, 558, 275, 316, 156, 583, 12)
  for (const z of [15, 535]) {
    cases.box(shell, 3252, 904, z, 245, 530, 13, 3)
    fabric.box(0x586475, 3235, 691, z + Math.sign(z - 275) * 27, 290, 113, 34, 8)
  }
  cases.box(graphite, 3140, 905, 275, 18, 524, 512)
  cases.box(shell, 3251, 1157, 275, 250, 24, 532, 4)
  cases.box(shell, 3251, 699, 275, 250, 126, 532, 4)
  for (let i = 0; i < 24; i++) cases.box(0x465263, 3377, 680, 66 + 13 * i, 2, 39, 5)
  trim.box(cyan, 3377, 750, 273, 2, 5, 479)
  cases.box(0x272d3c, 3166, 954, 269, 36, 372, 488)
  for (let i = 0; i < 3; i++) fan(831 + 124 * i, 455, [0x529dff, violet, cyan][i])
  fan(1073, 97, cyan)
  for (let i = 0; i < 19; i++) hardware.box(0x84919f, 3192, 1108, 179 + i * 9, 15, 38, 4)
  axle(ink, 3217, 997, 239, 49, 69)
  axle(0x495363, 3255, 997, 239, 36, 9)
  ring(cyan, 3262, 997, 239, 39, 4)
  for (const s of sides) {
    cases.box(ink, 3211, 997, 348 + s * 15, 54, 140, 24, 3)
    trim.box(s > 0 ? cyan : violet, 3240, 997, 348 + s * 15, 8, 127, 13, 3)
    cable(cases, 0x0d121a, 9, [3245, 1022, 212 + s * 9], [3294, 1053, 191 + s * 14],
      [3287, 1100, 217 + s * 19], [3236, 1144, 269 + s * 13])
  }

  // Graphics card with a brushed shroud and a visible fin stack.
  cases.box(0x0c1019, 3258, 851, 209, 141, 67, 342, 5)
  for (let i = 0; i < 17; i++) hardware.box(0x949aa5, 3331, 848, 78 + i * 8, 6, 32, 3)
  cases.box(0xabb9c8, 3333, 856, 294, 12, 42, 151, 5)
  trim.box(violet, 3341, 874, 204, 4, 6, 311)
  for (let i = 0; i < 3; i++) {
    const bar = new T.BoxGeometry(3, 26, 10).rotateX(-0.41)
    cases.add(graphite, bar, 3341, 853, 235 + 19 * i)
    cable(cases, 0x191d27, 5, [3312, 821, 302 + i * 12], [3346, 797, 310 + i * 12],
      [3333, 761, 355 + i * 12])
  }
  glass.box(0x587396, 3374, 954, 275, 4, 382, 506)
  for (const y of [774, 1133])
    for (const z of [33, 517]) axle(0x7d8694, 3377, y, z, 6, 6)
}

function desktop({ cases, screen, trim, fabric, wood }) {
  // The shelf spans the tower and drawers. The display sits behind a
  // tilted keyboard in a pair of foam blocks, supported by its V stand.
  wood.box(walnut, 3146, 1181, 0, 482, 24, 1250, 6)
  fabric.box(0x304964, 3146, 1208, 0, 482, 31, 1250, 10)
  fabric.box(0x82a5c2, 3387, 1208, 0, 3, 4, 1220)
  for (const side of sides) {
    const foot = new T.BoxGeometry(248, 14, 30).rotateY(side * 0.88)
    cases.add(graphite, foot, 3077, 1231, 101 - side * 96)
  }
  cases.box(0x313946, 2998, 1383, 101, 52, 316, 64, 6)
  cases.box(ink, 3028, 1576, 101, 93, 138, 135, 15)

  // Bend every layer around a common 1000 mm radius. Each edge is
  // almost 100 mm nearer the viewer than the centre of the LCD.
  function curve(material, color, depth, y, h, arc, offset) {
    const g = new T.BoxGeometry(depth, h, arc, 1, 1, 56)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const theta = p.getZ(i) / 1000
      const r = 1000 - offset - p.getX(i)
      p.setXYZ(i, 1000 - r * cos(theta), p.getY(i), r * sin(theta))
    }
    g.computeVertexNormals()
    material.add(color, g, 3092, y, 101)
  }
  curve(cases, graphite, 42, 1590, 391, 894, 0)
  curve(screen, (x, y, z) => {
    const band = z + 0.39 * (y - 1560)
    const glow = Math.exp(-(((band - 377) / 126) ** 2)) + 0.34 * Math.exp(-(((band + 212) / 22) ** 2))
    return new T.Color(0x101421).lerp(new T.Color(0x546c8e), glow).getHex()
  }, 2, 1594, 370, 877, 22)
  trim.box(cyan, 3116, 1401, 101, 2, 4, 51)
  for (const z of [-304, 506]) {
    fabric.box(0x4f5d6c, 3165, 1318, z, 111, 189, 52, 5)
    fabric.box(0x788694, 3226, 1424, z, 23, 63, 52, 4)
  }
  // Compact mechanical keyboard, complete with modifiers and space bar.
  const tilt = -0.37
  cases.box(0xbcc6cf, 3332, 1298, 102, 26, 146, 439, 6, -tilt)
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 16; col++) {
      const space = row === 0 && col === 4
      if (row === 0 && col > 4 && col < 11) continue
      const z = 297 - 26 * col - (space ? 78 : 0)
      const h = 26 * (row - 2)
      const tint = (row === 4 && !col) || space ? cyan : col === 15 ? violet : ink
      cases.box(tint, 3351 + sin(tilt) * h, 1305 + cos(tilt) * h, z, 13, 22, space ? 179 : 22, 0, -tilt)
    }
  }

  // Headset on a stand beside the right end of the panel.
  cases.box(ink, 3215, 1234, -456, 181, 21, 177, 10)
  cases.box(0x424c60, 3152, 1373, -456, 24, 278, 27, 4)
  cases.box(ink, 3203, 1500, -456, 114, 17, 47, 4)
  cable(cases, graphite, 13, [3250, 1371, -551], [3250, 1467, -541], [3250, 1514, -456],
    [3250, 1467, -371], [3250, 1371, -361])
  for (const s of sides) {
    const cup = -456 + s * 83
    cases.box(graphite, 3250, 1348, cup, 111, 134, 58, 25)
    fabric.box(0x3a4255, 3250, 1348, cup - s * 33, 102, 124, 26, 12)
    trim.box(s < 0 ? violet : cyan, 3306, 1348, cup, 3, 80, 6)
  }
}

function drawers({ wood, hardware }) {
  for (const s of sides) {
    for (const end of sides)
      wood.add(walnut, new T.CylinderGeometry(24, 16, 102, 10), 3148 + s * 180, 531, -373 + end * 203)
  }
  wood.box(0x512917, 3137, 859, -373, 442, 560, 497, 8)
  wood.box(0xa7683f, 3145, 1153, -373, 484, 32, 522, 7)
  for (let i = 0; i < 3; i++) {
    const y = 676 + 181 * i
    wood.box([0xb27147, 0xbd7c51, 0xb77548][i], 3370, y, -373, 23, 174, 476, 4)
    for (const s of sides) {
      hardware.add(brass, new T.CylinderGeometry(10, 10, 23, 12).rotateZ(PI / 2), 3393, y, -373 + 77 * s)
    }
    hardware.box(brass, 3407, y, -373, 12, 14, 173, 5)
  }
}

function cartons({ paper, stickers, fabric }) {
  function carton(x, y, z, d, h, w, label) {
    const face = x + d / 2
    paper.box([0xc79e66, 0xe2b880, 0xd4ab74, 0xdeaf73][label], x, y + h / 2, z, d, h, w, 5)
    paper.box(0xb9864e, x, y + h, z, d - 6, 1, 50)
    paper.box(0x80512a, x, y + h + 1, z, d - 6, 1, 2)
    paper.box(0xb68148, face, y + h - 35, z, 2, 70, 50)
    paper.box(0xbf8a51, face, y + 26, z, 2, 52, 50)
    paper.box(0x533d2b, face, y + h - 61, z, 5, 27, 106, 2)
    if (!stickers) return
    const g = new T.PlaneGeometry(222, 92).rotateY(PI / 2)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setY(i, (3 - label + uv.getY(i)) / 4)
    stickers.add(0xffffff, g, face + 2, y + 106, z + w * 0.094)
  }
  // Heavier cartons are low and forward. A gap at the centre holds the rug.
  fabric.box(0x374657, 1505, 1030, 0, 630, 1100, 1238, 28)
  for (const side of sides) {
    const z = 374 * side
    carton(2140, 480, z, 590, 460, 510, 1)
    carton(2140, 940, z, 590, 420, 510, 2)
    carton(2140, 1360, z, 590, side > 0 ? 386 : 432, 510, side > 0 ? 0 : 2)
  }
  carton(2675, 480, 276, 426, 341, 525, 1)
  carton(2675, 821, 276, 426, 345, 525, 3)
}

function rug({ fabric }) {
  const roll = (color, y, h, r) => fabric.add(color, new T.CylinderGeometry(r, r, h, 32), 2323, y, 0)
  roll(linen, 1148, 1336, 105)
  for (const y of [533, 1763]) {
    for (const offset of [-24, 24]) roll(0x904626, y + offset, 9, 106)
    roll(0x2d6369, y, 27, 106)
  }
  for (const y of [810, 1411]) roll(0x3d3934, y, 38, 106)
  for (let i = 0; i < 10; i++) roll(i % 2 ? linen : 0xb99569, 1816.5 + i * 0.25, 1, 99 - i * 10)
}

function restraints({ fabric, hardware }) {
  for (const [front, y, buckle] of [[3384, 727, -75], [2438, 1560, 250]]) {
    fabric.box(strap, front, y, 0, 4, 35, 1244)
    fabric.box(0xffbc6d, front + 2, y + 13, 0, 1, 2, 1244)
    for (const s of sides) {
      const fold = new T.BoxGeometry(132, 35, 3).rotateY(s * 0.34)
      fabric.add(strap, fold, front - 62, y, s * 644)
      hardware.box(ink, front - 121, y, s * 661, 48, 40, 11, 4)
      hardware.add(0xc1c4bd, new T.CylinderGeometry(6, 6, 45, 10), front - 120, y, s * 655)
    }
    hardware.box(ink, front + 8, y, buckle, 16, 47, 87, 4)
    hardware.box(0xb6b7ae, front + 21, y, buckle, 12, 34, 72, 4)
    hardware.box(0x333333, front + 28, y, buckle + 20, 11, 39, 21, 4)
  }
}

function floorShadow() {
  // Two diffuse footprints and tighter leg contacts on the trailer floor.
  // The fixed cargo needs no live shadow pass.
  const n = 128
  const pixels = new Uint8Array(n * n * 4)
  const feet = [[3120, 276, 250, 260], [3148, -373, 180, 203]]
  for (let i = 0; i < n * n; i++) {
    const x = 1180 + 2340 * (i % n) / (n - 1)
    const z = 664 - 1328 * Math.floor(i / n) / (n - 1)
    let shade = 0
    for (const [cx, cz, dx, dz] of feet) {
      const a = abs(x - cx) - dx, b = abs(z - cz) - dz
      const falloff = Math.hypot(Math.max(0, a), Math.max(0, b))
      const shadow = 0.52 * (1 - smoothstep(falloff, 0, 172))
      const contact = 0.43 * (1 - smoothstep(Math.hypot(a, b), 9, 72))
      shade = Math.max(shade, shadow + contact)
    }
    shade = Math.max(shade, 0.76 * (1 - smoothstep(x, 2400, 2710)))
    shade *= (1 - smoothstep(abs(z), 605, 664)) * smoothstep(x, 1180, 1250)
    pixels.set([0, 0, 0, Math.round(255 * shade)], i * 4)
  }
  const map = new T.DataTexture(pixels, n, n)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const shadow = new T.Mesh(
    new T.PlaneGeometry(2.34, 1.328).rotateX(-PI / 2),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
  shadow.name = 'Cargo contact'
  shadow.position.set(2.35, 0.4815, 0)
  return shadow
}

export function makeTrailerCargo() {
  const group = new T.Group()
  group.name = 'Moving day cargo'
  const atlas = labels()
  const materials = {
    wood: batch(group, 'Walnut', { map: surface(true), roughness: 0.46 }),
    fabric: batch(group, 'Blankets and moving pads', { map: surface(false), roughness: 0.91 }),
    cases: batch(group, 'Gaming PC and peripherals', { metalness: 0.22, roughness: 0.39 }),
    glass: batch(group, 'Tempered glass', { transparent: true, opacity: 0.18, depthWrite: false,
      roughness: 0.11, metalness: 0.32 }),
    screen: batch(group, 'Curved ultrawide', { roughness: 0.19, metalness: 0.52 }),
    trim: batch(group, 'Cooling rings and accents', { roughness: 0.32 }),
    hardware: batch(group, 'Hardware', { metalness: 0.59, roughness: 0.38 }),
    paper: batch(group, 'Moving cartons'),
    stickers: atlas && batch(group, 'Room labels', { map: atlas }),
  }
  tower(materials)
  desktop(materials)
  drawers(materials)
  cartons(materials)
  rug(materials)
  restraints(materials)
  for (const batch of Object.values(materials)) batch?.finish()
  group.add(floorShadow())
  return group
}
