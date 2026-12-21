import * as T from 'three'
import { fleece, fleeceMaterial, knitSleeve } from './driverFleece.js'
import { panels } from '../inspection.js'
import { selectorTilt } from './selector.js'
import { columnTilt, hub } from './steering.js'

const { sin, cos, PI } = Math
const vector = (x, y, z) => new T.Vector3(x, y, z)

// Build the pair from one grip. Distances in the hand profiles are in
// millimetres from the centreline of the leather rim. +Z is radially out.
function grip() {
  const positions = [],
    relaxed = [],
    colors = [],
    indices = []
  const skin = new T.Color(0xd99e7e)
  function rings(rows, cols, surface) {
    const start = positions.length / 3
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j < cols; j++) {
        const [p, shade, pigment = skin, loose = p] = surface(i / rows, (2 * PI * j) / cols)
        positions.push(p.x / 1000, p.y / 1000, p.z / 1000)
        relaxed.push(loose.x / 1000, loose.y / 1000, loose.z / 1000)
        colors.push(pigment.r * shade, pigment.g * shade, pigment.b * shade)
        if (i === rows) continue
        const a = start + i * cols + j,
          b = start + i * cols + ((j + 1) % cols)
        indices.push(a, b, a + cols, b, b + cols, a + cols)
      }
    }
  }
  const curve = (pts) =>
    new T.CatmullRomCurve3(
      pts.map((p) => vector(...p)),
      false,
      'catmullrom',
      0.42,
    )
  const palm = curve([
    [4, 3, 19],
    [12, 3, 16],
    [22, 0, 12],
    [33, -3, 8],
    [46, -10, 8],
    [58, -22, 6],
    [73, -40, 9],
    [83, -56, 12],
    [90, -68, 13],
    [99, -78, 13],
  ])
  const shape = curve([
    [31, 9, 0],
    [39, 15, 0],
    [43, 17, 0],
    [44, 23, 0],
    [42, 23, 0],
    [39, 19, 0],
    [36, 18, 0],
    [33, 20, 0],
    [28, 19, 0],
    [1, 1, 0],
  ])
  // The back of the hand slopes off towards the little finger. Carry
  // the metacarpal ridges into the wrist instead of joining a ball to it.
  rings(42, 44, (t, a) => {
    const p = palm.getPoint(t),
      size = shape.getPoint(t)
    const side = cos(a),
      back = sin(a),
      twist = 0.27 * (1 - t)
    const v = side * size.x,
      u = back * size.y
    const rise = Math.max(0, back) ** 2 * Math.exp(-((t - 0.25) ** 2) / 0.05)
    const tendons = cos((PI * (v - 10)) / 10) * rise
    p.x += v * (0.045 + t * 0.4)
    p.y += v * cos(twist) - u * sin(twist)
    p.z += u * cos(twist) + v * sin(twist) * 0.56 + tendons * 1.6
    const sideShade = 0.84 + 0.115 * back + 0.037 * tendons - (0.27 * Math.max(0, t - 0.55)) / 0.45
    return [p, sideShade]
  })

  function finger(points, radii, thumb = false) {
    const path = curve(points)
    const widths = curve(radii.map((r) => [r, 0, 0]))
    const transverse = thumb ? vector(1, 0, 0) : vector(0, 1, 0)
    // Open the middle and distal joints while the hand is in transit.
    // A partial release wraps the broader selector knob.
    const unfurl = curve(
      thumb
        ? points.map((p, i) => [i, 0, -0.85 * i])
        : [
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
            [-3, 0, 4],
            [-8, 0, 12],
            [-17, 0, 19],
            [-31, 0, 26],
            [-47, 0, 29],
            [-57, 0, 28],
          ],
    )
    rings(32, 16, (t, a) => {
      const p = path.getPoint(t)
      const tangent = path.getTangent(t)
      const u = transverse.clone().addScaledVector(tangent, -tangent.dot(transverse)).normalize()
      const v = tangent.cross(u)
      const fold = Math.exp(-((t - 0.43) ** 2) / 0.00039) + Math.exp(-((t - 0.7) ** 2) / 0.0004)
      const r = widths.getPoint(t).x * (1 - 0.036 * fold)
      p.addScaledVector(u, r * cos(a)).addScaledVector(v, r * sin(a))
      return [
        p,
        (0.77 + 0.13 * sin(a) ** 2 - 0.07 * fold) * (thumb ? 1 : 1 - 0.26 * t),
        skin,
        unfurl.getPoint(t).add(p),
      ]
    })
  }
  for (const [y, dx, size, length] of [
    [30, 0, 10.5, 1],
    [10, 0, 10.8, 1.04],
    [-10, 1, 10, 0.96],
    [-28, 5, 8.8, 0.8],
  ]) {
    // Curl each finger over the outside of the rim, bend its middle
    // joint behind the leather, then tuck the tip against the inside.
    const z = -(y * y) / 348
    finger(
      [
        [27 + dx, y - 3, 16 + z],
        [12 + dx, y, 26 + z],
        [1 + dx, y, 29 + z],
        [-15 + dx, y, 24 + z],
        [-25 + dx * 0.4, y, 14 + z],
        [-28, y, 1 + z],
        [-24, y, -13 * length + z],
        [-16, y, -21 * length + z],
        [-10, y, -22 * length + z],
      ],
      [1.12, 1.07, 1, 0.99, 0.91, 0.86, 0.81, 0.67, 0.01].map((r) => r * size),
    )
  }
  // Opposition of the thumb. The pad lies on the inside of the wheel.
  finger(
    [
      [61, -14, 6],
      [48, 0, 2],
      [35, 14, -8],
      [29, 23, -18],
      [24, 34, -23],
      [20, 44, -27],
      [16, 54, -30],
      [13, 60, -31],
      [11, 63, -31],
    ],
    [18, 22, 20, 16, 13, 12, 11, 8, 0.02],
    true,
  )
  const nail = new T.Color(0xebb9a3)
  rings(10, 20, (t, a) => {
    const r = Math.sin(PI * t) ** 0.58
    const v = 6.8 * r * cos(a),
      u = 2.2 * r * sin(a)
    const p = vector(
      26.6 - 5 * t + u * 0.86 + v * 0.44,
      45 + 13 * t + u * 0.4,
      -33 - 4 * t + v * 0.9 - u * 0.4,
    )
    return [p, 0.94 + 0.08 * t, nail]
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.morphAttributes.position = [new T.Float32BufferAttribute(relaxed, 3)]
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.79,
    side: T.DoubleSide,
  })
  return new T.Mesh(g, material)
}

