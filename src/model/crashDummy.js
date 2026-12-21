import * as T from 'three'
import { axis, columnTilt, hub } from './steering.js'

const { PI, sin, cos } = Math
const { smoothstep, lerp } = T.MathUtils
const V = (x, y, z) => new T.Vector3(x, y, z)
const gold = 0xffb54c,
  orange = 0xff6414,
  seam = 0xad3f11,
  rubber = 0x24252a
const ink = 0x11131a,
  yellow = 0xffdf18,
  alloy = 0xadb4b8,
  bone = 0xffd079
const hip = V(-0.134, 0.748, hub.z)
const vertical = V(0, 1, 0)

// Pack the marker graphics, fasteners and molded surfaces on each moving
// segment into a single draw. All dimensions are in the seated car frame.
function casting(name, material, shape) {
  const positions = [],
    colors = [],
    normals = [],
    triangles = []
  const tint = new T.Color()
  function add(geometry, color, at, rotation) {
    if (rotation) geometry.applyQuaternion(rotation)
    geometry.translate(...at)
    const base = positions.length / 3
    const { position, normal } = geometry.attributes
    tint.setHex(color)
    for (let i = 0; i < position.count; i++) {
      positions.push(position.getX(i), position.getY(i), position.getZ(i))
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i))
      colors.push(tint.r, tint.g, tint.b)
    }
    if (geometry.index) for (const i of geometry.index.array) triangles.push(base + i)
    else for (let i = 0; i < position.count; i++) triangles.push(base + i)
    geometry.dispose()
  }
  const oval = (c, at, radii, tilt = 0) =>
    add(new T.SphereGeometry(1, 20, 14).scale(...radii).rotateZ(tilt), c, at)
  const drum = (c, at, r, h, side = false) =>
    add(new T.CylinderGeometry(r, r, h, 20).rotateX(side ? PI / 2 : 0), c, at)
  const tube = (c, r, points) =>
    add(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((p) => V(...p))),
        Math.max(6, points.length * 3),
        r,
        6,
      ),
      c,
      [0, 0, 0],
    )
  function target(at, direction, r) {
    const q = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), V(...direction).normalize())
    add(new T.CylinderGeometry(r * 1.05, r * 1.05, 0.003, 32).rotateX(PI / 2), ink, at, q)
    for (let j = 0; j < 4; j++)
      add(
        new T.CircleGeometry(r, 10, (j * PI) / 2, PI / 2).translate(0, 0, 0.0017),
        j % 2 ? ink : yellow,
        at,
        q,
      )
  }
  // Sections are height, lengthwise center, depth radius and transverse radius.
  function mold(color, rows, squash = 1, center = 0) {
    const g = new T.BufferGeometry(),
      pts = [],
      ix = [],
      n = 32
    const f = (v) => Math.sign(v) * Math.abs(v) ** squash
    for (let j = 0; j < rows.length; j++) {
      const [y, x, rx, rz] = rows[j]
      for (let k = 0; k < n; k++) {
        const a = (k * 2 * PI) / n,
          i = j * n + k,
          next = j * n + ((k + 1) % n)
        pts.push(x + rx * f(cos(a)), y, center + rz * f(sin(a)))
        if (j) ix.push(i - n, i, next, next, next - n, i - n)
      }
    }
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    g.setIndex(ix)
    g.computeVertexNormals()
    add(g, color, [0, 0, 0])
  }
  shape({ oval, drum, tube, target, mold })
  const g = new T.BufferGeometry()
  for (const [key, values] of Object.entries({
    position: positions,
    normal: normals,
    color: colors,
  }))
    g.setAttribute(key, new T.Float32BufferAttribute(values, 3))
  g.setIndex(triangles)
  const mesh = new T.Mesh(g, material)
  mesh.name = name
  return mesh
}

