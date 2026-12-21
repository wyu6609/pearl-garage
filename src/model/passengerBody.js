import * as T from 'three'
import { makeShoe } from './footwell.js'

const { PI, sin, cos, abs } = Math
const { lerp, smoothstep } = T.MathUtils
// Metres, sole to crown in the upright rest pose. The hair mesh extends
// 121 mm above the head origin. Keep the seat height independent of stature.
export const passengerHeight = 64 * 0.0254
export const upperScale = 0.964
const neckHeight = 0.531
export const standingHip = passengerHeight - upperScale * (neckHeight + 0.086 + 0.121)
export const thighLength = 0.429
export const shinLength = standingHip - 0.071 - thighLength

const tau = PI * 2
const skin = 0xeab599
const pearl = 0xfaf3e3
const thread = 0xb59579

// The same repeating rose print is cut along two different grain lines.
// Paint in sRGB so the pale fabric keeps its colour under the garage lights.
function rosePrint() {
  const n = 256
  const data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const a = (tau * (i % n)) / n,
      b = (tau * Math.floor(i / n)) / n
    const wash =
      0.5 +
      0.18 * sin(2 * a + b + sin(3 * b)) +
      0.21 * cos(a - b + sin(2 * a)) +
      0.12 * cos(3 * b - 4 * a) +
      0.04 * sin(11 * a + 7 * b)
    const flax = 5 * sin(i * 3.11)
    data.set([231 - wash * 101 + flax, 205 - wash * 34 + flax, 186 - wash * 61 + flax, 255], 4 * i)
  }
  function stroke(x, y, w, h, angle, rgb, alpha) {
    const c = cos(angle),
      s = sin(angle)
    const r = Math.ceil(Math.max(w, h))
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++) {
        const u = (i * c + j * s) / w,
          v = (j * c - i * s) / h
        const a = alpha * (1 - smoothstep(u * u + v * v, 0.23, 1))
        if (!a) continue
        const k = 4 * (((Math.round(y + j) + n) % n) * n + ((Math.round(x + i) + n) % n))
        for (let m = 0; m < 3; m++) data[k + m] = lerp(data[k + m], rgb[m], a)
      }
  }
  for (const [x, y, r, a] of [
    [44, 43, 30, 0.8],
    [176, 145, 36, 2.7],
    [60, 208, 18, -1.4],
    [240, 92, 14, 2.1],
    [139, 15, 17, 3.8],
  ]) {
    for (let j = 0; j < 6; j++) {
      const angle = a + j * 1.29 + 0.42 * sin(j)
      const px = x + 1.43 * r * cos(angle),
        py = y + 1.43 * r * sin(angle)
      const tilt = angle + 0.48 * sin(j)
      stroke(px, py, r * 1.22, r * 0.42, tilt, j % 2 ? [66, 115, 78] : [107, 140, 85], 0.68)
      stroke(px, py, r * 0.83, r * 0.06, tilt, [206, 220, 150], 0.53)
    }
    stroke(x, y, r * 1.19, r * 1.15, 0, [192, 98, 122], 0.72)
    for (let j = 0; j < 17; j++) {
      const angle = a + j * 2.4,
        rad = r * (1 - j * 0.055)
      const px = x + 0.69 * rad * cos(angle),
        py = y + 0.69 * rad * sin(angle)
      stroke(px, py, rad * 0.49, rad * 0.86, angle, [169, 78, 97], 0.77)
      stroke(
        px + 0.17 * rad * cos(angle),
        py + 0.17 * rad * sin(angle),
        rad * 0.39,
        rad * 0.81,
        angle,
        j % 2 ? [255, 217, 208] : [255, 176, 194],
        0.95,
      )
    }
  }
  const texture = new T.DataTexture(data, n, n)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

