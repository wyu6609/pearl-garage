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
  const ranges = []
  let assembly, shiftY
  function select(part, dy) {
    assembly = part
    shiftY = dy
  }
  function add(paint, geometry, x, y, z) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (g !== geometry) geometry.dispose()
    g.translate(x, y + shiftY, z)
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
    const last = ranges.at(-1)
    if (last?.assembly === assembly) last.end += position.count
    else ranges.push({ assembly, end: (last?.end ?? 0) + position.count })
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
    geometry.userData.pieces = ranges
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, ...options }))
    mesh.name = name
    group.add(mesh)
  }
  return { add, box, select, finish }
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
function tower({ cases, glass, trim, hardware, fabric, paper, stickers }, part) {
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

  // Fitted end caps seat the tower on the deck. The ratchet strap bears
  // against the reinforced tray, clear of the glass and graphics card.
  part('Tower packing foam', 0.04, -0.14, 0.22)
  fabric.box(0x344254, 3250, 516, 275, 353, 72, 626, 12)
  paper.box(0xbd905e, 3250, 501, 275, 362, 42, 634, 4)
  // The front of the shipping sleeve is cut away so the glass, fans
  // and padded corners are still visible through the open trailer door.
  paper.box(0xc08d55, 3423, 536, 275, 10, 100, 622, 2)
  sticker(stickers, 3, 3430, 539, 273, 208)
  for (const s of sides) {
    paper.box(0xc99a60, 3250, 647, 275 + s * 314, 348, 268, 8, 2)
    paper.box(0xe0b47c, 3420, 647, 275 + s * 294, 8, 268, 44, 2)
    fabric.box(0x617788, 3250, 640, 275 + s * 288, 342, 212, 44, 7)
    fabric.box(0xa9b6bb, 3402, 640, 275 + s * 246, 43, 212, 91, 8)
  }
  part('Tower top cap', 0.04, 0.27, 0.22)
  fabric.box(0x344254, 3250, 1110, 275, 353, 50, 626, 10)
  paper.box(0xb68b57, 3250, 1138, 275, 363, 8, 640, 2)
  paper.box(0xe0b47c, 3429, 1111, 275, 8, 58, 640, 2)
  paper.box(0xa37a4f, 3434, 1111, 275, 2, 58, 62)
  for (const s of sides) {
    paper.box(0xc99a60, 3250, 1026, 275 + s * 314, 348, 196, 8, 2)
    paper.box(0xe0b47c, 3420, 1026, 275 + s * 294, 8, 196, 44, 2)
    fabric.box(0x617788, 3250, 1053, 275 + s * 288, 342, 103, 44, 6)
    fabric.box(0xa9b6bb, 3396, 1051, 275 + s * 238, 37, 96, 110, 7)
  }
  // The case is drawn in its own fixture, with its base at 636 mm.
  const seat = 552 - 636
  part('Gaming PC', 0.04, 0.098, 0.22, seat)
  for (const z of [15, 535])
    cases.box(shell, 3252, 904, z, 245, 530, 13, 3)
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
  part('Tempered glass side panel', 0.305, 0.114, -0.16, seat)
  glass.box(0x587396, 3374, 954, 275, 4, 382, 506)
  for (const y of [774, 1133])
    for (const z of [33, 517]) axle(0x7d8694, 3377, y, z, 6, 6)
}

function sticker(stickers, label, x, y, z, width) {
  if (!stickers) return
  const g = new T.PlaneGeometry(width, width * 92 / 222).rotateY(PI / 2)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, (3 - label + uv.getY(i)) / 4)
  stickers.add(0xffffff, g, x, y, z)
}

