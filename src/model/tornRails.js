import * as T from 'three'
import { collapse } from './crushPanels.js'

const { smoothstep } = T.MathUtils
const zinc = 0xabb6bf,
  cut = 0xe6ebed,
  steel = 0x616d77,
  primer = 0x343e48,
  rubber = 0x1c1e23

// Coordinates on the fracture are (distance out of this half, height, width).
// Sample the front collapse at the original B-post station. In a side hit
// approximate the loaded sill and roof displacements of sideCrush.frame at
// x=.30. The unstruck side stays at its original width.
function edgePoint(side, direction) {
  const shift = new T.Vector3()
  return (out, y, z) => {
    const x = (side ? 0.3 : 0.42) + direction * out
    if (!side) {
      collapse(shift, 0.25, y, z, 'chassis')
      return [x, y + shift.y, z + shift.z]
    }
    const load = smoothstep(side * z, -0.16, 0.8)
    const sill = 1 - smoothstep(y, 0.24, 0.56)
    const roof = smoothstep(y, 0.83, 1.52)
    return [
      x,
      y + load * (0.084 * sill - 0.109 * roof),
      z - side * load * (0.36 - 0.122 * sill - 0.125 * roof),
    ]
  }
}

function half(side, direction, metal, insulation) {
  const result = new T.Group()
  result.name = direction > 0 ? 'Front torn rails' : 'Rear torn rails'
  const point = edgePoint(side, direction)
  let seed = direction > 0 ? 5141 : 9231
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const rgb = new T.Color()
  const positions = [],
    colors = []
  function face(tint, ...vertices) {
    rgb.setHex(tint)
    for (const p of vertices) {
      positions.push(...p)
      colors.push(rgb.r, rgb.g, rgb.b)
    }
  }
  function bake(material) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.computeVertexNormals()
    result.add(new T.Mesh(geometry, material))
    positions.length = colors.length = 0
  }

  // Open channels instead of solid caps. Each strip runs into the surviving
  // stamping, kinks at its base and curls into a narrow, exposed cut lip.
  function rip(profile, tint, reach, peelY, peelZ) {
    let last
    for (const [y, z] of profile) {
      const length = reach * (0.16 + random() ** 2 * 0.94)
      const curl = 0.18 + length / reach
      const dy = peelY * curl,
        dz = peelZ * curl
      const rim = [
        point(-0.096, y, z),
        point(-0.016, y - dy * 0.18, z - dz * 0.13),
        point(length, y + dy, z + dz),
        point(length - 0.003, y + dy + 0.006, z + dz - 0.005),
      ]
      if (last) {
        for (let j = 0; j < 3; j++) {
          const color = j === 2 ? cut : j && random() < 0.24 ? zinc : tint
          face(color, last[j], rim[j], rim[j + 1], last[j], rim[j + 1], last[j + 1])
        }
      }
      last = rim
    }
  }

  // Preserve the center tunnel through the torn floor pan.
  const floor = Array.from({ length: 41 }, (_, i) => {
    const z = (i - 20) * 0.038
    return [0.361 + 0.086 * (1 - smoothstep(Math.abs(z), 0.076, 0.15)), z]
  })
  rip(floor, steel, 0.116, -0.051, 0.003)
  rip(
    floor.map(([y, z]) => [y + 0.033, z]),
    primer,
    0.065,
    0.025,
    -0.005,
  )
  for (const s of [-1, 1]) {
    const cross = (points) => points.map(([y, z]) => [y, s * z])
    rip(
      cross([
        [0.36, 0.372],
        [0.36, 0.387],
        [0.3, 0.395],
        [0.288, 0.402],
        [0.288, 0.468],
        [0.3, 0.475],
        [0.36, 0.483],
        [0.36, 0.497],
      ]),
      primer,
      0.152,
      -0.024,
      s * 0.021,
    )
    rip(
      cross([
        [0.367, 0.745],
        [0.348, 0.745],
        [0.35, 0.804],
        [0.33, 0.818],
        [0.286, 0.818],
        [0.267, 0.758],
        [0.249, 0.758],
      ]),
      zinc,
      0.103,
      -0.026,
      s * 0.042,
    )
    rip(
      cross([
        [0.269, 0.766],
        [0.29, 0.835],
        [0.32, 0.849],
        [0.38, 0.858],
        [0.42, 0.835],
      ]),
      primer,
      0.136,
      0.042,
      s * 0.084,
    )
    // The moonroof opening stays clear between the two folded cant rails.
    rip(
      cross([
        [1.57, 0.629],
        [1.591, 0.629],
        [1.602, 0.672],
        [1.639, 0.69],
        [1.658, 0.643],
        [1.669, 0.563],
        [1.68, 0.492],
        [1.68, 0.448],
      ]),
      0xd6dadc,
      0.103,
      direction * 0.057,
      -s * 0.023,
    )
    // The post remains with the front doors. Only its separated upper and
    // lower returns are left on the rear shell. Indent the spot welds.
    const segments =
      direction > 0
        ? [[0, 20]]
        : [
            [0, 4],
            [16, 20],
          ]
    for (const [lo, hi] of segments) {
      const flange = []
      for (let j = lo; j <= hi; j++) {
        const y = 0.368 + 0.061 * j
        const kink = 1 - smoothstep(Math.abs(j - 10 - s), 0, 3)
        const bend = 0.019 * Math.sin(j * 1.35 + s) + (random() - 0.5) * 0.021 - 0.05 * kink
        const z = s * (0.736 - Math.max(0, y - 1) * 0.148 + bend)
        flange.push([y, z])
        const center = point(-0.05, y, z)
        const rim = (n) =>
          point(-0.05 + 0.009 * Math.cos(n), y + 0.009 * Math.sin(n), z + s * 0.006)
        for (let k = 0; k < 8; k++)
          face(k < 4 ? steel : cut, center, rim((k * Math.PI) / 4), rim(((k + 1) * Math.PI) / 4))
      }
      rip(flange, steel, 0.068, hi < 20 ? -0.034 : 0.019, s * 0.044)
    }
  }
  bake(metal)

  function hose(color, radius, path) {
    const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...point(...p))))
    const tube = new T.TubeGeometry(curve, path.length * 3, radius, 7)
    const v = new T.Vector3()
    for (const index of tube.index.array)
      face(color, v.fromBufferAttribute(tube.attributes.position, index).toArray())
    tube.dispose()
  }
  // Two open lines under the tunnel and a split, stranded rocker loom.
  for (const sign of [-1, 1]) {
    const z = sign * 0.095
    hose(rubber, 0.015, [
      [-0.1, 0.365, z],
      [0.038, 0.346, z],
      [0.122, 0.275, z * 1.39],
      [0.19 + 0.033 * sign * direction, 0.22, z * 1.62],
    ])
  }
  const z = (side || 1) * -0.693
  hose(rubber, 0.018, [
    [-0.11, 0.392, z],
    [0.05, 0.412, z],
    [0.131, 0.36, z * 0.97],
  ])
  for (const color of [0xbf3b28, 0x1c6683, 0xd8aa45, 0x30343b, 0x24745d]) {
    const length = 0.17 + random() * 0.112
    const end = z * (0.87 + 0.22 * random())
    const y = 0.212 + random() * 0.104
    hose(color, 0.005, [
      [0.121, 0.37, z * 0.97],
      [0.154, 0.34, z * 0.96],
      [length, y, end],
    ])
    hose(0xd8854b, 0.003, [
      [length, y, end],
      [length + 0.01, y - 0.021, end],
    ])
  }
  bake(insulation)
  return result
}

export function tornRails(side) {
  const finish = { vertexColors: true, side: T.DoubleSide }
  const metal = new T.MeshStandardMaterial({ ...finish, metalness: 0.48, roughness: 0.35 })
  const insulation = new T.MeshStandardMaterial({ ...finish, roughness: 0.86 })
  const front = half(side, 1, metal, insulation)
  const rear = half(side, -1, metal, insulation)
  function dispose() {
    for (const group of [front, rear]) {
      group.removeFromParent()
      for (const mesh of group.children) mesh.geometry.dispose()
    }
    metal.dispose()
    insulation.dispose()
  }
  return { front, rear, dispose }
}
