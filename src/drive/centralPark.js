import * as T from 'three'
import { hardware } from './interchange.js'

const iron = 0x233d36
const granite = 0x9f9a8c
const bronze = 0x487466
const turn = 2 * Math.PI

// Low-poly lathed details, used for the stone fountain, column and carriage wheels.
function ring(batch, x, z, levels, tint, n = 24) {
  const p = ([r, h], i) => [x + r * Math.cos((turn * i) / n), h, z + r * Math.sin((turn * i) / n)]
  for (let i = 0; i < n; i++) {
    for (let j = 1; j < levels.length; j++) {
      const a = levels[j - 1],
        b = levels[j]
      batch.quad(
        p(a, i),
        p(b, i),
        p(b, i + 1),
        p(a, i + 1),
        Array.isArray(tint) ? tint[i % tint.length] : tint,
      )
    }
  }
}

// The Pond's narrow neck runs under the arch. Skewing the span exposes
// its stonework from the approaching car as well as from the sidewalk.
function gapstow(stone, green, random) {
  const p = (u, y, v) => [-270 - 0.49 * u + 0.87 * v, y, -32 + 0.87 * u + 0.49 * v]
  const deck = (u) => 5.4 - 4.0 * (u / 20) ** 2
  const arch = (u) => 0.22 + 3.92 * Math.sqrt(Math.max(0, 1 - (u / 9.6) ** 2))
  const colors = [0x827965, 0x867d6b, 0x9b957f, 0x6a675b, 0xaaa28b]
  const rock = () => colors[Math.floor(random() * colors.length)]
  const span = (u, v, y, h, q, w, c) =>
    stone.quad(p(u, y, q), p(v, h, q), p(v, h, w), p(u, y, w), c)
  for (let i = -25; i < 25; i++) {
    const u = i * 0.8,
      v = u + 0.8,
      a = deck(u),
      b = deck(v)
    span(u, v, a, b, -2, 2, 0xb7a785)
    span(u, v, arch(u), arch(v), -2, 2, 0x443f39)
    for (const k of [-1, 1]) {
      const side = 2 * k
      // Stagger the fieldstone courses and fan the keystones around the opening.
      for (let j = 0; j < 9; j++) {
        const row = (t) => (j / 9) * (deck(t) + 0.93 - arch(t)) + arch(t)
        const h = (t) => row(t) + (deck(t) + 0.93 - arch(t)) / 9
        stone.quad(
          p(u, row(u), side),
          p(u, h(u), side),
          p(v, h(v), side),
          p(v, row(v), side),
          rock(),
        )
      }
      span(u, v, a + 0.93, b + 0.93, side - 0.32 * k, side + 0.04 * k, 0xc9c0aa)
      stone.quad(
        p(u, a, side - 0.32 * k),
        p(u, a + 0.94, side - 0.32 * k),
        p(v, b + 0.94, side - 0.32 * k),
        p(v, b, side - 0.32 * k),
        granite,
      )
      if (Math.abs(u) > 10 || random() > 0.68) {
        const height = 0.25 + random() * (Math.abs(u) > 10 ? 2.85 : 0.65)
        green.quad(
          p(u, a + 0.88, side * 1.04),
          p(v, b + 0.88, side * 1.04),
          p(v, b - height, side * 1.04),
          p(u, a - height - 0.48, side * 1.04),
          random() < 0.5 ? 0x49642b : 0x718939,
        )
      }
    }
  }
  for (let i = 0; i < 37; i++) {
    const a = (i * Math.PI) / 37,
      b = a + 0.078
    const key = (t, r) => p((9.6 + r) * Math.cos(t), 0.22 + (3.92 + r) * Math.sin(t), 2.05)
    stone.quad(key(a, 0), key(a, 0.7), key(b, 0.7), key(b, 0), i % 2 ? 0xb2a890 : 0xc5b89c)
  }
  for (let i = 0; i < 105; i++) {
    const s = 208 + random() * 132
    const z = -20 - random() * 33
    if (Math.abs(s - 270) < 11) continue
    const r = Math.max(0.45, 3.5 * random())
    const ground = 0.22 + random() * 0.28
    if (Math.abs(z + 32) < 15 && Math.abs(s - 270) < 16) continue
    if (Math.abs(s - 270) > 46 || Math.abs(z + 32) > 13)
      ring(
        stone,
        -s,
        z,
        [
          [r, ground - 0.3],
          [r * 0.71, ground + 0.6 * r],
          [0.01, ground + 0.8 * r],
        ],
        [rock(), rock(), rock()],
        6,
      )
  }
}

