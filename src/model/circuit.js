import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { circuitPath, circuitBarriers, lot, lotCars } from '../circuit.js'

const white = '#f5f7f7'
const red = '#db3b36'

// Reuse an 18 m section of asphalt along the spline. The central 1.4 m
// keeps constant scale, so arrows stay readable in the narrower home lane.
function racingLine() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  ctx.scale(512 / 11, 1024 / 18)
  ctx.translate(5.5, 0)
  const asphalt = ctx.createLinearGradient(-4.8, 0, 4.8, 0)
  for (const [stop, alpha] of [
    [0, 0.85],
    [0.22, 0.72],
    [0.5, 0.75],
    [0.78, 0.72],
    [1, 0.85],
  ])
    asphalt.addColorStop(stop, 'rgba(35,49,65,' + alpha + ')')
  ctx.fillStyle = asphalt
  ctx.fillRect(-4.8, 0, 9.6, 18)
  for (const sign of [-1, 1]) {
    ctx.save()
    ctx.scale(sign, 1)
    ctx.fillStyle = white
    ctx.fillRect(4.47, 0, 0.135, 18)
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 ? white : red
      ctx.fillRect(4.79, 1.5 * i, 0.65, 1.5)
      ctx.fillStyle = 'rgba(0,12,26,.29)'
      ctx.fillRect(4.79, 1.5 * i, 0.65, 0.04)
    }
    ctx.fillStyle = 'rgba(0,12,26,.32)'
    ctx.fillRect(5.31, 0, 0.13, 18)
    ctx.strokeStyle = 'rgba(4,18,26,.07)'
    ctx.lineWidth = 0.028
    for (let j = 0; j < 9; j++) {
      ctx.beginPath()
      ctx.moveTo(0.72 + j * 0.03, 0)
      ctx.bezierCurveTo(0.74 + j * 0.03, 6, 0.64 + j * 0.03, 12, 0.72 + j * 0.03, 18)
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.fillStyle = 'rgba(247,252,255,.9)'
  for (const y of [0.8, 4.4, 12.6, 16.2]) ctx.fillRect(-0.055, y, 0.11, 1.05)
  ctx.beginPath()
  ctx.moveTo(0, 7)
  for (const [x, y] of [
    [0.62, 8.8],
    [0.13, 8.45],
    [0.13, 10.8],
    [-0.13, 10.8],
    [-0.13, 8.45],
    [-0.62, 8.8],
  ])
    ctx.lineTo(x, y)
  ctx.fill()
  const map = new T.CanvasTexture(canvas)
  map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const curve = new T.CatmullRomCurve3(
    circuitPath.map(([x, z]) => new T.Vector3(x, 0, z)),
    true,
  )
  curve.arcLengthDivisions = 1400
  const repeats = Math.round(curve.getLength() / 18)
  const count = repeats * 48
  const positions = [],
    uv = [],
    indices = []
  // Position and texture distance from centre in metres. Retain a readable
  // white stripe and kerb even while passing through the narrow gate.
  const bands = [
    [1.62, 5.5],
    [1.4, 4.79],
    [1.355, 4.605],
    [1.27, 4.47],
    [0.7, 0.7],
  ]
  // Both edges of each painted stripe have their own vertices. Otherwise
  // the UV gradient kinks at every triangle diagonal through the tapers.
  const across = [...bands.map(([n, w]) => [-n, -w]), ...bands.reverse()]
  const stride = across.length
  for (let i = 0; i <= count; i++) {
    const t = i / count
    const p = curve.getPointAt(t)
    const tangent = curve.getTangentAt(t)
    const open = Math.max(
      T.MathUtils.smoothstep(p.x, 2, 18),
      T.MathUtils.smoothstep(-p.x, 80, 97),
      T.MathUtils.smoothstep(p.z, 2, 10),
    )
    for (const [narrow, wide] of across) {
      const side = T.MathUtils.lerp(narrow, wide, open)
      positions.push(p.x + tangent.z * side, 0, p.z - tangent.x * side)
      uv.push(0.5 + wide / 11, t * repeats + 0.08)
    }
    if (i < count)
      for (let a = i * stride; a < (i + 1) * stride - 1; a++)
        indices.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  const road = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  road.name = 'Practice circuit'
  road.renderOrder = -0.95
  return road
}

function finishLine(paintedPlane) {
  const checks = paintedPlane(1.04, 2.6, 128, (ctx) => {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 10; j++) {
        ctx.fillStyle = (i + j) % 2 ? white : '#18202e'
        ctx.fillRect(i * 0.26, j * 0.26, 0.26, 0.26)
      }
  })
  checks.position.x = -5
  checks.name = 'Start and finish'
  return checks
}

