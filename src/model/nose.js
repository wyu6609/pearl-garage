import { at, mix, samples } from './parts.js'

// Each contour follows the bumper skin. Coordinates are [height, half-width]
// on the central grilles and [height, inner edge, outer edge] on each vent.
export function addNose(kit) {
  const { m, front, side, strip, grid, line, emblem } = kit
  const face = (z, y, depth) => [front(y, Math.abs(z)) - depth, y, z]
  function panel(material, rows, depth, sign = 0, steps = 32) {
    for (let i = 1; i < rows.length; i++) {
      const [a, left, right] = rows[i - 1]
      const [b, endLeft, endRight] = rows[i]
      const n = Math.ceil((b - a) / 0.026)
      const pos = (u, v, d) => {
        const edge = mix(left, endLeft, v)
        const z = sign ? sign * mix(edge, mix(right, endRight, v), u) : (2 * u - 1) * edge
        return face(z, mix(a, b, v), d)
      }
      grid(material, steps, n, (u, v) => pos(u, v, depth))
      // Return the outside edges of the trim to the body at grazing angles.
      if (depth <= 0.017) {
        for (const u of [0, 1]) grid(material, n, 1, (v, t) => pos(u, v, depth * t))
        if (i === 1) grid(material, steps, 1, (u, t) => pos(u, 0, depth * t))
        if (i === rows.length - 1) grid(material, steps, 1, (u, t) => pos(u, 1, depth * t))
      }
    }
  }

  // Narrow black trim between the two headlamps and the raised emblem.
  panel(
    m.gloss,
    [
      [0.953, 0.461],
      [0.976, 0.464],
    ],
    0.017,
  )
  panel(
    m.paint,
    [
      [0.917, 0.12],
      [0.954, 0.12],
      [0.977, 0.069],
    ],
    0.022,
    0,
    10,
  )
  panel(
    m.gloss,
    [
      [0.632, 0.475],
      [0.645, 0.509],
      [0.675, 0.523],
      [0.708, 0.518],
      [0.84, 0.424],
      [0.891, 0.379],
      [0.907, 0.358],
      [0.915, 0.32],
    ],
    0.016,
  )
  const opening = [
    [0.66, 0.47],
    [0.671, 0.498],
    [0.697, 0.504],
    [0.713, 0.497],
    [0.844, 0.398],
    [0.88, 0.358],
    [0.892, 0.323],
  ]
  panel(m.black, opening, 0.02)
  // Individual tapered hexagons, recessed at the back. They share a single
  // pair of meshes after kit batching, irrespective of the cell count.
  const cell = [
    [-0.5, 0],
    [-0.36, -0.5],
    [0.36, -0.5],
    [0.5, 0],
    [0.36, 0.5],
    [-0.36, 0.5],
    [-0.5, 0],
  ]
  for (let row = 0; row < 6; row++) {
    const y = 0.68 + 0.038 * row
    for (let col = -6; col <= 6; col++) {
      const z = (col + (row % 2) * 0.5) * 0.094
      if (Math.abs(z) + 0.043 > at(y, opening)) continue
      const ring = (size, depth) =>
        cell.map(([dx, dy]) => face(z + dx * size * 0.094, y + dy * size * 0.038, depth))
      const inner = ring(0.8, 0.032)
      strip(m.dark, ring(1, 0.032), inner)
      strip(m.gloss, inner, ring(0.74, 0.019))
    }
  }
  emblem(front(0.91, 0) - 0.044, 0.91, 1.04, -1)

  // Chin panel, main cooling slot, recessed fins and metallic skid plate.
  panel(
    m.gloss,
    [
      [0.308, 0.8],
      [0.408, 0.8],
      [0.426, 0.722],
      [0.568, 0.516],
      [0.598, 0.466],
      [0.604, 0.414],
    ],
    0.015,
  )
  panel(
    m.dark,
    [
      [0.332, 0.716],
      [0.386, 0.686],
      [0.56, 0.457],
      [0.575, 0.413],
    ],
    0.018,
  )
  panel(
    m.black,
    [
      [0.345, 0.487],
      [0.359, 0.512],
      [0.391, 0.518],
      [0.45, 0.472],
      [0.462, 0.439],
    ],
    0.025,
  )
  for (const [y, width] of [
    [0.372, 0.5],
    [0.4, 0.49],
    [0.43, 0.47],
  ]) {
    panel(
      m.gloss,
      [
        [y - 0.004, width],
        [y + 0.004, width],
      ],
      0.033,
    )
    panel(
      m.seam,
      [
        [y + 0.003, width],
        [y + 0.005, width],
      ],
      0.035,
    )
  }
  for (let i = -4; i <= 4; i++) {
    line(
      m.dark,
      samples(5, (t) => face(0.11 * i, 0.352 + 0.105 * t, 0.028)),
      0.004,
    )
  }
  panel(
    m.gloss,
    [
      [0.276, 0.603],
      [0.311, 0.572],
      [0.332, 0.526],
    ],
    0.022,
  )
  panel(
    m.gunmetal,
    [
      [0.27, 0.546],
      [0.303, 0.522],
      [0.315, 0.497],
      [0.318, 0.45],
    ],
    0.031,
  )
  panel(
    m.metal,
    [
      [0.307, 0.508],
      [0.315, 0.487],
      [0.318, 0.45],
    ],
    0.033,
  )
  grid(m.dark, 32, 1, (u, v) => face((u - 0.5) * 1.092, 0.27, mix(0.031, -0.035, v)))

  for (const sign of [-1, 1]) {
    panel(
      m.gloss,
      [
        [0.46, 0.749, 0.762],
        [0.479, 0.731, 0.789],
        [0.507, 0.717, 0.796],
        [0.656, 0.642, 0.78],
        [0.722, 0.661, 0.76],
        [0.736, 0.67, 0.735],
      ],
      0.014,
      sign,
      8,
    )
    panel(
      m.black,
      [
        [0.482, 0.752, 0.763],
        [0.506, 0.735, 0.777],
        [0.653, 0.655, 0.767],
        [0.716, 0.673, 0.737],
        [0.722, 0.677, 0.719],
      ],
      0.018,
      sign,
      8,
    )
    for (let j = 0; j < 9; j++) {
      const y = 0.513 + j * 0.023
      const l = 0.734 - j * 0.008,
        r = 0.764 - j * 0.003
      panel(
        m.dark,
        [
          [y, l, r],
          [y + 0.005, l, r],
        ],
        0.022,
        sign,
        5,
      )
    }
    addLamp(sign)
  }

  // Beyond the corner, continue around the fenders to the amber reflector.
  function addLamp(sign) {
    const lens = (u, y, d) => {
      if (u <= 0.82) return face(sign * u, y, d)
      const fraction = (u - 0.82) / 0.33
      const start = front(y, 0.82) - d
      const x = mix(start, -1.68, fraction)
      const rise = Math.min(1, fraction * 8)
      const z = mix(0.82, side(x, y) + d, rise)
      return [x, y, sign * z]
    }
    // Rows [station, bottom, top] run from nose center toward the A-pillar.
    function ribbon(mat, rows, depth) {
      for (let i = 1; i < rows.length; i++) {
        const [a, b, c] = rows[i - 1],
          [e, f, g] = rows[i]
        const n = Math.ceil((e - a) / 0.017)
        const pos = (u, v, d) => lens(mix(a, e, u), mix(mix(b, f, u), mix(c, g, u), v), d)
        grid(mat, n, 4, (u, v) => pos(u, v, depth))
        if (mat === m.gloss) {
          for (const v of [0, 1]) grid(mat, n, 1, (u, t) => pos(u, v, t * depth))
        }
      }
    }
    ribbon(
      m.gloss,
      [
        [0.431, 0.958, 0.976],
        [0.47, 0.916, 0.978],
        [0.568, 0.818, 0.988],
        [0.7, 0.83, 1.001],
        [0.82, 0.87, 1.02],
        [1.02, 0.94, 1.034],
        [1.15, 1.037, 1.04],
      ],
      0.011,
    )
    ribbon(
      m.window,
      [
        [0.46, 0.956, 0.967],
        [0.574, 0.84, 0.977],
        [0.7, 0.854, 0.988],
        [0.82, 0.892, 1.006],
        [1.017, 0.951, 1.022],
        [1.114, 1.023, 1.027],
      ],
      0.015,
    )
    ribbon(
      m.gunmetal,
      [
        [0.468, 0.942, 0.955],
        [0.57, 0.87, 0.943],
        [0.71, 0.887, 0.955],
        [0.82, 0.909, 0.966],
        [0.955, 0.94, 0.985],
        [1.009, 1.002, 1.013],
      ],
      0.019,
    )
    ribbon(
      m.glass,
      [
        [0.52, 0.928, 0.933],
        [0.582, 0.851, 0.922],
        [0.721, 0.871, 0.933],
        [0.82, 0.9, 0.946],
        [0.911, 0.935, 0.961],
        [0.957, 0.968, 0.973],
      ],
      0.023,
    )
    for (const u of [0.596, 0.674, 0.752]) {
      const y = 0.93 + (u - 0.596) * 0.114
      ribbon(
        m.metal,
        [
          [u - 0.025, y - 0.023, y + 0.01],
          [u + 0.022, y - 0.017, y + 0.015],
        ],
        0.025,
      )
      ribbon(
        m.smoke,
        [
          [u - 0.017, y - 0.018, y + 0.007],
          [u + 0.016, y - 0.014, y + 0.009],
        ],
        0.028,
      )
    }
    ribbon(
      m.led,
      [
        [0.47, 0.953, 0.962],
        [0.517, 0.932, 0.948],
        [0.74, 0.949, 0.967],
        [0.82, 0.96, 0.977],
        [0.939, 0.978, 0.994],
        [0.992, 1.004, 1.011],
      ],
      0.032,
    )
    ribbon(
      m.amber,
      [
        [1.0, 0.952, 0.96],
        [1.054, 0.982, 1.012],
        [1.1, 1.015, 1.024],
      ],
      0.021,
    )
  }
}