function display({ cases, screen, trim, fabric, paper, stickers, glass }, part) {
  // The upright display travels without its stand. Its moulded carton
  // rests on two equal stacks, recessed well forward of the glass tower.
  part('Monitor carton and corner guards', 0.03, 0.28, 0.18)
  paper.box(0xb98b58, 2521, 1450, 101, 18, 565, 1020, 5)
  paper.box(0xb58859, 2694, 1180, 101, 346, 26, 1020, 3)
  fabric.box(0xd1d8d9, 2694, 1228, 101, 320, 70, 1006, 8)
  paper.box(0xd3a56b, 2860, 1242, 101, 14, 139, 1020, 3)
  sticker(stickers, 3, 2869, 1247, 300, 228)
  for (const s of sides) {
    const z = 101 + s * 477
    paper.box(0xc59461, 2693, 1451, 101 + s * 504, 347, 566, 12)
    fabric.box(0xd1d8d9, 2696, 1460, z, 308, 408, 60, 9)
    fabric.box(0xe0e6e3, 2696, 1685, 101 + s * 348, 310, 62, 302, 10)
    fabric.box(0xd7dfdd, 2833, 1627, 101 + s * 435, 35, 139, 119, 10)
    paper.box(0xc59461, 2858, 1483, z, 18, 360, 65, 4)
    // A kraft guard takes the pressure of the strap at the two edges.
    paper.box(0x946738, 2868, 1560, z, 13, 123, 82, 4)
  }
  // Wide translucent stretch wrap around the sleeve, with thin fold lines.
  for (const [y, h] of [[1343, 69], [1390, 31], [1408, 4]])
    glass.box(0xe4f2fa, 2869, y, 101, 1, h, 940)
  paper.box(0xdfba83, 2859, 1704, 101, 14, 58, 1008, 3)
  paper.box(0xa57948, 2867, 1704, 101, 2, 58, 72)

  part('Curved ultrawide monitor', 0.32, 0.625, 0.15)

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
    material.add(color, g, 2645, y, 101)
  }
  curve(cases, graphite, 42, 1459, 391, 894, 0)
  curve(screen, (x, y, z) => {
    const band = z + 0.39 * (y - 1430)
    const glow = Math.exp(-(((band - 377) / 126) ** 2)) + 0.34 * Math.exp(-(((band + 212) / 22) ** 2))
    return new T.Color(0x101421).lerp(new T.Color(0x546c8e), glow).getHex()
  }, 2, 1463, 370, 877, 22)
  trim.box(cyan, 2669, 1270, 101, 2, 4, 51)
}

function peripherals({ cases, trim, fabric, paper, stickers }, part) {
  // Folded headphones behind the foam divider. The keyboard nests at a
  // shallow angle in the front cutout of a short open accessory carton.
  part('Padded accessory carton', 0.03, 0.045, -0.14)
  fabric.box(0x43556b, 3148, 1183, -373, 471, 28, 504, 10)
  paper.box(0xd3aa72, 3148, 1206, -373, 437, 18, 506, 3)
  paper.box(0xb18556, 2936, 1318, -373, 13, 214, 506)
  paper.box(0xdfb980, 3365, 1250, -373, 12, 84, 506)
  sticker(stickers, 3, 3373, 1249, -307, 166)
  fabric.box(0x526173, 3152, 1240, -373, 407, 50, 481, 11)
  fabric.box(0x717f8f, 3178, 1308, -373, 21, 103, 475, 8)
  for (const s of sides) {
    paper.box(0xc69b64, 3149, 1300, -373 + s * 247, 430, 189, 12)
    fabric.box(0x87929e, 3148, 1328, -373 + s * 231, 404, 144, 19, 7)
    // Two packing bands hold the keyboard and headset in the divided tray.
    const z = -373 + s * 173
    for (const x of [2926, 3375]) paper.box(linen, x, 1312, z, 3, 214, 17)
    paper.box(linen, 3150, 1419, z, 452, 3, 17)
  }
  part('Mechanical keyboard', 0.24, 0.30, 0.64)
  const tilt = -0.89
  cases.box(0xbcc6cf, 3268, 1322, -373, 26, 146, 439, 6, -tilt)
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 16; col++) {
      const space = row === 0 && col === 4
      if (row === 0 && col > 4 && col < 11) continue
      const z = -178 - 26 * col - (space ? 78 : 0)
      const h = 26 * (row - 2)
      const tint = (row === 4 && !col) || space ? cyan : col === 15 ? violet : ink
      cases.box(tint, 3280 + sin(tilt) * h, 1337 + cos(tilt) * h, z, 13, 22, space ? 179 : 22, 0, -tilt)
    }
  }

  part('Gaming headset', 0.285, 0.425, -0.13)
  cable(cases, graphite, 13, [3056, 1351, -532], [3056, 1437, -521], [3056, 1485, -437],
    [3056, 1437, -353], [3056, 1351, -342])
  for (const s of sides) {
    const cup = -437 + s * 66
    cases.box(graphite, 3056, 1332, cup, 111, 134, 58, 25)
    fabric.box(0x3a4255, 3056, 1332, cup - s * 33, 102, 124, 26, 12)
    trim.box(s < 0 ? violet : cyan, 3112, 1332, cup, 3, 80, 6)
  }
}