// Body sections in millimetres, one indexed mesh per joint. The origin of
// each moving part is its anatomical hinge, not the centre of its geometry.
function shape(material, draw) {
  const vertices = [],
    colors = [],
    indices = [],
    uv = []
  const tint = new T.Color()
  function patch(color, n, m, sample) {
    const offset = vertices.length / 3
    tint.setHex(color)
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) {
        const [x, y, z, k = 1, u = i / n, v = j / m] = sample(i / n, j / m)
        vertices.push(x * 0.001, y * 0.001, z * 0.001)
        colors.push(tint.r * k, tint.g * k, tint.b * k)
        uv.push(u, v)
        if (i < n && j < m) {
          const a = offset + j * (n + 1) + i
          indices.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1)
        }
      }
    return offset
  }
  function loft(rows, color = skin, n = 20) {
    return patch(color, n, rows.length - 1, (u, v) => {
      const [y, d, w, x = 0, z = 0, k = 1] = rows[Math.round(v * (rows.length - 1))]
      return [x - d * cos(tau * u), y, z + w * sin(tau * u), k]
    })
  }
  function piping(color, points, radius) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    const n = points.length * 3
    const frames = path.computeFrenetFrames(n, false)
    const centers = path.getSpacedPoints(n)
    return patch(color, 6, n, (u, v) => {
      const i = Math.round(v * n)
      return centers[i]
        .clone()
        .addScaledVector(frames.normals[i], radius * cos(tau * u))
        .addScaledVector(frames.binormals[i], radius * sin(tau * u))
        .toArray()
    })
  }
  draw(loft, patch, piping)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  if (material.map) geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return new T.Mesh(geometry, material)
}

// Fit the skin, ribbons, bodice and belt with the same cross-sections.
// Blend from the waist into a shorter torso and slope the collarbone
// down to each arm socket, leaving the base of the neck undistorted.
function torsoSection(x, y, z) {
  const upper = smoothstep(y, 0.1, 0.45)
  const collar = smoothstep(y, 0.354, 0.51)
  const slope = smoothstep(abs(z), 0.038, 0.188)
  const waist = 1 - smoothstep(y, 0.196, 0.355)
  const width =
    0.955 - 0.065 * upper - 0.045 * collar * slope - 0.054 * waist * smoothstep(y, 0.065, 0.17)
  return [
    x * (0.964 - 0.034 * upper),
    y - (0.555 - neckHeight) * upper - 0.033 * collar * slope,
    z * width,
  ]
}

function fitTorso(mesh) {
  const { position } = mesh.geometry.attributes
  for (let i = 0; i < position.count; i++) {
    position.setXYZ(i, ...torsoSection(position.getX(i), position.getY(i), position.getZ(i)))
  }
  mesh.geometry.computeVertexNormals()
  return mesh
}

function shoulders(loft, patch, piping) {
  loft(
    [
      [223, 70, 100],
      [285, 74, 122],
      [339, 79, 134],
      [366, 83, 138],
      [394, 85, 138],
      [420, 84, 139],
      [452, 77, 151],
      [474, 68, 165],
      [490, 59, 170],
      [502, 55, 166],
      [510, 51, 154],
      [516, 47, 135],
      [521, 45, 111],
      [527, 43, 82],
      [531, 42, 66],
      [538, 41, 51],
      [555, 40, 43, 0, 0, 0.9],
      [592, 41, 40, 0, 0, 0.76],
      [631, 43, 39, 0, 0, 0.68],
    ],
    skin,
    36,
  )
  for (const s of [-1, 1]) {
    // Narrow shoulder tape and crossed halter ribbons.
    const strap = [
      [-76, 393, 99 * s],
      [-62, 434, 106 * s],
      [-57, 470, 110 * s],
      [-43, 502, 115 * s],
      [-19, 517, 117 * s],
      [4, 521, 118 * s],
      [30, 513, 118 * s],
      [49, 494, 120 * s],
      [57, 463, 115 * s],
      [65, 419, 101 * s],
      [69, 362, 96 * s],
    ]
    const ribbon = [
      [-78, 390, 99 * s],
      [-75, 433, 83 * s],
      [-78, 466, 45 * s],
      [-68 - 2 * s, 493, 0],
      [-52, 515, -35 * s],
      [-28, 531, -54 * s],
      [15, 537, -51 * s],
      [52, 523, -42 * s],
      [59, 510, 0],
    ]
    piping(0xc79896, strap, 4.1)
    piping(0xa6b693, ribbon, 4)
    piping(
      pearl,
      ribbon.map(([x, y, z]) => [x - 2.5, y + 1.5, z]),
      1.3,
    )
    piping(
      0xe5c890,
      [
        [-60, 515, 23 * s],
        [-58, 509, 49 * s],
        [-52, 505, 80 * s],
        [-49, 499, 103 * s],
      ],
      1.7,
    )
  }
}