// Tapered fleece sleeves with bound cuffs. The local Y axis runs from
// shoulder to elbow or elbow to cuff and is rescaled with the joint path.
function sleeve(lower, material) {
  const rows = lower
    ? [
        [-0.18, 0.002],
        [-0.14, 0.038],
        [-0.07, 0.052],
        [0.06, 0.059],
        [0.12, 0.058],
        [0.15, 0.055],
        [0.18, 0.059],
        [0.29, 0.056],
        [0.52, 0.05],
        [0.69, 0.046],
        [0.76, 0.048],
        [0.81, 0.043],
        [0.84, 0.045],
        [0.87, 0.043],
        [0.9, 0.041],
        [0.926, 0.042],
        [0.956, 0.0395],
        [0.958, 0.039],
        [0.99, 0.038],
        [1, 0.036],
        [1, 0.028],
        [0.97, 0.026],
        [0.97, 0.001],
      ]
    : [
        [-0.21, 0.001],
        [-0.15, 0.052],
        [-0.04, 0.069],
        [0.08, 0.073],
        [0.22, 0.07],
        [0.46, 0.065],
        [0.58, 0.063],
        [0.68, 0.057],
        [0.74, 0.06],
        [0.84, 0.055],
        [0.93, 0.058],
        [1, 0.056],
        [1.1, 0.045],
        [1.17, 0.001],
      ]
  const cols = 40
  const g = new T.BufferGeometry(),
    pos = [],
    idx = [],
    colors = []
  const tint = new T.Color(fleece)
  rows.forEach(([h, r], i) => {
    for (let j = 0; j < cols; j++) {
      const a = (j * 2 * PI) / cols
      const knit = lower && h >= 0.958
      const fold = sin(a * 4 + h * 3) * sin(h * 13 + a) * 0.061 + cos(a * 7 - h * 5) * 0.027
      const radius = r * (1 + (knit ? 0.008 * cos(20 * a) : fold))
      const shade =
        (knit ? 0.62 + 0.05 * cos(20 * a) : 1.01 + fold * 1.25) * (j === 5 || j === 24 ? 0.79 : 1)
      colors.push(tint.r * shade, tint.g * shade, tint.b * shade)
      pos.push(radius * cos(a), h, radius * sin(a))
      if (i) {
        const k = i * cols + j,
          l = i * cols + ((j + 1) % cols)
        idx.push(k - cols, k, l, l, l - cols, k - cols)
      }
    }
  })
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  knitSleeve(g, cols, lower ? 0.265 : 0.315)
  return new T.Mesh(g, material)
}