function drawers({ wood, hardware, fabric }, part) {
  part('Walnut dresser', 0.05, -0.06, -0.17)
  for (const s of sides) {
    for (const end of sides)
      wood.add(walnut, new T.CylinderGeometry(24, 16, 102, 10), 3148 + s * 180, 531, -373 + end * 203)
  }
  wood.box(0x512917, 3137, 859, -373, 442, 560, 497, 8)
  wood.box(0xa7683f, 3145, 1153, -373, 484, 32, 522, 7)
  // Corner pads keep the strap off the drawer fronts and brass pulls.
  for (const s of sides) fabric.box(0x45576a, 3403, 718, -373 + s * 216, 43, 137, 58, 7)
  for (let i = 0; i < 3; i++) {
    const y = 676 + 181 * i
    wood.box([0xb27147, 0xbd7c51, 0xb77548][i], 3370, y, -373, 23, 174, 476, 4)
    for (const s of sides) {
      hardware.add(brass, new T.CylinderGeometry(10, 10, 23, 12).rotateZ(PI / 2), 3393, y, -373 + 77 * s)
    }
    hardware.box(brass, 3407, y, -373, 12, 14, 173, 5)
  }
}

function cartons({ paper, stickers, fabric }, part) {
  function carton(x, y, z, d, h, w, label, id, ...offset) {
    part(['Linens', 'Books', 'Kitchen', 'Fragile'][label] + ' carton ' + id, ...offset)
    const face = x + d / 2
    paper.box([0xc79e66, 0xe2b880, 0xd4ab74, 0xdeaf73][label], x, y + h / 2, z, d, h, w, 5)
    paper.box(0xb9864e, x, y + h, z, d - 6, 1, 50)
    paper.box(0x80512a, x, y + h + 1, z, d - 6, 1, 2)
    paper.box(0xb68148, face, y + h - 35, z, 2, 70, 50)
    paper.box(0xbf8a51, face, y + 26, z, 2, 52, 50)
    paper.box(0x533d2b, face, y + h - 61, z, 5, 27, 106, 2)
    sticker(stickers, label, face + 2, y + 106, z + w * 0.094, 222)
  }
  // Heavier cartons are low and forward. A gap at the centre holds the rug.
  part('Blanket-wrapped load', -0.10, -0.05, 0)
  fabric.box(0x374657, 1505, 1030, 0, 630, 1100, 1238, 28)
  for (const side of sides) {
    const z = 374 * side
    const base = side > 0 ? 0 : 3
    carton(2140, 480, z, 590, 460, 510, 1, base + 1, 0, -0.13, 0.24 * side)
    carton(2140, 940, z, 590, 420, 510, 2, base + 2, 0, 0, 0.24 * side)
    carton(2140, 1360, z, 590, side > 0 ? 386 : 432, 510, side > 0 ? 0 : 2, base + 3, 0, 0.13, 0.24 * side)
  }
  carton(2675, 480, 276, 426, 341, 525, 1, 7, 0.035, -0.1, 0.07)
  carton(2675, 821, 276, 426, 345, 525, 3, 8, 0.035, 0.1, 0.07)
  carton(2675, 480, -276, 426, 341, 525, 1, 9, 0.015, -0.1, -0.3)
  carton(2675, 821, -276, 426, 345, 525, 0, 10, 0.015, 0.1, -0.3)
}

function rug({ fabric }, part) {
  part('Rolled rug', 0.015, 0.14, -0.13)
  const roll = (color, y, h, r) => fabric.add(color, new T.CylinderGeometry(r, r, h, 32), 2323, y, 0)
  roll(linen, 1148, 1336, 105)
  for (const y of [533, 1763]) {
    for (const offset of [-24, 24]) roll(0x904626, y + offset, 9, 106)
    roll(0x2d6369, y, 27, 106)
  }
  for (const y of [810, 1411]) roll(0x3d3934, y, 38, 106)
  for (let i = 0; i < 10; i++) roll(i % 2 ? linen : 0xb99569, 1816.5 + i * 0.25, 1, 99 - i * 10)
}

function restraints({ fabric, hardware }, part) {
  for (const [front, y, buckle] of [[3427, 720, -75], [2877, 1560, 410]]) {
    if (front === 3427) part('Lower tie-down strap', 0.22, -0.47, 0)
    else part('Upper tie-down strap', -0.15, 0.60, 0)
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
  const feet = [[3250, 275, 181, 317], [3148, -373, 180, 203]]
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
  // Share one inspection identity across all finishes of each object.
  // The offsets spread the unloaded items relative to their packed pose.
  function part(name, x, y, z, shiftY = 0) {
    const assembly = { section: 'towCargo', name, offset: [x, y, z] }
    for (const batch of Object.values(materials)) batch?.select(assembly, shiftY)
  }
  tower(materials, part)
  display(materials, part)
  peripherals(materials, part)
  drawers(materials, part)
  cartons(materials, part)
  rug(materials, part)
  restraints(materials, part)
  for (const batch of Object.values(materials)) batch?.finish()
  group.add(floorShadow())
  return group
}