function bodice(loft, patch) {
  const ribs = [
    [50, 110, 160, 0],
    [116, 90, 134, 0],
    [167, 81, 119, 0],
    [224, 86, 121, 0],
    [280, 92, 130, -2],
    [322, 103, 138, -8],
    [355, 109, 142, -13],
    [381, 103, 140, -10],
    [407, 90, 138, -6],
    [430, 87, 136, -5],
  ]
  patch(0xffffff, 64, 54, (u, v) => {
    const a = (u - 0.5) * tau,
      c = cos(a),
      s = sin(a)
    const y = lerp(76, 362 + 26 * c + 24 * sin(2 * a) ** 2 * Math.max(0, c), v)
    const i = ribs.findIndex((row) => row[0] >= y)
    const j = Math.max(0, i - 1)
    const t = i > 0 ? (y - ribs[j][0]) / (ribs[i][0] - ribs[j][0]) : 0
    const at = (k) => lerp(ribs[j][k], ribs[i][k], t)
    const crease = sin(0.21 * y + 3 * s + sin(2 * a)) * (1 - smoothstep(y, 196, 342))
    const seam = Math.exp(-((Math.abs(a) - 0.61) ** 2) * 850) + Math.exp(-a * a * 1400)
    const fold =
      2.2 * crease +
      1.6 * seam +
      2 * smoothstep(v, 0.967, 1) +
      1.5 * sin(0.37 * y - 5 * c) * smoothstep(v, 0.68, 0.9) * Math.max(c, 0)
    const tint = 1 + 0.096 * crease - 0.22 * seam + 0.12 * smoothstep(v, 0.943, 1)
    return [at(3) - (at(1) + fold) * c, y, (at(2) + fold) * s, tint, u * 2, y / 425]
  })
}

function fingers(loft, patch, piping, thumb) {
  loft([
    [24, 3, 3],
    [14, 16, 21],
    [0, 17, 23],
    [-21, 16, 30],
    [-48, 15, 35],
    [-72, 13, 36],
    [-84, 10, 33],
    [-90, 1, 22],
  ])
  for (const [z, dz, l, r] of [
    [-24, -4, 67, 8],
    [-8, 0, 74, 8],
    [8, 2, 68, 7.7],
    [23, 6, 54, 7],
  ]) {
    loft(
      [
        [-69, r, r, 0, z],
        [-87, r, r, 0, z],
        [-85 - l * 0.43, r * 0.85, r * 0.96, 2, z + dz * 0.4],
        [-85 - l * 0.71, r * 0.81, r * 0.88, 6, z + dz * 0.7],
        [-82 - l, r * 0.74, r * 0.8, 11, z + dz],
        [-85 - l, 0, 0, 12, z + dz],
      ],
      skin,
      8,
    )
  }
  thumb.start = loft(
    [
      [-12, 1, 1, 2, -17],
      [-28, 14, 14, 6, -24],
      [-44, 13, 14, 12, -34],
      [-64, 10, 10, 19, -43],
      [-79, 8, 8, 25, -46],
      [-84, 0, 0, 27, -46],
    ],
    skin,
    12,
  )
  thumb.end = piping(
    thread,
    Array.from({ length: 13 }, (_, j) => [19 * cos((j * PI) / 6), 5, 25 * sin((j * PI) / 6)]),
    1.8,
  )
}

function handShape(material) {
  const thumb = {}
  const hand = shape(material, (...parts) => fingers(...parts, thumb))
  const pos = hand.geometry.attributes.position
  const hold = pos.clone()
  for (let i = 0; i < pos.count; i++) {
    const d = -pos.getY(i) - 0.076
    if (d <= 0) continue
    const angle = d / 0.025
    hold.setXYZ(
      i,
      pos.getX(i) + 0.025 * (1 - cos(angle)),
      -0.076 - 0.025 * sin(angle),
      pos.getZ(i) * 0.9,
    )
  }
  // A second grip wraps the fingertips around the far edge of the case.
  // The thumb has a separate travel so it can drag and release the feed.
  const cradle = pos.clone(),
    swipe = pos.clone()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    if (i >= thumb.start && i < thumb.end) {
      const reach = smoothstep(-y, 0.019, 0.08)
      cradle.setXYZ(i, x + 0.01 * reach, y - 0.012 * reach, z + 0.004 * reach)
      swipe.setXYZ(i, x - 0.001 * reach, y - 0.016 * reach, z - 0.019 * reach)
    } else if (y < -0.085) {
      const bend = smoothstep(-y, 0.106, 0.158)
      cradle.setXYZ(i, x + 0.004 * bend, y + 0.012 * bend, z)
    }
  }
  hand.geometry.morphAttributes.position = [hold, cradle, swipe]
  hand.updateMorphTargets()
  return hand
}

