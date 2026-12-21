import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { frontalOffsets } from './crushPanels.js'

const { smoothstep } = T.MathUtils
const boot = 0x232933,
  stainless = 0xc5ced5
const camera = 0x12cce8,
  front = 0xffb819,
  rear = 0xff732b,
  floor = 0x97d955
const up = new T.Vector3(0, 1, 0)

// The temporary leads use the test fixtures' travel, with slack taken up
// between clips. One relative morph also works on the two torn shell halves.
function loomTravel(position) {
  const offset = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    const rack = smoothstep(x, 1.215, 1.51)
    const pod = z > 0 ? 1 - smoothstep(x, -0.52, -0.065) : 0
    const seat = y < 1.28 ? 1 - smoothstep(x, 0.19, 0.52) : 0
    offset.setXYZ(i, 0.24 * pod + 0.2 * seat - 0.135 * rack, 0.024 * rack, 0)
  }
  return offset
}

// Body coordinates in metres. Each side has four independent recorder inputs.
// Batch the seat and floor sensors together. Each video lead shares its
// camera's visibility layer so it stays out of the corresponding feed.
export function makeLabLoom() {
  const sensors = []
  const frontVideo = []
  const rearVideo = []
  let parts
  function add(g, hex, at) {
    if (at) g.translate(...at)
    const tint = new T.Color(hex)
    const color = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
    for (let i = 0; i < color.count; i++) color.setXYZ(i, tint.r, tint.g, tint.b)
    g.setAttribute('color', color)
    g.deleteAttribute('uv')
    parts.push(g)
  }
  function box(hex, at, size) {
    add(new T.BoxGeometry(...size), hex, at)
  }
  function collar(hex, at, r, h, axis = up) {
    const rotation = new T.Quaternion().setFromUnitVectors(up, axis)
    add(new T.CylinderGeometry(r, r, h, 8).applyQuaternion(rotation), hex, at)
  }
  for (const side of [-1, 1]) {
    const at = (x, y, z) => [x, y, side * z]
    const out = new T.Vector3(0, 0, side)
    function lead(hex, points, bands) {
      const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...at(...p))))
      add(new T.TubeGeometry(path, Math.ceil(path.getLength() / 0.022), 0.005, 6), hex)
      for (const t of bands)
        collar(boot, path.getPointAt(t).toArray(), 0.0075, 0.017, path.getTangentAt(t))
    }
    function plug(hex, x, y, z) {
      collar(stainless, at(x, y, z + 0.005), 0.011, 0.015, out)
      collar(boot, at(x, y, z + 0.019), 0.009, 0.017, out)
      collar(hex, at(x, y, z + 0.026), 0.0095, 0.004, out)
    }
    parts = sensors
    const ports = [1.57, 1.635, 1.7, 1.765]
    const tail = (i) => [
      [ports[i], 1.11, 0.438],
      [ports[i], 1.11, 0.403],
    ]
    const colors = [floor, front, rear]
    colors.forEach((hex, i) => plug(hex, ports[i], 1.11, 0.385))

    // Head-restraint accelerometers clamp to the outboard post. The leads
    // curl around the shoulder of each seat, clear of the occupants and belts.
    for (const [x, y, z, hex] of [
      [0.091, 1.225, 0.454, front],
      [1.086, 1.209, 0.493, rear],
    ]) {
      collar(boot, at(x, y, z), 0.016, 0.017)
      box(stainless, at(x, y, z + 0.025), [0.028, 0.017, 0.032])
      box(hex, at(x - 0.014, y, z + 0.025), [0.003, 0.013, 0.021])
      collar(boot, at(x, y, z + 0.043), 0.007, 0.011, out)
    }

    // Paired floor and front-seat runs share a channel outside the battery,
    // then climb over the wheelhouse just below the quarter-window shelf.
    const channel = (h) => [
      [0.48, 0.441 + h, 0.695],
      [0.65, 0.454 + h, 0.7],
      [0.753, 0.524 + h, 0.702],
      [0.836, 0.738 + h, 0.705],
      [0.925, 0.983 + h, 0.7],
      [1.005, 1.062 + h, 0.684],
      [1.146, 1.073 + h, 0.615],
      [1.243, 1.045 + h, 0.555],
      [1.319, 0.973 + h, 0.527],
    ]
    for (const x of [0.485, 0.635]) box(boot, at(x, 0.45, 0.696), [0.019, 0.048, 0.019])
    const sensor = at(0.326, 0.43, 0.673)
    box(stainless, sensor, [0.088, 0.008, 0.07])
    box(boot, at(0.326, 0.444, 0.673), [0.048, 0.021, 0.042])
    box(floor, at(0.326, 0.455, 0.673), [0.036, 0.003, 0.032])
    for (const x of [0.294, 0.358]) collar(boot, at(x, 0.436, 0.673), 0.005, 0.005)
    lead(
      floor,
      [
        [0.347, 0.444, 0.673],
        [0.377, 0.443, 0.677],
        [0.412, 0.441, 0.691],
        ...channel(0),
        [1.433, 0.949, 0.505],
        [1.529, 0.98, 0.485],
        [1.565, 1.081, 0.471],
        ...tail(0),
      ],
      [0.04, 0.32, 0.54, 0.71, 0.89],
    )
    lead(
      front,
      [
        [0.091, 1.225, 0.496],
        [0.094, 1.224, 0.538],
        [0.136, 1.194, 0.575],
        [0.16, 1.109, 0.589],
        [0.131, 0.943, 0.601],
        [0.115, 0.724, 0.606],
        [0.136, 0.519, 0.636],
        [0.191, 0.463, 0.67],
        [0.313, 0.462, 0.693],
        ...channel(0.017),
        [1.431, 0.974, 0.51],
        [1.573, 0.998, 0.498],
        [1.628, 1.086, 0.472],
        ...tail(1),
      ],
      [0.078, 0.17, 0.26, 0.44, 0.64, 0.785, 0.935],
    )
    lead(
      rear,
      [
        [1.086, 1.209, 0.535],
        [1.089, 1.211, 0.569],
        [1.139, 1.214, 0.587],
        [1.208, 1.183, 0.556],
        [1.226, 1.125, 0.494],
        [1.293, 1.082, 0.465],
        [1.449, 1.047, 0.452],
        [1.62, 1.041, 0.483],
        [1.684, 1.091, 0.47],
        ...tail(2),
      ],
      [0.125, 0.336, 0.57, 0.845],
    )

    // Route each video lead up its own bracket and around the moonroof.
    // A short service loop drops from the rear header to the recorder.
    const driver = side > 0
    parts = driver ? frontVideo : rearVideo
    plug(camera, ports[3], 1.11, 0.385)
    const pod = driver ? [-0.6, 1.355, 0.055] : [0.075, 1.375, 0.055]
    plug(camera, ...pod)
    const header = driver
      ? [
          [-0.6, 1.355, 0.074],
          [-0.598, 1.36, 0.102],
          [-0.57, 1.381, 0.13],
          [-0.534, 1.411, 0.144],
          [-0.484, 1.439, 0.147],
          [-0.372, 1.482, 0.13],
          [-0.27, 1.502, 0.137],
          [-0.097, 1.536, 0.151],
          [-0.085, 1.547, 0.31],
          [-0.071, 1.542, 0.441],
          [0.004, 1.55, 0.492],
          [0.422, 1.581, 0.495],
        ]
      : [
          [0.075, 1.375, 0.074],
          [0.075, 1.379, 0.101],
          [0.076, 1.409, 0.105],
          [0.077, 1.448, 0.025],
          [0.077, 1.493, 0.018],
          [0.077, 1.561, 0.019],
          [0.104, 1.592, 0.02],
          [0.39, 1.592, 0.02],
          [0.462, 1.589, 0.052],
          [0.489, 1.586, 0.148],
          [0.493, 1.58, 0.412],
          [0.54, 1.582, 0.482],
        ]
    lead(
      camera,
      [
        ...header,
        [0.919, 1.587, 0.495],
        [1.328, 1.574, 0.495],
        [1.601, 1.539, 0.49],
        [1.724, 1.507, 0.485],
        [1.772, 1.438, 0.477],
        [1.796, 1.26, 0.486],
        [1.79, 1.152, 0.475],
        ...tail(3),
      ],
      [0.061, 0.192, 0.31, 0.457, 0.611, 0.762, 0.882, 0.961],
    )
  }
  const root = new T.Group()
  root.name = 'Impact Lab sensor leads and camera harness'
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.57,
    metalness: 0.12,
  })
  function batch(shapes, name, layer) {
    const geometry = mergeGeometries(shapes)
    for (const g of shapes) g.dispose()
    geometry.morphTargetsRelative = true
    geometry.morphAttributes.position = [loomTravel(geometry.attributes.position)]
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    mesh.layers.set(layer)
    root.add(mesh)
    return mesh
  }
  batch(sensors, 'Seat and floor sensor leads', 0)
  batch(frontVideo, 'Front camera lead', 2)
  // The rear pod cantilevers over the tear plane. Its lead stays attached
  // to that bracket while the long forward runs part with the shell.
  batch(rearVideo, 'Rear camera lead', 3).userData.labSection = 1
  return {
    root,
    update(test) {
      const buckle = test.program || test.side ? 0 : frontalOffsets(test.crush).buckle
      for (const lead of root.children) lead.morphTargetInfluences[0] = buckle
    },
    dispose() {
      root.removeFromParent()
      for (const lead of root.children) lead.geometry.dispose()
      material.dispose()
    },
  }
}