function circle(batch, light) {
  const base = -1050,
    z = -27
  ring(
    batch,
    base,
    z,
    [
      [16, 0.1],
      [16, 0.32],
      [0.01, 0.32],
    ],
    0xcbbaa6,
    48,
  )
  ring(
    batch,
    base,
    z,
    [
      [12.4, 0.32],
      [12.4, 0.98],
      [11.65, 1.05],
      [11.65, 0.77],
      [0.01, 0.77],
    ],
    0xb3aca1,
    48,
  )
  ring(
    batch,
    base,
    z,
    [
      [11.65, 0.81],
      [0.01, 0.81],
    ],
    0x60959b,
    48,
  )
  ring(
    batch,
    base,
    z,
    [
      [5.2, 0.82],
      [5.2, 1.4],
      [4.3, 1.4],
      [4.3, 1.88],
      [3.6, 1.88],
      [3.6, 2.35],
      [0.02, 2.35],
    ],
    0x90897b,
    32,
  )
  for (const [r, y, h, c] of [
    [3, 3.64, 2.6, 0x9d9183],
    [3.4, 5.11, 0.36, 0xd0caba],
    [2.61, 5.44, 0.32, 0xc4b5a2],
    [2.2, 6, 0.81, 0x80796a],
  ])
    batch.box(base, y, z, r * 2, h, r * 2, c)
  ring(
    batch,
    base,
    z,
    [
      [2.2, 6.4],
      [2, 6.83],
      [1.55, 7.3],
      [1.15, 19.4],
      [1.7, 19.8],
      [1.85, 20.4],
      [0.01, 20.4],
    ],
    [0xbb9d85, 0xc5aa98, 0xcbb7a5],
    20,
  )
  for (const y of [9, 12.4, 15.8]) {
    ring(
      batch,
      base,
      z,
      [
        [1.68, y],
        [1.79, y + 0.24],
        [1.46, y + 0.4],
      ],
      bronze,
    )
    for (const k of [-1, 1]) batch.box(base + 1.6 * k, y + 0.18, z, 1.8, 0.33, 0.59, bronze)
  }
  // Marble silhouette above the capital.
  ring(
    batch,
    base,
    z,
    [
      [1.25, 20.4],
      [1.25, 20.9],
      [0.8, 21],
      [0.55, 22.4],
      [0.86, 23.5],
      [0.29, 23.8],
      [0.49, 24.2],
      [0.32, 24.65],
      [0.01, 24.73],
    ],
    [0xeee6d2, 0xd0c9b5, 0xe4dfd5],
    12,
  )
  for (let i = 0; i < 32; i++) {
    const a = (turn * i) / 32
    const jet = (t, d) => [
      base + (10.7 - 3 * t) * Math.cos(a) + d * Math.sin(a),
      0.81 + Math.sin(t * Math.PI) * 2.9,
      z + (10.7 - 3 * t) * Math.sin(a) - d * Math.cos(a),
    ]
    for (let j = 0; j < 6; j++)
      light.quad(
        jet(j / 6, -0.09),
        jet(j / 6, 0.09),
        jet((j + 1) / 6, 0.09),
        jet((j + 1) / 6, -0.09),
        0xb0edf2,
      )
  }
}

// Crossed crowns sample the existing, locally drawn woodland atlas.
function trees(sites, map) {
  const a = hardware(),
    uv = []
  for (const [x, z, h, tile] of sites) {
    const r = h * (tile >= 9 ? 0.73 : 0.43)
    const u = (tile % 4) / 4,
      v = (2 - Math.floor(tile / 4)) / 3
    for (const d of [1, -1]) {
      a.quad(
        [x - r * 0.7, 0.1, z - d * r * 0.7],
        [x + r * 0.7, 0.1, z + d * r * 0.7],
        [x + r * 0.7, h, z + d * r * 0.7],
        [x - r * 0.7, h, z - d * r * 0.7],
        0xffffff,
      )
      uv.push(
        u + 0.001,
        v + 0.001,
        u + 0.249,
        v + 0.001,
        u + 0.249,
        v + 0.332,
        u + 0.001,
        v + 0.332,
      )
    }
  }
  const mesh = a.build()
  mesh.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  mesh.material.map = map
  mesh.material.alphaTest = 0.44
  return mesh
}