function sneaker(material) {
  // Keep the existing shoe's sculpted toe, ventilation and criss-cross
  // laces but use a low white leather upper with a gum rubber outsole.
  const shoe = makeShoe(material)
  const attr = shoe.geometry.attributes.color
  const palette = new Map(
    [
      [0x141518, 0xb5a18d],
      [0xb7b6b0, 0xf3efe5],
      [0x2b2f36, 0xfbfafa],
      [0x17191e, 0xdddde2],
      [0x737882, 0xfffefe],
    ].map(([a, b]) => [a, new T.Color(b)]),
  )
  const color = new T.Color()
  for (let i = 0; i < attr.count; i++) {
    const key = color.fromBufferAttribute(attr, i).getHex()
    const c = palette.get(key)
    if (c) attr.setXYZ(i, c.r, c.g, c.b)
  }
  shoe.geometry.scale(0.94, 0.9, 0.92).translate(0.053, -0.071, 0)
  return shoe
}

// Profile in spine space. The outside shoulder feeds the webbing across
// her chest to the inboard buckle and a second strand across her lap.
function seatBelt() {
  const material = new T.MeshStandardMaterial({
    color: 0x26272c,
    roughness: 0.92,
    side: T.DoubleSide,
  })
  const paths = [
    [
      [70, 432, -212],
      [27, 512, -174],
      [0, 526, -143],
      [-52, 496, -114],
      [-82, 457, -92],
      [-108, 412, -67],
      [-130, 365, -32],
      [-123, 328, -4],
      [-111, 280, 31],
      [-82, 211, 85],
      [-75, 133, 129],
      [-76, 88, 150],
      [0, 16, 177],
    ],
    [
      [0, 16, 177],
      [-98, 78, 135],
      [-151, 114, 52],
      [-151, 114, -54],
      [-97, 79, -135],
      [0, 0, -187],
    ],
  ]
  return shape(material, (_, patch) => {
    for (const points of paths) {
      const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
      const rows = path.getSpacedPoints(36)
      patch(0xffffff, 1, 36, (u, v) => {
        const tangent = path.getTangentAt(v)
        const axis = new T.Vector3(0, tangent.z, -tangent.y)
        if (path.points.length > 6) axis.lerp(new T.Vector3(0, 0, 1), 1 - smoothstep(v, 0.15, 0.37))
        else {
          // Lay the lap section across the fabric as it turns over the thighs.
          const across = smoothstep(v, 0.05, 0.32) * (1 - smoothstep(v, 0.68, 0.95))
          axis.lerp(new T.Vector3(-tangent.z, 0, tangent.x), across)
        }
        return rows[Math.round(v * 36)]
          .clone()
          .addScaledVector(axis.normalize(), (u - 0.5) * 43)
          .toArray()
      })
    }
  })
}

