import * as T from 'three'
import { hardware } from './interchange.js'

const circle = Math.PI * 2
const cream = 0xffedc2,
  brass = 0xf4ac39,
  red = 0xb62534,
  teal = 0x148d99
const steel = 0x32485b,
  white = 0xfffaf2
const paint = [0xf75645, 0xfeb63b, 0x18b2bf, 0x3a75c5, 0xdb3978]
const point = (angle, radius, height) => [
  Math.sin(angle) * radius,
  height,
  Math.cos(angle) * radius,
]

// A slim square section follows the cable, track or timber in 3D. Face
// shading is baked so the moving rides need no additional light sources.
function beam(batch, start, end, size, color) {
  const a = new T.Vector3(...start),
    b = new T.Vector3(...end)
  const normal = b.clone().sub(a).normalize()
  const axis = Math.abs(normal.y) > 0.95 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0)
  const dx = axis.cross(normal).setLength(size / 2)
  const dy = normal.clone().cross(dx)
  const section = (p) =>
    [-1, 1].flatMap((u) =>
      [-u, u].map((v) => p.clone().addScaledVector(dx, u).addScaledVector(dy, v).toArray()),
    )
  const p = section(a),
    q = section(b)
  for (let i = 0; i < 4; i++) batch.quad(p[i], p[(i + 1) % 4], q[(i + 1) % 4], q[i], color)
}

// The painted lettering, racing bulbs and inlaid borders fit on one map.
function marquees() {
  const signs = [
    'CONEY ISLAND',
    'B&B CAROUSELL',
    'WONDER WHEEL',
    'CYCLONE',
    'SALT WATER TAFFY',
    'HOT DOGS',
    'ARCADE',
    'ICE CREAM',
    'STEEPLECHASE PLAZA',
    'PIZZERIA',
    'SURF AVENUE',
    'BOARDWALK',
    'SOUVENIRS',
    'RIDES',
    'BROOKLYN',
    'FUN HOUSE',
  ]
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 1024
  const c = canvas.getContext('2d')
  const pts = [],
    uv = [],
    ids = []
  signs.forEach((name, i) => {
    c.save()
    c.translate((i % 2) * 768, Math.floor(i / 2) * 128)
    c.fillStyle = ['#125383', '#af2436', '#134665', '#ac272e', '#007e86'][i % 5]
    c.fillRect(0, 0, 768, 128)
    c.lineWidth = 4
    c.strokeStyle = '#ffca59'
    c.strokeRect(5, 5, 758, 118)
    c.fillStyle = '#fff6cf'
    c.shadowBlur = 8
    c.shadowColor = '#ffac2a'
    for (let x = 18; x < 757; x += 18)
      for (const y of [14, 114]) {
        c.beginPath()
        c.arc(x, y, 3.1, 0, circle)
        c.fill()
      }
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '900 84px ' + (i === 1 ? 'Georgia, serif' : 'sans-serif')
    c.fillText(name, 384, 66, 708)
    c.restore()
  })
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  function add(id, x, y, z, width, angle = 0) {
    const u = (id % 2) / 2,
      v = 1 - Math.floor(id / 2) / 8
    const j = pts.length / 3
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const h = (a - 0.5) * width
      pts.push(x + h * Math.cos(angle), y + ((b - 0.5) * width) / 6, z - h * Math.sin(angle))
      uv.push(u + 0.002 + 0.496 * a, v - 0.002 - 0.121 * (1 - b))
    }
    ids.push(j, j + 1, j + 2, j, j + 2, j + 3)
  }
  function build() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setIndex(ids)
    return new T.Mesh(geo, new T.MeshBasicMaterial({ map, toneMapped: false }))
  }
  return { add, build }
}

function instances(batch, count) {
  const mesh = batch.build()
  const copies = new T.InstancedMesh(mesh.geometry, mesh.material, count)
  copies.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return copies
}