function parkSign() {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 384
  const c = canvas.getContext('2d')
  c.fillStyle = '#143c33'
  c.fillRect(0, 0, 768, 384)
  c.strokeStyle = c.fillStyle = '#f3ecce'
  c.strokeRect(14, 14, 740, 356)
  c.textAlign = 'center'
  c.font = 'bold 38px sans-serif'
  c.fillText('N E W   Y O R K   C I T Y', 384, 85)
  c.font = 'bold 104px Georgia,serif'
  c.fillText('Central Park', 384, 219, 685)
  c.fillStyle = '#d8bc79'
  c.fillRect(120, 257, 528, 4)
  c.font = 'bold 36px sans-serif'
  c.fillText('C E N T R A L   P A R K   S O U T H', 384, 327, 680)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const face = new T.Mesh(
    new T.PlaneGeometry(4.1, 2.05),
    new T.MeshBasicMaterial({ map, toneMapped: false }),
  )
  face.rotation.y = 1.19
  return face
}

function hotel(stone, light, s, width, h, style, rand) {
  const wall = [0xcbbfae, 0xa7a090, 0xa28369, 0xdbceba, 0x967362][style]
  const base = 20 + rand() * 4
  function tier(y, height, w, d, setback) {
    const z = base + setback
    stone.box(-s, y + height / 2, z + d / 2, w, height, d, wall)
    for (const offset of [0.6, height - 0.42])
      stone.box(-s, y + offset, z + d / 2, w + 0.71, 0.54, d + 0.71, 0xdfd5c1)
    for (let level = 2.1; level < height - 1; level += 3.3) {
      const v = y + level
      const a = () => (rand() < 0.26 ? light : stone)
      for (let k = -w / 2 + 2; k < w / 2 - 1; k += 3.5) {
        const m = a()
        m.quad(
          [-s + k - 0.92, v - 1, z - 0.06],
          [-s + k + 0.92, v - 1, z - 0.06],
          [-s + k + 0.92, v + 1, z - 0.06],
          [-s + k - 0.92, v + 1, z - 0.06],
          m === stone ? 0x384956 : 0xffce86,
        )
      }
      for (let k = 2; k < d - 1; k += 4) {
        const m = a(),
          x = -s + w / 2 + 0.06
        m.quad(
          [x, v - 1, z + k - 0.96],
          [x, v - 1, z + k + 0.96],
          [x, v + 1, z + k + 0.96],
          [x, v + 1, z + k - 0.96],
          m === stone ? 0x425866 : 0xffd28a,
        )
      }
    }
  }
  tier(0, h, width, 23, 0)
  if (style < 2) {
    tier(h, 14, width * 0.78, 18, 2.5)
    for (const side of [-1, 1]) {
      const x = -s + side * width * 0.32
      stone.box(x, h + 13, base + 8, 7.1, 6, 8, 0xdfd5c1)
      ring(
        stone,
        x,
        base + 8,
        [
          [5.4, h + 16],
          [3.5, h + 20],
          [0.25, h + 25],
          [0.09, h + 29],
        ],
        [0x38685c, 0x55877d],
        8,
      )
    }
  } else {
    tier(h, h * 0.4, width * 0.6, 17, 2.3)
    stone.box(-s, h * 1.4 + 1.5, base + 10, width * 0.29, 3, 10, granite)
  }
  stone.box(-s, 2.16, base - 0.29, width, 4.32, 0.62, 0x434748)
  for (let k = -width / 2 + 1; k < width / 2; k += 3.7)
    stone.box(-s + k, 2.16, base - 0.75, 0.61, 4.32, 1.24, wall)
  stone.box(-s, 3.88, base - 3, 9, 0.87, 6, style % 2 ? 0x6e2523 : 0x13473b)
  for (const k of [-3.8, 3.8]) stone.box(-s + k, 1.87, base - 5.62, 0.15, 3.74, 0.15, 0x967839)
}

