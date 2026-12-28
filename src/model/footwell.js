import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeAirMax } from './airMax.js'

const { PI, cos, sin, asin } = Math
const heel = 0.439
const contact = 0.196
const up = new T.Vector3(0, 1, 0)

// One vertex-colour batch per rigid part, including the tread and laces.
function build(material, draw) {
  const parts = []
  function add(geometry, color, x = 0, y = 0, z = 0, tilt = 0) {
    const geo = geometry.index ? geometry.toNonIndexed() : geometry
    geo.deleteAttribute('uv')
    geo.rotateZ(tilt).translate(x, y, z)
    const c = new T.Color(color)
    const rgb = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i)
    geo.setAttribute('color', new T.BufferAttribute(rgb, 3))
    parts.push(geo)
  }
  const box = (color, x, y, z, d, h, w, r = 0.002, tilt = 0) =>
    add(
      r ? new RoundedBoxGeometry(d, h, w, 1, r) : new T.BoxGeometry(d, h, w),
      color,
      x,
      y,
      z,
      tilt,
    )
  function cord(color, points, r) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    add(new T.TubeGeometry(path, points.length * 3, r, 6, false), color)
  }
  function rings(color, rows, section) {
    const pts = [],
      idx = [],
      n = 24
    rows.forEach((row, i) => {
      for (let j = 0; j < n; j++) {
        const angle = (2 * PI * j) / n
        pts.push(...section(row, cos(angle), sin(angle)))
        if (!i) continue
        const a = i * n + j,
          b = i * n + ((j + 1) % n)
        idx.push(a, b, a - n, b, b - n, a - n)
      }
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    add(g, color)
  }
  draw(box, cord, rings)
  const mesh = new T.Mesh(mergeGeometries(parts), material)
  for (const g of parts) g.dispose()
  return mesh
}

export function makeShoe(material) {
  // Sections run from the heel out to the toe. The ball of the sole
  // sits exactly at (-contact, 0, 0) in this frame.
  return build(material, (box, cord, rings) => {
    const shape = [
      // length, half-width, outsole height, upper height
      [-0.006, 0.001, 0.006, 0.042],
      [0.002, 0.03, 0.003, 0.085],
      [0.025, 0.041, 0, 0.103],
      [0.064, 0.043, 0, 0.107],
      [0.091, 0.042, 0.003, 0.101],
      [0.119, 0.044, 0.004, 0.092],
      [0.154, 0.049, 0, 0.078],
      [0.193, 0.052, 0, 0.063],
      [0.215, 0.05, 0, 0.06],
      [0.236, 0.042, 0.003, 0.056],
      [0.25, 0.028, 0.009, 0.049],
      [0.257, 0.001, 0.016, 0.034],
    ]
    const round = (t, p) => Math.sign(t) * Math.abs(t) ** p
    const layer = (color, low, high, scale, power) =>
      rings(color, shape, ([x, w, b, h], c, s) => {
        const top = high ? b + high : h
        return [
          -x,
          T.MathUtils.lerp(b + low, top, 0.5 + 0.5 * round(c, power)),
          w * scale * round(s, power),
        ]
      })
    layer(0x141518, 0, 0.011, 1, 0.35)
    layer(0xb7b6b0, 0.006, 0.021, 1.005, 0.38)
    layer(0x2b2f36, 0.017, null, 0.98, 0.76)
    for (const s of [-1, 1]) {
      cord(
        0x17191e,
        [
          [-0.01, 0.042, s * 0.035],
          [-0.08, 0.043, s * 0.042],
          [-0.14, 0.048, s * 0.046],
          [-0.19, 0.04, s * 0.051],
          [-0.235, 0.033, s * 0.041],
        ],
        0.0035,
      )
      cord(
        0x17191e,
        [
          [-0.072, 0.093, s * 0.028],
          [-0.116, 0.08, s * 0.032],
          [-0.181, 0.058, s * 0.031],
        ],
        0.006,
      )
    }
    for (let i = 0; i < 6; i++) {
      const x = 0.085 + i * 0.0165,
        h = 0.107 - (x - 0.085) * 0.388
      for (const s of [-1, 1]) {
        cord(
          0x737882,
          [
            [-x, h - 0.014, s * 0.03],
            [-x - 0.008, h - 0.001 + s * 0.001, 0],
            [-x - 0.016, h - 0.018, -s * 0.03],
          ],
          0.0022,
        )
      }
    }
    for (let i = 0; i < 4; i++) {
      for (let j = -2; j <= 2; j++)
        box(
          0x141518,
          -0.199 - i * 0.008,
          0.062 - (i * 0.0013 + j * j * 0.00095),
          j * 0.01,
          0.0026,
          0.001,
          0.0026,
          0,
        )
    }
  })
}

function makePedal(body, material, brake) {
  const pivot = new T.Group()
  pivot.name = brake ? 'brake-pedal' : 'accelerator-pedal'
  pivot.position.set(-0.812, 0.77, brake ? 0.423 : 0.266)
  const dx = brake ? 0.122 : 0.093
  const dy = brake ? -0.176 : -0.19
  const w = brake ? 0.126 : 0.063,
    h = brake ? 0.079 : 0.126
  const arm = build(material, (box) => {
    // Reinforced pedal arm, pivot sleeve and a small pressed-steel clevis.
    box(0x384149, 0, 0, 0, 0.038, 0.035, 0.047, 0.007)
    for (const z of [-0.023, 0.023]) box(0x9fa6ad, 0, 0, z, 0.021, 0.021, 0.006, 0.004)
    if (brake) {
      for (const z of [-0.017, 0.017]) box(0x5e6871, 0.013, -0.065, z, 0.027, 0.024, 0.006, 0.003)
      box(0x9da6ac, 0.014, -0.065, 0, 0.013, 0.013, 0.043, 0.004)
    } else {
      box(0x242b32, -0.012, -0.012, 0, 0.037, 0.044, 0.036, 0.006)
    }
    // Bend behind the top of the shoe plate, leaving the rubber ribs clear.
    const x = dx - 0.092,
      y = dy + 0.023
    box(0x50555c, x / 2, y / 2, 0, 0.018, Math.hypot(x, y) + 0.009, 0.022, 0.003, Math.atan2(x, -y))
    box(0x42474e, x + 0.036, y - 0.022, 0, 0.017, 0.095, 0.022, 0.004, Math.atan2(0.072, 0.044))
  })
  const pad = build(material, (box) => {
    box(0x171b21, -0.017, 0, 0, 0.024, h, w, 0.008)
    box(0x50575d, -0.026, 0, 0, 0.006, h - 0.008, w - 0.009, 0.003)
    box(0x272b30, -0.006, 0, 0, 0.005, h - 0.007, w - 0.007, 0.002)
    for (const z of [-1,1]) box(0x111418, -0.002, 0, z*(w/2-0.006), 0.005, h-0.015, 0.004, 0.001)
    if (!brake) {
      for (let i = -3; i <= 3; i++)
        box(0x272b30, -0.002, 0, i*0.006, 0.005, h-0.026, 0.0035, 0.001)
      for (const y of [-1,1])
        box(0x272b30, -0.002, y*(h/2-0.009), 0, 0.005, 0.004, w-0.015, 0.001)
      return
    }
    const count = 5
    for (let i = 0; i < count; i++) {
      const y = ((i + 0.5) / count - 0.5) * (h - 0.014)
      box(0x22252a, -0.002, y, 0, 0.005, ((h - 0.014) / count) * 0.65, w - 0.015, 0.002)
    }
  })
  pad.name = brake ? 'brake-pad' : 'accelerator-pad'
  pad.position.set(dx, dy, 0)
  pivot.add(arm, pad)
  body.add(pivot)
  const point = new T.Vector3()
  return (pressure) => {
    const angle = -(brake ? 0.31 : 0.255) * pressure
    pivot.rotation.z = angle
    point
      .set(dx * cos(angle) - dy * sin(angle), dx * sin(angle) + dy * cos(angle), 0)
      .add(pivot.position)
    pad.rotation.z = PI / 2 - asin((point.y - heel) / contact) - angle
    return point
  }
}

function addLegs(body, material) {
  const shoe = makeAirMax(material)
  const shin = build(material, (_box, _cord, rings) => {
    rings(
      0x2a303c,
      [
        [0, 0.037],
        [0.02, 0.05],
        [0.041, 0.053],
        [0.057, 0.049],
        [0.077, 0.057],
        [0.092, 0.054],
        [0.14, 0.061],
        [0.21, 0.067],
        [0.245, 0.055],
        [0.265, 0.024],
      ],
      ([h, w], c, s) => [w * c, h, w * s],
    )
  })
  function leg(right) {
    const calf = right ? shin : shin.clone()
    const foot = right ? shoe : shoe.clone()
    foot.name = right ? 'right-shoe' : 'left-shoe'
    const direction = new T.Vector3()
    body.add(calf, foot)
    return (point, seatShift, hidden) => {
      foot.visible = calf.visible = !hidden
      // Heel on the mat, ball of the foot on the moving pad. Swing the
      // trouser cuff from the knee so it follows the ankle across both pedals.
      const tilt = -asin((point.y - heel) / contact)
      foot.rotation.z = tilt
      foot.position.set(point.x + contact * cos(tilt), heel, point.z)
      calf.position.set(-0.047, 0.074, 0).applyQuaternion(foot.quaternion).add(foot.position)
      direction.set(-0.49 + seatShift, 0.751, right ? 0.28 : 0.508).sub(calf.position)
      calf.scale.y = direction.length() / 0.24
      calf.quaternion.setFromUnitVectors(up, direction.normalize())
    }
  }
  return { left: leg(false), right: leg(true) }
}

export function addFootwell(body, { deferDriver = false } = {}) {
  const material = new T.MeshStandardMaterial({
    roughness: 0.76,
    vertexColors: true,
    side: T.DoubleSide,
  })
  const gas = makePedal(body, material, false),
    brake = makePedal(body, material, true)
  const lining = build(material, (box) => {
    box(0x1f2228, -0.578, 0.43, 0.422, 0.42, 0.007, 0.546)
    for (let i = 0; i < 21; i++)
      box(0x2b3036, -0.593, 0.434, 0.176 + i * 0.024, 0.356, 0.002, 0.01, 0)
    box(0x22262c, -0.869, 0.61, 0.426, 0.057, 0.32, 0.581, 0.023)
    box(0x292e34, -0.734, 0.568, 0.596, 0.022, 0.233, 0.124, 0.01, 0.69)
    for (let j = -4; j <= 4; j++)
      box(0x11151c, -0.724, 0.576, 0.596 + j * 0.012, 0.006, 0.201, 0.007, 0.002, 0.69)
  })
  lining.name = 'Footwell lining'
  body.add(lining)
  let legs = deferDriver ? null : addLegs(body, material)
  const footrest = new T.Vector3(-0.72, 0.579, 0.596),
    target = new T.Vector3()
  return (drive, seatShift, hidden) => {
    const t = drive?.foot ?? 0
    target.lerpVectors(gas(drive?.throttle ?? 0), brake(drive?.brake ?? 0), t)
    if (!legs && hidden) return
    legs ??= addLegs(body, material)
    // Lift off one pad before crossing the gap to the other.
    target.x += 0.045 * sin(PI * t)
    legs.left(footrest, seatShift, hidden)
    legs.right(target, seatShift, hidden)
  }
}
