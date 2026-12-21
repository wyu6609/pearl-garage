import * as T from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { barX, barTop } from '../roofKit.js'

const { smoothstep } = T.MathUtils
const black = 0x101215,
  satin = 0x272a2f,
  rubber = 0x16181c,
  steel = 0x949ba5

// Rail centers sampled from the two shoulders in cabin.js. Dimensions
// below are millimeters, relative to the load face of each crossbar.
const rails = [
  { half: 604.95, height: 1690, pitch: 0.0665 },
  { half: 597.2, height: 1705, pitch: -0.0156 },
]

// One draw per moving rigid part. Keep the cap lettering and the torque
// key geometric, so they stay sharp without loading a font or texture.
function casting(build, metalness = 0.32) {
  const pieces = []
  build((tint, geometry) => {
    const part = geometry.index ? geometry.toNonIndexed() : geometry
    part.deleteAttribute('uv')
    const rgb = new T.Color(tint)
    const colors = new Float32Array(3 * part.attributes.position.count)
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
    part.setAttribute('color', new T.BufferAttribute(colors, 3))
    pieces.push(part)
  })
  const result = mergeGeometries(pieces)
  for (const piece of pieces) piece.dispose()
  result.scale(0.001, 0.001, 0.001)
  return new T.Mesh(
    result,
    new T.MeshStandardMaterial({
      vertexColors: true,
      metalness,
      roughness: 0.33,
    }),
  )
}

function extrusion(shape, depth, bevel) {
  return new T.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: !!bevel,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 5,
  })
}

function pin(radius, depth, z, sides = 20) {
  return new T.CylinderGeometry(radius, radius, depth, sides)
    .rotateX(Math.PI / 2)
    .translate(0, 0, z)
}

// Rounded leading edge, tapered trailing edge and a recessed T-track
// with a flush split rubber insert along the top.
function wing(add, half) {
  const airfoil = new T.Shape()
  airfoil.moveTo(-40, -16)
  airfoil.bezierCurveTo(-40, -6, -32, -1, -14, -1)
  airfoil.lineTo(11, -1)
  airfoil.bezierCurveTo(23, -1, 40, -7, 40, -13)
  airfoil.bezierCurveTo(40, -19, 19, -27, 3, -29)
  airfoil.bezierCurveTo(-21, -32, -40, -28, -40, -16)
  const span = 2 * (half - 18)
  add(satin, toCreasedNormals(extrusion(airfoil, span, 0)).translate(0, 0, -span / 2))
  for (const x of [-6, 6]) add(black, new T.BoxGeometry(10, 2, span).translate(x, -1, 0))
}

