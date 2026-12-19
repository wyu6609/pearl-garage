import { at, mix, samples } from './model/parts'

// All depths are measured from the curved rear skin, in metres. Positive Z is
// left when viewed from behind. The hatch, lamps and valance share that datum.
export function addRear(kit) {
  const { line, strip, box, oval, m, emblem, rear } = kit
  const pt = (z, y, d = 0) => [rear(y, z) + d, y, z]
  const both = (fn) => {
    for (const s of [-1, 1]) fn(s)
  }
  const curve = (material, r, path, s = 1) =>
    line(
      material,
      path.map(([z, y, d]) => pt(s * z, y, d)),
      r,
    )
  const symmetric = (rows) => [
    ...rows
      .slice(1)
      .reverse()
      .map(([z, ...row]) => [-z, ...row]),
    ...rows,
  ]
  // Station profiles accept independent upper and lower depths. Short spans
  // preserve the break lines when the body curves away on either side.
  function ribbon(mat, rows, s = 1) {
    const edge = (top) => rows.map(([z, hi, lo, d, e = d]) => pt(s * z, top ? hi : lo, top ? d : e))
    strip(mat, edge(true), edge(false))
  }
  function loft(mat, rows) {
    for (let i = 1; i < rows.length; i++) {
      const section = (a) => a.map(([z, y, d]) => pt(z, y, d))
      strip(mat, section(symmetric(rows[i - 1])), section(symmetric(rows[i])))
    }
  }

  // Pressed hatch skin. The sloping sides of the registration well expand
  // towards the lower crease and catch an oblique reflection on each edge.
  const skin = [
    // y, well width, well depth, shoulder depth, outer limit, outer depth
    [0.654, 0.452, 0.013, 0.012, 0.61, 0.011],
    [0.663, 0.45, 0.033, 0.032, 0.622, 0.027],
    [0.682, 0.45, 0.042, 0.041, 0.632, 0.031],
    [0.702, 0.446, 0.041, 0.042, 0.639, 0.032],
    [0.73, 0.426, 0.024, 0.034, 0.651, 0.03],
    [0.775, 0.407, 0.012, 0.031, 0.662, 0.028],
    [0.85, 0.374, 0.008, 0.03, 0.67, 0.029],
    [0.956, 0.328, 0.006, 0.035, 0.671, 0.031],
    [1.001, 0.302, 0.006, 0.039, 0.671, 0.035],
    [1.037, 0.285, 0.009, 0.041, 0.669, 0.037],
    [1.066, 0.307, 0.053, 0.049, 0.668, 0.041],
    [1.085, 0.31, 0.057, 0.052, 0.666, 0.04],
    [1.104, 0.312, 0.05, 0.038, 0.665, 0.026],
  ]
  const section = ([y, w, d, e, edge, h]) => [
    [0, y, d],
    [0.183, y, d],
    [w - 0.018, y, d],
    [w, y, d + 0.001],
    [w + 0.041, y, mix(d, e, 0.9)],
    [w + 0.061, y, e],
    [mix(w + 0.06, edge, 0.56), y, e],
    [edge - 0.024, y, h + 0.002],
    [edge, y, h],
    [edge + 0.012, y, h - 0.005],
    [0.76, y, h * 0.64],
    [0.836, y, 0.012],
    [0.87, y, 0.001],
  ]
  loft(m.paint, skin.map(section))
  const edge = skin.map(([y, , , , z, d]) => [z, y, d + 0.002])
  both((s) => curve(m.seam, 0.0028, edge, s))

  // A separate moulding overhangs the recessed plate. The black upper edge
  // turns down to track the inside corner of each lens.
  ribbon(
    m.black,
    symmetric([
      [0, 1.29, 1.215, 0.003, 0.037],
      [0.21, 1.29, 1.217, 0.003, 0.034],
      [0.312, 1.29, 1.217, 0.003, 0.034],
      [0.343, 1.29, 1.212, 0.003, 0.035],
      [0.46, 1.29, 1.231, 0.003, 0.018],
      [0.64, 1.29, 1.232, 0.003, 0.017],
      [0.723, 1.29, 1.242, 0.005, 0.009],
      [0.76, 1.29, 1.242, 0.005, 0.009],
      [0.8, 1.29, 1.242, 0.005, 0.009],
      [0.83, 1.29, 1.241, 0.005, 0.008],
      [0.85, 1.29, 1.241, 0.004, 0.007],
      [0.87, 1.29, 1.244, 0.004, 0.006],
    ]),
  )
  loft(m.paint, [
    [
      [0, 1.246, 0.004],
      [0.235, 1.246, 0.004],
      [0.31, 1.243, 0.006],
      [0.346, 1.238, 0.006],
      [0.378, 1.232, 0.004],
      [0.401, 1.23, 0.003],
      [0.66, 1.225, 0.002],
    ],
    [
      [0, 1.222, 0.033],
      [0.235, 1.221, 0.032],
      [0.31, 1.218, 0.031],
      [0.346, 1.206, 0.033],
      [0.391, 1.164, 0.033],
      [0.456, 1.111, 0.029],
      [0.66, 1.101, 0.025],
    ],
    [
      [0, 1.198, 0.06],
      [0.235, 1.197, 0.059],
      [0.31, 1.193, 0.056],
      [0.346, 1.182, 0.054],
      [0.391, 1.145, 0.049],
      [0.456, 1.099, 0.043],
      [0.66, 1.094, 0.04],
    ],
    [
      [0, 1.178, 0.062],
      [0.235, 1.177, 0.061],
      [0.31, 1.177, 0.059],
      [0.346, 1.164, 0.056],
      [0.391, 1.134, 0.053],
      [0.456, 1.092, 0.05],
      [0.66, 1.09, 0.043],
    ],
    [
      [0, 1.096, 0.084],
      [0.235, 1.095, 0.084],
      [0.31, 1.094, 0.079],
      [0.346, 1.093, 0.076],
      [0.391, 1.088, 0.067],
      [0.456, 1.087, 0.057],
      [0.66, 1.086, 0.044],
    ],
    [
      [0, 1.085, 0.081],
      [0.235, 1.084, 0.08],
      [0.31, 1.083, 0.074],
      [0.346, 1.082, 0.068],
      [0.391, 1.081, 0.063],
      [0.456, 1.08, 0.053],
      [0.66, 1.078, 0.042],
    ],
    [
      [0, 1.08, 0.048],
      [0.235, 1.079, 0.048],
      [0.31, 1.079, 0.048],
      [0.346, 1.079, 0.048],
      [0.391, 1.077, 0.044],
      [0.456, 1.076, 0.041],
      [0.66, 1.076, 0.036],
    ],
  ])
  ribbon(
    m.black,
    symmetric([
      [0, 1.23, 1.214, 0.035, 0.05],
      [0.236, 1.229, 1.213, 0.035, 0.05],
      [0.309, 1.227, 1.208, 0.034, 0.049],
      [0.349, 1.221, 1.191, 0.032, 0.046],
      [0.393, 1.182, 1.156, 0.035, 0.046],
      [0.46, 1.118, 1.101, 0.045, 0.048],
      [0.565, 1.107, 1.094, 0.041, 0.046],
      [0.661, 1.104, 1.092, 0.04, 0.046],
    ]),
  )
  curve(
    m.seam,
    0.0024,
    symmetric([
      [0, 1.085, 0.082],
      [0.235, 1.084, 0.081],
      [0.312, 1.083, 0.076],
      [0.46, 1.08, 0.054],
      [0.58, 1.079, 0.048],
      [0.665, 1.078, 0.043],
    ]),
  )
  emblem(rear(1.146, 0) + 0.073, 1.146, 0.81, 1)
  // Housing and glass for the backup camera, hidden under the grab lip.
  const recess = m.paint.clone()
  recess.color.set(0xa3a3a0)
  recess.roughness = 0.63
  ribbon(
    recess,
    symmetric([
      [0, 1.072, 1.019, 0.069, 0.014],
      [0.18, 1.072, 1.019, 0.069, 0.014],
      [0.266, 1.072, 1.019, 0.065, 0.014],
      [0.292, 1.072, 1.025, 0.065, 0.019],
      [0.323, 1.072, 1.061, 0.059, 0.052],
      [0.328, 1.072, 1.067, 0.057, 0.055],
    ]),
  )
  ribbon(
    m.black,
    symmetric([
      [0, 1.075, 1.065, 0.073, 0.065],
      [0.2, 1.075, 1.065, 0.073, 0.065],
      [0.3, 1.074, 1.064, 0.07, 0.065],
      [0.327, 1.075, 1.073, 0.065, 0.065],
    ]),
  )
  box(m.black, pt(0.103, 1.066, 0.073), [0.021, 0.019, 0.032], 0.004)
  oval(m.window, pt(0.103, 1.064, 0.085), [0.005, 0.007, 0.008])

  const filament = m.red.clone()
  filament.emissive.set(0xe21b12)
  filament.emissiveIntensity = 0.72
  // Combination lamps. The reflector pack and clear reversing lens share a
  // stepped smoked housing and part at the liftgate's vertical cut line.
  both((s) => {
    const contour = [
      [0.346, 1.219, 1.213, 0.043, 0.046],
      [0.37, 1.243, 1.188, 0.04, 0.048],
      [0.41, 1.265, 1.149, 0.038, 0.047],
      [0.456, 1.272, 1.104, 0.038, 0.048],
      [0.54, 1.277, 1.102, 0.037, 0.046],
      [0.658, 1.277, 1.097, 0.034, 0.044],
      [0.72, 1.274, 1.095, 0.033, 0.037],
      [0.785, 1.268, 1.096, 0.028, 0.031],
      [0.839, 1.26, 1.097, 0.023, 0.024],
      [0.87, 1.25, 1.1, 0.012, 0.012],
    ]
    ribbon(m.black, contour, s)
    for (const top of [true, false]) {
      const outer = contour.map(([z, a, b, d, e]) => pt(z * s, top ? a : b, top ? d : e))
      strip(
        m.gloss,
        outer,
        contour.map(([z, a, b]) => pt(z * s, top ? a : b, -0.003)),
      )
    }
    ribbon(
      m.smoke,
      [
        [0.36, 1.22, 1.21, 0.049],
        [0.415, 1.253, 1.159, 0.047, 0.052],
        [0.466, 1.261, 1.119, 0.044, 0.051],
        [0.59, 1.268, 1.115, 0.043, 0.05],
        [0.661, 1.268, 1.109, 0.041, 0.049],
        [0.724, 1.264, 1.106, 0.039, 0.043],
        [0.784, 1.26, 1.106, 0.034, 0.038],
        [0.834, 1.255, 1.11, 0.03],
        [0.869, 1.24, 1.111, 0.015],
      ],
      s,
    )
    ribbon(
      m.ruby,
      [
        [0.363, 1.217, 1.207, 0.052],
        [0.406, 1.251, 1.186, 0.053],
        [0.475, 1.257, 1.185, 0.052],
        [0.56, 1.258, 1.183, 0.052],
        [0.658, 1.256, 1.179, 0.049],
        [0.699, 1.252, 1.165, 0.048],
        [0.748, 1.25, 1.112, 0.047],
        [0.782, 1.246, 1.105, 0.044],
        [0.815, 1.239, 1.109, 0.041],
        [0.845, 1.238, 1.134, 0.033],
        [0.87, 1.23, 1.143, 0.016],
      ],
      s,
    )
    ribbon(
      m.red,
      [
        [0.383, 1.22, 1.214, 0.054],
        [0.418, 1.237, 1.208, 0.056],
        [0.481, 1.238, 1.21, 0.055],
        [0.553, 1.238, 1.208, 0.055],
        [0.665, 1.235, 1.205, 0.054],
        [0.698, 1.23, 1.193, 0.054],
        [0.729, 1.218, 1.162, 0.052],
        [0.765, 1.178, 1.124, 0.049],
        [0.794, 1.126, 1.114, 0.046],
      ],
      s,
    )
    ribbon(
      m.red,
      [
        [0.738, 1.214, 1.211, 0.053],
        [0.776, 1.223, 1.181, 0.051],
        [0.817, 1.221, 1.177, 0.046],
        [0.848, 1.217, 1.175, 0.037],
        [0.87, 1.214, 1.175, 0.02],
      ],
      s,
    )
    ribbon(
      filament,
      [
        [0.383, 1.22, 1.218, 0.055],
        [0.418, 1.239, 1.235, 0.058],
        [0.481, 1.24, 1.236, 0.058],
        [0.553, 1.24, 1.236, 0.058],
        [0.652, 1.238, 1.234, 0.057],
      ],
      s,
    )
    ribbon(
      filament,
      [
        [0.678, 1.228, 1.224, 0.055],
        [0.701, 1.22, 1.214, 0.055],
        [0.73, 1.198, 1.188, 0.054],
        [0.773, 1.143, 1.136, 0.05],
        [0.785, 1.119, 1.117, 0.048],
      ],
      s,
    )
    for (let j = 0; j < 11; j++) {
      const z = 0.429 + j * 0.021
      const d = 0.057 - 0.003 * (z - 0.43)
      ribbon(
        m.ruby,
        [
          [z, 1.237, 1.232, d],
          [z + 0.006, 1.237, 1.215, d],
          [z + 0.012, 1.22, 1.215, d],
        ],
        s,
      )
    }
    ribbon(
      m.gunmetal,
      [
        [0.427, 1.167, 1.162, 0.058],
        [0.477, 1.174, 1.131, 0.059],
        [0.568, 1.175, 1.127, 0.058],
        [0.645, 1.173, 1.123, 0.056],
        [0.663, 1.17, 1.123, 0.055],
        [0.691, 1.13, 1.124, 0.055],
      ],
      s,
    )
    ribbon(
      m.metal,
      [
        [0.452, 1.165, 1.159, 0.061],
        [0.496, 1.157, 1.141, 0.061],
        [0.604, 1.152, 1.138, 0.06],
        [0.652, 1.149, 1.137, 0.059],
        [0.665, 1.141, 1.136, 0.059],
      ],
      s,
    )
    for (let j = 0; j < 9; j++) {
      const z = 0.478 + j * 0.019
      ribbon(
        m.smoke,
        [
          [z, 1.167, 1.138, 0.062],
          [z + 0.005, 1.162, 1.137, 0.062],
        ],
        s,
      )
    }
    curve(
      m.black,
      0.004,
      [
        [0.652, 1.29, 0.002],
        [0.655, 1.275, 0.041],
        [0.66, 1.247, 0.058],
        [0.665, 1.195, 0.061],
        [0.669, 1.15, 0.062],
        [0.67, 1.103, 0.055],
        [0.669, 1.078, 0.042],
      ],
      s,
    )
  })

  // Satin chamfers along the lens bottoms.
  both((s) =>
    curve(
      m.gunmetal,
      0.0025,
      [
        [0.475, 1.113, 0.053],
        [0.561, 1.109, 0.051],
        [0.661, 1.106, 0.05],
        [0.713, 1.106, 0.046],
      ],
      s,
    ),
  )
  // The plate sits behind the upper lip with four recessed fasteners.
  const plateX = Math.max(rear(1.021, 0), rear(0.859, 0), rear(0.94, 0)) + 0.014
  box(m.dark, [plateX, 0.938, 0], [0.016, 0.168, 0.332], 0.007)
  box(m.black, [plateX + 0.009, 0.938, 0], [0.009, 0.152, 0.315], 0.004)
  for (const s of [-1, 1]) {
    box(m.metal, [plateX + 0.015, 0.999, s * 0.092], [0.003, 0.009, 0.012], 0.001)
    box(m.gunmetal, [plateX + 0.015, 0.875, s * 0.092], [0.002, 0.007, 0.009], 0.001)
  }
  // A small vector alphabet keeps the badges sharp without external fonts.
  const letters = {
    P: ['00 06 36 45 44 33 03'],
    E: ['46 06 00 40', '03 33'],
    A: ['00 26 40', '12 32'],
    R: ['00 06 36 45 44 33 03', '23 40'],
    L: ['06 00 40'],
    V: ['06 20 46'],
    4: ['26 02 42', '36 30'],
    H: ['06 00', '03 43', '46 40'],
    Y: ['06 23 46', '23 20'],
    B: ['00 06 36 45 44 33 03', '33 42 41 30 00'],
    I: ['06 46', '26 20', '00 40'],
    D: ['00 06 36 45 41 30 00'],
    S: ['46 16 05 04 13 33 42 41 30 00'],
  }
  function mark(text, mat, z, y, u, spacing, depth, weight, slant = 0) {
    const start = z + (u * ((text.length - 1) * spacing + 4)) / 2
    Array.from(text).forEach((c, i) =>
      letters[c].forEach((stroke) => {
        const path = stroke.split(' ').map(([a, b]) => {
          const dz = start - u * (i * spacing + Number(a) + b * slant)
          const dy = y + u * (b - 3)
          return [typeof depth === 'function' ? depth(dy, dz) : depth, dy, dz]
        })
        // Flat, square-cut strokes keep millimetre-sized lettering precise.
        const offset = (sign) =>
          path.map(([x, y, z], j) => {
            const prev = path[Math.max(0, j - 1)],
              next = path[Math.min(path.length - 1, j + 1)]
            const unit = (a, b) => {
              const len = Math.hypot(b[1] - a[1], b[2] - a[2])
              return [(b[2] - a[2]) / len, (a[1] - b[1]) / len]
            }
            const a = unit(prev, path[j] === prev ? next : path[j])
            const b = unit(path[j] === next ? prev : path[j], next)
            const mult = (sign * weight) / Math.max(0.28, 1 + a[0] * b[0] + a[1] * b[1])
            return [x, y + mult * (a[0] + b[0]), z + mult * (a[1] + b[1])]
          })
        strip(mat, offset(-1), offset(1))
      }),
    )
  }
  mark('PEARL', m.led, 0, 0.937, 0.0089, 6.4, plateX + 0.017, 0.0042)
  const raised = (y, z) => rear(y, z) + 0.035
  mark('RAV4', m.gloss, 0.54, 0.817, 0.006, 6.3, raised, 0.0036, 0.18)
  mark('SE', m.gloss, -0.548, 0.839, 0.0041, 6.4, raised, 0.0026, 0.22)
  mark('HYBRID', m.gloss, -0.529, 0.793, 0.00383, 6.8, raised, 0.002, 0.08)
  curve(m.blue, 0.0022, [
    [-0.454, 0.771, 0.034],
    [-0.523, 0.771, 0.033],
    [-0.609, 0.771, 0.032],
  ])

  // An uninterrupted rubber seal closes the lower glass edge.
  curve(
    m.black,
    0.003,
    symmetric([
      [0, 1.29, 0.003],
      [0.29, 1.29, 0.003],
      [0.52, 1.29, 0.004],
      [0.658, 1.29, 0.003],
      [0.712, 1.29, 0.003],
      [0.79, 1.29, 0.003],
      [0.855, 1.29, 0.003],
    ]),
  )
  // Rear glass wiper and pivot.
  oval(m.black, pt(-0.046, 1.322, 0.019), [0.022, 0.019, 0.027])
  curve(m.dark, 0.012, [
    [-0.046, 1.322, 0.032],
    [0.048, 1.352, 0.032],
    [0.157, 1.361, 0.032],
    [0.221, 1.361, 0.032],
  ])
  curve(m.black, 0.009, [
    [0.031, 1.337, 0.024],
    [0.157, 1.34, 0.024],
    [0.284, 1.343, 0.024],
    [0.437, 1.342, 0.024],
  ])

  // A continuous bumper skin rolls over the sill and returns below the diffuser.
  const outer = [
    [0, 0.664, 0.029],
    [0.19, 0.664, 0.029],
    [0.387, 0.664, 0.029],
    [0.535, 0.663, 0.028],
    [0.605, 0.662, 0.025],
    [0.645, 0.661, 0.021],
    [0.69, 0.656, 0.016],
    [0.747, 0.639, 0.01],
    [0.813, 0.585, 0.007],
    [0.87, 0.522, 0.001],
  ]
  const bumper = (y, d) =>
    outer.map(([z]) => [z, Math.min(y, at(z, outer)), d * (1 - 0.83 * (z / 0.87) ** 5)])
  loft(m.gloss, [
    outer,
    bumper(0.647, 0.039),
    bumper(0.622, 0.036),
    bumper(0.58, 0.028),
    bumper(0.535, 0.019),
    bumper(0.522, 0.02),
    bumper(0.502, 0.023),
    bumper(0.47, 0.024),
    bumper(0.438, 0.021),
    bumper(0.392, 0.019),
    bumper(0.35, 0.027),
    bumper(0.312, 0.032),
    bumper(0.279, 0.006),
  ])
  curve(m.black, 0.004, symmetric(outer))
  // Matte loading step, tapering outward to meet the gloss-black corners.
  loft(m.dark, [
    [
      [0, 0.641, 0.043],
      [0.22, 0.64, 0.043],
      [0.47, 0.641, 0.041],
      [0.567, 0.641, 0.04],
      [0.6, 0.641, 0.038],
    ],
    [
      [0, 0.608, 0.039],
      [0.22, 0.608, 0.039],
      [0.47, 0.609, 0.037],
      [0.55, 0.61, 0.036],
      [0.576, 0.614, 0.034],
    ],
    [
      [0, 0.557, 0.032],
      [0.22, 0.557, 0.032],
      [0.47, 0.559, 0.032],
      [0.522, 0.56, 0.028],
      [0.551, 0.573, 0.029],
    ],
    [
      [0, 0.546, 0.023],
      [0.22, 0.546, 0.023],
      [0.47, 0.549, 0.023],
      [0.518, 0.55, 0.021],
      [0.537, 0.558, 0.022],
    ],
  ])
  for (let i = 0; i < 3; i++) {
    const h = 0.58 + i * 0.018,
      d = 0.033 + i * 0.003
    ribbon(
      m.gloss,
      symmetric([
        [0, h, h - 0.004, d],
        [0.22, h, h - 0.004, d],
        [0.43, h, h - 0.004, d],
        [0.54, h, h - 0.004, d - 0.002],
      ]),
    )
  }
  // The silver valance bends underneath with a recessed lower diamond mesh.
  const valance = (y, d, width) =>
    [0, 0.25, 0.52, 0.72, 0.86, 0.94, 1].map((f) => [width * f, y - 0.006 * f * f, d - 0.012 * f ** 3])
  loft(m.metal, [
    valance(0.484, 0.025, 0.596),
    valance(0.476, 0.047, 0.631),
    valance(0.462, 0.054, 0.648),
    valance(0.41, 0.067, 0.69),
    valance(0.393, 0.068, 0.701),
    valance(0.356, 0.08, 0.724),
    valance(0.345, 0.081, 0.729),
    valance(0.335, 0.077, 0.704),
    valance(0.32, 0.061, 0.664),
  ])
  loft(m.black, [
    valance(0.338, 0.08, 0.698),
    valance(0.306, 0.073, 0.638),
    valance(0.284, 0.037, 0.562),
    valance(0.278, 0.003, 0.551),
  ])
  // Pearl's black 2-inch receiver, cross tube and safety-chain loops.
  box(m.dark, [2.071, 0.276, 0], [0.078, 0.08, 1.024], 0.009)
  box(m.dark, [2.158, 0.232, 0], [0.226, 0.068, 0.068], 0.006)
  box(m.gloss, [2.272, 0.232, 0], [0.018, 0.078, 0.078], 0.006)
  box(m.black, [2.282, 0.232, 0], [0.004, 0.051, 0.051], 0.002)
  both((s) =>
    line(
      m.dark,
      [
        [2.123, 0.221, 0],
        [2.14, 0.211, s * 0.063],
        [2.198, 0.21, s * 0.065],
        [2.216, 0.223, s * 0.031],
      ],
      0.007,
    ),
  )
  // Cross-hatched ribs are cut back near each outlet.
  for (let i = -24; i <= 24; i++) {
    for (const direction of [-1, 1]) {
      const z = 0.022 * i
      const edgeZ = z + 0.022 * direction
      const d = 0.08 - 0.012 * (Math.abs(z) / 0.64) ** 3
      strip(
        m.gunmetal,
        [pt(z, 0.326, d), pt(edgeZ, 0.302, d - 0.002)],
        [pt(z + 0.003, 0.326, d), pt(edgeZ + 0.003, 0.302, d - 0.002)],
      )
    }
  }
  both((s) => {
    ribbon(
      m.black,
      [
        [0.368, 0.538, 0.508, 0.027],
        [0.405, 0.542, 0.49, 0.03],
        [0.526, 0.539, 0.487, 0.029],
        [0.594, 0.536, 0.486, 0.027],
        [0.62, 0.513, 0.489, 0.025],
      ],
      s,
    )
    ribbon(
      m.ruby,
      [
        [0.389, 0.523, 0.512, 0.031],
        [0.413, 0.529, 0.499, 0.035],
        [0.52, 0.527, 0.496, 0.034],
        [0.58, 0.524, 0.495, 0.032],
        [0.603, 0.501, 0.495, 0.028],
      ],
      s,
    )
    ribbon(
      m.red,
      [
        [0.407, 0.516, 0.513, 0.037],
        [0.424, 0.518, 0.506, 0.037],
        [0.53, 0.517, 0.504, 0.036],
        [0.579, 0.511, 0.503, 0.034],
        [0.591, 0.503, 0.502, 0.033],
      ],
      s,
    )
    // Double-wall rolled stainless steel exhaust tip. The inner tube is dark
    // enough to read as a hollow outlet even without a shadow map.
    const z = 0.593 * s
    const x = rear(0.295, z) + 0.066
    const ring = (depth, r) =>
      samples(28, (t) => [
        x + depth,
        0.258 + r * Math.cos(t * Math.PI * 2),
        z + r * Math.sin(t * Math.PI * 2),
      ])
    const pipe = (mat, from, to) => strip(mat, ring(...from), ring(...to))
    pipe(m.dark, [-0.258, 0.029], [-0.12, 0.037])
    pipe(m.metal, [-0.13, 0.038], [-0.08, 0.046])
    pipe(m.metal, [-0.08, 0.046], [0.001, 0.046])
    pipe(m.metal, [0.001, 0.046], [0.004, 0.044])
    pipe(m.metal, [0.004, 0.044], [0.001, 0.04])
    pipe(m.dark, [0.001, 0.04], [-0.016, 0.039])
    pipe(m.black, [-0.016, 0.039], [-0.075, 0.035])
    pipe(m.black, [-0.025, 0.039], [-0.035, 0])
  })
}
