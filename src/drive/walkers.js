// Identity comes from the pedestrian, not the frame, camera or district.
// A mix of large, readable color blocks and smaller details survives the
// jump between a passing view from the highway and a stopped car.
const coats = [
  0xe19935, 0x1e6874, 0xc94f3e, 0x445679, 0xebe2ce, 0xa53166, 0x257d65, 0x778da9, 0x444151,
  0x3874be, 0xda705e, 0x845eaa, 0x97b956, 0x252d3d, 0xf4be8c, 0x267683,
]
const bottoms = [0x293348, 0x252332, 0x527ca0, 0x745e4d, 0xbfa686, 0x43606e, 0x414045, 0x783c3c]
const skinTones = [0x713d2b, 0xae6341, 0xe3a879, 0xf4c094, 0xd78e5b, 0x915737, 0xf2ceb4, 0xbf8059]
const hairColors = [0x261c1d, 0x493028, 0x201e24, 0x734636, 0x171925, 0xba8550, 0xd4a96f, 0x513930]
const ink = 0x222736
const cream = 0xfff2d6

function identity(id) {
  let n = Math.imul(id + 71, 0x9e3779b1)
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  return (n ^ (n >>> 15)) >>> 0
}

// +X points forward. Phase is one full gait cycle, with the left and
// right feet landing half a cycle apart. Use the same skeleton at both
// levels of detail so that approaching someone never changes their pose.
export function drawWalker(kit, id, phase, style, wet, detail) {
  const { part, box, link, shadow } = kit
  const seed = identity(id)
  const jog = style === 'jog'
  const still = style === 'stand'
  const leash = style === 'dog'
  const child = !leash && !jog && id % 13 === 3
  const senior = !child && !jog && id % 9 === 5
  const umbrella = wet && !leash && !jog && (seed & 3) !== 0
  const coat = coats[seed & 15]
  const pants = bottoms[(seed >>> 4) & 7]
  const skin = skinTones[(seed >>> 7) & 7]
  const hair = senior ? 0xb9b5ae : hairColors[(seed >>> 10) & 7]
  const shoes = seed & 128 ? 0xf2ecdf : 0x2b2d3c
  const accent = seed & 16 ? cream : ink
  const fabric = (seed >>> 13) & 3
  const cut = (seed >>> 15) & 7
  const cargo = (seed >>> 18) & 7
  const shorts = jog || child || cargo === 3
  const cap = cut === 3 || jog
  const bagColor = coats[(seed + 5) & 15]
  const h = child ? 0.69 + 0.02 * (seed % 5) : 0.91 + 0.01 * ((seed >>> 22) % 17)
  const w = h * (jog ? 0.93 : 0.89 + 0.03 * ((seed >>> 27) % 10))
  const size = child ? h * 1.16 : h
  const phase0 = phase / (2 * Math.PI)
  const fraction = phase0 - Math.floor(phase0)
  const cycle = Math.sin(phase)
  const bounce = still
    ? 0.003 * cycle
    : -(jog ? 0.048 : 0.023) * Math.cos(2 * phase - (jog ? 2 : 0.48))
  const hip = (0.892 + bounce) * h
  const lean = jog ? 0.126 : senior ? 0.079 : 0.036
  const chest = hip + 0.3 * h
  const headX = (lean + 0.028) * h
  const headY = hip + 0.691 * h
  const shoulderY = hip + 0.49 * h

  shadow(0, 0, 0.46 * h, 0.305 * w)
  part(coat, lean * h * 0.49, chest, 0, 0.174 * w, 0.362 * h, 0.23 * w, -lean)
  part(skin, headX, headY, 0, 0.137 * size, 0.17 * size, 0.12 * size)
  part(
    hair,
    headX - 0.038 * size,
    headY + 0.071 * size,
    0,
    0.142 * size,
    0.134 * size,
    0.133 * size,
  )
  if (detail) {
    part(pants, 0, hip + 0.015 * h, 0, 0.15 * w, 0.134 * h, 0.197 * w)
    part(skin, headX - 0.028 * h, hip + 0.566 * h, 0, 0.081 * size, 0.135 * h, 0.083 * size)
    // Banding follows the slope of the torso. Vary jersey stripes,
    // belted coats, contrast yokes and scarves.
    const stripe = (dy, thickness, depth, width) =>
      part(
        accent,
        lean * h * (0.49 + dy),
        chest + dy * h,
        0,
        depth * w,
        thickness * h,
        width * w,
        -lean,
      )
    if (fabric === 0 || jog) {
      stripe(0.066, 0.035, 0.188, 0.241)
      stripe(-0.024, 0.023, 0.192, 0.244)
    } else if (fabric === 1) {
      stripe(-0.173, 0.024, 0.159, 0.218)
      box(0xc59f67, 0.17 * w, hip + 0.127 * h, 0, 0.011, 0.022, 0.028)
    } else if (fabric === 2) {
      part(bagColor, lean * h, hip + 0.535 * h, 0, 0.162 * w, 0.079 * h, 0.195 * w)
      box(
        bagColor,
        0.175 * w + 0.56 * lean * h,
        chest + 0.089 * h,
        0.062 * w,
        0.025 * w,
        0.164 * h,
        0.042 * w,
        -lean,
      )
    } else stripe(0.174, 0.069, 0.165, 0.229)
    // Short, long, curly and tied-back hairstyles, caps and shades.
    if (cap) {
      part(bagColor, headX, headY + 0.123 * size, 0, 0.155 * size, 0.093 * size, 0.147 * size)
      part(
        bagColor,
        headX + 0.125 * size,
        headY + 0.077 * size,
        0,
        0.127 * size,
        0.022 * size,
        0.147 * size,
      )
    } else if (cut === 0) {
      part(
        hair,
        headX - 0.108 * size,
        headY - 0.094 * size,
        0,
        0.101 * size,
        0.215 * size,
        0.155 * size,
      )
    } else if (cut === 1 || cut === 2) {
      part(
        hair,
        headX - 0.144 * size,
        headY + 0.079 * size,
        0,
        0.104 * size,
        0.109 * size,
        0.093 * size,
      )
      if (cut === 1)
        part(
          hair,
          headX - 0.202 * size,
          headY - 0.052 * size,
          0,
          0.06 * size,
          0.156 * size,
          0.068 * size,
          -0.24 + 0.14 * cycle,
        )
    } else if (cut === 4) {
      part(
        hair,
        headX - 0.043 * size,
        headY + 0.093 * size,
        0,
        0.183 * size,
        0.173 * size,
        0.184 * size,
      )
    }
    part(
      skin,
      headX + 0.12 * size,
      headY - 0.028 * size,
      0,
      0.037 * size,
      0.034 * size,
      0.025 * size,
    )
    if (cut === 5 && !child)
      part(
        hair,
        headX + 0.055 * size,
        headY - 0.113 * size,
        0,
        0.092 * size,
        0.074 * size,
        0.106 * size,
      )
    if (seed & 64 && !wet) {
      box(
        ink,
        headX + 0.116 * size,
        headY + 0.01 * size,
        0,
        0.024 * size,
        0.032 * size,
        0.12 * size,
      )
    } else {
      for (let i = -1; i <= 1; i += 2)
        part(
          ink,
          headX + 0.122 * size,
          headY + 0.009 * size,
          i * 0.05 * size,
          0.014 * size,
          0.015 * size,
          0.014 * size,
        )
    }
  }

  const pack = child || (!jog && cargo < 2)
  if (pack) {
    part(bagColor, -0.156 * w, chest + 0.023 * h, 0, 0.13 * w, 0.258 * h, 0.192 * w, -0.11)
    if (detail) {
      box(ink, -0.244 * w, chest - 0.058 * h, 0, 0.034 * w, 0.076 * h, 0.127 * w)
      for (let i = -1; i <= 1; i += 2)
        link(
          bagColor,
          lean * h,
          shoulderY + 0.04 * h,
          0.145 * w * i,
          0.142 * w + lean * h,
          chest,
          0.142 * w * i,
          0.031 * w,
        )
    }
  }

  const stance = jog ? 0.36 : 0.56
  const length = jog ? 0.37 : senior ? 0.235 : 0.315
  for (let side = -1; side <= 1; side += 2) {
    const t = (fraction + (side === 1 ? 0.5 : 0)) % 1
    // Plant the shoe for the stance interval, then swing the ankle
    // through with a lifted heel and a bent knee.
    const u = Math.max(0, (t - stance) / (1 - stance))
    const swing = Math.sin(Math.PI * u)
    const foot =
      h *
      (still
        ? side * 0.079
        : length * (u === 0 ? 1 - (2 * t) / stance : 2 * u * u * (3 - 2 * u) - 1))
    const lift = h * (0.092 + (still ? 0 : swing * (jog ? 0.303 : 0.126) * (1.41 - 0.82 * u)))
    const pitch = still ? 0 : swing * (u - 0.64) * (jog ? 1.75 : 0.85)
    const z = side * (still ? 0.125 : 0.093) * w
    const reach = Math.hypot(foot, hip - lift)
    const bend = Math.sqrt(Math.max(0, (0.424 * h) ** 2 - 0.25 * reach * reach)) / reach
    const kneeX = foot * 0.5 + bend * (hip - lift)
    const kneeY = (hip + lift) * 0.5 + bend * foot
    link(pants, 0, hip, z, kneeX, kneeY, z, 0.106 * w)
    link(shorts ? skin : pants, kneeX, kneeY, z, foot, lift, z, 0.077 * w)
    part(shoes, foot + 0.049 * h, lift - 0.024 * h, z, 0.158 * h, 0.067 * h, 0.077 * w, pitch)
    if (detail) {
      part(shorts ? skin : pants, kneeX, kneeY, z, 0.085 * w, 0.086 * h, 0.082 * w)
      box(
        shoes === 0xf2ecdf ? 0x877d73 : cream,
        foot + 0.049 * h,
        lift - 0.074 * h,
        z,
        0.129 * h,
        0.015 * h,
        0.067 * w,
        pitch,
      )
      if (shorts)
        link(
          cream,
          foot,
          lift,
          z,
          foot * 0.71 + kneeX * 0.29,
          lift * 0.71 + kneeY * 0.29,
          z,
          0.068 * w,
        )
    }

    const drink = still && side === 1 && !umbrella && (child || cargo === 3 || cargo === 6)
    const holding = side === 1 && (leash || umbrella || drink)
    const armZ = side * w * 0.226
    const armSwing = still ? 0.012 * cycle * side : -foot
    const elbowX = holding ? 0.075 * h : (jog ? -0.079 : -0.028) * h + armSwing * 0.46
    const elbowY = hip + (jog ? 0.285 : 0.222) * h + armSwing * armSwing * 0.21
    const handX = holding ? (leash ? 0.26 : 0.275 * h) : (jog ? 0.19 : 0.073) * h + armSwing * 0.76
    const handY = holding
      ? leash
        ? 1.03
        : hip + 0.38 * h
      : hip + (jog ? 0.366 : -0.017) * h + armSwing * (jog ? 0.33 : armSwing)
    const handZ = holding && leash ? 0.22 : armZ
    link(coat, lean * h, shoulderY, armZ * 0.85, elbowX, elbowY, armZ, 0.083 * w)
    link(shorts ? skin : coat, elbowX, elbowY, armZ, handX, handY, handZ, 0.064 * w)
    part(skin, handX, handY, handZ, 0.059 * w, 0.078 * h, 0.057 * w)
    if (detail) {
      part(coat, lean * h, shoulderY, armZ * 0.82, 0.094 * w, 0.092 * h, 0.09 * w)
      if (fabric === 0) part(accent, elbowX, elbowY, armZ, 0.081 * w, 0.032 * h, 0.081 * w)
      if (drink) {
        const x = handX + 0.048 * h
        part(bagColor, x, handY + 0.029 * h, handZ, 0.062 * h, 0.11 * h, 0.062 * h)
        part(cream, x, handY + 0.116 * h, handZ, 0.063 * h, 0.012 * h, 0.063 * h)
        link(cream, x, handY + 0.12 * h, handZ, x - 0.026 * h, handY + 0.178 * h, handZ, 0.007 * h)
      }
      if (!pack && cargo === 5 && !jog && side === -1) {
        const bagZ = armZ - 0.067 * w
        box(bagColor, handX, handY - 0.263 * h, bagZ, 0.142 * h, 0.148 * h, 0.069 * w)
        for (let j = -1; j <= 1; j += 2)
          link(cream, handX, handY, armZ, handX + 0.085 * j * h, handY - 0.129 * h, bagZ, 0.011 * h)
      }
    }
  }

  if (umbrella) {
    const canopy = hip + 1.125 * h
    link(ink, 0.275 * h, hip + 0.33 * h, 0.226 * w, 0.116 * h, canopy, 0, 0.014)
    part(bagColor, 0.116 * h, canopy, 0, 0.668 * h, 0.195 * h, 0.668 * h)
    if (detail) {
      part(accent, 0.116 * h, canopy - 0.06 * h, 0, 0.676 * h, 0.061 * h, 0.676 * h)
      part(ink, 0.116 * h, canopy + 0.195 * h, 0, 0.029, 0.048, 0.029)
    }
  }
}
