import * as T from 'three'
import { selectorTilt as tilt, selectorTravel } from './selector.js'
import { batchParts, mix, samples } from './parts.js'

// Driver's side is on the left on the US car. Use a single plane for the
// raked switch deck, with measurements in mm from the lip of the storage tray.
const sin = Math.sin(tilt),
  cos = Math.cos(tilt)
const point = (u, v, h = 0) => [
  (-410 + v * cos + h * sin) / 1000,
  (753 - v * sin + h * cos) / 1000,
  -u / 1000,
]
const tau = Math.PI * 2
const signedPow = (v, p) => Math.sign(v) * Math.abs(v) ** p

// A single atlas for the switch legends. Each face sits on its own switch,
// so the lettering remains attached when viewed from either front door.
function consoleLabels(body) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 768
  const ctx = canvas.getContext('2d')
  ctx.scale(3, 3)
  ctx.translate(128, 0)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const positions = [],
    uv = [],
    index = []
  function face(u, v, width, length, h) {
    const k = positions.length / 3
    for (const [du, dv] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const x = u + (du * width) / 2,
        y = v + (dv * length) / 2
      positions.push(...point(x, y, h + 0.25))
      uv.push(0.5 + x / 256, 1 - y / 256)
    }
    index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
  }
  face(-42, 36, 64, 20, 4.5)
  face(-42, 65, 60, 18, 4)
  face(-42, 86, 64, 22, 4.12)
  face(-42, 168, 47, 17, 4)
  face(-42, 112, 40, 36, 22.1)
  face(3, 60, 21, 88, 2.8)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  const decals = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: T.DoubleSide,
    }),
  )
  decals.renderOrder = -1
  body.add(decals)
  const text = (s, x, y, size, color = '#ced2d8', weight = '600') => {
    ctx.fillStyle = color
    ctx.font = weight + ' ' + size + 'px Arial, sans-serif'
    ctx.fillText(s, x, y)
  }
  let previous
  return (gear) => {
    if (previous === gear) return
    previous = gear
    ctx.clearRect(-128, 0, 256, 256)
    ctx.strokeStyle = '#ced2d8'
    ctx.lineWidth = 0.9
    for (const x of [-60, -25]) {
      ctx.beginPath()
      ctx.arc(x, x === -60 ? 39 : 33, 4, 0, tau)
      ctx.stroke()
    }
    text('(  )', -60, 38.6, 10)
    text('P', -60, 39, 6.2)
    ctx.fillStyle = gear === 'P' ? '#ff5147' : '#411e24'
    ctx.fillRect(-64, 29, 8, 2)
    text('HOLD', -25, 42, 4.8)
    text('TRAIL', -42, 64, 6)
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.translate(-42 + side * 18.3, 84.2)
      ctx.rotate(side * 0.59)
      text(side < 0 ? 'ECO' : 'SPORT', 0, 0, 5.3)
      ctx.restore()
    }
    text('PUSH', -42, 109, 5.5)
    text('NORMAL', -42, 116, 5.5)
    text('EV', -42, 164, 8, '#e2e6eb', 'italic bold')
    text('MODE', -42, 172, 5.1)
    ;['P', 'R', 'N', 'D'].forEach((s, i) =>
      text(s, 7, 24 + i * 18, 8.2, s === gear ? '#67b5ff' : '#b6bdc6'),
    )
    text('+', -3, 64, 7)
    text('S', -3, 78, 7)
    text('−', -3, 92, 7)
    map.needsUpdate = true
  }
}

// Each detent is 18 mm toward the armrest. Flex the gaiter while keeping
// its lower edge fixed and rebuild from Park so repeated shifts never drift.
function gearSelector(body, firstPart) {
  const lever = new T.Group()
  lever.name = 'Gear selector'
  lever.add(...body.children.slice(firstPart))
  body.add(batchParts(lever))
  // These snapshots must stay one-to-one with the flexing vertices.
  // Mark both streams dynamic before the static garage batches are indexed.
  const parked = lever.children.map(({ geometry: { attributes } }) => ({
    positions: attributes.position.setUsage(T.DynamicDrawUsage).array.slice(),
    normals: attributes.normal.setUsage(T.DynamicDrawUsage).array.slice(),
  }))
  const n = new T.Vector3()
  let displacement = 0
  return (next) => {
    if (displacement === next) return
    displacement = next
    lever.children.forEach(({ geometry }, i) => {
      const { position: pos, normal } = geometry.attributes
      pos.array.set(parked[i].positions)
      normal.array.set(parked[i].normals)
      if (displacement) {
        for (let j = 0; j < pos.count; j++) {
          const x = pos.getX(j), y = pos.getY(j)
          const h = (x + 0.41) * sin + (y - 0.753) * cos
          const t = T.MathUtils.clamp((h - 0.001) / 0.079, 0, 1)
          const travel = displacement * t * t * (3 - 2 * t)
          pos.setXY(j, x + travel * cos, y - travel * sin)
          // Apply the inverse-transpose shear to the original smooth normals.
          if (t === 0 || t === 1) continue
          n.fromBufferAttribute(normal, j)
          const slope = (displacement / 0.079) * 6 * t * (1 - t)
          const offset = slope * (cos * n.x - sin * n.y)
          n.set(n.x - sin * offset, n.y - cos * offset, n.z).normalize()
          normal.setXYZ(j, n.x, n.y, n.z)
        }
      }
      pos.needsUpdate = normal.needsUpdate = true
      geometry.computeBoundingSphere()
    })
  }
}

