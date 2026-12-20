import * as T from 'three'
import { hardware } from './interchange.js'

const median = 6.33
const halfSpan = 180
const end = 365
const steel = 0x694737
const bronze = 0x98664c
const wire = 0x473e37

// A small seamless block texture for the granite. Keep the courses level
// around the corner from the tower faces into the two deep arch reveals.
function granite() {
  const w = 384,
    h = 256
  const texels = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) {
    const row = y >> 5
    for (let x = 0; x < w; x++) {
      const u = (x + (row % 2) * 32) % w
      const v = y % 32
      const block = 14 * Math.sin(row * 137 + 79 * (u >> 6))
      const seam = u % 64 < 2 || v < 2
      const light = seam ? 106 : v === 2 ? 245 : 217 + block + 11 * Math.sin(x * y + x + y)
      const i = (y * w + x) * 4
      texels[i] = texels[i + 1] = texels[i + 2] = light
      texels[i + 3] = 255
    }
  }
  const map = new T.DataTexture(texels, w, h)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  map.anisotropy = 4
  return map
}

function masonry({ box, quad }, x) {
  const limestone = 0xd7bda0
  const cap = 0xf1dbbf
  const base = 0x938474
  // The narrow central pier stays inside the gap between opposing traffic.
  box(x, -6, median, 15, 11, 42, base)
  box(x, -0.65, median, 14, 1.1, 40.3, 0xbcaa97)
  const foot = 14
  const peak = 29
  const lintel = peak + 0.3
  const opening = 6.75
  const hub = 1.08
  const outer = hub + 2 * opening
  for (const [z, width] of [
    [-outer - 2.1, 4.2],
    [0, hub * 2],
    [outer + 2.1, 4.2],
  ]) {
    box(x, 6.9, median + z, 9, 14.2, width, limestone)
    for (const [y, rise, extra, color] of [
      [0.54, 1.12, 0.12, base],
      [1.21, 0.22, 0.16, cap],
      [13.22, 0.44, 0.22, base],
      [13.56, 0.28, 0.48, cap],
      [13.81, 0.21, 0.28, 0xb2a28e],
    ])
      box(x, y, median + z, 9 + extra, rise, width + extra, color)
  }

  // Two pointed portals, with recessed soffits and individually shaded
  // voussoirs framing the opening on both the approach and departure faces.
  box(x, (foot + lintel) / 2, median, 9, lintel - foot, 2 * hub, limestone)
  for (const side of [-1, 1]) {
    const center = median + side * (opening + hub)
    const edge = center + side * opening
    box(x, (foot + lintel) / 2, edge + side * 2.1, 9, lintel - foot, 4.2, limestone)
    for (const dir of [-1, 1]) {
      const node = (i, face, rim = 0) => {
        const t = i / 18
        return [
          x + face,
          foot + (peak - foot + rim * 1.3) * t * (1.32 - 0.32 * t),
          center + dir * (opening + rim) * (1 - t * t),
        ]
      }
      for (let i = 0; i < 18; i++) {
        quad(node(i, -4.5), node(i + 1, -4.5), node(i + 1, 4.5), node(i, 4.5), 0x887464)
        for (const face of [-1, 1]) {
          const a = node(i, 4.5 * face),
            b = node(i + 1, 4.5 * face)
          quad(a, b, [b[0], lintel, b[2]], [a[0], lintel, a[2]], limestone)
          const front = 4.57 * face
          const outer = 4.61 * face
          quad(
            node(i, front),
            node(i + 1, front),
            node(i + 1, front, 1),
            node(i, front, 1),
            [0xdec7ad, 0xf8e1bf, 0xe4d5c4][i % 3],
          )
          quad(
            node(i, outer, 0.9),
            node(i + 1, outer, 0.9),
            node(i + 1, outer, 1.02),
            node(i, outer, 1.02),
            0x9e8671,
          )
        }
      }
    }
  }
  box(x, (36.8 + lintel) / 2, median, 9, 36.8 - lintel, 2 * (outer + 4.2), limestone)
  for (const [y, h, len, width, color] of [
    [30.4, 0.33, 9.4, 38, cap],
    [31.05, 0.64, 9.6, 38.3, base],
    [31.55, 0.39, 10, 38.7, cap],
    [35.4, 0.29, 9.25, 37.8, base],
    [36.2, 0.48, 9.7, 38.6, cap],
    [36.65, 0.46, 10.3, 39, base],
    [37.05, 0.35, 10.6, 39.4, cap],
  ])
    box(x, y, median, len, h, width, color)
  for (const z of [-16.5, 0, 16.5]) {
    box(x, 37.84, median + z, 9, 1.3, 4.45, limestone)
    box(x, 38.55, median + z, 9.6, 0.35, 4.8, cap)
  }
  for (let i = -9; i <= 9; i++) {
    box(x, 33.57, median + i * 1.93, 9.38, 3.52, 0.47, cap)
    box(x, 35.84, median + i * 1.93, 9.64, 0.52, 0.65, base)
  }
}

