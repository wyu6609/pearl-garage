// Coordinates are relative to the path, +X forward, Y up. Pose from
// travelled metres so the spokes, pedals and paws all stop with the trip.
const skin = [0xb17250, 0x824834, 0xf2ba92, 0x603729, 0xd49369, 0xf3cfaa]
const jersey = [0x18b4b0, 0xe23f38, 0x285fc5, 0xf49a29, 0x6d59ad, 0xa8ce3a, 0xde5078]
const frame = [0x327a8e, 0xee513b, 0x1a3055, 0xe8a725, 0x59afac, 0xcedaea]
const charcoal = 0x222836
const alloy = 0xa6b5bb
const white = 0xfff4dd
const cycle = Math.PI * 2
const sides = [-1, 1]

export function drawCyclist({ part, box, link, shadow, wheel }, id, travel, detail) {
  const paint = frame[id % frame.length]
  const shirt = jersey[id % jersey.length]
  const face = skin[(id * 5 + Math.floor(id / 3)) % skin.length]
  const helmet = id % 3 === 0 ? white : id % 3 === 1 ? 0xffc438 : charcoal
  const rim = 0.315
  const axle = 0.343
  const spin = id - travel / axle
  const crank = id - (travel * cycle) / (4.05 + (id % 4) * 0.22)
  const swing = Math.sin(crank)
  const lift = Math.cos(crank)
  const rock = 0.019 * swing
  shadow(0, 0, 0.97, 0.19)
  for (const side of sides) {
    const hub = 0.535 * side
    wheel(hub, axle, 0, rim)
    if (detail) {
      for (let i = 0; i < 4; i++) {
        const angle = spin + (i * Math.PI) / 4
        const x = rim * Math.cos(angle)
        const y = rim * Math.sin(angle)
        link(alloy, hub - x, axle - y, 0, hub + x, axle + y, 0, 0.006)
        if (!i) part(0xffbf4d, hub + x * 0.76, axle + y * 0.76, 0, 0.032, 0.014, 0.013, angle)
      }
      part(0x778392, hub, axle, 0, 0.04, 0.04, 0.067)
    }
  }
  // A diamond frame with a tilted fork and a separate handlebar.
  link(paint, -0.535, axle, 0, -0.105, 0.31, 0, 0.024)
  link(paint, -0.535, axle, 0, -0.215, 0.81, 0, 0.022)
  link(paint, -0.105, 0.31, 0, -0.245, 0.96, 0, 0.033)
  link(paint, -0.105, 0.31, 0, 0.416, 0.702, 0, 0.042)
  link(paint, -0.215, 0.81, 0, 0.38, 0.83, 0, 0.031)
  link(charcoal, 0.535, axle, 0, 0.365, 0.9, 0, 0.033)
  link(alloy, 0.365, 0.9, 0, 0.446, 0.966, 0, 0.025)
  link(charcoal, 0.446, 0.966, -0.285, 0.446, 0.966, 0.285, 0.023)
  part(charcoal, -0.224, 0.96, 0, 0.147, 0.043, 0.09)
  if (detail) {
    part(charcoal, -0.105, 0.31, 0.062, 0.094, 0.094, 0.023)
    link(charcoal, -0.535, 0.304, 0.062, -0.105, 0.223, 0.062, 0.011)
    part(0xff3c24, -0.318, 0.914, 0, 0.035, 0.024, 0.03)
    box(white, 0.447, 0.837, 0, 0.041, 0.027, 0.032)
  }

  const hip = 1.02 + 0.009 * Math.cos(2 * crank)
  const shoulder = hip + 0.384
  part(charcoal, -0.217, hip, 0, 0.156, 0.131, 0.185)
  part(shirt, -0.045, hip + 0.225, rock, 0.179, 0.342, 0.239, -0.685)
  link(face, 0.1, shoulder, rock, 0.195, shoulder + 0.126, rock, 0.086)
  part(face, 0.221, shoulder + 0.166, rock, 0.127, 0.16, 0.122)
  part(helmet, 0.189, shoulder + 0.268, rock, 0.182, 0.119, 0.156, -0.134)
  if (detail) {
    part(0x18344a, 0.296, shoulder + 0.18, rock, 0.078, 0.036, 0.122, -0.163)
    part(charcoal, 0.321, shoulder + 0.22, rock, 0.114, 0.021, 0.111, -0.125)
    for (const side of sides)
      part(0x364250, 0.193, shoulder + 0.351, rock + side * 0.067, 0.098, 0.018, 0.02, -0.067)
    if (id % 3) {
      part(0x354959, -0.23, hip + 0.338, rock, 0.129, 0.234, 0.182, -0.582)
      part(0xe7c053, -0.287, hip + 0.316, rock, 0.109, 0.037, 0.186, -0.582)
    } else part(white, -0.108, hip + 0.152, rock, 0.18, 0.055, 0.237, -0.685)
  }
  for (const side of sides) {
    const z = side * 0.121
    const px = -0.105 + 0.169 * lift * side
    const py = 0.31 + 0.169 * swing * side
    const footX = px - 0.089
    const footY = py + 0.085
    // Two equal leg segments meeting in front of the hip-ankle line.
    const dx = footX + 0.218
    const dy = hip - footY
    const bend = Math.sqrt(Math.max(0, 0.43 ** 2 / (dx * dx + dy * dy) - 0.25))
    const kneeX = -0.218 + dx / 2 + dy * bend
    const kneeY = hip - dy / 2 + dx * bend
    link(charcoal, -0.218, hip, z, kneeX, kneeY, z, 0.105)
    link(id % 4 ? face : charcoal, kneeX, kneeY, z, footX, footY, z, 0.068)
    part(white, px - 0.033, py + 0.053, z, 0.138, 0.058, 0.063, -0.057)
    const elbow = 0.21 + side * 0.014
    link(shirt, 0.081, shoulder, side * 0.187 + rock, elbow, 1.132, side * 0.237, 0.081)
    link(face, elbow, 1.132, side * 0.237, 0.446, 0.966, side * 0.252, 0.059)
    if (detail) {
      link(alloy, -0.105, 0.31, z * 0.69, px, py, z * 0.69, 0.019)
      box(charcoal, px, py, z, 0.051, 0.016, 0.062)
      part(white, elbow - 0.025, 1.182, side * 0.229, 0.085, 0.035, 0.087, 0.418)
      part(charcoal, 0.446, 0.974, side * 0.252, 0.069, 0.052, 0.061)
    }
  }
}