// One instanced draw for all visible joggers. The inner and outer streams
// travel in opposite directions on separate paths, never across a lane.
function runners() {
  const mesh = new T.InstancedMesh(
    new T.IcosahedronGeometry(1),
    new T.MeshLambertMaterial(),
    48 * 18,
  )
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const shape = new T.Object3D(),
    color = new T.Color()
  const outfits = [0xb52e43, 0x1898a1, 0xceba3b, 0x3b485e, 0x7b465a]
  function part(c, x, y, z, w, h, d, r = 0) {
    shape.position.set(x, y, z)
    shape.scale.set(w, h, d)
    shape.rotation.z = r
    shape.updateMatrix()
    mesh.setMatrixAt(mesh.count, shape.matrix)
    mesh.setColorAt(mesh.count++, color.setHex(c))
  }
  return {
    mesh,
    update(s, time) {
      mesh.count = 0
      for (let i = 0; i < 48; i++) {
        const dir = i % 2 ? 1 : -1
        const x =
          -T.MathUtils.euclideanModulo(i * 275.4 + (i % 3) * 8 + dir * time * 2.65, 1194) - 3
        if (Math.abs(x + s) > 86) continue
        const z = dir > 0 ? -7.44 : -8.61
        const p = 8.8 * time + i
        const y = 1 + 0.07 * Math.cos(p * 2)
        const skin = [0xbb7c51, 0xdba786, 0x6e412c][i % 3]
        const shirt = outfits[i % outfits.length]
        part(shirt, x, y + 0.32, z, 0.188, 0.41, 0.242, -dir * 0.11)
        part(skin, x - dir * 0.05, y + 0.82, z, 0.126, 0.177, 0.133)
        part(0x241c1b, x - dir * 0.04, y + 0.91, z, 0.136, 0.109, 0.15)
        for (const side of [-1, 1]) {
          const a = Math.sin(p) * side * dir
          const leg = z + side * 0.11
          part(0x30343b, x + a * 0.148, y - 0.16, leg, 0.11, 0.295, 0.105, a * 0.69)
          const bend = Math.max(0, dir * a)
          part(
            0x30343b,
            x + a * 0.31 + dir * bend * 0.15,
            y - 0.49 + bend * 0.15,
            leg,
            0.08,
            0.256,
            0.087,
            a * 0.3 + bend * dir * 0.87,
          )
          part(
            0xf8f6ea,
            x + a * 0.37 + dir * (bend * 0.35 - 0.05),
            y - 0.732 + bend * 0.29,
            leg,
            0.162,
            0.085,
            0.078,
          )
          part(shirt, x - 0.12 * a, y + 0.36, z + side * 0.225, 0.081, 0.2, 0.08, -0.75 * a)
          part(
            skin,
            x - 0.21 * a - dir * 0.13,
            y + 0.235,
            z + side * 0.225,
            0.075,
            0.19,
            0.074,
            dir * 1.43,
          )
        }
      }
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    },
  }
}