function parkingLot(paintedPlane, shade) {
  const { x, z, bays, pitch, depth, aisle } = lot
  const width = depth * 2 + aisle
  const length = bays * pitch + 2
  const plane = paintedPlane(length, width, 1024, (ctx) => {
    ctx.translate(length / 2, width / 2)
    ctx.fillStyle = 'rgba(32,49,64,.69)'
    ctx.fillRect(-length / 2, -width / 2, length, width)
    ctx.fillStyle = white
    for (let d = -length / 2 + 0.6; d < length / 2 - 1; d += 2) ctx.fillRect(d, -0.06, 1, 0.12)
    for (const row of [-1, 1]) {
      const v = (row * (depth + aisle)) / 2
      ctx.save()
      ctx.translate(0, v)
      ctx.fillStyle = white
      ctx.fillRect((-bays * pitch) / 2, row * (depth / 2 - 0.18) - 0.05, bays * pitch, 0.1)
      for (let i = 0; i <= bays; i++) {
        const u = (i - bays / 2) * pitch
        ctx.fillStyle = white
        ctx.fillRect(u - 0.05, -depth / 2 + 0.15, 0.1, depth - 0.3)
        if (i === bays) break
        const centre = u + pitch / 2
        if (lotCars.some((car) => Math.hypot(x + centre - car.x, z + v - car.z) < 0.1)) continue
        ctx.save()
        ctx.translate(centre, 0)
        if (row > 0) ctx.rotate(Math.PI)
        ctx.fillStyle = 'rgba(41,223,202,.2)'
        ctx.fillRect(-pitch / 2 + 0.07, -depth / 2 + 0.25, pitch - 0.14, depth - 0.4)
        ctx.fillStyle = '#a1fff0'
        ctx.fillRect(-pitch / 2 + 0.06, depth / 2 - 0.23, pitch - 0.12, 0.12)
        ctx.font = 'bold 1.7px Arial, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('P', 0, 0.59)
        ctx.restore()
      }
      ctx.restore()
    }
    for (const car of lotCars) {
      const u = car.x - x,
        v = car.z - z
      shade(ctx, u, v, 0.83 * car.width, 0.65 * car.length, 0.8)
      for (const end of [-1.35, 1.35]) shade(ctx, u, v + end, 1.18, 1.44, 0.78)
    }
  })
  plane.position.set(x, 0, z)
  plane.name = 'Perpendicular parking bays'
  return plane
}

// A weighted foot, sloped shell and two reflective tabs per face. Bake the
// rows into one rigid mesh so adding a corner never adds a draw per block.
function safetyBlocks(paintedPlane, shade) {
  const pieces = []
  const profile = new T.Shape()
  for (const [i, [z, y]] of [
    [-0.27, 0.03],
    [0.27, 0.03],
    [0.27, 0.17],
    [0.135, 0.41],
    [0.135, 0.74],
    [-0.135, 0.74],
    [-0.135, 0.41],
    [-0.27, 0.17],
  ].entries()) {
    if (i) profile.lineTo(z, y)
    else profile.moveTo(z, y)
  }
  profile.closePath()
  const shadow = paintedPlane(3.5, 1.8, 128, (ctx) => shade(ctx, 1.75, 0.9, 1.75, 0.86, 0.62))
  shadow.geometry.rotateX(-Math.PI / 2)
  const shadows = new T.InstancedMesh(shadow.geometry, shadow.material, circuitBarriers.length)
  shadows.renderOrder = -0.75
  const pose = new T.Object3D()
  for (const [i, { x, z, yaw, length }] of circuitBarriers.entries()) {
    pose.position.set(x, 0, z)
    pose.rotation.y = yaw
    pose.updateMatrix()
    shadows.setMatrixAt(i, pose.matrix)
    const part = (geometry, color) => {
      const g = geometry.index ? geometry.toNonIndexed() : geometry
      g.applyMatrix4(pose.matrix)
      g.deleteAttribute('uv')
      const rgb = new T.Color(color)
      const colors = new Float32Array(g.attributes.position.count * 3)
      for (let j = 0; j < colors.length; j += 3) rgb.toArray(colors, j)
      g.setAttribute('color', new T.BufferAttribute(colors, 3))
      pieces.push(g)
    }
    const shell = new T.ExtrudeGeometry(profile, {
      depth: length - 0.06,
      bevelSegments: 1,
      bevelSize: 0.03,
      bevelThickness: 0.03,
    })
      .translate(0, 0, -0.5 * length + 0.03)
      .rotateY(Math.PI / 2)
    part(shell, i % 2 ? 0xe4e6e8 : 0xd53b28)
    for (const end of [-0.86, 0.86]) {
      part(new T.BoxGeometry(0.32, 0.125, 0.344).translate(end, 0.6, 0), 0x353a42)
      part(new T.BoxGeometry(0.27, 0.084, 0.348).translate(end, 0.6, 0), 0xffd159)
      part(new T.CylinderGeometry(0.078, 0.078, 0.027, 12).translate(end, 0.78, 0), 0x36383e)
    }
  }
  const blocks = new T.Mesh(
    mergeGeometries(pieces),
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.56,
    }),
  )
  blocks.name = 'Corner barriers'
  for (const piece of pieces) piece.dispose()
  return [blocks, shadows]
}

export function addCircuit(root, paintedPlane, shade) {
  root.add(
    racingLine(),
    finishLine(paintedPlane),
    parkingLot(paintedPlane, shade),
    ...safetyBlocks(paintedPlane, shade),
  )
}
