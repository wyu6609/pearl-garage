// Tailgate viewed from +X. Coordinates across the hatch run from +Z to -Z.
export function addRear(kit) {
  const { strip, line, box, oval, m, emblem, rear } = kit
  const point = (z, y, d = 0) => [rear(y, z) + d, y, z]

  // Each station is [lateral position, top, bottom]. Follow the curvature
  // of the underlying liftgate instead of floating flat decals over it.
  function band(material, depth, profile, sign = 1) {
    const edge = (i) => profile.map((row) => point(sign * row[0], row[i], depth))
    strip(material, edge(1), edge(2))
  }
  function crease(material, thickness, depth, path, sign = 1) {
    line(
      material,
      path.map(([z, y]) => point(sign * z, y, depth)),
      thickness,
    )
  }
  function span(material, depth, profile) {
    const other = profile
      .slice(1)
      .reverse()
      .map(([z, a, b]) => [-z, a, b])
    band(material, depth, [...other, ...profile])
  }

  // Smoked combination lamps with a hooked light guide and a split at the hatch.
  for (const s of [-1, 1]) {
    band(
      m.black,
      0.009,
      [
        [0.352, 1.202, 1.195],
        [0.384, 1.233, 1.16],
        [0.485, 1.251, 1.095],
        [0.595, 1.252, 1.088],
        [0.688, 1.255, 1.083],
        [0.76, 1.255, 1.084],
        [0.82, 1.254, 1.092],
        [0.87, 1.25, 1.1],
      ],
      s,
    )
    band(
      m.smoke,
      0.014,
      [
        [0.372, 1.203, 1.19],
        [0.4, 1.227, 1.166],
        [0.492, 1.242, 1.105],
        [0.595, 1.242, 1.1],
        [0.686, 1.245, 1.094],
        [0.75, 1.245, 1.095],
        [0.815, 1.245, 1.103],
        [0.868, 1.24, 1.109],
      ],
      s,
    )
    band(
      m.ruby,
      0.021,
      [
        [0.389, 1.207, 1.195],
        [0.427, 1.227, 1.179],
        [0.55, 1.234, 1.18],
        [0.66, 1.237, 1.178],
        [0.706, 1.237, 1.167],
        [0.758, 1.236, 1.104],
        [0.805, 1.235, 1.108],
        [0.864, 1.226, 1.157],
      ],
      s,
    )
    band(
      m.red,
      0.026,
      [
        [0.4, 1.205, 1.2],
        [0.436, 1.216, 1.195],
        [0.553, 1.22, 1.199],
        [0.661, 1.219, 1.197],
        [0.698, 1.216, 1.184],
        [0.754, 1.16, 1.115],
        [0.788, 1.115, 1.112],
      ],
      s,
    )
    band(
      m.red,
      0.026,
      [
        [0.735, 1.207, 1.202],
        [0.77, 1.212, 1.173],
        [0.81, 1.212, 1.172],
        [0.858, 1.211, 1.177],
      ],
      s,
    )
    band(
      m.metal,
      0.021,
      [
        [0.435, 1.159, 1.156],
        [0.506, 1.16, 1.129],
        [0.604, 1.158, 1.122],
        [0.654, 1.154, 1.118],
        [0.671, 1.122, 1.116],
      ],
      s,
    )
    crease(
      m.black,
      0.004,
      0.025,
      [
        [0.651, 1.284],
        [0.66, 1.235],
        [0.665, 1.179],
        [0.669, 1.122],
        [0.67, 1.089],
      ],
      s,
    )
    crease(
      m.dark,
      0.0028,
      0.004,
      [
        [0.67, 1.09],
        [0.673, 0.989],
        [0.673, 0.885],
        [0.67, 0.807],
        [0.655, 0.741],
        [0.622, 0.669],
      ],
      s,
    )
    crease(
      m.dark,
      0.0025,
      0.004,
      [
        [0.49, 1.096],
        [0.549, 1.041],
        [0.66, 1.032],
      ],
      s,
    )
  }

  span(m.gloss, 0.012, [
    [0, 1.232, 1.2],
    [0.16, 1.23, 1.198],
    [0.307, 1.227, 1.196],
    [0.352, 1.218, 1.185],
    [0.433, 1.222, 1.104],
    [0.48, 1.135, 1.084],
    [0.575, 1.106, 1.089],
    [0.66, 1.106, 1.086],
  ])
  span(m.gloss, 0.017, [
    [0, 1.21, 1.086],
    [0.16, 1.207, 1.088],
    [0.309, 1.205, 1.089],
    [0.346, 1.191, 1.087],
    [0.403, 1.14, 1.088],
    [0.438, 1.094, 1.088],
  ])
  span(m.dark, 0.021, [
    [0, 1.089, 1.064],
    [0.16, 1.09, 1.067],
    [0.306, 1.09, 1.067],
    [0.405, 1.092, 1.084],
  ])
  emblem(rear(1.154, 0) + 0.025, 1.154, 0.91, 1)

  // Broad handhold, dark registration plate, satin border and mounting bolts.
  span(m.smoke, 0.009, [
    [0, 1.058, 1.039],
    [0.15, 1.058, 1.04],
    [0.276, 1.058, 1.042],
    [0.321, 1.066, 1.062],
  ])
  const plateX = Math.max(rear(1.032, 0), rear(0.875, 0), rear(0.951, 0)) + 0.01
  box(m.dark, [plateX, 0.951, 0], [0.018, 0.168, 0.338], 0.008)
  box(m.black, [plateX + 0.01, 0.951, 0], [0.009, 0.15, 0.318], 0.004)
  for (const s of [-1, 1]) oval(m.metal, [plateX + 0.016, 1.012, s * 0.092], [0.002, 0.0043, 0.0043])

  // A small vector alphabet keeps the badges sharp without external fonts.
  const letters = {
    P: ['00 06 36 45 44 33 03'],
    E: ['46 06 00 40', '03 33'],
    A: ['00 04 16 36 44 40', '02 42'],
    R: ['00 06 36 45 44 33 03', '23 40'],
    L: ['06 00 40'],
    V: ['06 02 20 42 46'],
    4: ['16 02 42', '36 30'],
    H: ['06 00', '03 43', '46 40'],
    Y: ['06 04 23 44 46', '23 20'],
    B: ['00 06 36 45 44 33 03', '33 42 41 30 00'],
    I: ['06 46', '26 20', '00 40'],
    D: ['00 06 36 45 41 30 00'],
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
        line(mat, path, weight)
      }),
    )
  }
  mark('PEARL', m.led, 0, 0.948, 0.008, 6.8, plateX + 0.017, 0.0042)
  const raised = (y, z) => rear(y, z) + 0.006
  mark('RAV4', m.gloss, 0.53, 0.823, 0.0066, 5.9, raised, 0.0038, 0.21)
  mark('HYBRID', m.gloss, -0.53, 0.813, 0.0047, 5.8, raised, 0.0025, 0.08)
  crease(m.blue, 0.002, 0.006, [
    [-0.451, 0.786],
    [-0.517, 0.786],
    [-0.61, 0.786],
  ])

  // Rear glass wiper and pivot.
  oval(m.black, point(-0.046, 1.322, 0.019), [0.022, 0.019, 0.027])
  crease(m.dark, 0.012, 0.032, [
    [-0.046, 1.322],
    [0.048, 1.352],
    [0.157, 1.361],
    [0.221, 1.361],
  ])
  crease(m.black, 0.009, 0.024, [
    [0.031, 1.337],
    [0.157, 1.34],
    [0.284, 1.343],
    [0.437, 1.342],
  ])

  // Lower bumper, split reflectors and twin round outlets.
  span(m.gloss, 0.009, [
    [0, 0.672, 0.515],
    [0.23, 0.671, 0.516],
    [0.46, 0.672, 0.514],
    [0.57, 0.675, 0.511],
    [0.618, 0.674, 0.503],
    [0.68, 0.667, 0.479],
    [0.755, 0.649, 0.416],
    [0.823, 0.603, 0.406],
    [0.861, 0.556, 0.4],
  ])
  span(m.dark, 0.017, [
    [0, 0.636, 0.56],
    [0.22, 0.637, 0.562],
    [0.459, 0.638, 0.56],
    [0.54, 0.639, 0.564],
    [0.587, 0.64, 0.611],
    [0.598, 0.643, 0.639],
  ])
  span(m.metal, 0.018, [
    [0, 0.465, 0.298],
    [0.25, 0.463, 0.296],
    [0.46, 0.462, 0.301],
    [0.574, 0.459, 0.302],
    [0.622, 0.44, 0.315],
    [0.677, 0.382, 0.34],
    [0.689, 0.354, 0.35],
  ])
  for (const s of [-1, 1]) {
    band(
      m.black,
      0.018,
      [
        [0.373, 0.526, 0.507],
        [0.406, 0.536, 0.49],
        [0.52, 0.534, 0.487],
        [0.59, 0.53, 0.486],
        [0.614, 0.508, 0.489],
      ],
      s,
    )
    band(
      m.ruby,
      0.023,
      [
        [0.391, 0.523, 0.512],
        [0.413, 0.526, 0.499],
        [0.52, 0.525, 0.496],
        [0.58, 0.522, 0.495],
        [0.603, 0.501, 0.495],
      ],
      s,
    )
    crease(
      m.red,
      0.003,
      0.026,
      [
        [0.416, 0.515],
        [0.524, 0.513],
        [0.58, 0.509],
      ],
      s,
    )
    const x = rear(0.3, s * 0.609)
    const pipe = point(s * 0.609, 0.298, 0.02)
    oval(m.dark, [x - 0.03, 0.289, s * 0.609], [0.092, 0.052, 0.065])
    oval(m.metal, pipe, [0.034, 0.04, 0.05])
    oval(m.black, [pipe[0] + 0.014, 0.298, s * 0.609], [0.025, 0.033, 0.043])
  }
}
