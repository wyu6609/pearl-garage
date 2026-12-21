import * as T from 'three'
import { severeImpact, sideProfile } from '../sideMotion.js'
import { frontalOffsets } from './crushPanels.js'
import { axis, columnTilt, hub } from './steering.js'

const { PI, sin, cos } = Math
const { smoothstep } = T.MathUtils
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
export function casting(name, material, shape) {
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

export function headForm(mat) {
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

export function chestForm(mat) {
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
export function shoulderWebbing() {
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
  function update(chest, anchorX = 0, anchorZ = 0) {
    for (const [i, [x, y, z, weight]] of stations.entries()) {
      p.set(i ? x : x + anchorX, y, i ? z : z + anchorZ)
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

export function lowerBody(mat) {
  const legs = casting('ATD pelvis and legs', mat, ({ oval, drum, target, tube }) => {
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
  // Fold the lower limbs as the footwell closes. The pelvis and lap
  // webbing stay fixed to the seat while the knees rise above the floor.
  const folded = legs.geometry.attributes.position.clone()
  for (let i = 0; i < folded.count; i++) {
    const x = folded.getX(i)
    const y = folded.getY(i)
    const weight = smoothstep(-x, 0.248, 0.53)
    // Rotate the shins under the raised knee rather than pushing the toes
    // through the rear face of the dashboard.
    const angle = 0.89 * (1 - smoothstep(y, 0.635, 0.739))
    const dx = x + 0.486,
      dy = y - 0.751
    folded.setX(i, -0.486 + dx * cos(angle) - dy * sin(angle) + 0.182 * weight)
    folded.setY(i, 0.751 + dx * sin(angle) + dy * cos(angle) + 0.102 * weight)
  }
  const tucked = legs.geometry.attributes.position.clone()
  for (let i = 0; i < tucked.count; i++) {
    const z = tucked.getZ(i)
    tucked.setZ(i, z - 0.114 * smoothstep(z, 0.24, 0.57) - 0.087 * smoothstep(z, 0.57, 0.7))
  }
  legs.geometry.morphAttributes.position = [folded, tucked]
  legs.updateMorphTargets()
  return legs
}

// Upper and lower arm lengths stay fixed. The elbow bends down and out
// when the wrists are pushed off the wheel by the inflating cushion.
export function arm(side, mat, root) {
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
  return function (chest, release, raise, settle, side, drift, lap = false, damage, steering = 0) {
    shoulder.copy(base).applyMatrix4(chest.matrix)
    wrist.set(
      -0.455 + 0.064 * release + 0.095 * settle,
      1.067 + 0.102 * raise - 0.16 * settle,
      hub.z + s * (0.178 + (side ? 0.012 : 0.107) * release - 0.049 * settle) + drift,
    )
    // The outboard arm recoils below the curtain as its grip releases.
    if (!side && !lap && s > 0) {
      wrist.x += 0.088 * release
      wrist.y -= 0.156 * raise
      wrist.z -= 0.043 * release
    }
    if (lap) wrist.set(-0.355 - 0.06 * raise, 0.866 + 0.083 * raise, hub.z + s * 0.123 + drift)
    if (damage) {
      const { drop, buckle, sign, sideTuck } = damage
      // Follow the collapsing column briefly, then let each wrist fall
      // toward the seat edge with the elbow still on its two-link arc.
      wrist.x += buckle * (lap ? 0.084 : 0.14) * (1 - drop)
      wrist.y -= buckle * 0.05 * (1 - drop)
      wrist.lerp(
        bend.set(
          -0.402 + 0.098 * buckle + 0.032 * s * sign,
          s > 0 ? 0.707 : 0.819,
          hub.z + s * (s > 0 ? 0.224 : 0.146),
        ),
        drop,
      )
      if (s > 0) wrist.z -= sideTuck * 0.154
    }
    if (steering) wrist.sub(hub).applyAxisAngle(axis, steering).add(hub)
    hand.position.copy(wrist)
    hand.rotation.set(
      lap ? s * 1.42 : -s * 0.39 * release,
      s * 0.27 * release,
      -0.24 * raise + 0.22 * settle,
    )
    if (steering) hand.rotateOnWorldAxis(axis, steering)
    if (damage) {
      hand.rotation.z += damage.drop * (1.18 + 0.26 * s * damage.sign)
      hand.rotation.y += damage.drop * s * 0.57
    }
    line.subVectors(wrist, shoulder)
    const length = damage ? Math.min(line.length(), 0.4869) : line.length()
    if (damage) {
      line.setLength(length)
      hand.position.copy(shoulder).add(line)
    }
    line.divideScalar(length)
    const projection = (length * length + 0.25 ** 2 - 0.237 ** 2) / (2 * length)
    bend.set(0, -1, s * (lap ? 0.04 : side ? 0.28 - 0.34 * release : 0.28))
    if (damage) {
      bend.lerp(pole.set(0.46, -0.57, s * 0.9), damage.drop)
      if (s > 0) bend.z -= damage.sideTuck * 0.78
    }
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
  // Both front cushions can inflate closer to the dash lens than its
  // near plane (set to exclude the mirror). Keep the fabric closed in
  // that view while preserving the projected silhouette and UVs.
  mesh.material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n gl_Position.z = max(gl_Position.z, -0.9999 * gl_Position.w);',
    )
  }
  mesh.name = 'ATD driver airbag'
  mesh.rotation.z = columnTilt
  mesh.position.copy(hub).addScaledVector(axis, 0.046)
  mesh.frustumCulled = false
  function update(t, motion, buckle) {
    mesh.visible = t > 0.013
    if (!mesh.visible) return
    mesh.position.copy(hub).addScaledVector(axis, 0.046)
    mesh.position.x += 0.14 * buckle
    mesh.position.y -= 0.05 * buckle
    mesh.scale.set(1 - 0.52 * buckle, 1 - 0.17 * buckle, 1)
    const deploy = smoothstep(t, 0.013, 0.041)
    const compress = smoothstep(t, 0.041, 0.097) * (1 - smoothstep(t, 0.098, 0.17))
    const vent = smoothstep(t, 0.095, 0.39)
    const depth = deploy * (0.232 - 0.092 * compress * motion - 0.163 * vent)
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

// A broad, tapered cushion unfolds from the top of the dash toward the
// passenger. Keep the root fixed as the nose compresses and fabric vents.
function passengerBag(material) {
  const geometry = new T.SphereGeometry(1, 40, 24)
  const pos = geometry.attributes.position
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'ATD passenger airbag'
  mesh.frustumCulled = false
  mesh.position.set(-0.722, 1.153, -hub.z)
  const profile = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const reach = 0.5 + 0.5 * x
    const gather = sin(16 * Math.atan2(y, z) + 4 * x) * (1 - x * x)
    const seam = 1 - 0.038 * Math.exp(-340 * (x - 0.18) ** 2)
    profile.push({
      reach,
      gather,
      rise: 0.156 * reach + 0.206 * y * reach ** 0.35 * seam,
      width: 0.258 * z * seam,
    })
  }
  pos.array.fill(0)
  function update(t, motion, buckle) {
    mesh.visible = t > 0.013
    if (!mesh.visible) return
    mesh.position.set(-0.722 + 0.254 * buckle, 1.153 - 0.06 * buckle, -hub.z)
    mesh.scale.set(1 - 0.71 * buckle, 1 - 0.11 * buckle, 1)
    const fill = smoothstep(t, 0.013, 0.043)
    const load = smoothstep(t, 0.043, 0.09) * (1 - smoothstep(t, 0.095, 0.17))
    const vent = smoothstep(t, 0.098, 0.42)
    const depth = 0.479 - 0.112 * load * motion - 0.263 * vent
    for (let i = 0; i < profile.length; i++) {
      const { reach, gather, rise, width } = profile[i]
      const fold = gather * (0.006 + 0.016 * vent)
      pos.setXYZ(
        i,
        fill * (depth * reach + fold + 0.067 * buckle * vent * smoothstep(reach, 0, 0.15)),
        fill * (rise * (1 - 0.49 * vent) - 0.27 * reach * vent + fold),
        fill * width * (1 - 0.21 * vent),
      )
    }
    pos.needsUpdate = true
    geometry.computeVertexNormals()
  }
  return { mesh, update }
}

// A continuous roof-rail bag with a front chamber under the A pillar,
// a narrower bridge at the B pillar and a second lobe over the rear seat.
// Both sides share the fabric and the animated mesh on a frontal run.
function roofCurtains(material) {
  const geometry = new T.BoxGeometry(2, 2, 2, 144, 32, 1)
  const pos = geometry.attributes.position
  const fabric = material.clone()
  fabric.vertexColors = true
  const color = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
  geometry.setAttribute('color', color)
  const panel = new T.Mesh(geometry, fabric)
  panel.name = 'ATD side curtain'
  panel.frustumCulled = false
  const opposite = panel.clone()
  opposite.name = 'ATD opposite curtain'
  opposite.scale.z = -1

  // Each point is described once in the flat pattern. Depth and shading
  // follow the stitched baffles, round tethers and the perimeter weld.
  const profile = []
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) + 1) / 2
    const v = (1 - pos.getY(i)) / 2
    const x = -0.327 + 2.01 * u
    const top = 1.609 - 0.094 * (1 - u) ** 10 - 0.038 * u ** 9
    const front = u < 1 / 3
    const section = front ? 3 * u : Math.min(1, (u - 1 / 3) * 2)
    const lobe = Math.max(0, sin(PI * section)) ** 0.39
    const edge = Math.min(4 * u, 4 * (1 - u), v, 1 - v)
    const hem = 1 - smoothstep(edge, 0.012, 0.065)
    const pleat = sin(PI * (12 * u + 0.052 * sin(PI * v)))
    const ribs = smoothstep(v, 0.08, 0.2) * (1 - smoothstep(v, 0.77, 0.89))
    const seam = (1 - smoothstep(Math.abs(pleat), 0.13, 0.61)) * ribs
    const column = Math.round(12 * u - 0.5)
    const radius = Math.hypot(
      (12 * u - column - 0.5) * 0.186,
      (v - (column % 2 ? 0.41 : 0.59)) * 0.485,
    )
    const dimple = 1 - smoothstep(radius, 0.006, 0.036)
    const pinch = Math.max(hem, seam, dimple)
    const shade = 1 - 0.34 * pinch - 0.11 * hem - 0.21 * dimple
    color.setXYZ(i, shade, shade, shade)
    const chamber = (0.041 + 0.025 * lobe) * (0.83 + 0.17 * Math.abs(pleat))
    const thickness = pos.getZ(i) * (0.002 + chamber * (1 - 0.94 * pinch))
    const fold = 0.0028 * sin(u * 157 + 4 * v) + 0.0016 * cos(46 * v + 12 * u)
    const drop =
      0.375 + 0.144 * lobe + 0.012 * Math.abs(pleat) - 0.078 * (1 - u) ** 8 - 0.067 * u ** 6
    const reach = 0.409 * (1 - u) ** 3 - 0.012 * sin(22 * u)
    const crush = (0.11 + 0.07 * v) * (1 - smoothstep(x, 0, 0.79))
    const delay = 0.005 * Math.abs(u - 0.4) + 0.002 * v
    profile.push({ x, v, top, drop, reach, fold, thickness, crush, delay })
  }
  pos.array.fill(0)
  const center = V(),
    shoulder = V()
  function update(t, side, intrusion, dual, head, offsets, torso) {
    panel.visible = (!!side || dual) && t > 0.009
    opposite.visible = dual && panel.visible
    if (!panel.visible) return
    // The leading edge unrolls before the chambers round out. A damped
    // swing brings the hem back against the glass after the initial pulse.
    if (side > 0) {
      center.set(0, 0.102, 0).applyQuaternion(head.quaternion).add(head.position)
      shoulder.set(-0.106, 1.153, hub.z + 0.26).applyMatrix4(torso.matrix)
    }
    const vent = smoothstep(t, 0.077, 0.43)
    const sway = 0.025 * sin(77 * (t - 0.034)) * Math.exp(-15 * Math.max(0, t - 0.034))
    for (let i = 0; i < profile.length; i++) {
      const { x, v, top, drop, reach, fold, thickness, crush, delay } = profile[i]
      const fill = smoothstep(t - delay, 0.009, 0.032)
      const pressure = smoothstep(t - delay, 0.014, 0.036) * (1 - 0.26 * vent)
      const hang = v * fill
      const width = thickness * pressure * (1 - 0.53 * intrusion)
      const across =
        x - reach * hang + offsets.buckle * (0.28 * (1 - smoothstep(x, -0.32, 0.61)) - 0.2)
      const front = 1 - smoothstep(across, 0.15, 0.77)
      const compressed =
        offsets.slide * (0.05 + 0.117 * front) + offsets.buckle * (0.029 + 0.122 * front)
      const height = top - compressed * (1 - 0.69 * hang) - hang * (drop + 0.019 * vent + fold)
      let z = 0.641 + hang * (0.088 + sway) + width + fill * fold * (1 + vent) - intrusion * crush
      // The driver's larger outboard excursion compresses the curtain.
      // Approximate the contact patch with a curved surface at the temple.
      if (side) {
        const hem = 1 - smoothstep(height, 1.12, 1.3)
        const tuck = 0.2 + 0.112 * front + 0.232 * front * hem
        z -= offsets.slide * (tuck - (side > 0 ? 0.3 : 0.05))
      } else z -= offsets.buckle * front * 0.087
      if (side > 0 && across < 0.12) {
        const r2 = (across - center.x) ** 2 + (height - center.y) ** 2
        const arm = (across - shoulder.x) ** 2 + (height - shoulder.y) ** 2
        z = Math.max(
          z,
          center.z + 0.102 + 0.12 * width - 2.7 * r2,
          shoulder.z + 0.023 + 0.1 * width - 4 * arm,
        )
      }
      pos.setXYZ(i, across, height, (side || 1) * z)
    }
    pos.needsUpdate = true
    geometry.computeVertexNormals()
  }
  return { panel, opposite, update }
}

// The outboard seat cushion opens toward the dash and vents on rebound.
function seatAirbag(material) {
  const geometry = new T.BoxGeometry(2, 2, 2, 24, 20, 1)
  const pos = geometry.attributes.position
  const panel = new T.Mesh(geometry, material)
  panel.name = 'ATD seat airbag'
  panel.frustumCulled = false
  const profile = []
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) + 1) / 2
    const v = (1 - pos.getY(i)) / 2
    const rim = (sin(PI * u) * sin(PI * v)) ** 0.34
    const seam = sin(3 * PI * u + 0.55 * sin(PI * v)) ** 8
    const fold = 0.003 * sin(u * 137 + 2 * v) + 0.002 * cos(v * 42 - u * 24)
    const thickness = pos.getZ(i) * (0.002 + rim * (0.056 - 0.035 * seam))
    const x = u * (-0.43 + 0.055 * (2 * v - 1) ** 2)
    const y = (0.5 - v) * (0.4 + 0.156 * rim)
    const crush = 0.15 + 0.18 * v
    profile.push({ x, y, fold, thickness, crush })
  }
  pos.array.fill(0)
  function update(t, side, intrusion) {
    panel.visible = !!side && t > 0.009
    if (!panel.visible) return
    const fill = smoothstep(t, 0.009, 0.027)
    const vent = smoothstep(t, 0.087, 0.39) * 0.8
    for (let i = 0; i < profile.length; i++) {
      const { x, y, fold, thickness, crush } = profile[i]
      const z = 0.631 + 0.101 * fill
      const width = thickness * (1 - vent) * (1 - intrusion * 1.5)
      pos.setXYZ(
        i,
        0.04 + fill * x,
        0.95 + fill * (y - 0.095 * vent),
        side * (z + fill * (width + fold * (1 + vent)) - intrusion * crush),
      )
    }
    pos.needsUpdate = true
    geometry.computeVertexNormals()
  }
  return { mesh: panel, update }
}

// Game response, normalized to the original 50 mph animation. Above that
// speed the belt limits excursion, especially beside the struck door.
// The speedless pose used in isolated model previews retains full motion.
export function restraintMotion(mph = 50, near = false) {
  const ratio = T.MathUtils.clamp(mph, 0, 150) / 50
  if (ratio <= 1) return ratio
  return 1 + (near ? 0.13 : 0.32) * (1 - Math.exp(1 - ratio))
}

// Resolve seat displacements in the same frame as the deformed chassis.
// The report samples the skull relative to each moving seat.
export function seatOffsets(test) {
  const severity = severeImpact(test.mph)
  const offsets = frontalOffsets(test.side ? 0 : test.crush)
  const slide =
    test.side && severity
      ? severity *
        T.MathUtils.clamp((test.intrusion || 0) / sideProfile(test.mph).peakIntrusion, 0, 1)
      : 0
  return { ...offsets, severity, slide }
}

// Stagger the rebound, secondary fold and loose neck joint by seat. All
// motion is a function of physical time, including when scrubbing backward.
export function collapsedPose(t, crush, side, sign, rear = false) {
  const { severity, buckle } = crush
  if (!severity) return null
  const driver = !rear && sign > 0
  const delay = (rear ? 0.047 : 0) + (sign < 0 ? 0.023 : 0)
  const time = t - delay
  const recoil = severity * smoothstep(t, 0.105, 0.204) * (1 - smoothstep(t, 0.204, 0.31))
  const fall = severity * smoothstep(time, 0.216, 0.55)
  const bounce = severity * smoothstep(time, 0.54, 0.62) * (1 - smoothstep(time, 0.62, 0.742))
  const loose = severity * smoothstep(time, 0.296, 0.774)
  const drop = severity * smoothstep(time, 0.175, 0.491)
  const toward = side ? -side * sign : sign > 0 ? -1 : 1
  const pitch = rear ? (side ? 0.72 : 0.43) : side ? (driver ? 0.27 : 0.4) : driver ? 0.115 : 0.206
  const fold = fall - 0.18 * bounce
  return {
    sign,
    drop,
    buckle,
    sideTuck: !rear && side === sign ? crush.slide : 0,
    pitch: pitch * fold - 0.033 * recoil,
    roll: toward * (0.17 * fold + 0.055 * recoil),
    sink: (rear ? 0.102 : 0.058) * fold,
    tilt: toward * (0.19 * fall + 0.28 * loose - 0.14 * bounce),
    nod: (rear ? 0.6 : driver ? 0.71 : 0.77) * fall - 0.2 * recoil + 0.18 * loose - 0.21 * bounce,
    twist: sign * (0.22 * recoil + 0.36 * loose - 0.18 * bounce),
  }
}

export function makeCrashDummy() {
  const root = new T.Group()
  root.name = 'Belted test dummy'
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.61 })
  const head = headForm(mat),
    torso = chestForm(mat),
    belt = shoulderWebbing(),
    cushion = airbag(),
    passenger = passengerBag(cushion.mesh.material),
    curtain = roofCurtains(cushion.mesh.material),
    bolster = seatAirbag(cushion.mesh.material)
  const neck = casting('ATD neck', mat, ({ drum }) => {
    drum(rubber, [0, 0.042, 0], 0.043, 0.092)
    for (let i = 0; i < 5; i++)
      drum(i % 2 ? alloy : 0x45494e, [0, i * 0.017 + 0.009, 0], 0.047, 0.009)
  })
  const legs = lowerBody(mat)
  root.add(
    legs,
    torso,
    neck,
    head,
    belt.mesh,
    cushion.mesh,
    passenger.mesh,
    curtain.panel,
    curtain.opposite,
    bolster.mesh,
  )
  const arms = [arm(1, mat, root), arm(-1, mat, root)]
  const n = V(),
    up = V()
  let lastTime, lastSide, lastIntrusion, lastMph, lastCrush, lastSteering
  function update(test, measureOnly = false) {
    const t = T.MathUtils.clamp(test.impactTime, 0, 0.85)
    const side = test.side || 0
    const intrusion = side ? T.MathUtils.clamp(test.intrusion || 0, 0, 0.32) : 0
    const mph = test.mph
    if (
      t === lastTime &&
      side === lastSide &&
      test.intrusion === lastIntrusion &&
      mph === lastMph &&
      test.crush === lastCrush &&
      test.steering === lastSteering
    )
      return
    lastCrush = test.crush
    lastSteering = test.steering
    const crush = seatOffsets(test)
    const damage = collapsedPose(t, crush, side, 1)
    root.position.set(crush.seatX, 0, -side * crush.slide * (side > 0 ? 0.3 : 0.05))
    lastMph = mph
    lastSide = side
    lastIntrusion = test.intrusion
    lastTime = measureOnly ? undefined : t
    // A staged, illustrative response to deceleration. The belt takes up
    // first, the head lags the chest, then both rebound toward the seat.
    const motion = restraintMotion(mph, side > 0)
    const pulse = (a, b, c) => motion * smoothstep(t, a, b) * (1 - smoothstep(t, b, c))
    const load = pulse(0.001, 0.082, 0.2),
      rebound = pulse(0.146, 0.21, 0.34)
    const slump = smoothstep(t, 0.21, 0.46) * motion * smoothstep(motion, 0.25, 1)
    const angle = 0.127 * load - 0.036 * rebound + 0.04 * slump
    // The struck door and seat cushion limit the driver's near-side
    // excursion. A passenger-side hit leaves more room toward the console.
    const lateral =
      side && side * (pulse(0.003, 0.071, 0.171) - 0.43 * pulse(0.132, 0.205, 0.36) + 0.19 * slump)
    const roll = lateral * (side > 0 ? 0.156 - 0.24 * intrusion : 0.31)
    const pitch = side ? angle * 0.26 : angle
    torso.rotation.set(roll + (damage?.roll || 0), 0, pitch + (damage?.pitch || 0))
    torso.scale.z = 1 - 0.39 * (damage?.sideTuck || 0)
    torso.position
      .copy(hip)
      .sub(n.copy(hip).multiply(torso.scale).applyQuaternion(torso.quaternion))
    torso.position.x -= (side ? 0.005 : 0.021) * load + 0.006 * slump
    torso.position.y -= 0.012 * load + 0.006 * slump + (damage?.sink || 0)
    torso.updateMatrix()
    if (!measureOnly) {
      legs.morphTargetInfluences[0] = crush.buckle
      legs.morphTargetInfluences[1] = damage?.sideTuck || 0
      belt.update(torso, -crush.seatX, side > 0 ? 0.056 * crush.slide : -0.05 * crush.slide)
    }
    const nod = pulse(0.016, 0.096, 0.201) - 0.34 * pulse(0.167, 0.232, 0.36)
    neck.position.set(-0.11, 1.221, hub.z).applyMatrix4(torso.matrix)
    const lateralNod =
      side && side * (pulse(0.009, 0.086, 0.196) - 0.41 * pulse(0.159, 0.221, 0.39) + 0.15 * slump)
    const flex = side ? 0.21 * nod : nod
    neck.rotation.set(roll + 0.24 * lateralNod, 0, pitch + 0.184 * flex + 0.064 * slump)
    if (damage) {
      neck.rotation.x += damage.roll + 0.45 * damage.tilt
      neck.rotation.z += damage.pitch + 0.51 * damage.nod
    }
    up.copy(vertical).applyQuaternion(neck.quaternion)
    head.position.copy(neck.position).addScaledVector(up, 0.067)
    head.position.x -= 0.026
    head.rotation.set(roll + 0.43 * lateralNod, 0, pitch + 0.313 * flex + 0.13 * slump)
    if (damage) {
      head.rotation.x += damage.roll + damage.tilt
      head.rotation.y = damage.twist
      head.rotation.z += damage.pitch + damage.nod
    }
    if (measureOnly) return
    // A parking knock keeps both grips on the wheel. Once a bag opens,
    // the hands release early, with less follow-through at lower speeds.
    const deploy = mph === undefined || mph >= 15
    const release = deploy ? smoothstep(t, 0.028, 0.067) * (0.6 + 0.4 * motion) : 0
    const raise = deploy ? pulse(0.03, 0.108, 0.27) : 0
    const drift = lateral * (side > 0 ? 0.029 : 0.115) * release
    for (const place of arms)
      place(
        torso,
        release,
        side ? raise * 0.33 : raise,
        deploy ? slump : 0,
        side,
        drift,
        false,
        damage,
        test.steering,
      )
    const front = deploy && !side ? t : 0
    cushion.update(front, motion, crush.buckle)
    passenger.update(front, motion, crush.buckle)
    curtain.update(deploy ? t : 0, side, intrusion, !side && mph >= 50, head, crush, torso)
    bolster.mesh.position.z = -side * (side > 0 ? 0.196 : 0.446) * crush.slide
    bolster.update(deploy ? t : 0, side, intrusion)
  }
  update({ impactTime: -1 })
  function dispose() {
    for (const geometry of new Set(root.children.map((part) => part.geometry))) geometry.dispose()
    for (const material of [mat, belt.mesh.material, cushion.mesh.material, curtain.panel.material])
      material.dispose()
    root.removeFromParent()
  }
  return { root, update, dispose }
}
