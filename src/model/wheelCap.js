import { BufferGeometry, Float32BufferAttribute } from 'three'

// Millimetres, with the piano-black cap face at Z = 96. Vary the inner
// ellipse independently so the silver strokes broaden through the turns.
export function centerCap() {
  const positions = []
  const indices = []
  function band(count, [rx, ry, y], [ix, iy, insetY], height, slope = 0) {
    const start = positions.length / 3
    for (let j = 0; j < count; j++) {
      const angle = (2 * Math.PI * j) / count
      const c = Math.cos(angle),
        s = Math.sin(angle)
      const crown = height + slope * s
      // Roll the edges down to the backing and crown the face slightly.
      const section = [
        [0, 95.8],
        [0, crown - 0.42],
        [0.1, crown - 0.12],
        [0.36, crown],
        [0.76, crown - 0.045],
        [0.94, crown - 0.2],
        [1, crown - 0.45],
        [1, 95.8],
      ]
      const n = section.length
      for (let k = 0; k < n; k++) {
        const [u, z] = section[k]
        positions.push((rx + (ix - rx) * u) * c, y + (insetY - y) * u + (ry + (iy - ry) * u) * s, z)
        if (!k) continue
        const a = start + j * n + k,
          b = start + ((j + 1) % count) * n + k
        indices.push(a - 1, b - 1, b, a - 1, b, a)
      }
    }
  }

  band(64, [29, 29, 0], [26.9, 26.9, 0], 97.15)
  band(56, [23.4, 15.8, 0], [20.15, 13.7, 0.4], 97.95)
  band(40, [6.08, 14.15, 0.25], [3.68, 9.3, -0.02], 97.56)
  // The upper hoop runs under the perimeter and over the vertical stem.
  band(48, [17.2, 7.95, 6.75], [13.85, 5.52, 8.65], 97.63, -0.52)

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry.toNonIndexed()
}
