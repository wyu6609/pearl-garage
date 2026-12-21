import * as T from 'three'
import { at, mix, samples } from './parts.js'
import { foldedDeck } from './duffels.js'

// The 40% seatback is modeled upright. This rigid transform aligns its
// carpet face with the luggage deck in the loaded car.
export const backrestFold = foldedDeck
  .clone()
  .multiply(new T.Matrix4().makeTranslation(0, -0.0195, 0))
  .multiply(new T.Matrix4().makeRotationZ(Math.PI / 2 + 0.254))
  .multiply(new T.Matrix4().makeTranslation(-1.101, -0.925, -0.402))

// The SE has patterned fabric inserts framed by darker, plain bolsters.
// Generate a repeatable jacquard tile so the seat cloth stays sharp up close.
function clothInsert() {
  // The SE weave has offset, broken horizontal lines with short slanted
  // returns, on top of rows of tiny flecks. Mipmaps soften it at orbit scale.
  const size = 256
  const data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = i % size,
      y = Math.floor(i / size)
    const row = y >= 128 ? 1 : 0
    const u = (x + 91 * row) % size
    const v = row ? 127 - (y % 128) : y
    const rise = 37 * Math.min(1, Math.max(0, (u - 69) / 39))
    const distance = Math.abs(v - 43 - rise)
    const ink = Math.max(0, Math.min(1, 3 - distance))
    const broken = (u < 69 || u > 120) && Math.abs(v - 80 + rise) < 2.5
    const fibre = (x + 2 * y) % 5
    const fleck = (x + 4 * Math.floor(y / 8)) % 8 < 2 && y % 8 < 3
    const level = 45 + fibre * 2 + (fleck ? 40 : 0) + Math.floor(ink * 34) + (broken ? 31 : 0)
    data.set([level, level + 2, level + 6, 255], 4 * i)
  }
  const map = new T.DataTexture(data, size, size)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.generateMipmaps = true
  map.needsUpdate = true
  return new T.MeshStandardMaterial({ map, roughness: 0.97, side: T.DoubleSide })
}