export function makeArms(wheel) {
  const pair = new T.Group()
  const hand = grip(),
    hands = new T.Group()
  wheel.add(hands)
  const jacket = fleeceMaterial()
  const forearm = sleeve(true, jacket),
    bicep = sleeve(false, jacket)
  const up = vector(0, 1, 0),
    dir = vector(),
    elbow = vector(),
    pole = vector(),
    wrist = vector()
  const hinge = vector(...panels.frontLeft.pivot)
  // Palm down over the leather upper grip, fingers curled around its front.
  const grasp = new T.Quaternion().setFromEuler(new T.Euler(1.2, -0.86, -0.15, 'YXZ'))
  const deck = vector(cos(selectorTilt), -sin(selectorTilt), 0)
  const knob = vector(-0.41, 0.753, -0.046)
    .addScaledVector(deck, 0.065)
    .addScaledVector(vector(sin(selectorTilt), cos(selectorTilt), 0), 0.121)
  const lift = vector(0.134, 0.072, -0.041)
  const hover = vector(0.03, 0.15, 0.012)
  const handle = vector()
  const frame = new T.Quaternion()
  const inverse = new T.Quaternion()
  const hold = new T.Quaternion()
  const tilt = new T.Quaternion().setFromAxisAngle(vector(0, 0, 1), 0.17)
  function segment(obj, a, b) {
    dir.subVectors(b, a)
    obj.position.copy(a)
    obj.scale.y = dir.length()
    obj.quaternion.setFromUnitVectors(up, dir.normalize())
  }
  const arms = [-1, 1].map((side) => {
    const gripFrame = new T.Group()
    gripFrame.rotation.z = columnTilt
    const contact = new T.Group()
    contact.rotation.x = -side * 0.4
    const fingers = hand.clone()
    fingers.name = side === 1 ? 'left-grip' : 'right-grip'
    fingers.position.z = side * 0.174
    fingers.scale.z = side
    contact.add(fingers)
    gripFrame.add(contact)
    hands.add(gripFrame)
    const cuff = vector(0.083, -0.053, 0.012 * side)
    const rim = fingers.position.clone()
    const rest = gripFrame.quaternion.clone().multiply(contact.quaternion)
    const shoulder = vector(-0.105, 1.157, hub.z + side * 0.18)
    const lower = forearm.clone(),
      upper = bicep.clone()
    pair.add(lower, upper)
    return (seatOffset, reach, open, release, shift, wide) => {
      frame.multiplyQuaternions(wheel.quaternion, rest)
      fingers.position.copy(rim)
      fingers.quaternion.identity()
      shoulder.set(-0.105 + seatOffset, 1.157, hub.z + side * 0.18)
      const transfer = side === -1 ? (shift?.reach ?? 0) : 0
      fingers.morphTargetInfluences[0] = 0
      if (transfer) {
        // Express the steering grip and the moving knob in body space.
        // A cubic path pulls away from the rim before descending onto the
        // selector. Convert back through the turning wheel for the wrist.
        const u = 1 - transfer
        handle.copy(knob).addScaledVector(deck, shift.travel)
        inverse.copy(frame).invert()
        fingers.position
          .applyQuaternion(frame)
          .add(hub)
          .multiplyScalar(u * u * (1 + 2 * transfer))
          .addScaledVector(lift, 3 * u * u * transfer)
          .addScaledVector(handle, transfer * transfer * (1 + 2 * u))
          .addScaledVector(hover, 3 * u * transfer * transfer)
          .sub(hub)
          .applyQuaternion(inverse)
        hold.multiplyQuaternions(inverse, grasp)
        fingers.quaternion.slerp(hold, transfer)
        fingers.morphTargetInfluences[0] =
          T.MathUtils.smoothstep(transfer, 0, 0.27) *
          (1 - 0.74 * T.MathUtils.smoothstep(transfer, 0.62, 1))
      }
      if (side === 1 && reach) {
        // Match the upright silver pull and the chrome release in doorTrim.
        // Move the grasp point with the door, then convert back to wheel space.
        const angle = panels.frontLeft.angle * open
        handle
          .set(
            -0.559 - 0.005 * open + 0.091 * release,
            0.928 + 0.022 * release,
            0.675 - 0.014 * release,
          )
          .sub(hinge)
          .applyAxisAngle(up, angle)
          .add(hinge)
        // Bring the hand back toward the driver to clear the wheel first.
        handle.x += (0.407 - 0.082 * release) * (1 - reach)
        hold.setFromAxisAngle(up, angle + 0.86 + 0.74 * open + 0.31 * release).multiply(tilt)
        inverse.copy(frame).invert()
        fingers.position.lerp(handle.sub(hub).applyQuaternion(inverse), reach)
        fingers.quaternion.slerp(hold.premultiply(inverse), reach)
        // Let the shoulder roll forward as the door reaches full travel.
        const lean = reach * open ** 3
        shoulder.x -= (0.06 + seatOffset) * lean
        shoulder.y -= 0.032 * lean
        shoulder.z += 0.049 * lean
      }
      // Solve both sleeve segments from the wrist. Draw the shifting
      // elbow back beside the rib cage so it clears the driver's thigh.
      wrist
        .copy(cuff)
        .applyQuaternion(fingers.quaternion)
        .add(fingers.position)
        .applyQuaternion(frame)
        .add(hub)
      dir.subVectors(wrist, shoulder)
      const length = dir.length()
      dir.normalize()
      pole.set(1.15 * transfer, -1, side * (0.13 + 0.09 * transfer))
      pole.addScaledVector(dir, -dir.dot(pole)).normalize()
      const upperLength = 0.287,
        lowerLength = 0.26
      const along = (length * length + upperLength ** 2 - lowerLength ** 2) / (2 * length)
      elbow
        .copy(shoulder)
        .addScaledVector(dir, along)
        .addScaledVector(pole, Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2)))
      // The wide lens would look straight through the shoulder cap. Keep
      // the solved elbow and wrist, and extend the visible sleeve below
      // the frame so the arm stays connected all the way to the console.
      if (wide) shoulder.set(0.09, 1.024, hub.z + side * 0.146)
      segment(upper, shoulder, elbow)
      segment(lower, elbow, wrist)
    }
  })
  return {
    pair,
    hands,
    update: (seatOffset = 0, reach = 0, open = 0, release = 0, shift, wide = false) => {
      for (const pose of arms) pose(seatOffset, reach, open, release, shift, wide)
    },
  }
}