// Rings sweep down from a small crown into the flared gasket. Following
// the rail pitch only near the bottom leaves both aerofoils level.
function shell(rows, pitch) {
  const points = [],
    indices = []
  const count = 20
  rows.forEach(([y, rx, inside, outside, slope], i) => {
    const center = (inside + outside) / 2
    const radius = (outside - inside) / 2
    const round = (q) => Math.sign(q) * Math.sqrt(Math.abs(q))
    for (let j = 0; j < count; j++) {
      const t = (j * 2 * Math.PI) / count
      const x = rx * round(Math.cos(t))
      points.push(x, y + pitch * x * slope, center + radius * round(Math.sin(t)))
      if (i) {
        const a = i * count + j,
          b = i * count + ((j + 1) % count)
        indices.push(a, a - count, b, b, a - count, b - count)
      }
    }
  })
  const base = (rows.length - 1) * count
  for (let i = 1; i < count - 1; i++) indices.push(0, i + 1, i, base, base + i, base + i + 1)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function foot(add, side, { half, pitch, height }) {
  const bottom = height - barTop * 1000
  const mount = (color, shape) =>
    add(color, shape.translate(0, 0, half).rotateY(side === 1 ? 0 : Math.PI))
  mount(
    rubber,
    shell(
      [
        [bottom + 10, 70, -32, 33, 1],
        [bottom + 8, 74, -34, 35, 1],
        [bottom + 1, 76, -35, 36, 1],
        [bottom - 5, 74, -32, 34, 1],
      ],
      side * pitch,
    ),
  )
  mount(
    satin,
    shell(
      [
        [1, 34, -48, 7, 0],
        [0, 41, -55, 15, 0],
        [-4, 46, -57, 20, 0],
        [-14, 49, -57, 26, 0],
        [-27, 54, -53, 30, 0],
        [-39, 59, -43, 32, 0],
        [bottom + 23, 69, -29, 34, 0.8],
        [bottom + 12, 71, -30, 35, 1],
        [bottom + 7, 70, -31, 34, 1],
      ],
      side * pitch,
    ),
  )
  const cap = new T.Shape()
  cap.moveTo(-52, -74)
  cap.quadraticCurveTo(-61, -74, -56, -60)
  cap.lineTo(-41, -24)
  cap.quadraticCurveTo(-37, -16, -27, -16)
  cap.lineTo(27, -16)
  cap.quadraticCurveTo(37, -16, 41, -24)
  cap.lineTo(56, -60)
  cap.quadraticCurveTo(61, -74, 52, -74)
  cap.closePath()
  mount(black, extrusion(cap, 22, 2).translate(0, 0, 14))
  mount(0x202328, extrusion(cap, 2, 1).scale(0.948, 0.924, 1).translate(0, -3.4, 36.8))
  mount(black, pin(14, 3, 40).translate(0, -36, 0))
  mount(0x44484f, pin(11.7, 1, 41.4).translate(0, -36, 0))
  mount(black, pin(6, 1, 42).translate(0, -36, 0))
  // White THULE logotype on the outside of each molded foot.
  // prettier-ignore
  const letters = [
    [[0,10],[10,10],[10,7],[6.5,7],[6.5,0],[3.5,0],[3.5,7],[0,7]],
    [[11,0],[11,10],[14,10],[14,6.5],[18,6.5],[18,10],[21,10],[21,0],[18,0],[18,4],[14,4],[14,0]],
    [[22,10],[25,10],[25,3],[29,3],[29,10],[32,10],[32,2],[30,0],[24,0],[22,2]],
    [[33,10],[36,10],[36,3],[42,3],[42,0],[33,0]],
    [[43,0],[43,10],[52,10],[52,7.5],[46,7.5],[46,6.2],[51,6.2],[51,3.8],[46,3.8],[46,2.5],[52,2.5],[52,0]],
  ]
  for (const path of letters) {
    const shape = new T.Shape(path.map(([x, y]) => new T.Vector2((x - 26) * 1.28, y * 1.25 - 68)))
    mount(0xf1f2f4, new T.ShapeGeometry(shape).translate(0, 0, 40.15))
  }
}

function bolt(add) {
  add(steel, pin(4, 31, -15))
  for (let i = 0; i < 10; i++) add(0x5a606b, pin(4.6, 1.2, -2 - i * 2.9, 9))
  add(steel, pin(10.2, 2, 0))
  add(0x363a41, pin(9, 4, 2.5, 6))
  add(black, pin(4.6, 0.6, 4.6, 6))
  add(0x7f8691, new T.BoxGeometry(5, 1.4, 0.5).translate(6, 0, 4.6))
}

function hexKey(add) {
  const path = new T.CurvePath()
  const a = new T.Vector3(0, 0, 45),
    b = new T.Vector3(9, 0, 54)
  path.add(new T.LineCurve3(new T.Vector3(0, 0, 4), a))
  path.add(new T.QuadraticBezierCurve3(a, new T.Vector3(0, 0, 54), b))
  path.add(new T.LineCurve3(b, new T.Vector3(64, 0, 54)))
  add(0xc7cbd1, new T.TubeGeometry(path, 18, 4, 6))
  add(
    0x404651,
    pin(6.4, 32, 0)
      .rotateY(Math.PI / 2)
      .translate(50, 0, 54),
  )
}

function fade(part, alpha) {
  part.visible = alpha > 0
  part.material.opacity = alpha
  part.material.transparent = alpha < 1
  part.material.depthWrite = alpha === 1
}

export function makeRoofBars() {
  const root = new T.Group()
  root.name = 'WingBar Edge'
  const screw = casting(bolt, 0.65),
    tool = casting(hexKey, 0.58)
  const bars = barX.map((x, i) => {
    const rail = rails[i]
    const bar = casting((add) => {
      wing(add, rail.half)
      for (const side of [-1, 1]) foot(add, side, rail)
    })
    bar.name = i ? 'Rear crossbar' : 'Front crossbar'
    bar.position.x = x
    root.add(bar)
    const fasteners = [-1, 1].map((side) => {
      const socket = new T.Group()
      socket.position.set(0, -0.036, (side * (rail.half + 42)) / 1000)
      socket.rotation.y = side < 0 ? Math.PI : 0
      const bolt = screw.clone(),
        key = tool.clone()
      bolt.name = 'Mounting screw'
      key.name = 'Hex key'
      socket.add(bolt, key)
      bar.add(socket)
      return { bolt, key }
    })
    return { bar, fasteners }
  })
  function pose(front, rear, fasten) {
    root.visible = front > 0 || rear > 0
    const approach = 1 - smoothstep(fasten, 0, 0.39)
    const turns = smoothstep(fasten, 0.29, 0.84)
    const withdraw = smoothstep(fasten, 0.84, 1)
    const travel = 0.161 * approach + 0.029 * (1 - turns)
    for (const [i, { bar, fasteners }] of bars.entries()) {
      const progress = i ? rear : front
      fade(bar, smoothstep(progress, 0, 0.22))
      bar.position.y = barTop + 0.36 * (1 - smoothstep(progress, 0, 1))
      for (const { bolt, key } of fasteners) {
        bolt.rotation.z = key.rotation.z = (0.2 + i * 0.34 - 4 * turns) * Math.PI
        bolt.position.z = travel
        key.position.z = travel + 0.11 * withdraw
        fade(bolt, smoothstep(fasten, 0, 0.14))
        fade(key, smoothstep(fasten, 0.09, 0.25) * (1 - withdraw))
      }
    }
  }
  pose(0, 0, 0)
  return { root, pose }
}