function carriage(a) {
  // A waiting carriage at the broad bridle path entrance.
  const s = -630,
    z = -13
  a.box(s, 1.02, z, 3.1, 0.48, 1.72, 0x792626)
  a.box(s - 0.72, 1.52, z, 0.48, 0.79, 1.62, 0x933239)
  a.box(s + 0.25, 1.77, z, 0.39, 1.13, 1.62, 0xefe7cf)
  a.box(s + 0.66, 2.48, z, 1.88, 0.29, 1.96, 0x251f24)
  a.box(s + 1.38, 1.83, z, 0.24, 1.4, 1.9, 0x251f24)
  for (const side of [-1, 1]) {
    a.box(s - 2.34, 1.14, z + side * 0.53, 2.64, 0.075, 0.07, 0x1f1b18)
    for (const dx of [-1.02, 0.98]) {
      const x = s + dx,
        h = dx < 0 ? 0.56 : 0.73,
        w = z + side * 0.93
      const p = (k, r) => [
        x + r * Math.sin((k * turn) / 18),
        h + 0.13 + r * Math.cos((k * turn) / 18),
        w,
      ]
      for (let i = 0; i < 18; i++) {
        a.quad(p(i, h), p(i + 1, h), p(i + 1, h - 0.08), p(i, h - 0.08), 0x261a1c)
        a.quad(p(i, h), p(i + 0.14, h), p(i + 0.14, 0.03), p(i, 0.03), 0xe9ddbd)
      }
    }
  }
  // Neck, body and hindquarters of the chestnut horse.
  const chestnut = 0x78412b
  const cross = [
    [-4.5, 1.73, 0.19, 0.15],
    [-4.12, 2.02, 0.33, 0.25],
    [-3.75, 1.55, 0.51, 0.28],
    [-3.45, 1.38, 0.47, 0.38],
    [-2.72, 1.34, 0.41, 0.44],
    [-2.31, 1.4, 0.5, 0.37],
    [-2.09, 1.4, 0.25, 0.27],
  ]
  const pt = ([u, y, h, r], i) => [
    s + u,
    y + h * Math.cos((turn * i) / 12),
    z + r * Math.sin((turn * i) / 12),
  ]
  for (let i = 0; i < 12; i++)
    for (let j = 1; j < cross.length; j++) {
      const p = cross[j - 1],
        q = cross[j]
      a.quad(
        pt(p, i),
        pt(q, i),
        pt(q, i + 1),
        pt(p, i + 1),
        i === 0 || i === 11 ? 0x3d2a21 : chestnut,
      )
    }
  a.box(s - 4.49, 1.74, z, 0.11, 0.33, 0.26, 0x2a221e)
  for (const side of [-1, 1]) {
    a.box(s - 4.11, 2.37, z + side * 0.126, 0.088, 0.21, 0.079, chestnut)
    a.box(s - 4.19, 2.062, z + side * 0.23, 0.072, 0.067, 0.074, 0x231c18)
    for (const dx of [-3.49, -2.39]) {
      const x = s + dx + side * 0.085
      a.box(x, 0.706, z + side * 0.21, 0.134, 1.077, 0.121, chestnut)
      a.box(x, 0.23, z + side * 0.21, 0.17, 0.18, 0.145, 0x292020)
    }
    a.box(s - 2.08, 1.04, z - 0.045, 0.135, 1.09, 0.21, 0x322323)
  }
}

