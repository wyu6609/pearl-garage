import * as T from 'three'
import { at, mix, samples } from './parts.js'

// The SE has patterned fabric inserts framed by darker, plain bolsters.
// Generate a repeatable jacquard tile so the seat cloth stays sharp up close.
function clothInsert() {
  const size = 64
  const data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = i % size,
      y = Math.floor(i / size)
    const diagonal = Math.min((x + y + 3) % 32, (x - y + 67) % 32)
    const fibre = (x + 2 * y) % 4
    const level = 54 + 3 * fibre + (diagonal < 4 ? 11 : 0) - (diagonal === 4 ? 16 : 0)
    data.set([level, level + 2, level + 7, 255], i * 4)
  }
  const map = new T.DataTexture(data, size, size)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return new T.MeshStandardMaterial({ map, roughness: 0.97, side: T.DoubleSide })
}

export function addSeats(kit) {
  const { m, grid, strip, line, box } = kit
  const fabric = (color) => new T.MeshStandardMaterial({ color, roughness: 0.95, side: T.DoubleSide })
  const insert = clothInsert(),
    trim = fabric(0x33353a),
    carpet = fabric(0x292c32)
  const thread = fabric(0x4277ba),
    webbing = fabric(0x272a32)
  const block = (material, center, dims) => box(material, center, dims, 0)

  // The same padded cross section bends through the knee roll and lumbar
  // support. A pinched seam separates the woven panel from the bolsters.
  function pad(rear, back, sign) {
    const h = rear ? 0.693 : 0.643
    const center = sign * (rear ? 0.433 : 0.39)
    const width = rear ? 0.252 : 0.247
    const start = rear ? 0.525 : -0.405
    const depth = rear ? 0.46 : 0.455
    const height = rear ? 0.52 : 0.585
    const surface = (u, t, lift = 0) => {
      const a = Math.abs(u)
      const roll = 1 - Math.pow(Math.abs(2 * t - 1), 6)
      const taper = back
        ? at(t, [
            [0, 0.9],
            [0.12, 1],
            [0.51, 1],
            [0.77, 0.95],
            [0.936, 0.8],
            [1, 0.65],
          ])
        : 0.93 + 0.07 * roll
      const bolster = at(a, [
        [0, 0.006],
        [0.42, 0.004],
        [0.495, 0.001],
        [0.518, -0.004],
        [0.565, 0.003],
        [0.68, 0.03],
        [0.8, 0.041],
        [0.9, 0.034],
        [0.97, 0.015],
        [1, -0.008],
      ])
      const support =
        bolster * (rear ? 0.52 : back ? 1.26 : 0.74) * (back ? 1 - 0.82 * t ** 3 : 0.63 + roll * 0.37)
      const fold = 0.004 * Math.exp(-(((t - (back ? 0.74 : 0.29)) / 0.022) ** 2))
      const crown = support + lift - 0.024 * (1 - roll) - fold
      const z = center + u * width * taper
      if (back) {
        const x = (rear ? 0.9 : -0.088) + (rear ? 0.14 : 0.119) * t - 0.022 * Math.sin(t * 2 * Math.PI)
        return [x - crown, h - 0.028 + height * t, z]
      }
      return [start + depth * t + 0.025 * a ** 4 * (1 - t), h + crown + 0.009 - 0.03 * t, z]
    }
    const rows = 17
    const panel = grid(insert, 8, rows, (u, v) => surface((u - 0.5) * 1.036, v))
    const uv = []
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= 8; i++) uv.push((i / 8) * 5, (j / rows) * (back ? 11 : 9))
    panel.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    const edge = (s, d) => samples(rows, (t) => surface(s, t, d))
    for (const s of [-1, 1]) {
      grid(trim, 8, rows, (u, t) => surface(s * (0.518 + 0.482 * u), t))
      strip(m.black, edge(s * 0.509, 0.0019), edge(s * 0.531, 0.0013))
      strip(thread, edge(s * 0.57, 0.0023), edge(s * 0.584, 0.0023))
      // End the foam in a rounded side and a flatter cloth-backed panel.
      grid(trim, 3, rows, (u, t) => {
        const point = surface(s, t)
        const r = (u * Math.PI) / 2
        point[2] -= s * 0.022 * (1 - Math.cos(r))
        if (back) point[0] = mix(point[0], (rear ? 1.031 : 0.025) + 0.124 * t, Math.sin(r))
        else point[1] = mix(point[1], h - 0.094, Math.sin(r))
        return point
      })
    }
    const underside = (u, t) => {
      const p = surface(u, t)
      p[2] -= 0.022 * u
      if (!back) p[0] = start + depth * t + 0.025 * Math.abs(u) * (1 - t)
      if (back) p[0] = (rear ? 1.031 : 0.025) + 0.124 * t
      else p[1] = h - 0.094
      return p
    }
    grid(rear && back ? carpet : trim, 2, rows, (u, t) => underside(u * 2 - 1, t))
    for (const t of [0, 1]) {
      // Match the vertex spacing across both bolsters and the centre insert.
      grid(trim, 24, 3, (u, v) => {
        const q = u * 3 - 1.5
        const lateral =
          Math.abs(q) < 0.5 ? q * 1.036 : Math.sign(q) * (0.518 + 0.482 * (Math.abs(q) - 0.5))
        const a = surface(lateral, t),
          b = underside(lateral, t)
        const angle = (v * Math.PI) / 2
        const p = a.map((x, i) => mix(x, b[i], i === 2 ? 1 - Math.cos(angle) : Math.sin(angle)))
        p[back ? 1 : 0] += (t ? 1 : -1) * 0.012 * Math.sin(v * Math.PI) * (1 - lateral ** 8)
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
      block(m.metal, [x, (base + y) * 0.5, rod], [0.012, y - base + 0.013, 0.012])
      block(m.black, [x, base + 0.004, rod], [0.034, 0.012, 0.035])
    }
    // Sweep a tapered, rounded profile from one piping seam to the other.
    const atAngle = (t, side) => {
      const phi = t * 2 * Math.PI
      const round = (a) => Math.sign(a) * Math.abs(a) ** 0.61
      const f = Math.max(0, (Math.abs(side) - 0.49) / 0.51)
      const radius = Math.sqrt(1 - f ** 3)
      const a = round(Math.cos(phi)) * 0.072 * radius
      const b = round(Math.sin(phi)) * h * 0.5 * radius
      return [
        x - 0.012 + a * 0.992 - b * 0.13,
        y + a * 0.13 + b * 0.992,
        z + side * (w * 0.5 - (0.013 * b) / h),
      ]
    }
    grid(trim, 24, 14, (t, v) => atAngle(t, Math.sin(Math.PI * (v - 0.5))))
    for (const s of [-1, 1]) {
      const seam = (d) => samples(24, (t) => atAngle(t, s * (0.623 + d)))
      strip(thread, seam(-0.012), seam(0.012))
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
    box(m.red, [x - 0.009, y + 0.042, z], [0.036, 0.011, 0.023], 0.004).rotation.z = 0.2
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
  }

  // Hybrid battery cover below the second row and intake on the right.
  box(m.dark, [0.786, 0.512, 0], [0.478, 0.172, 1.319], 0.036)
  box(m.black, [0.621, 0.513, -0.662], [0.146, 0.126, 0.024], 0.011)
  for (let i = 0; i < 9; i++) block(m.seam, [0.622, 0.464 + i * 0.012, -0.676], [0.124, 0.004, 0.006])
  box(carpet, [0.766, 0.593, 0], [0.445, 0.069, 1.34], 0.03)
  box(trim, [0.741, 0.638, 0], [0.445, 0.094, 0.43], 0.038)
  // Three distinct head restraints and the central folding armrest.
  const bench = (material, x, y, z, w, h, d, r) => {
    const pad = box(material, [x, y, z], [d, h, w], r)
    pad.rotation.z = -0.254
    return pad
  }
  bench(carpet, 1.017, 0.905, 0, 0.535, 0.545, 0.139, 0.032)
  bench(trim, 0.968, 0.929, 0, 0.48, 0.51, 0.095, 0.035)
  bench(m.black, 0.937, 0.903, 0, 0.295, 0.439, 0.06, 0.019)
  bench(trim, 0.932, 0.903, 0, 0.281, 0.425, 0.062, 0.018)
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
    box(carpet, [-0.146, 0.54, z], [0.479, 0.084, 0.484], 0.026)
    // Driver's power switches and passenger-side recliner.
    if (sign === 1) {
      box(m.dark, [-0.175, 0.538, z + 0.249], [0.124, 0.024, 0.021], 0.009)
      box(m.dark, [-0.071, 0.551, z + 0.248], [0.027, 0.066, 0.02], 0.007).rotation.z = -0.23
    } else box(m.dark, [-0.046, 0.544, z - 0.248], [0.135, 0.034, 0.02], 0.009).rotation.z = -0.19

    pad(false, false, sign)
    pad(false, true, sign)
    headrest(0.101, 1.327, z, 0.247, 0.192, 1.21)
    buckle(-0.09, 0.64, 0.146 * sign)
    belt([
      [0.235, 1.49, 0.665 * sign],
      [0.22, 1.299, 0.674 * sign],
      [0.177, 0.739, 0.684 * sign],
      [0.148, 0.486, 0.695 * sign],
    ])
    pad(true, false, sign)
    pad(true, true, sign)
    headrest(1.086, 1.303, 0.434 * sign, 0.232, 0.174, 1.195)
    buckle(0.846, 0.691, 0.183 * sign)
    belt([
      [1.128, 1.467, 0.676 * sign],
      [1.116, 1.351, 0.673 * sign],
      [0.946, 1.101, 0.658 * sign],
      [0.851, 0.625, 0.627 * sign],
    ])
  }
  buckle(0.85, 0.69, -0.119)
  // Split carpet back, tether anchor covers and lift tabs facing the hatch.
  for (const [z, w] of [
    [-0.26, 0.802],
    [0.402, 0.511],
  ]) {
    bench(carpet, 1.101, 0.925, z, w, 0.557, 0.039, 0.017)
  }
  for (const z of [-0.43, 0, 0.43]) {
    bench(m.black, 1.12, 0.904, z, 0.092, 0.084, 0.012, 0.006)
    bench(m.dark, 1.126, 0.904, z, 0.077, 0.072, 0.012, 0.005)
    block(m.gunmetal, [1.136, 0.921, z], [0.006, 0.005, 0.035])
  }
}
