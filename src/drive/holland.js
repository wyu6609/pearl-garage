import * as T from 'three'
import { hardware } from './interchange.js'
import { jerseyAt, tunnelAt } from './tour.js'

// The avenue's existing lanes, traffic and road markings continue through
// the portals. A narrow pier fits between the two solid yellow stripes.
const length = jerseyAt - tunnelAt
const sections = Math.round(length / 8.4)
const steel = 0x424846
const dark = 0x232b2b

function texture(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// One 8.4 m section, unrolled from the left curb over the ceiling to the
// opposite curb. Bake the warm wash from the lamps into the glazed tiles.
function lining() {
  const map = texture(512, 1024, (c) => {
    c.fillStyle = '#85847b'
    c.fillRect(0, 0, 512, 1024)
    for (let j = 0; j < 128; j++) {
      const row = Math.min(j, 127 - j)
      const colors = ['#dddacf', '#dfddcf', '#ece8d9', '#e4e1d6']
      for (let i = -1; i < 32; i++) {
        const x = i * 16 + (j % 2) * 8
        const y = j * 8
        c.fillStyle =
          row < 3 || row === 8 || row === 21
            ? '#13504e'
            : row === 9 || row === 20
              ? '#448788'
              : colors[(i * 43 + j * 17 + i * j * 13) & 3]
        c.fillRect(x, y, 15, 7)
        c.fillStyle = '#ffffff42'
        c.fillRect(x, y, 15, 1)
      }
    }
    const shade = c.createLinearGradient(0, 0, 0, 1024)
    for (const [stop, color] of [
      [0, '#131719bf'],
      [0.09, '#25282b52'],
      [0.2, '#2324212d'],
      [0.34, '#302a1e67'],
      [0.48, '#10161bd9'],
    ]) {
      shade.addColorStop(stop, color)
      shade.addColorStop(1 - stop, color)
    }
    c.fillStyle = shade
    c.fillRect(0, 0, 512, 1024)
    for (const y of [330, 694]) {
      const pool = c.createRadialGradient(256, y, 12, 256, y, 257)
      pool.addColorStop(0, '#fffde5')
      pool.addColorStop(0.22, '#fff9d8d6')
      pool.addColorStop(0.53, '#fff5d351')
      pool.addColorStop(1, '#ffd38800')
      c.fillStyle = pool
      c.fillRect(0, y - 256, 512, 512)
    }
    c.fillStyle = '#282e2e94'
    c.fillRect(0, 0, 3, 1024)
  })
  map.wrapS = T.RepeatWrapping
  return map
}

function tiledBore(batch, center, half, west) {
  const { box, quad } = batch
  const edges = [[0, -half]]
  for (let i = 0; i <= 24; i++) {
    const angle = (i * Math.PI) / 24
    edges.push([3.8 + 2.55 * Math.sin(angle), -half * Math.cos(angle)])
  }
  edges.push([0, half])
  const pts = [],
    uv = [],
    indices = []
  let arc = 0
  for (let i = 0; i < edges.length; i++) {
    const [y, z] = edges[i]
    if (i) {
      const [a, b] = edges[i - 1]
      arc += Math.hypot(y - a, z - b)
      const k = 2 * i
      indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
      // Close the headwall right down to the crown on both portal faces.
      for (const [x, side] of [
        [0, 1],
        [-length, -1],
      ]) {
        const at = (h, dz, depth = 0) => [x + depth * side, h, center + dz]
        if (i > 1 && i < edges.length - 1) {
          quad(at(a, b), at(y, z), at(7.2, z), at(7.2, b), 0x827f74)
          quad(
            at(a, b, 0.04),
            at(y, z, 0.04),
            at(y + 0.38, z, 0.04),
            at(a + 0.38, b, 0.04),
            i % 2 ? 0xb6b2a6 : 0xbdb9ab,
          )
        }
      }
      if (west) {
        // Thin, proud steel movement joints, following the tile vault.
        for (let x = -21; x > -length; x -= 42) {
          const point = (d, h, q) => [x + d, h * 0.993, center + q * 0.995]
          quad(point(0, a, b), point(0, y, z), point(0.11, y, z), point(0.11, a, b), steel)
        }
      }
    }
    pts.push(0, y, z + center, -length, y, z + center)
    uv.push(0, arc, sections, arc)
  }
  for (let i = 1; i < uv.length; i += 2) uv[i] /= arc
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  for (const side of [-1, 1]) {
    const wall = center + side * half
    const rail = wall - side * 0.125
    box(-length / 2, 0.115, rail, length, 0.25, 0.3, 0x68675f)
    box(-length / 2, 0.255, rail, length, 0.035, 0.305, 0xd8bd79)
    for (const y of [3.15, 3.31, 3.4]) {
      box(-length / 2, y, wall - side * 0.055, length, 0.054, 0.065, steel)
    }
    const z = center + side * half * 0.64
    box(-length / 2, 5.62, z, length, 0.18, 0.49, steel)
    for (let i = 0; i < sections; i++) {
      const x = -((i + 0.5) * length) / sections
      box(x, 5.524, z, 5.2, 0.095, 0.378, 0xffe3a1)
      box(x, 5.464, z, 5.12, 0.03, 0.31, 0xffffee)
      if (!west) continue
      box(x, 3.28, rail, 0.082, 0.47, 0.08, 0x676b66)
      box(x, 0.49, wall - side * 0.025, 0.95, 0.3, 0.06, dark)
      for (const h of [0.43, 0.51, 0.59]) box(x, h, wall - side * 0.06, 0.93, 0.02, 0.01, 0x78776f)
      if (i % 6 !== (side > 0 ? 2 : 5)) continue
      box(x, 1.45, rail, 1.22, 2.1, 0.15, 0x573c35)
      box(x, 1.45, rail - side * 0.09, 1.1, 1.98, 0.05, 0xc52e21)
      box(x, 1.75, rail - side * 0.123, 0.72, 0.83, 0.023, 0x412e2c)
      box(x, 1.76, rail - side * 0.14, 0.45, 0.3, 0.02, 0xe8dbce)
      box(x, 2.68, rail, 0.52, 0.13, 0.24, 0xff603a)
    }
  }
  return geo
}

// Circular jet fans have a recessed hub and radially pitched blades.
function fan({ box, quad }, x, z) {
  const r = 0.405
  const point = (d, scale, i) => [
    x + d,
    5.73 + r * scale * Math.cos((i * Math.PI) / 8),
    z + r * scale * Math.sin((i * Math.PI) / 8),
  ]
  box(x, 6.13, z, 1.64, 0.26, 0.18, steel)
  for (let i = 0; i < 16; i++) {
    const p = (x, j = i) => point(x, 1, j)
    quad(p(-1.55), p(-1.55, i + 1), p(1.55, i + 1), p(1.55), i < 4 || i > 12 ? 0x454b49 : 0x93958d)
    for (const side of [-1, 1]) {
      const f = (s, j = i) => point(side * 1.56, s, j)
      quad(f(1), f(1, i + 1), f(0.85, i + 1), f(0.85), 0xb6b6ac)
      quad(f(0.85), f(0.85, i + 1), f(0.01, i + 1), f(0.01), 0x252928)
      if (i % 2)
        quad(
          point(side * 1.57, 0.14, i),
          point(side * 1.57, 0.79, i + 1),
          point(side * 1.57, 0.73, i + 2),
          point(side * 1.57, 0.14, i + 1),
          0x646963,
        )
    }
  }
}

function signal({ box, quad }, x, z) {
  box(x, 5.04, z, 0.15, 0.78, 0.94, 0x131b19)
  box(x, 5.53, z, 0.075, 0.26, 0.065, steel)
  const p = (u, v) => [x + 0.08, 5.04 + v, z + u]
  const green = 0x43ff91
  quad(p(-0.06, 0.27), p(0.06, 0.27), p(0.06, -0.14), p(-0.06, -0.14), green)
  for (const s of [1, -1])
    quad(p(0, -0.31), p(0, -0.13), p(0.24 * s, 0.09), p(0.33 * s, 0.01), green)
}

function portals(group, batch) {
  const { box } = batch
  const sign = texture(1536, 256, (c) => {
    c.fillStyle = '#eee9d6'
    c.fillRect(0, 0, 1536, 256)
    c.fillStyle = '#afad9f'
    for (let i = 0; i < 1536; i += 32) c.fillRect(i, 0, 1, 256)
    for (let i = 0; i < 256; i += 16) c.fillRect(0, i, 1536, 1)
    c.strokeStyle = c.fillStyle = '#173f41'
    c.lineWidth = 7
    c.strokeRect(9, 9, 1518, 238)
    c.lineWidth = 2
    c.strokeRect(19, 19, 1498, 218)
    c.textAlign = 'center'
    c.font = 'bold 143px Georgia,serif'
    c.fillText('HOLLAND TUNNEL', 768, 157, 1420)
    c.font = 'bold 42px sans-serif'
    c.fillText('PORT AUTHORITY OF NEW YORK & NEW JERSEY', 768, 218, 1340)
  })
  const plate = new T.Mesh(
    new T.PlaneGeometry(12.2, 2.03),
    new T.MeshBasicMaterial({ map: sign, toneMapped: false }),
  )
  for (const dir of [1, -1]) {
    const x = dir === 1 ? 0 : -length
    const panel = dir === 1 ? plate : plate.clone()
    panel.position.set(x + dir * 0.68, 8.25, dir === 1 ? 0 : 9.4)
    panel.rotation.y = (dir * Math.PI) / 2
    group.add(panel)
    box(x, 8.33, 3.8, 1.29, 2.35, 34.6, 0x9d9a8c)
    box(x, 9.55, 3.8, 1.52, 0.27, 35, 0xc6c2b7)
    box(x, 7.04, 3.8, 1.46, 0.21, 34.9, 0x5e605a)
    box(x, 3.47, 5.49, 1.2, 7.05, 0.24, 0x928f83)
    for (const edge of [-5.9, 13.5]) {
      const side = Math.sign(edge)
      const center = edge + 3.8 * side
      box(x, 3.5, center, 1.3, 7.06, 7.6, 0x9b988a)
      for (let i = 0; i < 13; i++)
        box(x + dir * 0.68, 0.25 + i * 0.54, center, 0.08, 0.46, 7.5, 0xb7b3a4)
      for (const dz of [0.48, 6.85]) {
        const z = edge + side * dz
        box(x, 4.82, z, 1.8, 9.64, 0.84, 0xb6b2a7)
        box(x, 9.73, z, 2.12, 0.35, 1.16, 0xd3ccbb)
      }
    }
  }
  // Flared entrance walls lead out of the final city block, with a
  // sloping coping and warm approach lamps on the shoulders.
  for (const z of [-6.5, 14.1]) {
    const sign = Math.sign(z)
    for (let i = 0; i < 24; i++) {
      const h = 6.4 - 0.239 * i,
        edge = z + sign * 0.15 * i
      box(i * 2 + 1, h * 0.5, edge, 2.05, h, 0.45, 0x857e72)
      box(i * 2 + 1, h, edge, 2.05, 0.2, 0.61, 0xbcb5a6)
      box(i * 2 + 1, 0.39, z, 2, 0.78, 0.32, 0x9e9f9b)
      if (i % 6 === 3) {
        box(i * 2 + 1, 3.15, z, 0.1, 6.3, 0.12, 0x474e53)
        box(i * 2 + 1, 6.25, z - sign * 0.8, 0.1, 0.1, 1.7, 0x606566)
        box(i * 2 + 1, 6.18, z - sign * 1.55, 0.38, 0.12, 1.1, 0xffe4b0)
      }
    }
  }
  const guide = texture(768, 256, (c) => {
    c.fillStyle = '#005943'
    c.fillRect(0, 0, 768, 256)
    c.strokeStyle = c.fillStyle = '#fafbea'
    c.lineWidth = 6
    c.strokeRect(7, 7, 754, 242)
    c.textAlign = 'center'
    c.font = 'bold 85px sans-serif'
    c.fillText('New Jersey', 384, 103)
    c.font = 'bold 74px sans-serif'
    c.fillText('Jersey City  ↑', 384, 207)
  })
  const board = new T.Mesh(
    new T.PlaneGeometry(5.72, 1.91),
    new T.MeshBasicMaterial({ map: guide, toneMapped: false }),
  )
  board.position.set(0.712, 8.24, -9.58)
  board.rotation.y = Math.PI / 2
  group.add(board)
}

export function makeHollandTunnel() {
  const group = new T.Group()
  group.name = 'Holland Tunnel'
  const batch = hardware()
  const material = new T.MeshBasicMaterial({
    map: lining(),
    side: T.DoubleSide,
    toneMapped: false,
  })
  for (const [center, radius, west] of [
    [-0.26, 5.64, true],
    [9.55, 3.95, false],
  ])
    group.add(new T.Mesh(tiledBore(batch, center, radius, west), material))
  for (let x = -28; x > -length; x -= 70) for (const z of [-0.68, 0.68]) fan(batch, x, z)
  for (let x = -1; x > -length; x -= 70) {
    batch.box(x, 5.46, 0, 0.17, 0.12, 7.5, steel)
    for (const z of [-3.66, 0, 3.66]) signal(batch, x, z)
  }
  portals(group, batch)
  group.add(batch.build())
  return group
}