// The skirt spans both thighs. Sample their average centreline and use
// the separation of the two legs to expand the fabric as she takes a step.
// A quarter turn over the knees lets the gathered hem hang into the footwell.
function skirt(root, material, left, right, spine, top) {
  const n = 64,
    m = 28
  const fall = (t) => lerp(0.076, -0.737, t)
  const mesh = shape(material, (_, patch) => {
    patch(0xffffff, n, m, (u, v) => {
      const d = -fall(v)
      const shade = 1 - 0.16 * Math.exp(-((d - 0.224) ** 2) * 8000) + 0.09 * cos(tau * 12 * u)
      return [0, 0, 0, shade, u * 2, -d / 0.425]
    })
  })
  mesh.name = 'passenger-skirt'
  root.add(mesh)
  const geom = mesh.geometry,
    pos = geom.attributes.position
  pos.setUsage(T.DynamicDrawUsage)
  geom.boundingSphere = new T.Sphere(new T.Vector3(0, -0.32, 0), 1.05)
  const legs = [left, right].map((limb) => ({
    limb,
    knee: new T.Vector3(),
    ankle: new T.Vector3(),
    point: new T.Vector3(),
  }))
  const waist = new T.Vector3()
  const join = top.geometry.attributes.position
  const middle = new T.Vector3()
  const separation = new T.Vector3()
  let previous
  const lastSpine = new T.Quaternion()
  return (seat, stride, time) => {
    // Only the seam moves with breathing once her feet are planted.
    // Refresh those rows directly rather than recomputing the entire drape.
    const settled = seat === 1 && previous === 1
    if (settled && lastSpine.equals(spine.quaternion)) return
    previous = seat
    lastSpine.copy(spine.quaternion)
    for (const { limb, knee, ankle } of legs) {
      knee.copy(limb.knee.position).applyQuaternion(limb.hip.quaternion).add(limb.hip.position)
      ankle
        .copy(limb.ankle.position)
        .applyQuaternion(limb.knee.quaternion)
        .applyQuaternion(limb.hip.quaternion)
        .add(knee)
    }
    middle.lerpVectors(legs[0].knee, legs[1].knee, 0.5)
    const pitch = Math.atan2(-middle.x, -middle.y)
    // The inside foot crosses the high sill first. Let the high knee
    // carry its half of the cloth while the other half stays outside.
    const climb = smoothstep(Math.abs(legs[0].knee.y - legs[1].knee.y), 0.165, 0.28)
    // Sew the first row directly to the bodice and ease its twist
    // down to the broadest point of the hips.
    for (let j = 0; j <= m; j++) {
      const d = -fall(j / m)
      if (settled && d >= 0.009) break
      const thigh = T.MathUtils.clamp(d / thighLength, 0, 1)
      const calf = Math.max(0, (d - thighLength) / shinLength)
      const flare = smoothstep(d, 0.21, 0.49),
        seam = smoothstep(d, -0.076, 0.006)
      for (const { limb, knee, ankle, point } of legs) {
        point.lerpVectors(limb.hip.position, knee, thigh).lerp(ankle, calf)
      }
      middle.lerpVectors(legs[0].point, legs[1].point, 0.5)
      separation.subVectors(legs[0].point, legs[1].point).multiplyScalar(0.5)
      if (d < 0) middle.y = -d
      const tilt = pitch * smoothstep(d, -0.022, 0.137) * (1 - smoothstep(d, 0.295, 0.505))
      const forward = cos(tilt),
        lift = sin(tilt)
      const swish = flare * (1 - seat) * stride
      const drift = swish * 0.021 * sin(time * 7 - d * 5)
      const width =
        0.146 +
        0.017 * seam -
        0.019 * smoothstep(d, 0.05, 0.21) +
        0.034 * flare +
        0.013 * calf -
        0.019 * seat * flare +
        Math.max(-0.015, abs(separation.z) - 0.083)
      const depth =
        0.103 +
        0.013 * seam -
        0.024 * smoothstep(d, 0.033, 0.189) +
        flare * (0.032 - 0.05 * seat) +
        calf * 0.021
      const span = abs(separation.x * forward - separation.y * lift) * (1 - 0.19 * flare)
      const sweep = T.MathUtils.clamp(separation.x / 0.15, -1, 1)
      const rise = climb * smoothstep(d, 0.008, 0.239)
      const direction = -separation.x * forward + separation.y * lift
      const scale = 1.19 / Math.max(0.065, Math.hypot(direction, separation.z))
      for (let i = 0; i <= n; i++) {
        const a = tau * (i / n - 0.5),
          c = cos(a),
          s = sin(a)
        const wave = sin(a * 12 + sin(3 * a - 2 * d) + swish * 0.35)
        const fold =
          0.002 * sin(126 * d + 3 * s) * (1 - flare) +
          (0.002 + 0.016 * flare) * (wave + 0.32 * sin(a * 20 + d * 9))
        const bend = (depth + fold + span) * c
        const x = middle.x - bend * forward + swish * 0.013
        const z = middle.z + (width + fold) * s + drift - 0.8 * c * separation.z * sweep
        const y =
          middle.y +
          bend * lift +
          calf * (0.007 * wave + 0.019 * swish * s) +
          (1 - seat) *
            calf *
            (-1.06 * separation.y * c * sweep + 0.046 * abs(sweep) * Math.max(-c, 0))
        if (rise > 0) {
          const edge = T.MathUtils.clamp((c * direction + s * separation.z) * scale, -1, 1)
          const curve = (depth + fold) * c
          const x2 = middle.x + edge * separation.x - curve * forward
          const y2 = middle.y + edge * separation.y + curve * lift
          const z2 = middle.z + edge * separation.z + (0.092 + fold) * s
          pos.setXYZ(j * (n + 1) + i, lerp(x, x2, rise), lerp(y, y2, rise), lerp(z, z2, rise))
        } else if (d < 0.009) {
          waist
            .fromBufferAttribute(join, i)
            .multiplyScalar(upperScale)
            .applyQuaternion(spine.quaternion)
          const k = smoothstep(d, -0.076, 0.009)
          pos.setXYZ(
            j * (n + 1) + i,
            lerp(waist.x, x, k),
            lerp(waist.y - 0.076 - d, y, k),
            lerp(waist.z, z, k),
          )
        } else pos.setXYZ(j * (n + 1) + i, x, y, z)
      }
    }
    pos.needsUpdate = true
    if (!settled) geom.computeVertexNormals()
  }
}