export function addConsole(kit, { pad, trim, thread, knob }) {
  const { m, box, grid, line, strip, patch } = kit
  const { dark, black, gloss, gunmetal } = m
  const leather = pad.clone()
  leather.roughness = 0.44
  leather.color.setHex(0x2a2b2e)
  const pewter = trim.clone()
  pewter.color.setHex(0xa3a4a5)
  const slab = (mat, u, v, h, w, d, t, r = 1.5) => {
    const part = box(mat, point(u, v, h), [d * 0.001, t * 0.001, w * 0.001], r * 0.001)
    part.rotation.z = -tilt
  }
  const dial = (mat, h, r, depth) =>
    knob(mat, ...point(-42, 112, h), r * 0.001, depth * 0.001, Math.PI / 2 - tilt)
  // A continuous satin-silver surround narrows towards the cupholders.
  const edge = (inset, h) => {
    // Open at the front where the garnish meets the sides of the tray.
    const vBack = 216 - inset * 1.37
    const r = 14 - inset * 0.42
    const w = 97 - inset * 0.77
    const side = (s) => [
      point(s * (124 - inset), -21, h),
      point(s * (116 - inset), 78, h),
      ...samples(10, (t) =>
        point(
          s * (w - r + r * Math.cos((t * Math.PI) / 2)),
          vBack - r + r * Math.sin((t * Math.PI) / 2),
          h,
        ),
      ),
    ]
    return [...side(-1), ...side(1).reverse()]
  }
  const loop = (mat, rows) => {
    for (let i = 1; i < rows.length; i++) strip(mat, rows[i - 1], rows[i])
  }
  box(dark, [-0.206, 0.52, 0], [0.831, 0.211, 0.224], 0.039)
  loop(dark, [edge(-1, -154), edge(-1, -7), edge(0, -4)])
  loop(pewter, [edge(0, -4), edge(1, 1.4), edge(3, 2), edge(12, 2), edge(16, -0.5)])
  loop(black, [edge(16, -0.5), edge(17, -1.4), edge(18, -1.4)])
  patch(dark, edge(18, -1.4))
  strip(
    black,
    [edge(18, -1.4)[0], edge(18, -1.4).at(-1)],
    [point(-106, -21, -23), point(106, -21, -23)],
  )
  // Electronic parking brake and hold switch, trail / EV keys and the
  // knurled rotary selector. The curved shoulders follow the dial housing.
  slab(black, -42, 30, -0.6, 75, 43, 3)
  for (const u of [-60, -24]) slab(pad, u, 36, 2.5, 35, 25, 4)
  slab(black, -42, 118, -0.5, 72, 134, 3)
  for (const sign of [-1, 1]) {
    const outer = sign < 0 ? 52 : 183
    const border = (x) => 112 + sign * Math.max(24, Math.sqrt(Math.max(0, 34 ** 2 - (x * 33) ** 2)))
    grid(pad, 32, 1, (u, v) =>
      point(-42 + (u * 2 - 1) * (sign < 0 ? 34 : 32), mix(outer, border(u * 2 - 1), v), 4),
    )
    for (const edge of [outer, border])
      grid(dark, 32, 1, (u, v) =>
        point(
          -42 + (u * 2 - 1) * (sign < 0 ? 34 : 32),
          typeof edge === 'number' ? edge : edge(2 * u - 1),
          mix(1, 4, v),
        ),
      )
  }
  dial(dark, 2, 36, 2.8)
  dial(black, 5, 25, 4)
  dial(gunmetal, 11, 23.5, 12)
  for (let j = 0; j < 48; j++) {
    const a = (tau * j) / 48
    line(
      dark,
      [a, a + 0.12].map((angle, i) =>
        point(-42 + 23.44 * Math.cos(angle), 112 + 23.44 * Math.sin(angle), 7 + 9 * i),
      ),
      0.00096,
    )
  }
  dial(trim, 18, 23.6, 3.4)
  dial(m.chrome, 20, 22.5, 1.8)
  dial(gloss, 21.25, 20.6, 1.7)

  // The leather gaiter folds inwards on one side as the lever sits in Park.
  slab(black, 38, 99, -0.5, 86, 171, 2.25)
  slab(gloss, 4, 60, 1.6, 20, 89, 2.4)
  const firstLeverPart = kit.body.children.length
  const boot = (t, a) => {
    const fold = Math.sin(a * 3 + t * 6.6) * Math.sin(t * Math.PI)
    const power = mix(0.28, 0.79, t)
    const radial = 1 + 0.33 * fold - 0.46 * Math.exp(-(((t - 0.59) * 7) ** 2)) * Math.cos(a + 0.55)
    const u = 46 + mix(32, 17, t) * signedPow(Math.cos(a), power) * radial
    const v = mix(99, 62, t) + mix(82, 18, t) * signedPow(Math.sin(a), power) * radial
    return point(u, v, 1 + 82 * t + 10.7 * fold)
  }
  grid(leather, 48, 18, (u, v) => boot(v, u * tau))
  for (const a of [-0.08, 0, 0.08])
    line(
      a === 0 ? black : gunmetal,
      samples(22, (t) => boot(t, Math.PI / 2 + a)),
      0.00096,
    )
  // Brushed perimeter wraps around the release catch and soft upper grip.
  const grip = (w, d, v, h) =>
    samples(36, (t) =>
      point(
        46 + w * signedPow(Math.cos(t * tau), 0.66),
        v + d * signedPow(Math.sin(t * tau), 0.58),
        h,
      ),
    )
  loop(gloss, [grip(19, 21, 62, 80), grip(22, 25, 62, 89)])
  loop(leather, [grip(22, 25, 62, 89), grip(25, 32, 65, 99), grip(27, 35, 65, 115)])
  loop(pewter, [grip(27, 35, 65, 115), grip(26, 35, 65, 121), grip(24, 32, 65, 123)])
  loop(dark, [grip(24, 32, 65, 123), grip(22, 30, 64, 123), grip(21, 29, 62, 119)])
  loop(leather, [
    grip(21, 29, 62, 119),
    grip(22, 29, 61, 128),
    grip(20, 25, 60, 134),
    grip(13, 19, 59, 137),
    grip(0, 0, 59, 138),
  ])
  slab(black, 46, 100, 111, 33, 5, 14)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++)
      line(
        m.seam,
        [i / 12, (i + 0.65) / 12].map((t) => boot(t, Math.PI / 2 + s * 0.108)),
        0.00068,
      )
  }
  slab(dark, 46, 103, 111, 28, 4, 10)
  const shift = gearSelector(kit.body, firstLeverPart)
  tray()
  cupholders()
  const labels = consoleLabels(kit.body)
  return (gear, travel = selectorTravel(gear)) => {
    shift(travel)
    labels(gear)
  }

  function tray() {
    box(black, [-0.608, 0.775, 0], [0.09, 0.162, 0.27], 0.015)
    box(dark, [-0.553, 0.789, 0], [0.047, 0.076, 0.23], 0.007)
    knob(black, -0.526, 0.787, 0.056, 0.021, 0.011)
    knob(m.seam, -0.52, 0.787, 0.056, 0.017, 0.004)
    box(black, [-0.519, 0.8, 0.056], [0.008, 0.01, 0.021])
    box(black, [-0.526, 0.789, 0.003], [0.011, 0.027, 0.031])
    box(gunmetal, [-0.519, 0.789, 0.003], [0.004, 0.007, 0.014], 0)
    box(dark, [-0.497, 0.675, 0], [0.158, 0.124, 0.24], 0.015)
    box(black, [-0.49, 0.737, 0], [0.139, 0.006, 0.21], 0.002)
    for (let j = 0; j < 5; j++) {
      for (let i = 0; i < 9; i++) {
        const x = -0.44 - j * 0.018,
          z = -0.086 + i * 0.021
        line(
          dark,
          [
            [x, 0.74, z],
            [x - 0.015, 0.74, z + 0.009],
            [x, 0.74, z + 0.018],
            [x, 0.74, z],
          ],
          0.00092,
        )
      }
    }
    for (const s of [-1, 1]) {
      const rail = [
        [-0.593, 0.926, 0.135],
        [-0.574, 0.866, 0.134],
        [-0.55, 0.831, 0.133],
        [-0.499, 0.786, 0.129],
        [-0.466, 0.769, 0.127],
        point(-124, -21, 2),
      ]
      const border = (offset, d) => rail.map(([x, y, z]) => [x, y + d, s * (z + offset)])
      loop(pewter, [
        border(-0.013, -0.017),
        border(-0.013, -0.003),
        border(-0.01, 0),
        border(0, 0),
        border(0.001, -0.01),
      ])
      strip(dark, border(0.001, -0.01), border(0.001, -0.217))
      strip(black, border(-0.013, -0.017), border(-0.013, -0.134))
    }
  }

  function cupholders() {
    // Recessed, side by side wells share a low centre divider. The front
    // lip slips under the selector panel, the back rises to the console lid.
    const x = -0.125
    const rim = (r, w, h, notch) =>
      samples(64, (t) => {
        const a = t * tau
        const z = w * signedPow(Math.sin(a), 0.39)
        const inset =
          notch * Math.max(0, 1 - Math.abs(z / 0.053) ** 2) * Math.max(0, Math.sign(Math.cos(a)))
        return [x + r * signedPow(Math.cos(a), 0.39) - inset, h, z]
      })
    loop(dark, [
      rim(0.087, 0.116, 0.562, 0),
      rim(0.087, 0.116, 0.684, 0.013),
      rim(0.085, 0.114, 0.69, 0.013),
      rim(0.079, 0.108, 0.693, 0.012),
    ])
    loop(m.seam, [rim(0.079, 0.108, 0.693, 0.012), rim(0.077, 0.106, 0.691, 0.012)])
    loop(black, [rim(0.077, 0.106, 0.691, 0.012), rim(0.075, 0.104, 0.653, 0.012)])
    // A narrow moulded floor joins each circular cutout to the outer rim.
    for (const s of [-1, 1]) {
      const well = (r, h, p) =>
        samples(48, (t) => {
          const a = t * tau
          return [x + r * signedPow(Math.cos(a), p), h, s * (0.052 + r * signedPow(Math.sin(a), p))]
        })
      const edge = samples(48, (t) => {
        const a = t * tau
        const shift = 0.052 + 0.052 * signedPow(Math.sin(a), 0.35)
        const notch = Math.max(0, 1 - (shift / 0.053) ** 2) * Math.max(0, Math.sign(Math.cos(a)))
        return [x + 0.075 * signedPow(Math.cos(a), 0.35) - 0.012 * notch, 0.653, s * shift]
      })
      loop(dark, [edge, well(0.048, 0.653, 0.83), well(0.046, 0.651, 0.82)])
      loop(black, [well(0.046, 0.651, 0.82), well(0.043, 0.631, 0.86)])
      patch(black, well(0.043, 0.631, 0.86))
      for (let i = -2; i <= 2; i++) {
        const dx = 0.014 * i
        const dz = Math.sqrt(0.04 ** 2 - dx * dx)
        line(
          dark,
          [
            [x + dx, 0.631, s * (0.052 - dz)],
            [x + dx, 0.631, s * (0.052 + dz)],
          ],
          0.0008,
        )
      }
      for (let i = 0; i < 3; i++) {
        const a = tau * (i / 3 + 0.08333)
        box(
          dark,
          [x + 0.041 * Math.cos(a), 0.639, s * (0.052 + 0.041 * Math.sin(a))],
          [0.01, 0.017, 0.015],
          0.003,
        ).rotation.y = -s * a
      }
    }
    // Pair of padded blue-stitched seams and a recessed front latch.
    box(dark, [0.079, 0.585, 0], [0.246, 0.245, 0.221], 0.036)
    box(black, [0.08, 0.707, 0], [0.246, 0.023, 0.218], 0.011)
    box(pad, [0.079, 0.744, 0], [0.254, 0.073, 0.228], 0.034)
    box(black, [-0.045, 0.721, 0], [0.018, 0.019, 0.087], 0.008)
    for (const s of [-1, 1]) {
      line(
        black,
        [
          [-0.017, 0.78, s * 0.08],
          [0.17, 0.78, s * 0.08],
        ],
        0.0012,
      )
      for (let i = 0; i < 25; i++) {
        const x = -0.017 + i * 0.0075
        line(
          thread,
          [
            [x, 0.7807, s * 0.076],
            [x + 0.0055, 0.7807, s * 0.076],
          ],
          0.00071,
        )
      }
    }
    // Rear vents are visible with the second-row doors open.
    box(black, [0.201, 0.651, 0], [0.018, 0.078, 0.167], 0.009)
    for (const s of [-1, 1]) {
      for (let j = 0; j < 5; j++)
        box(m.seam, [0.211, 0.626 + j * 0.012, s * 0.041], [0.005, 0.003, 0.071], 0)
      box(gunmetal, [0.214, 0.65, s * 0.041], [0.006, 0.007, 0.026], 0.001)
    }
  }
}