function headForm(mat) {
  return casting('ATD head', mat, ({ mold, oval, target, tube, drum }) => {
    // The steel neck coupling is the pitch pivot, below the ear.
    mold(
      gold,
      [
        [-0.01, -0.036, 0.01, 0.01],
        [-0.006, -0.039, 0.051, 0.038],
        [0.014, -0.029, 0.068, 0.052],
        [0.039, -0.014, 0.082, 0.066],
        [0.072, -0.004, 0.099, 0.078],
        [0.099, 0.001, 0.099, 0.081],
        [0.12, 0.001, 0.104, 0.079],
        [0.15, 0.005, 0.1, 0.075],
        [0.177, 0.011, 0.086, 0.068],
        [0.198, 0.012, 0.059, 0.049],
        [0.208, 0.012, 0.032, 0.027],
        [0.212, 0.012, 0.001, 0.001],
      ],
      0.91,
    )
    oval(gold, [-0.102, 0.084, 0], [0.015, 0.032, 0.013], -0.33)
    oval(gold, [-0.111, 0.063, 0], [0.011, 0.009, 0.015])
    tube(0x9f5b2f, 0.0017, [
      [-0.095, 0.03, -0.022],
      [-0.097, 0.03, 0],
      [-0.095, 0.03, 0.022],
    ])
    for (const s of [-1, 1]) {
      tube(0x9e5b28, 0.0018, [
        [-0.098, 0.094, s * 0.017],
        [-0.094, 0.092, s * 0.031],
        [-0.085, 0.094, s * 0.046],
      ])
      tube(bone, 0.004, [
        [-0.101, 0.108, s * 0.01],
        [-0.097, 0.113, s * 0.029],
        [-0.086, 0.108, s * 0.049],
      ])
      oval(gold, [-0.001, 0.063, s * 0.074], [0.018, 0.028, 0.012])
      tube(0x9d5b2d, 0.0018, [
        [0.081, 0.056, s * 0.007],
        [0.073, 0.072, s * 0.05],
        [0.046, 0.079, s * 0.074],
        [0.009, 0.079, s * 0.081],
        [-0.028, 0.088, s * 0.08],
      ])
      drum(ink, [0.006, 0.101, s * 0.082], 0.043, 0.007, true)
      target([0.006, 0.101, s * 0.086], [0, 0, s], 0.039)
      for (const dy of [0.061, 0.136]) {
        drum(rubber, [0.046, dy, s * 0.071], 0.006, 0.004, true)
        drum(alloy, [0.046, dy, s * 0.074], 0.003, 0.003, true)
      }
      tube(ink, 0.002, [
        [0.03, 0.188, s * 0.053],
        [0.032, 0.201, s * 0.036],
        [0.032, 0.209, 0],
      ])
    }
    target([-0.095, 0.148, 0], [-1, 0.395, 0], 0.023)
  })
}

function chestForm(mat) {
  return casting('ATD torso', mat, ({ mold, oval, target, tube, drum }) => {
    mold(
      orange,
      [
        [0.714, -0.13, 0.025, 0.075],
        [0.734, -0.148, 0.115, 0.15],
        [0.77, -0.151, 0.125, 0.172],
        [0.827, -0.15, 0.129, 0.167],
        [0.889, -0.149, 0.126, 0.154],
        [0.961, -0.141, 0.122, 0.153],
        [1.038, -0.129, 0.128, 0.166],
        [1.1, -0.117, 0.125, 0.171],
        [1.164, -0.103, 0.105, 0.189],
        [1.2, -0.106, 0.094, 0.174],
        [1.222, -0.11, 0.077, 0.113],
        [1.229, -0.11, 0.055, 0.055],
      ],
      0.8,
      hub.z,
    )
    drum(rubber, [-0.11, 1.224, hub.z], 0.073, 0.017)
    for (const s of [-1, 1]) {
      oval(orange, [-0.106, 1.153, hub.z + s * 0.176], [0.078, 0.072, 0.065])
      drum(ink, [-0.106, 1.153, hub.z + s * 0.241], 0.046, 0.032, true)
      target([-0.106, 1.153, hub.z + s * 0.258], [0, 0, s], 0.04)
      tube(seam, 0.003, [
        [-0.12, 1.213, hub.z + s * 0.103],
        [-0.167, 1.197, hub.z + s * 0.126],
        [-0.204, 1.145, hub.z + s * 0.13],
      ])
    }
    target([-0.241, 1.09, hub.z - 0.082], [-1, 0.16, -0.16], 0.03)
    drum(rubber, [-0.132, 0.823, hub.z], 0.109, 0.025)
  })
}