// An extruded rocking horse profile, with separate knees, hooves, mane,
// bridle and saddle. The same carving is mounted in all three rings.
function carving() {
  const b = hardware()
  const profile = [
    [0.94, 0.62],
    [0.83, 0.86],
    [0.77, 1.02],
    [0.72, 0.9],
    [0.59, 1.02],
    [0.54, 0.86],
    [0.31, 0.7],
    [0.11, 0.34],
    [-0.28, 0.32],
    [-0.56, 0.4],
    [-0.82, 0.23],
    [-0.81, -0.1],
    [-0.56, -0.22],
    [-0.25, -0.12],
    [0.22, -0.22],
    [0.57, -0.12],
    [0.61, 0.17],
    [0.68, 0.53],
    [1.02, 0.29],
    [1.17, 0.43],
  ]
  const faces = T.ShapeUtils.triangulateShape(
    profile.map(([x, y]) => new T.Vector2(x, y)),
    [],
  )
  for (const [i, [x, y]] of profile.entries()) {
    const [u, v] = profile[(i + 1) % profile.length]
    b.quad(
      [x, y, -0.16],
      [u, v, -0.16],
      [u, v, 0.16],
      [x, y, 0.16],
      i >= 4 && i < 7 ? 0x472113 : 0xe5cba7,
    )
  }
  for (const side of [-1, 1]) {
    for (const [i, j, k] of faces) {
      const p = (n) => [...profile[n], side * 0.16]
      b.quad(p(i), p(j), p(k), p(i), 0xfffbf0)
    }
    for (const [hip, knee, hoof] of [
      [
        [0.41, 0],
        [0.89, 0.02 + side * 0.12],
        [0.67 + side * 0.33, -0.44],
      ],
      [
        [-0.52, -0.05],
        [-0.58 + side * 0.13, -0.37],
        [-0.94 + side * 0.16, -0.65],
      ],
    ]) {
      const z = side * 0.12
      beam(b, [...hip, z], [...knee, z], 0.15, cream)
      beam(b, [...knee, z], [...hoof, z], 0.1, white)
      b.box(...hoof, z, 0.16, 0.13, 0.13, 0x583229)
    }
    b.box(0.8, 0.71, 0.17 * side, 0.065, 0.064, 0.04, 0x271d19)
    beam(b, [0.66, 0.84, 0.175 * side], [1.01, 0.32, 0.175 * side], 0.047, red)
  }
  beam(b, [-0.76, 0.26, 0], [-1.04, 0.1, 0], 0.18, 0x41281c)
  beam(b, [-1.04, 0.1, 0], [-1.34, -0.29, 0], 0.16, 0x41281c)
  b.box(-0.11, 0.23, 0, 0.55, 0.24, 0.41, teal)
  b.box(-0.11, 0.11, 0, 0.55, 0.055, 0.44, brass)
  b.box(-0.11, 0.4, 0, 0.49, 0.14, 0.46, red)
  return b
}