function joint(parent, x, y, z) {
  const pivot = new T.Group()
  pivot.position.set(x, y, z)
  parent.add(pivot)
  return pivot
}

export function makePassengerBody(face) {
  const root = new T.Group()
  root.name = 'cycling-passenger'
  root.position.y = standingHip
  const spine = joint(root, 0, 0, 0)
  spine.scale.setScalar(upperScale)
  const neck = joint(spine, 0, neckHeight, 0)
  face.position.set(-0.076, 0.086, 0)
  neck.add(face)
  const matte = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.78,
  })
  const satin = new T.MeshStandardMaterial({
    map: rosePrint(),
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.58,
  })
  const belt = fitTorso(seatBelt())
  const top = fitTorso(shape(satin, bodice))
  spine.add(fitTorso(shape(matte, shoulders)), top, belt)
  const arm = shape(matte, (loft) =>
    loft([
      [38, 0, 0],
      [36, 14, 12],
      [30, 24, 22],
      [22, 31, 29],
      [12, 36, 33],
      [-4, 39, 36],
      [-29, 40, 36],
      [-62, 38, 35],
      [-104, 35, 32],
      [-156, 33, 30],
      [-206, 31, 28],
      [-250, 27, 25],
      [-280, 25, 24],
      [-289, 25, 24],
      [-300, 21, 20],
      [-309, 12, 11],
      [-311, 0, 0],
    ]),
  )
  const lower = shape(matte, (loft) =>
    loft([
      [24, 0, 0],
      [13, 20, 20],
      [0, 25, 24],
      [-15, 27, 26],
      [-42, 29, 28],
      [-73, 28, 27],
      [-114, 25, 24],
      [-167, 20, 21],
      [-226, 16, 20],
      [-249, 16, 20],
      [-266, 0, 0],
    ]),
  )
  const palm = handShape(matte)
  const leg = shape(matte, (loft) =>
    loft([
      [-182, 0, 0],
      [-202, 41, 36, 7],
      [-232, 43, 37, 8],
      [-280, 34, 31, 4],
      [-341, 26, 24],
      [-384, 27, 24],
      [-406, 23, 23],
      [-420, 0, 0],
    ]),
  )
  const shoe = sneaker(matte)
  function side(s) {
    const hip = joint(root, 0, 0, 0.083 * s)
    const knee = joint(hip, 0, -thighLength, 0)
    const ankle = joint(knee, 0, -shinLength, 0)
    const shoulder = joint(spine, ...torsoSection(-0.006, 0.475, 0.17 * s))
    const elbow = joint(shoulder, 0, -0.286, 0)
    const wrist = joint(elbow, 0, -0.25, 0)
    const segment = (pivot, mesh) => {
      const part = mesh.clone()
      part.scale.z = s
      pivot.add(part)
      return part
    }
    segment(shoulder, arm)
    segment(elbow, lower)
    segment(ankle, shoe)
    return {
      hip,
      knee,
      ankle,
      shoulder,
      elbow,
      wrist,
      hand: segment(wrist, palm),
      shin: segment(knee, leg),
    }
  }
  const left = side(1),
    right = side(-1)
  const drape = skirt(root, satin, left, right, spine, top)
  function updateCloth(seated, stride, time, grip = [0, 0], buckle = seated) {
    left.shin.scale.y = -left.ankle.position.y / 0.389
    right.shin.scale.y = -right.ankle.position.y / 0.389
    drape(seated, stride, time)
    left.hand.morphTargetInfluences[0] = grip[0]
    right.hand.morphTargetInfluences[0] = grip[1]
    belt.visible = buckle > 0
    // Draw out the shoulder strap first and then the lap section.
    const cells = Math.round(buckle * 72)
    belt.geometry.setDrawRange(0, cells * 6)
  }
  updateCloth(0, 0, 0)
  return { root, spine, neck, face, left, right, updateCloth }
}