export function makeCentralPark(nursery) {
  const group = new T.Group()
  group.name = 'Central Park South'
  const sign = parkSign()
  const blocks = []
  let seed = 4815
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let index = 0; index < 6; index++) {
    const start = index * 200,
      mid = start + 100
    const block = new T.Group()
    const stone = hardware(),
      lights = hardware(),
      sites = []
    const box = stone.box
    // Wide tiled walk on both sides, with an interrupted low fieldstone wall.
    box(-mid, 0.044, -7.86, 200, 0.192, 4.71, 0xbcb5a7)
    box(-mid, 0.044, 16.57, 200, 0.192, 7.23, 0xc8bdac)
    box(-mid, 0.02, -76, 200, 0.14, 132, 0x829851)
    for (let i = 0; i < 50; i++) {
      const s = start + i * 4 + 2
      box(-s, 0.145, -7.85, 0.025, 0.012, 4.64, 0x968e82)
      const pond = s > 180 && s < 348
      const plaza = s > 975 && s < 1100
      const gate = i < 4 || (s > 582 && s < 666)
      if (!gate && !plaza) {
        box(-s, 0.39, -10.37, 4, 0.61, 0.49, i % 2 ? 0x69675e : 0x787267)
        box(-s, 0.73, -10.37, 4, 0.14, 0.63, granite)
        if (i % 5 === 0) box(-s, 0.58, -10.37, 0.75, 1.1, 0.79, 0x767264)
      }
      if (i % 8 === 2) {
        for (const d of [-6.12, 13.53]) {
          box(-s, 2.6, d, 0.116, 5, 0.12, iron)
          box(-s, 0.55, d, 0.29, 0.85, 0.3, iron)
          box(-s, 4.98, d, 0.58, 0.11, 0.54, iron)
          lights.box(-s, 5.3, d, 0.37, 0.56, 0.38, 0xffdfa7)
          box(-s, 5.64, d, 0.65, 0.14, 0.65, iron)
          box(-s, 5.81, d, 0.13, 0.24, 0.13, iron)
        }
      }
      if (i % 6 === 3) {
        for (const dx of [-0.72, 0.72]) box(-s + dx, 0.42, -9.72, 0.097, 0.57, 0.48, iron)
        for (const y of [0.67, 0.88, 1.12])
          box(-s, y, y > 0.68 ? -9.94 : -9.72, 2.16, 0.1, y > 0.68 ? 0.109 : 0.53, 0x34614b)
      }
      if (!pond && !plaza && !gate) sites.push([-s, -12.87, 1.1 + rand() * 1.5, 9 + (i % 3)])
      if (i % 3 === 0 && !pond && !plaza && !gate)
        sites.push([-s, -15 - rand() * 4, 10 + rand() * 7, 2 + (i % 7)])
      if (i % 3 === 0) sites.push([-s, 16.09, 6 + rand() * 4, 2 + (i % 7)])
      for (let j = 0; j < 5; j++) {
        const z = 22 + rand() * 111
        if ((s > 170 && s < 350 && z < 64) || (s > 946 && s < 1116 && z < 51)) continue
        if (z < 56 && Math.abs(z - 36 - 12 * Math.sin(0.031 * s)) < 9) continue
        sites.push([-s - rand() * 2, -z, 8 + rand() * 17, 2 + Math.floor(7 * rand())])
      }
      if (!pond && !plaza) {
        const path = (u, v) => [-u, 0.145, -36 - 12 * Math.sin(0.031 * u) + v]
        stone.quad(path(s - 2, -2), path(s - 2, 2), path(s + 2, 2), path(s + 2, -2), 0xc5aa81)
      }
    }
    for (let i = 0; i < 5; i++)
      hotel(
        stone,
        lights,
        start + 20 + i * 40,
        30 + 8 * rand(),
        18 + rand() * 46,
        i === 0 ? index % 2 : Math.floor(5 * rand()),
        rand,
      )
    if (index === 0 || index === 3 || index === 5) {
      const s = start + 12
      for (const d of [-1.3, 1.3]) box(-s + d * 0.4, 1.53, -11.95 - d * 0.91, 0.14, 2.9, 0.14, iron)
      const panel = index === 0 ? sign : sign.clone()
      panel.position.set(-s + 0.125, 2.64, -11.95)
      block.add(panel)
    }
    if (index === 1) {
      // Irregular waterline and reflected streaks under the bridge.
      const edge = (i) => {
        const a = (turn * i) / 68
        return [
          -270 + 64 * Math.cos(a) * (1 + 0.093 * Math.sin(a * 5)),
          0.19,
          -35 + 19 * Math.sin(a) * (1 + 0.11 * Math.cos(7 * a)),
        ]
      }
      for (let i = 0; i < 68; i++) {
        stone.quad([-270, 0.19, -35], edge(i), edge(i + 1), [-270, 0.19, -35], 0x4a8391)
        const s = 224 + rand() * 93,
          z = -21 - rand() * 27
        box(-s, 0.207, z, rand() * 5 + 0.5, 0.008, 0.095, 0x7ca9ab)
      }
      gapstow(stone, stone, rand)
    }
    if (index === 3) carriage(stone)
    if (index === 5) circle(stone, lights)
    const solid = stone.build(),
      glow = lights.build(),
      leaves = trees(sites, nursery)
    block.add(solid, glow, leaves)
    group.add(block)
    blocks.push({ block, solid, glow, leaves, mid })
  }
  const crowd = runners()
  group.add(crowd.mesh)
  const dark = new T.Color(0x586988),
    warm = new T.Color(0xffc287),
    day = new T.Color(0x6c8495),
    lit = new T.Color(0xfff3cb)
  return {
    group,
    update(s, { night = 0, twilight = 0, cloud = 0, rain = 0 } = {}, time = 0, reduced = false) {
      for (const { block, solid, glow, leaves, mid } of blocks) {
        block.visible = Math.abs(s - mid) < 385
        if (!block.visible) continue
        const tint = solid.material.color
          .setHex(0xffffff)
          .lerp(warm, twilight * 0.56 * (1 - cloud))
          .lerp(dark, night)
          .multiplyScalar(1 - 0.3 * cloud - 0.16 * rain)
        leaves.material.color.copy(tint)
        glow.material.color.copy(day).lerp(lit, Math.min(1, night + 0.72 * twilight))
      }
      crowd.update(s, reduced ? 0 : time)
      sign.material.color.setScalar(1 - 0.39 * night)
    },
  }
}