function carousel(signs) {
  const group = new T.Group()
  group.name = 'Steeplechase Plaza • B&B Carousell'
  group.position.set(-290, 0.12, -24)
  const house = hardware(),
    bulbs = hardware(),
    stage = hardware()
  function band(batch, r0, y0, r1, y1, color) {
    for (let i = 0; i < 48; i++) {
      const a = (i * circle) / 48,
        b = ((i + 1) * circle) / 48
      batch.quad(
        point(a, r0, y0),
        point(b, r0, y0),
        point(b, r1, y1),
        point(a, r1, y1),
        typeof color === 'function' ? color(i) : color,
      )
    }
  }
  band(house, 11.45, 0, 11.45, 0.52, teal)
  band(house, 11.45, 0.52, 0.15, 0.52, 0xc79959)
  band(stage, 10.28, 0.53, 10.28, 0.8, red)
  band(stage, 10.28, 0.8, 0.1, 0.8, 0x9b6538)
  band(stage, 2.86, 0.8, 2.86, 5.83, (i) => (i % 4 < 2 ? teal : brass))
  band(stage, 3.3, 4.94, 10.47, 5.52, (i) => (i % 2 ? cream : 0xe05145))
  band(stage, 10.47, 5.52, 10.47, 6.03, red)
  band(house, 11.75, 6.04, 11.75, 7.07, (i) => paint[Math.floor(i / 3) % 5])
  band(house, 11.81, 7.07, 2.33, 10.81, (i) => (i % 2 ? cream : 0xd63344))
  band(house, 2.33, 10.81, 2.33, 11.94, (i) => (i % 3 ? teal : brass))
  band(house, 2.67, 11.94, 0.03, 13.55, red)
  band(bulbs, 11.87, 6.9, 11.88, 7.12, brass)
  band(bulbs, 11.81, 6.03, 11.81, 6.19, cream)
  band(bulbs, 2.72, 11.85, 2.72, 12.02, cream)
  for (let i = 0; i < 96; i++) {
    const a = (i * circle) / 96
    bulbs.box(...point(a, 11.87, 6.58), 0.17, 0.17, 0.17, 0xfff9c9)
    if (i % 6) continue
    house.box(...point(a, 11.13, 3.3), 0.26, 5.58, 0.26, i % 12 ? teal : red)
    for (const y of [0.83, 5.77]) house.box(...point(a, 11.13, y), 0.44, 0.57, 0.43, brass)
    for (const dir of [-1, 1])
      beam(house, point(a, 11.13, 4.82), point(a + dir * 0.13, 11.13, 6.08), 0.12, cream)
    beam(bulbs, point(a, 11.84, 7.11), point(a, 2.35, 10.86), 0.074, cream)
  }
  house.box(0, 14, 0, 0.11, 2, 0.11, brass)
  house.quad([0, 15, 0], [2.5, 14.55, -0.1], [1.35, 14.23, 0.1], [0, 13.96, 0], red)
  const labelAngle = 0.81
  signs.add(
    1,
    -290 + 11.91 * Math.sin(labelAngle),
    6.51,
    -24 + 11.91 * Math.cos(labelAngle),
    11.15,
    labelAngle,
  )
  signs.add(8, -299.65, 6.6, -16.9, 8.6, -0.76)
  const horses = instances(carving(), 50),
    carriages = hardware()
  const seats = []
  for (const [n, r] of [
    [24, 8.8],
    [16, 6.25],
    [12, 4.3],
  ]) {
    for (let i = 0; i < n; i++) {
      const a = (i * circle) / n
      if (n === 24 && i % 12 === 0) {
        const z = Math.cos(a) * r
        carriages.box(0, 1.32, z, 2.18, 0.83, 1.34, red)
        carriages.box(0, 1.78, z, 2.27, 0.15, 1.39, brass)
        for (const side of [-1, 1]) {
          carriages.box(side * 0.96, 2.11, z, 0.18, 0.65, 1.25, teal)
          carriages.box(side * 0.96, 2.45, z, 0.22, 0.12, 1.39, brass)
        }
        continue
      }
      stage.box(...point(a, r, 3.04), 0.069, 4.57, 0.069, brass)
      horses.setColorAt(
        seats.length,
        new T.Color([white, 0xe6b480, 0x744538, 0xded8cb][(i + n) % 4]),
      )
      seats.push({ a, r, phase: i * Math.PI + r })
    }
  }
  const moving = new T.Group()
  moving.add(stage.build(), carriages.build(), horses)
  const glow = bulbs.build(),
    frame = house.build()
  group.add(frame, moving, glow)
  const m = new T.Matrix4()
  function update(t, light) {
    moving.rotation.y = t * 0.34
    seats.forEach(({ a, r, phase }, index) => {
      const height = 2.21 + 0.32 * Math.sin(2.01 * t + phase)
      m.makeRotationY(a).setPosition(Math.sin(a) * r, height, Math.cos(a) * r)
      horses.setMatrixAt(index, m)
    })
    horses.instanceMatrix.needsUpdate = true
    frame.material.color.copy(light).lerp(glow.material.color, 0.35)
  }
  return { group, update }
}