// A ribbon whose ends stay on the pillar and buckle as the thorax moves.
function shoulderWebbing() {
  const stations = [
    [0.22, 1.299, 0.674, 0],
    [0.013, 1.257, 0.596, 0.75],
    [-0.093, 1.241, 0.542, 1],
    [-0.192, 1.205, 0.522, 1],
    [-0.246, 1.146, 0.497, 1],
    [-0.264, 1.087, 0.456, 1],
    [-0.271, 1.013, 0.402, 1],
    [-0.279, 0.933, 0.333, 1],
    [-0.29, 0.848, 0.259, 1],
    [-0.249, 0.798, 0.213, 0.77],
    [-0.105, 0.682, 0.146, 0],
  ]
  const points = stations.map(([x, y, z]) => V(x, y, z))
  const curve = new T.CatmullRomCurve3(points)
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1, 1, 1, 36),
    new T.MeshStandardMaterial({ color: rubber, side: T.DoubleSide, roughness: 0.89 }),
  )
  mesh.name = 'ATD shoulder restraint'
  mesh.frustumCulled = false
  const pos = mesh.geometry.attributes.position
  const edge = V(),
    p = V(),
    tangent = V()
  function update(chest) {
    for (const [i, [x, y, z, weight]] of stations.entries()) {
      p.set(x, y, z)
      points[i].copy(p).lerp(p.applyMatrix4(chest.matrix), weight)
    }
    for (let i = 0; i <= 36; i++) {
      curve.getPoint(i / 36, p)
      curve.getTangent(i / 36, tangent)
      edge.set(0, -0.43, 1)
      edge.addScaledVector(tangent, -edge.dot(tangent)).setLength(0.023)
      pos.setXYZ(2 * i, p.x - edge.x, p.y - edge.y, p.z - edge.z)
      pos.setXYZ(2 * i + 1, p.x + edge.x, p.y + edge.y, p.z + edge.z)
    }
    pos.needsUpdate = true
    mesh.geometry.computeVertexNormals()
  }
  return { mesh, update }
}

function lowerBody(mat) {
  return casting('ATD pelvis and legs', mat, ({ oval, drum, target, tube }) => {
    for (const s of [-1, 1]) {
      const z = hub.z + 0.113 * s
      oval(orange, [-0.314, 0.745, z], [0.219, 0.082, 0.079], -0.12)
      drum(rubber, [-0.486, 0.751, z], 0.05, 0.13, true)
      drum(gold, [-0.486, 0.751, z], 0.057, 0.107, true)
      target([-0.486, 0.751, z + 0.068 * s], [0, 0, s], 0.03)
      oval(gold, [-0.568, 0.625, z + 0.015 * s], [0.05, 0.153, 0.047], -0.57)
      tube(rubber, 0.026, [
        [-0.607, 0.552, z + 0.03 * s],
        [-0.642, 0.494, z + 0.037 * s],
      ])
      oval(ink, [-0.684, 0.49, z + 0.037 * s], [0.123, 0.053, 0.046], -0.45)
    }
    tube(rubber, 0.019, [
      [-0.097, 0.68, 0.146],
      [-0.242, 0.78, 0.206],
      [-0.295, 0.835, 0.29],
      [-0.3, 0.847, 0.394],
      [-0.291, 0.834, 0.518],
      [-0.236, 0.78, 0.588],
      [0.094, 0.599, 0.677],
    ])
  })
}