// Ribbons intersect along each cable's axis so the slender ties keep
// their width in a head-on view as well as in the side mirrors.
function rod({ quad }, x, y, u, v, z, w, color) {
  const scale = (w * 0.5) / Math.hypot(u - x, v - y)
  const dx = (v - y) * scale,
    dy = (x - u) * scale
  quad([x - dx, y - dy, z], [u - dx, v - dy, z], [u + dx, v + dy, z], [x + dx, y + dy, z], color)
  quad([x, y, z - w / 2], [x, y, z + w / 2], [u, v, z + w / 2], [u, v, z - w / 2], color)
}

function suspension(frame, z) {
  // The anchor spans drop toward the bank. Both halves of the main
  // span meet level in the middle, above the deck.
  const girder = Math.abs(z - median) < 1 ? median : z
  if (girder === median) frame.box(0, 1.14, z, end * 2, 0.3, 0.19, steel)
  for (const side of [-1, 1]) {
    frame.box(side * halfSpan, 38.99, z, 2.72, 0.92, 0.91, steel)
    for (const bank of [false, true]) {
      const x = (i) => side * (bank ? end - ((end - halfSpan) * i) / 36 : (halfSpan * i) / 36)
      const height = (i) => T.MathUtils.lerp(bank ? 2 : 8.3, 39.45, (i / 36) ** 2)
      for (let i = 0; i < 36; i++) {
        rod(frame, x(i), height(i), x(i + 1), height(i + 1), z, 0.48, bronze)
        if (i || bank) rod(frame, x(i), 1.14, x(i), height(i), z, 0.075, wire)
        frame.box(x(i), height(i), z, 0.36, 0.56, 0.57, steel)
      }
      for (let i = 6; i <= 28; i += 2) rod(frame, x(35), 36.25, x(i), 0.67, z, 0.105, steel)
    }
  }
}

function flag({ box, quad }, x) {
  box(x, 43.35, median, 0.16, 9.3, 0.16, 0xcdc8bc)
  const point = (u, v) => [
    x + 0.56 * Math.sin(10 * u),
    47.95 - 3.35 * v - 0.62 * u,
    median + 6.4 * u,
  ]
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 13; j++) {
      const color = i < 7 && j < 7 ? 0x213d68 : j % 2 ? 0xf7f1e6 : 0xb72e39
      quad(
        point(i / 16, j / 13),
        point(i / 16, (j + 1) / 13),
        point((i + 1) / 16, (j + 1) / 13),
        point((i + 1) / 16, j / 13),
        color,
      )
    }
  }
}

export function makeBrooklynBridge() {
  const group = new T.Group()
  group.name = 'Brooklyn Bridge'
  const stone = hardware(),
    frame = hardware(),
    lanterns = hardware()
  for (const x of [-halfSpan, halfSpan]) {
    masonry(stone, x)
    flag(frame, x)
  }
  // Reuse the moving highway surface and its lane markings. Only the
  // underside and ironwork live in this stationary bridge coordinate frame.
  frame.box(0, -0.63, 5.5, 2 * end, 1.15, 28.9, steel)
  for (const z of [-8.89, 19.91, median]) {
    if (z === median) {
      suspension(frame, z - 0.55)
      suspension(frame, z + 0.55)
    } else suspension(frame, z)
    for (const y of [1.38, 1.14, 0.21, -1.04]) frame.box(0, y, z, 2 * end, 0.15, 0.21, bronze)
    for (let x = -end; x < end; x += 5) {
      rod(frame, x, 0.2, x + 2.5, 1.36, z, 0.11, steel)
      rod(frame, x + 2.5, 1.36, x + 5, 0.2, z, 0.11, steel)
      frame.box(x, 0.21, z, 0.17, 2.55, 0.21, bronze)
      if (z === median) frame.box(x, 1.14, z, 0.18, 0.15, 1.2, bronze)
      if (x % 30 || Math.abs(x) === halfSpan) continue
      frame.box(x, 2.94, z, 0.13, 5.48, 0.13, steel)
      frame.box(x, 5.56, z, 0.44, 0.22, 0.44, bronze)
      lanterns.box(x, 5.98, z, 0.38, 0.68, 0.38, 0xffde91)
      frame.box(x, 6.36, z, 0.61, 0.14, 0.61, steel)
      frame.box(x, 6.51, z, 0.31, 0.19, 0.31, steel)
    }
  }
  function add(batch, name, map = null) {
    const mesh = batch.build()
    mesh.name = name
    if (map) {
      const p = mesh.geometry.attributes.position
      const uv = new Float32Array(2 * p.count)
      for (let i = 0; i < p.count; i++) {
        uv[2 * i] = (p.getX(i) + p.getZ(i)) / 9
        uv[2 * i + 1] = p.getY(i) / 5.6
      }
      mesh.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
    }
    mesh.geometry.computeVertexNormals()
    mesh.material.dispose()
    mesh.material = new T.MeshLambertMaterial({ map, side: T.DoubleSide, vertexColors: true })
    group.add(mesh)
  }
  add(stone, 'Granite portals', granite())
  add(frame, 'Suspension cables and ironwork')
  const lamps = lanterns.build()
  lamps.name = 'Bridge lanterns'
  group.add(lamps)
  return group
}