// The rim spins around its own axle. Gondola transforms live outside the
// rotating frame, keeping every cabin upright at all points of the circuit.
function wonderWheel(signs) {
  const group = new T.Group()
  group.name = 'Wonder Wheel'
  group.position.set(-504, 25, -45)
  group.rotation.y = 0.82
  const b = hardware(),
    hub = hardware(),
    lamps = hardware(),
    cab = hardware()
  const xy = (a, r, z) => [r * Math.cos(a), r * Math.sin(a), z]
  for (const side of [-1, 1]) {
    const z = side * 2.5
    for (let i = 0; i < 72; i++) {
      const a = (circle * i) / 72,
        next = (circle * (i + 1)) / 72
      for (const r of [18.66, 21.82]) {
        beam(b, xy(a, r, z), xy(next, r, z), 0.22, white)
        lamps.box(...xy(a, r, z + side * 0.15), 0.29, 0.29, 0.29, r < 20 ? 0xffb033 : 0xfff3d0)
      }
      beam(b, xy(a, 18.66, z), xy(next, 21.82, z), 0.1, 0xb75b4a)
      if (i % 3 === 0) {
        beam(b, xy(a, 1.24, z), xy(a, 21.8, z), 0.18, cream)
        beam(b, xy(a, 1.24, z), xy(a + 0.26, 18.7, z), 0.1, white)
        beam(b, xy(a, 18.66, z), xy(a, 18.66, 0), 0.25, red)
        if (i % 9) beam(b, xy(a, 14.06, z * 0.61), xy(a, 18.75, z * 0.61), 0.085, brass)
        beam(b, xy(a, 21.82, z), xy(a, 21.82, 0), 0.28, red)
      }
    }
    for (const leg of [-1, 1]) {
      beam(hub, [0, 0, side * 3.55], [leg * 12, -24.7, side * 5.3], 0.83, teal)
      beam(hub, [0, 0, side * 3.55], [leg * 9, -24.7, side * 5.3], 0.54, white)
      hub.box(leg * 10.48, -24, side * 5.3, 4.5, 1.94, 1.63, steel)
    }
    hub.box(0, -18.3, side * 4.88, 17, 0.68, 0.69, teal)
  }
  hub.box(0, 0, 0, 3.89, 3.89, 7.3, red)
  const angle = group.rotation.y
  signs.add(2, -504 + 4.35 * Math.sin(angle), 25, -45 + 4.35 * Math.cos(angle), 15, angle)
  cab.box(0, -1.18, 0, 2.01, 0.85, 2.56, white)
  cab.box(0, -0.42, 0, 1.94, 0.78, 2.53, steel)
  cab.box(0, 0.05, 0, 2.27, 0.18, 2.74, white)
  cab.box(0, 0.17, 0, 0.13, 0.14, 3.34, brass)
  const cars = instances(cab, 24),
    rim = b.build(),
    lights = lamps.build(),
    support = hub.build()
  for (let i = 0; i < 24; i++)
    cars.setColorAt(i, new T.Color([red, 0x58caff, cream, 0xffb831][i % 4]))
  group.add(rim, cars, support, lights)
  const m = new T.Matrix4()
  function update(t, light) {
    const angle = t * 0.13
    rim.rotation.z = lights.rotation.z = angle
    for (let i = 0; i < 24; i++) {
      const a = angle + (i * circle) / 24
      const r = i % 3 === 0 ? 21.24 : 16.35 + 2.26 * Math.sin(a)
      m.makeTranslation(...xy(a, r, 0))
      cars.setMatrixAt(i, m)
    }
    cars.instanceMatrix.needsUpdate = true
    for (const mesh of [support, rim, cars])
      mesh.material.color.copy(light).lerp(lights.material.color, 0.22)
  }
  return { group, update }
}