// Upper and lower arm lengths stay fixed. The elbow bends down and out
// when the wrists are pushed off the wheel by the inflating cushion.
function arm(side, mat, root) {
  const s = side
  const upper = casting('ATD upper arm', mat, ({ mold, drum, target }) => {
    mold(gold, [
      [0, 0, 0.026, 0.026],
      [0.06, 0, 0.05, 0.051],
      [0.135, 0, 0.046, 0.045],
      [0.207, 0, 0.038, 0.037],
      [0.25, 0, 0.029, 0.029],
    ])
    drum(orange, [0, 0.055, 0], 0.054, 0.094)
    drum(seam, [0, 0.106, 0], 0.054, 0.008)
    drum(rubber, [0, 0.25, 0], 0.039, 0.085, true)
    drum(alloy, [0, 0.25, s * 0.042], 0.031, 0.006, true)
    target([0, 0.25, s * 0.046], [0, 0, s], 0.024)
  })
  const forearm = casting('ATD forearm', mat, ({ mold, drum }) => {
    mold(gold, [
      [0, 0, 0.025, 0.027],
      [0.052, 0, 0.041, 0.04],
      [0.116, 0, 0.036, 0.036],
      [0.202, 0, 0.024, 0.028],
      [0.237, 0, 0.022, 0.025],
    ])
    drum(rubber, [0, 0.224, 0], 0.027, 0.017)
  })
  const hand = casting('ATD grip', mat, ({ oval, tube }) => {
    oval(gold, [-0.026, 0.02, s * 0.01], [0.05, 0.042, 0.025], -0.43)
    for (let j = 0; j < 4; j++) {
      const y = 0.004 + j * 0.018
      tube(gold, 0.009, [
        [-0.043, y, s * 0.023],
        [-0.076, y, s * 0.019],
        [-0.084, y, -s * 0.006],
        [-0.078, y, -s * 0.019],
      ])
    }
    tube(gold, 0.013, [
      [-0.025, 0.04, 0],
      [-0.041, 0.048, -s * 0.024],
      [-0.061, 0.056, -s * 0.035],
    ])
  })
  root.add(upper, forearm, hand)
  const shoulder = V(),
    wrist = V(),
    elbow = V(),
    bend = V(),
    line = V()
  const base = V(-0.106, 1.153, hub.z + s * 0.181)
  const cross = V(),
    pole = V(),
    matrix = new T.Matrix4()
  function link(part, from, to) {
    line.subVectors(to, from).normalize()
    cross.set(line.y, -line.x, 0).normalize()
    pole.crossVectors(cross, line)
    part.quaternion.setFromRotationMatrix(matrix.makeBasis(cross, line, pole))
    part.position.copy(from)
  }
  return function (chest, release, raise, settle) {
    shoulder.copy(base).applyMatrix4(chest.matrix)
    wrist.set(
      -0.455 + 0.064 * release + 0.095 * settle,
      1.067 + 0.102 * raise - 0.16 * settle,
      hub.z + s * (0.178 + 0.107 * release - 0.049 * settle),
    )
    hand.position.copy(wrist)
    hand.rotation.set(-s * 0.39 * release, s * 0.27 * release, -0.24 * raise + 0.22 * settle)
    line.subVectors(wrist, shoulder)
    const length = line.length()
    line.divideScalar(length)
    const projection = (length * length + 0.25 ** 2 - 0.237 ** 2) / (2 * length)
    bend.set(0, -1, s * 0.28)
    bend.addScaledVector(line, -bend.dot(line)).normalize()
    elbow
      .copy(shoulder)
      .addScaledVector(line, projection)
      .addScaledVector(bend, Math.sqrt(Math.max(0, 0.25 ** 2 - projection ** 2)))
    link(upper, shoulder, elbow)
    link(forearm, elbow, wrist)
  }
}