export function addSeats(kit) {
  const { m, grid, strip, line, box } = kit
  const fabric = (color) =>
    new T.MeshStandardMaterial({ color, roughness: 0.95, side: T.DoubleSide })
  const insert = clothInsert(),
    trim = fabric(0x33353a),
    carpet = fabric(0x292c32)
  const thread = fabric(0x3c6aa4),
    webbing = fabric(0x272a32)
  const block = (material, center, dims) => box(material, center, dims, 0)

  // Use short paired stitches instead of a solid blue stripe. All the
  // stitches along each seam are emitted together, then batched by finish.
  function sew(n, path) {
    const p = [],
      idx = []
    for (let i = 0; i < n; i++) {
      const k = p.length
      for (const t of [(i + 0.11) / n, (i + 0.87) / n]) p.push(path(t, -1), path(t, 1))
      idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
    }
    kit.mesh(thread, p, idx)
  }

  function pad(rear, back, sign) {
    const h = rear ? 0.693 : 0.643
    const center = sign * (rear ? 0.433 : 0.39)
    const width = rear ? 0.252 : 0.248
    const start = rear ? 0.525 : -0.427
    const depth = rear ? 0.46 : 0.476
    const height = rear ? 0.52 : 0.585
    const rows = rear ? 18 : 30
    const cols = rear ? 8 : 12
    // The woven portion ends below the shoulder yoke. The raised knee roll
    // and upper back are tailored in the same plain cloth as the seat sides.
    const panelStart = back ? 0 : (rear ? 6 : 11) / rows
    const panelEnd = back ? (rear ? 12 : 19) / rows : 1
    const surface = (u, t, lift = 0) => {
      const a = Math.abs(u)
      const roll = 1 - Math.abs(2 * t - 1) ** 6
      const taper = back
        ? at(t, [
            [0, 0.86],
            [0.1, 0.98],
            [0.26, 1],
            [0.48, 0.97],
            [0.67, 0.92],
            [0.82, 0.9],
            [0.925, 0.823],
            [0.975, 0.73],
            [1, 0.6],
          ])
        : 0.91 + 0.09 * roll
      const bolster = at(a, [
        [0, 0.008],
        [0.18, 0.006],
        [0.39, 0.004],
        [0.494, 0.001],
        [0.518, -0.005],
        [0.56, 0.005],
        [0.65, 0.026],
        [0.74, 0.04],
        [0.82, 0.043],
        [0.9, 0.036],
        [0.958, 0.018],
        [1, -0.006],
      ])
      const lumbar = back
        ? at(t, [
            [0, 0.24],
            [0.18, 1.45],
            [0.38, 1.62],
            [0.56, 1.25],
            [0.73, 0.9],
            [0.8, 0.97],
            [0.93, 0.57],
            [1, 0.15],
          ])
        : 0.34 + roll * 0.55
      const support = bolster * (rear ? 0.54 : lumbar)
      const cross = back ? panelEnd : panelStart
      const fold = 0.0055 * Math.exp(-(((t - cross) / 0.016) ** 2)) * (1 - Math.min(1, a ** 3))
      const crown = support + lift - 0.024 * (1 - roll) - fold
      const z = center + u * width * taper
      if (back) {
        const x =
          (rear ? 0.9 : -0.078) + (rear ? 0.14 : 0.114) * t - 0.022 * Math.sin(t * 2 * Math.PI)
        const hip = 0.014 * Math.sin(t * Math.PI) * Math.max(0, 1 - (a / 0.5) ** 2)
        return [x - crown, h - 0.028 + height * t + hip, z]
      }
      return [start + depth * t + 0.028 * a ** 4 * (1 - t), h + crown + 0.009 - 0.03 * t, z]
    }
    const middle = (u, t) => surface((u - 0.5) * 1.036, t)
    const loops = Math.round(rows * (panelEnd - panelStart))
    const panel = grid(insert, cols, loops, (u, v) => middle(u, mix(panelStart, panelEnd, v)))
    const uv = []
    for (let j = 0; j <= loops; j++)
      for (let i = 0; i <= cols; i++) uv.push((i / cols) * 1.72, (j / rows) * (back ? 7.5 : 6.2))
    panel.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    if (back) grid(trim, cols, rows - loops, (u, v) => middle(u, mix(panelEnd, 1, v)))
    else grid(trim, cols, rows - loops, (u, v) => middle(u, v * panelStart))
    const edge = (s, d) => samples(rows, (t) => surface(s, t, d))
    const seam = back ? panelEnd : panelStart
    strip(
      m.black,
      ...[-1, 1].map((dir) =>
        samples(28, (u) => surface((u - 0.5) * 1.54, seam + 0.0019 * dir, 0.001)),
      ),
    )
    for (const s of [-1, 1]) {
      grid(trim, cols, rows, (u, t) => surface(s * (0.518 + 0.482 * u), t))
      strip(m.black, edge(s * 0.514, 0.0018), edge(s * 0.524, 0.0012))
      const piping = (t) =>
        back
          ? 0.817 - 0.106 * Math.exp(-(((t - panelEnd) / 0.12) ** 2)) - 0.046 * t
          : 0.812 - 0.034 * t
      strip(
        carpet,
        ...[-1, 1].map((dir) =>
          samples(rows, (t) => surface(s * (piping(t) + 0.005 * dir), t, 0.0014)),
        ),
      )
      for (const offset of rear ? [0.016] : [-0.016, 0.016]) {
        sew(back ? 74 : 58, (t, d) => surface(s * (piping(t) + offset + d * 0.0039), t, 0.0019))
      }
      // The outer edge wraps around to the cloth-covered back shell.
      grid(trim, 6, rows, (u, t) => {
        const p = surface(s, t)
        const angle = (u * Math.PI) / 2
        p[2] -= s * 0.023 * (1 - Math.cos(angle))
        if (back) p[0] = mix(p[0], (rear ? 1.031 : 0.025) + 0.124 * t, Math.sin(angle))
        else p[1] = mix(p[1], h - 0.094, Math.sin(angle))
        return p
      })
      if (!rear) {
        const sidePath = (u, t) => {
          const p = surface(s, t)
          p[2] -= s * (0.023 * (1 - Math.cos(u)) - 0.0008)
          if (back) p[0] = mix(p[0], 0.025 + 0.124 * t, Math.sin(u))
          else p[1] = mix(p[1], h - 0.094, Math.sin(u))
          return p
        }
        strip(carpet, ...[0.695, 0.735].map((u) => samples(rows, (t) => sidePath(u, t))))
        if (back && s === sign) {
          const [x, y, z] = sidePath(0.57, 0.59)
          box(m.black, [x, y, z], [0.03, 0.013, 0.003], 0.001)
          block(m.seam, [x, y, z + 0.002 * s], [0.021, 0.004, 0.001])
        }
      }
    }
    const underside = (u, t) => {
      const p = surface(u, t)
      p[2] -= 0.023 * u
      if (!back) p[0] = start + depth * t + 0.028 * Math.abs(u) * (1 - t)
      if (back) p[0] = (rear ? 1.031 : 0.025) + 0.124 * t
      else p[1] = h - 0.094
      return p
    }
    grid(rear && back ? carpet : trim, 4, rows, (u, t) => underside(u * 2 - 1, t))
    for (const t of [0, 1]) {
      grid(trim, cols * 3, 6, (u, v) => {
        const q = u * 3 - 1.5
        const lateral =
          Math.abs(q) < 0.5 ? q * 1.036 : Math.sign(q) * (0.518 + 0.482 * (Math.abs(q) - 0.5))
        const a = surface(lateral, t),
          b = underside(lateral, t)
        const angle = (v * Math.PI) / 2
        const p = a.map((x, i) => mix(x, b[i], i === 2 ? 1 - Math.cos(angle) : Math.sin(angle)))
        p[back ? 1 : 0] += (t ? 1 : -1) * 0.014 * Math.sin(v * Math.PI) * (1 - lateral ** 8)
        return p
      })
    }
    if (!rear && back) {
      // Map pocket on the rear of each front seat.
      const pocket = (u, t) => [
        0.048 + 0.044 * t + 0.026 * Math.sin(Math.PI * u) * (0.3 + 0.7 * t),
        0.703 + 0.197 * t,
        center + 0.353 * (u - 0.5),
      ]
      grid(trim, 8, 2, pocket)
      line(
        m.seam,
        samples(14, (u) => pocket(u, 1)),
        0.003,
      )
    }
  }

  function headrest(x, y, z, w, h, base) {
    for (const s of [-1, 1]) {
      const rod = z + s * w * 0.255
      line(
        m.metal,
        [
          [x, base - 0.035, rod],
          [x, y, rod],
        ],
        0.0068,
      )
      box(m.black, [x, base + 0.004, rod], [0.037, 0.013, 0.038], 0.005)
      box(m.dark, [x, base + 0.01, rod], [0.029, 0.008, 0.028], 0.004)
    }
    // Sweep a tapered, rounded profile from one piping seam to the other.
    const atAngle = (t, side) => {
      const phi = t * 2 * Math.PI
      const round = (a) => Math.sign(a) * Math.abs(a) ** 0.61
      const f = Math.max(0, (Math.abs(side) - 0.49) / 0.51)
      const radius = Math.sqrt(1 - f ** 2.3)
      const a = round(Math.cos(phi)) * (0.072 + 0.006 * Math.sin(phi)) * radius
      const b = round(Math.sin(phi)) * h * 0.5 * radius
      return [
        x - 0.023 + a * 0.977 - b * 0.214,
        y + a * 0.214 + b * 0.977,
        z + side * (w * 0.5 - (0.013 * b) / h),
      ]
    }
    grid(trim, 30, 18, (t, v) => atAngle(t, Math.sin(Math.PI * (v - 0.5))))
    for (const s of [-1, 1]) {
      const band = (t, d) => {
        const q = atAngle(t, s * (0.704 + d))
        q[0] += 0.0012 * Math.cos(t * 2 * Math.PI)
        q[1] += 0.0012 * Math.sin(t * 2 * Math.PI)
        return q
      }
      strip(carpet, ...[-0.014, 0.014].map((d) => samples(30, (t) => band(t, d))))
      sew(72, (t, d) => band(t, 0.03 + d * 0.007))
    }
  }

  // Low-profile, ribbed all-weather mats with a continuous raised lip.
  function mat(cx, cz, length, width) {
    box(carpet, [cx, 0.432, cz], [length, 0.012, width], 0.006)
    const edge = (d) =>
      samples(32, (t) => {
        const round = (a) => Math.sign(a) * Math.pow(Math.abs(a), 0.225)
        return [
          cx + (length * 0.5 - 0.009 + d) * round(Math.cos(2 * Math.PI * t)),
          0.441,
          cz + (width * 0.5 - 0.009 + d) * round(Math.sin(2 * Math.PI * t)),
        ]
      })
    strip(m.dark, edge(-0.005), edge(0.005))
    for (let j = -5; j <= 5; j++)
      block(m.dark, [cx, 0.439, cz + width * 0.071 * j], [length - 0.046, 0.004, 0.007])
  }

  function buckle(x, y, z) {
    box(m.black, [x, y, z], [0.049, 0.081, 0.032], 0.006).rotation.z = 0.2
    box(carpet, [x - 0.008, y + 0.042, z], [0.049, 0.015, 0.032], 0.005).rotation.z = 0.2
    box(m.black, [x + 0.004, y + 0.051, z], [0.008, 0.002, 0.022], 0).rotation.z = 0.2
    box(m.red, [x - 0.019, y + 0.048, z], [0.021, 0.012, 0.025], 0.003).rotation.z = 0.2
  }
  function belt(path) {
    const side = (d) => path.map(([x, y, z]) => [x + d * 0.023, y, z])
    strip(webbing, side(-1), side(1))
    for (const s of [-1, 1]) strip(m.seam, side(s), side(s * 1.05))
    const [top, height, width] = path[0]
    block(m.black, [top, height, width + Math.sign(width) * 0.014], [0.065, 0.035, 0.045])
    const [x, y, z] = path[1]
    box(m.dark, [x, y, z], [0.067, 0.061, 0.036], 0.008)
    block(m.gunmetal, [x - 0.012, y - 0.008, z], [0.069, 0.014, 0.03])
    if (x > 0.5) return
    const sign = Math.sign(z)
    // Height adjuster, guide loop and the tongue on the parked shoulder belt.
    box(carpet, [x, 0.067 + y, z + sign * 0.016], [0.076, 0.178, 0.029], 0.013)
    box(m.black, [x, 0.019 + y, z - sign * 0.018], [0.055, 0.016, 0.012], 0.005)
    const [bx, by, bz] = path[2]
    const mid = (t, d) => [mix(x, bx, t), mix(y, by, t), mix(z, bz, t) + sign * d]
    box(m.dark, mid(0.51, -0.004), [0.059, 0.039, 0.012], 0.005)
    block(m.black, mid(0.511, -0.011), [0.046, 0.012, 0.003])
    for (const s of [-1, 1]) {
      const pt = mid(0.565, -0.006)
      pt[0] += s * 0.011
      block(m.metal, pt, [0.008, 0.034, 0.004])
    }
    block(m.metal, mid(0.589, -0.006), [0.03, 0.009, 0.004])
    box(m.black, [bx - 0.027, 0.491, bz], [0.057, 0.074, 0.023], 0.006)
  }

  // Hybrid battery cover below the second row and intake on the right.
  box(m.dark, [0.786, 0.512, 0], [0.478, 0.172, 1.319], 0.036)
  box(m.black, [0.621, 0.513, -0.662], [0.146, 0.126, 0.024], 0.011)
  for (let i = 0; i < 9; i++)
    block(m.seam, [0.622, 0.464 + i * 0.012, -0.676], [0.124, 0.004, 0.006])
  box(carpet, [0.766, 0.593, 0], [0.445, 0.069, 1.34], 0.03)
  box(trim, [0.741, 0.638, 0], [0.445, 0.094, 0.43], 0.038)
  // Three distinct head restraints and the central folding armrest.
  const bench = (material, x, y, z, w, h, d, r) => {
    const pad = box(material, [x, y, z], [d, h, w], r)
    pad.rotation.z = -0.254
    return pad
  }
  // Stop the fixed centre bolster at the 60/40 split, beside the armrest.
  bench(carpet, 1.017, 0.905, -0.065, 0.405, 0.545, 0.139, 0.032)
  bench(trim, 0.968, 0.929, -0.052, 0.376, 0.51, 0.095, 0.035)
  bench(m.black, 0.937, 0.903, 0, 0.27, 0.439, 0.06, 0.019)
  bench(trim, 0.932, 0.903, 0, 0.256, 0.425, 0.062, 0.018)
  bench(webbing, 0.973, 1.084, 0, 0.066, 0.024, 0.073, 0.006)
  headrest(1.081, 1.269, 0, 0.209, 0.13, 1.178)
  for (const sign of [-1, 1]) {
    const z = sign * 0.39
    mat(-0.625, sign * 0.405, 0.58, 0.49)
    mat(0.317, sign * 0.398, 0.4, 0.506)
    for (const rail of [-1, 1]) {
      block(m.black, [-0.124, 0.45, z + rail * 0.174], [0.532, 0.042, 0.038])
      block(m.gunmetal, [-0.098, 0.47, z + rail * 0.174], [0.395, 0.013, 0.031])
    }
    box(m.black, [-0.137, 0.492, z], [0.444, 0.081, 0.437], 0.022)
    box(carpet, [-0.152, 0.526, z], [0.503, 0.081, 0.49], 0.027)
    // The molded outboard valance rises around the seatback hinge.
    const flange = [
      [-0.387, 0.535],
      [-0.369, 0.561],
      [-0.261, 0.57],
      [-0.132, 0.569],
      [-0.064, 0.574],
      [-0.023, 0.594],
      [0.014, 0.626],
      [0.056, 0.642],
      [0.089, 0.624],
      [0.096, 0.505],
      [0.016, 0.49],
      [-0.193, 0.487],
      [-0.369, 0.493],
      [-0.387, 0.535],
    ]
    const rim = (inset, width) =>
      flange.map(([x, y]) => [mix(x, -0.134, inset), mix(y, 0.548, inset), sign * (0.39 + width)])
    const shell = rim(0.034, 0.25)
    strip(m.dark, rim(0, 0.228), rim(0, 0.245))
    strip(m.dark, rim(0, 0.245), shell)
    kit.patch(carpet, shell.slice(1))
    const switchPart = (mat, x, y, w, h, d, angle = 0) => {
      const part = box(mat, [x, y, sign * (0.64 + d)], [w, h, 0.012], 0.004)
      part.rotation.z = angle
    }
    // Driver's power switches and passenger-side recliner.
    if (sign === 1) {
      switchPart(m.black, -0.19, 0.535, 0.103, 0.035, 0.003)
      switchPart(m.seam, -0.19, 0.535, 0.09, 0.022, 0.009)
      switchPart(m.dark, -0.19, 0.536, 0.037, 0.022, 0.012)
      switchPart(m.black, -0.103, 0.544, 0.039, 0.071, 0.004, -0.25)
      switchPart(m.seam, -0.103, 0.544, 0.025, 0.058, 0.01, -0.25)
      const lumbar = new T.Mesh(new T.CylinderGeometry(0.019, 0.019, 0.013, 20), m.dark)
      lumbar.rotation.x = Math.PI / 2
      lumbar.position.set(-0.038, 0.542, 0.645)
      kit.body.add(lumbar)
    } else {
      switchPart(m.black, -0.096, 0.538, 0.174, 0.039, 0.003, -0.148)
      switchPart(m.seam, -0.096, 0.54, 0.15, 0.026, 0.01, -0.148)
    }

    pad(false, false, sign)
    pad(false, true, sign)
    headrest(0.091, 1.324, z, 0.252, 0.182, 1.211)
    buckle(-0.09, 0.64, 0.146 * sign)
    belt([
      [0.235, 1.49, 0.665 * sign],
      [0.22, 1.299, 0.674 * sign],
      [0.177, 0.739, 0.684 * sign],
      [0.148, 0.486, 0.695 * sign],
    ])
    pad(true, false, sign)
    const first = kit.body.children.length
    pad(true, true, sign)
    headrest(1.086, 1.303, 0.434 * sign, 0.232, 0.174, 1.195)
    if (sign === 1) {
      // Pivot the entire small backrest, including its carpet, tether fitting
      // and lowered head restraint. The shoulder belt stays on the pillar.
      bench(carpet, 1.101, 0.925, 0.402, 0.511, 0.557, 0.039, 0.017)
      anchor(0.43)
      for (const part of kit.body.children.slice(first)) {
        part.userData.assembly = 'foldedBackrest'
        part.applyMatrix4(backrestFold)
      }
      // Trim cap over the outboard hinge and the small ramp to the cargo floor.
      box(m.dark, [0.952, 0.723, 0.643], [0.13, 0.125, 0.043], 0.02)
      box(carpet, [1.051, 0.781, 0.399], [0.148, 0.029, 0.503], 0.012).rotation.z = -0.61
    }
    buckle(0.846, sign === 1 ? 0.645 : 0.691, 0.183 * sign)
    belt([
      [1.128, 1.467, 0.676 * sign],
      [1.116, 1.351, 0.673 * sign],
      [0.946, 1.101, 0.658 * sign],
      [0.851, 0.625, 0.627 * sign],
    ])
  }
  buckle(0.85, 0.69, -0.119)
  // Split carpet back, tether anchor covers and lift tabs facing the hatch.
  bench(carpet, 1.101, 0.925, -0.26, 0.802, 0.557, 0.039, 0.017)
  for (const z of [-0.43, 0]) anchor(z)
  function anchor(z) {
    bench(m.black, 1.12, 0.904, z, 0.092, 0.084, 0.012, 0.006)
    bench(m.dark, 1.126, 0.904, z, 0.077, 0.072, 0.012, 0.005)
    block(m.gunmetal, [1.136, 0.921, z], [0.006, 0.005, 0.035])
  }
}