function parachuteJump(b, lamps) {
  const ring = (i, r, h) => [
    -176 + Math.cos((i * circle) / 12) * r,
    h,
    -38 + Math.sin((i * circle) / 12) * r,
  ]
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 11; j++) {
      const radius = (k) => (k > 8 ? 3 + (k - 8) * 1.21 : 3 + 0.43 * (8 - k))
      const p = (u, v) => ring(i + u, radius(j + v), 0.25 + 5.15 * (j + v))
      beam(b, p(0, 0), p(0, 1), 0.29, red)
      beam(b, p(0, 0), p(1, 0), 0.16, red)
      beam(b, p(0, j % 2), p(1, 1 - (j % 2)), 0.13, 0xc04f36)
      lamps.box(...p(0, 1), 0.4, 0.31, 0.4, j % 3 === 0 ? cream : 0xff3924)
    }
    const tip = ring(i, 17.6, 51.7)
    beam(b, ring(i, 6.63, 56.9), tip, 0.35, red)
    beam(b, ring(i, 5.42, 51.7), tip, 0.3, red)
    beam(b, tip, ring(i + 1, 17.6, 51.7), 0.28, red)
    beam(b, ring(i, 6.63, 56.9), ring(i + 1, 6.63, 56.9), 0.35, red)
    lamps.box(...tip, 0.64, 0.51, 0.64, cream)
  }
  for (const side of [-1, 1]) b.box(-176 + side * 3, 1, -38, 8, 2, 14, steel)
}

function cyclone(b, signs) {
  // Two timber trestles support a pair of sweeping camelback rails.
  for (const side of [-1, 1]) {
    const z = -37 + side * 3.6
    const node = (i) => {
      const x = i * 3.1,
        u = i / 56
      const y = 5 + (18 - 10 * u) * Math.sin(Math.PI * u * 3) ** 2 + 8 * Math.sin(Math.PI * u)
      return [-590 - x, y, z + Math.sin(u * 7) * 3]
    }
    for (let i = 0; i < 56; i++) {
      const p = node(i),
        q = node(i + 1)
      const base = ([x, , z], v) => [x, v, z]
      beam(b, p, base(p, 0.14), 0.32, cream)
      beam(b, p, q, 0.53, red)
      beam(b, base(p, p[1] - 0.9), base(q, q[1] - 0.9), 0.27, white)
      const h = Math.min(p[1], q[1]) - 1
      for (let y = 0.42; y < h; y += 4.8) {
        beam(b, base(p, y), base(q, y), 0.22, white)
        beam(b, base(p, y), base(q, Math.min(h, y + 4.8)), 0.26, cream)
        beam(b, base(q, y), base(p, Math.min(h, y + 4.8)), 0.23, white)
      }
      if (side < 0) b.box(p[0], p[1] - 0.25, p[2] + 3.6, 0.44, 0.36, 8.3, steel)
    }
  }
  signs.add(3, -619, 24.4, -27, 16, 0.68)
}