// A venting, gathered driver cushion. Expand along the steering column
// and flatten against the occupant before the fabric drapes over the rim.
function airbag() {
  const geometry = new T.SphereGeometry(1, 48, 28)
  const pos = geometry.attributes.position
  const rest = pos.array.slice()
  pos.array.fill(0)
  const mesh = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ color: 0xf2f0db, roughness: 0.89, side: T.DoubleSide }),
  )
  mesh.name = 'ATD driver airbag'
  mesh.rotation.z = columnTilt
  mesh.position.copy(hub).addScaledVector(axis, 0.046)
  mesh.frustumCulled = false
  function update(t) {
    mesh.visible = t > 0.013
    if (!mesh.visible) return
    const deploy = smoothstep(t, 0.013, 0.041)
    const compress = smoothstep(t, 0.041, 0.097) * (1 - smoothstep(t, 0.098, 0.17))
    const vent = smoothstep(t, 0.095, 0.39)
    const depth = deploy * (0.232 - 0.092 * compress - 0.163 * vent)
    const r = deploy * (0.288 - 0.094 * vent)
    for (let i = 0; i < rest.length; i += 3) {
      const x = rest[i],
        y = rest[i + 1],
        z = rest[i + 2]
      const a = Math.atan2(z, y)
      const edge = 1 - x * x
      const fold = (1 + 0.07 * vent) * sin(15 * a + 2 * x) * edge
      const gather = 0.016 * fold + 0.01 * sin(8 * a + 3 * x) * edge
      const shape = r * (1 + gather * (1 + 2 * vent))
      pos.setXYZ(
        i / 3,
        depth * (0.5 + x * 0.5) +
          gather * (0.45 + vent) * deploy +
          0.048 * compress * smoothstep(y, 0.05, 0.82),
        y * shape - (0.205 + 0.085 * x) * vent,
        z * shape,
      )
    }
    pos.needsUpdate = true
    geometry.computeVertexNormals()
  }
  return { mesh, update }
}

export function makeCrashDummy() {
  const root = new T.Group()
  root.name = 'Belted test dummy'
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.61 })
  const head = headForm(mat),
    torso = chestForm(mat),
    belt = shoulderWebbing(),
    cushion = airbag()
  const neck = casting('ATD neck', mat, ({ drum }) => {
    drum(rubber, [0, 0.042, 0], 0.043, 0.092)
    for (let i = 0; i < 5; i++)
      drum(i % 2 ? alloy : 0x45494e, [0, i * 0.017 + 0.009, 0], 0.047, 0.009)
  })
  root.add(lowerBody(mat), torso, neck, head, belt.mesh, cushion.mesh)
  const arms = [arm(1, mat, root), arm(-1, mat, root)]
  const n = V(),
    up = V()
  let lastTime
  function update(test) {
    const t = T.MathUtils.clamp(test.impactTime, 0, 0.46)
    if (t === lastTime) return
    lastTime = t
    // A staged, illustrative response to deceleration. The belt takes up
    // first, the head lags the chest, then both rebound toward the seat.
    const pulse = (a, b, c) => smoothstep(t, a, b) * (1 - smoothstep(t, b, c))
    const load = pulse(0.001, 0.082, 0.2),
      rebound = pulse(0.146, 0.21, 0.34)
    const slump = smoothstep(t, 0.21, 0.46)
    const angle = 0.127 * load - 0.036 * rebound + 0.04 * slump
    torso.rotation.z = angle
    torso.position.copy(hip).sub(n.copy(hip).applyQuaternion(torso.quaternion))
    torso.position.x -= 0.021 * load + 0.006 * slump
    torso.position.y -= 0.012 * load + 0.006 * slump
    torso.updateMatrix()
    belt.update(torso)
    const nod = pulse(0.016, 0.096, 0.201) - 0.34 * pulse(0.167, 0.232, 0.36)
    neck.position.set(-0.11, 1.221, hub.z).applyMatrix4(torso.matrix)
    neck.rotation.z = angle + 0.184 * nod + 0.064 * slump
    up.copy(vertical).applyQuaternion(neck.quaternion)
    head.position.copy(neck.position).addScaledVector(up, 0.067)
    head.position.x -= 0.026
    head.rotation.z = angle + 0.313 * nod + 0.13 * slump
    const release = smoothstep(t, 0.028, 0.067),
      raise = pulse(0.03, 0.108, 0.27)
    for (const place of arms) place(torso, release, raise, slump)
    cushion.update(t)
  }
  update({ impactTime: -1 })
  function dispose() {
    root.traverse((part) => part.geometry?.dispose())
    for (const material of [mat, belt.mesh.material, cushion.mesh.material]) material.dispose()
    root.removeFromParent()
  }
  return { root, update, dispose }
}