// Height, leg length, coat, marking, muzzle and ear style.
const dogs = [
  [1.18, 0.415, 0xd7994d, 0xffdf99, 0xffe3b4, false],
  [0.85, 0.266, 0xc6602b, 0xffebcc, 0xfff1dd, true],
  [1.07, 0.399, 0x302d31, 0x775442, 0x775442, false],
  [0.72, 0.352, 0xfff2da, 0x603d33, 0xffedd9, false],
  [1.17, 0.449, 0x636e78, 0xe5ebea, 0xf9fbfb, true],
]

export function drawDog({ part, link, shadow }, id, travel, detail) {
  const [size, leg, coat, marking, muzzle, pointed] = dogs[id % dogs.length]
  const collar = jersey[(id + 3) % jersey.length]
  const phase = (travel * cycle) / (2.8 * size * leg) + id
  const gait = Math.sin(phase)
  const sideSwing = Math.cos(phase)
  const y = leg + 0.015 * Math.cos(2 * phase)
  const x = 1.25 + 0.048 * Math.sin(phase * 0.28)
  const z = 0.37 + 0.047 * Math.cos(phase * 0.37)
  const neck = y + 0.153
  const head = neck + 0.104 + 0.018 * gait
  const black = 0x221f25
  shadow(x, z, 0.479 * size, 0.202 * size)
  part(coat, x, size * y, z, 0.378 * size, 0.167 * size, 0.154 * size)
  link(coat, x + 0.16 * size, size * y, z, x + 0.343 * size, size * head, z, 0.146 * size)
  part(collar, x + 0.276 * size, neck * size, z, 0.153 * size, 0.041 * size, 0.146 * size, -0.562)
  part(coat, x + 0.376 * size, size * head, z, 0.153 * size, 0.15 * size, 0.146 * size)
  part(muzzle, x + 0.49 * size, size * (head - 0.034), z, 0.116 * size, 0.079 * size, 0.093 * size)
  part(black, x + 0.598 * size, size * (head - 0.006), z, 0.04 * size, 0.035 * size, 0.05 * size)
  // Slight slack to the collar. The handler's hand is held in this pose.
  const sag = 0.48 + (neck * size - 0.45) * 0.44
  link(black, 0.26, 1.03, 0.22, 0.826, sag, z - 0.04, 0.012)
  link(black, 0.826, sag, z - 0.04, x + 0.204 * size, (neck + 0.092) * size, z, 0.012)
  const wag = 0.164 * Math.sin(phase * 0.67)
  const tailY = y + (pointed ? 0.271 : 0.154) + 0.076 * gait
  link(
    coat,
    x - size * 0.262,
    y * size,
    z,
    x - size * 0.53,
    tailY * size,
    z + size * wag,
    size * 0.055,
  )
  if (detail) {
    part(marking, x + size * 0.225, size * y, z, 0.129 * size, 0.155 * size, 0.152 * size)
    part(
      0xec736f,
      x + 0.534 * size,
      (head - 0.133) * size,
      z,
      0.045 * size,
      0.066 * size,
      0.046 * size,
    )
    link(
      marking,
      x - size * 0.53,
      tailY * size,
      z + size * wag,
      x - size * (pointed ? 0.48 : 0.658),
      (tailY + 0.113) * size,
      z + size * wag,
      size * 0.048,
    )
  }
  for (const side of sides) {
    const earY = pointed ? head + 0.14 : head - 0.02
    part(
      pointed ? coat : marking,
      x + 0.304 * size,
      size * earY,
      z + side * 0.12 * size,
      0.068 * size,
      0.108 * size,
      0.05 * size,
      pointed ? 0.21 : -0.33,
    )
    if (detail)
      part(
        black,
        x + 0.461 * size,
        size * (head + 0.039),
        z + 0.106 * side * size,
        0.021 * size,
        0.024 * size,
        0.02 * size,
      )
    // A trot alternates diagonal pairs, with a short lift in the swing phase.
    for (const end of sides) {
      const lateral = z + side * 0.087 * size
      const origin = x + end * 0.202 * size
      const toe = origin + gait * side * end * 0.41 * size * leg
      const lift = (0.045 + 0.092 * Math.max(0, sideSwing * side * end)) * size
      if (!detail) {
        link(coat, origin, y * size, lateral, toe, lift, lateral, 0.047 * size)
        continue
      }
      const knee = (toe + origin) / 2 - end * 0.037 * size
      const kneeY = (y * size + lift) * 0.5
      link(coat, origin, y * size, lateral, knee, kneeY, lateral, 0.076 * size)
      link(coat, knee, kneeY, lateral, toe, lift, lateral, 0.043 * size)
      part(muzzle, toe + 0.023 * size, lift, lateral, 0.07 * size, 0.045 * size, 0.049 * size)
    }
  }
}