function block(index, signs) {
  const start = index * 200
  const group = new T.Group()
  const b = hardware(),
    lamps = hardware()
  const tone = [0xb77253, 0xceab8a, 0x8d5440, 0x998575, 0xdebc94]
  let seed = 630 + index
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const x = -start - 100
  // The boardwalk and beach extend beyond the roadside rides.
  b.box(x, 0.005, -32, 200, 0.21, 43.6, 0xcba274)
  b.box(x, 0, -66, 200, 0.16, 26, 0xefd29e)
  b.box(x, 0, -150, 200, 0.174, 142, 0x3986a1)
  b.box(x, 0.1, 30, 200, 0.24, 16, 0xab9f90)
  for (let j = 0; j < 150; j++) {
    const edge = -start - 2 - rand() * 196,
      z = -79 - rand() * 96
    const left = edge - 0.65 - rand() * 0.95,
      right = 2 * edge - left
    b.quad([left, 0.1, z], [left, 0.1, z - 0.24], [right, 0.1, z - 0.24], [right, 0.1, z], 0x82bec7)
    const seam = -start - 0.5 - j * 1.333
    b.quad(
      [seam, 0.117, -53.5],
      [seam, 0.117, -10.5],
      [seam - 0.05, 0.117, -10.5],
      [seam - 0.05, 0.117, -53.5],
      0xa18062,
    )
  }
  for (let j = 0; j < 12; j++) {
    const cx = -start - 8.33 - j * 16.66,
      h = 10 + Math.floor(rand() * 8) * 3
    b.box(cx, h / 2, 45, 16.29, h, 18, tone[j % 5])
    b.box(cx, h + 0.13, 45, 16.5, 0.37, 18.37, 0xdfd2c0)
    b.box(cx, h + 0.62, 45, 5, 1.3, 5, 0x6b655d)
    for (let y = 5; y < h - 1; y += 3) {
      b.box(cx, y, 35.9, 15, 0.25, 0.43, cream)
      for (let i = -2; i <= 2; i++) {
        const lit = rand() < 0.18
        const x = cx + i * 2.8
        ;(lit ? lamps : b).quad(
          [x - 0.84, y + 0.24, 35.94],
          [x + 0.84, y + 0.24, 35.94],
          [x + 0.84, y + 2.19, 35.94],
          [x - 0.84, y + 2.19, 35.94],
          lit ? 0xffc274 : 0x385871,
        )
      }
    }
    b.box(cx, 2.6, 30.75, 15.88, 5.2, 10.5, paint[(index + j) % 5])
    b.box(cx, 2.1, 25.48, 14, 3, 0.29, steel)
    b.box(cx, 3.08, 24.91, 15.94, 0.24, 1.92, cream)
    for (let k = -2; k <= 2; k++) b.box(cx + k * 2.76, 1.58, 25.15, 0.09, 3, 0.09, brass)
    signs.add(4 + ((j + index) % 12), cx, 4.22, 25.37, 10.8, Math.PI)
  }
  for (let k = 0; k < 6; k++) {
    const s = start + 14 + 34 * k,
      c = -s
    if (Math.abs(s - 290) < 38 || Math.abs(s - 504) < 16 || (s > 68 && s < 91)) continue
    const color = paint[(index + k) % 5]
    b.box(c, 1.36, -19, 8.34, 2.56, 4.74, color)
    b.box(c, 1.77, -16.59, 7.53, 1.42, 0.23, steel)
    b.box(c, 1.17, -16.36, 7.75, 0.13, 0.72, cream)
    for (let i = 0; i < 12; i++) {
      const strip = i % 2 ? cream : color
      const x = c - 4.2 + 0.7 * i
      b.quad(
        [x, 2.83, -16.66],
        [x + 0.7, 2.83, -16.66],
        [x + 0.7, 2.59, -15.21],
        [x, 2.59, -15.21],
        strip,
      )
      b.quad(
        [x, 2.59, -15.21],
        [x + 0.7, 2.59, -15.21],
        [x + 0.7, 2.33, -15.21],
        [x, 2.33, -15.21],
        strip,
      )
    }
    signs.add([4, 5, 6, 7, 12, 13][k], c, 3.26, -16.61, 8.36)
    for (const dx of [-3.73, 3.73]) b.box(c + dx, 3, -16.69, 0.088, 1.9, 0.087, steel)
    b.box(c, 3.26, -16.77, 8.54, 1.52, 0.25, color)
    const px = c - 7,
      pz = -20
    b.box(px, 1.5, pz, 0.098, 2.8, 0.098, steel)
    for (let i = 0; i < 12; i++) {
      const p = (j, r, h) => [
        px + r * Math.cos((j * Math.PI) / 6),
        h,
        pz + r * Math.sin((j * Math.PI) / 6),
      ]
      b.quad(
        p(i, 0.07, 3.18),
        p(i + 1, 0.07, 3.18),
        p(i + 1, 2.26, 2.45),
        p(i, 2.26, 2.45),
        i % 2 ? cream : color,
      )
    }
  }
  for (let i = 0; i < 10; i++) {
    const s = start + 10 + 20 * i
    b.box(-s, 2.69, -11.15, 0.127, 5.37, 0.127, steel)
    b.box(-s, 5.15, -11.15, 0.59, 0.14, 0.59, steel)
    lamps.box(-s, 5.49, -11.15, 0.39, 0.61, 0.39, 0xfff4c5)
    b.box(-s, 5.84, -11.15, 0.61, 0.12, 0.61, steel)
  }
  for (let j = 0; j < 34; j++) {
    const cx = -start - 3 - 193 * rand(),
      z = j % 3 === 2 ? 22.9 + rand() * 1.28 : -12.1 - rand() * 2.4
    const y = z > 0 ? 0.22 : 0.11,
      face = [0x76432e, 0xbb7655, 0xf4ba91][j % 3]
    b.box(cx, y + 1.57, z, 0.24, 0.29, 0.26, face)
    b.box(cx, y + 1.72, z, 0.26, 0.092, 0.28, steel)
    b.box(cx, y + 1.12, z, 0.44, 0.69, 0.29, paint[j % 5])
    for (const side of [-1, 1]) {
      b.box(cx + side * 0.12, y + 0.41, z + side * 0.08, 0.156, 0.78, 0.174, steel)
      b.box(cx + side * 0.258, y + 1.07, z - side * 0.076, 0.093, 0.54, 0.107, face)
    }
  }
  if (!index) {
    parachuteJump(b, lamps)
    for (const side of [-1, 1]) b.box(-85 + side * 5.9, 4, -23 - side * 6.8, 0.32, 8, 0.32, red)
    signs.add(0, -85, 9, -23, 19, 0.855)
  }
  if (index === 3) cyclone(b, signs)
  const buildings = b.build(),
    light = lamps.build()
  group.add(buildings, light)
  return { group, buildings, light }
}

export function makeConeyIsland() {
  const group = new T.Group()
  group.name = 'Coney Island'
  const signs = marquees()
  const blocks = Array.from({ length: 4 }, (_, i) => block(i, signs))
  const merry = carousel(signs),
    wheel = wonderWheel(signs),
    lettering = signs.build()
  group.add(...blocks.map((b) => b.group), merry.group, wheel.group, lettering)
  const light = new T.Color(),
    warm = new T.Color(0xffc797),
    nightSky = new T.Color(0x48607d)
  function update(s, { night = 0, cloud = 0, twilight = 0, rain = 0 }, time, reduced) {
    const t = reduced ? 0 : time
    light
      .setHex(0xffffff)
      .lerp(warm, twilight * (1 - cloud))
      .lerp(nightSky, night)
      .multiplyScalar(1 - 0.23 * cloud - 0.11 * rain)
    blocks.forEach(({ group, buildings, light: bulbs }, i) => {
      group.visible = Math.abs(s - 100 - 200 * i) < 435
      if (!group.visible) return
      buildings.material.color.copy(light)
      bulbs.material.color.setScalar(0.52 + 0.65 * night + 0.26 * twilight)
    })
    merry.group.visible = Math.abs(s - 290) < 330
    if (merry.group.visible) merry.update(t, light)
    wheel.group.visible = Math.abs(s - 504) < 335
    if (wheel.group.visible) wheel.update(t, light)
  }
  return { group, update }
}
