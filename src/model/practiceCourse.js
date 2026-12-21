import { makeCrashGarage } from './crashFacility.js'
import { labEntry } from '../crashTest.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createCars } from '../drive/cars.js'
import { road, parkedCars, cones, loops, slalom } from '../practiceCourse.js'
import { lotCars, gates } from '../circuit.js'
import { addCircuit } from './circuit.js'

const { PI, cos, sin } = Math
const { clamp, smoothstep } = T.MathUtils

function paintedPlane(length, width, resolution, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = resolution
  canvas.height = Math.round((resolution * width) / length)
  const ctx = canvas.getContext('2d')
  ctx.scale(canvas.width / length, canvas.height / width)
  paint(ctx)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const material = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  })
  const plane = new T.Mesh(new T.PlaneGeometry(length, width), material)
  plane.rotation.x = -PI / 2
  plane.renderOrder = -0.9 // Above the translucent grid and under the tire tracks.
  return plane
}

function shade(ctx, x, z, length, width, opacity) {
  ctx.save()
  ctx.translate(x, z)
  ctx.scale(length, width)
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  g.addColorStop(0, 'rgba(9,12,17,' + opacity + ')')
  g.addColorStop(0.58, 'rgba(9,12,17,' + opacity * 0.78 + ')')
  g.addColorStop(1, 'rgba(9,12,17,0)')
  ctx.fillStyle = g
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

// Bake the asphalt, road markings, bay guides and contact shadows together.
// Coordinates are world metres. The grid remains visible through the pavement.
function parkingStreet() {
  const { xMin, xMax, curbZ, z } = road
  const length = xMax - xMin
  const margin = 0.32
  const shoulder = curbZ + 2.5
  const opposite = 2 * z - shoulder
  const width = opposite - curbZ + 2 * margin
  const plane = paintedPlane(length, width, 4096, (ctx) => {
    ctx.translate(-xMin, margin - curbZ)
    const white = '#f8fbfe'
    ctx.fillStyle = 'rgba(34,48,62,.66)'
    ctx.fillRect(xMin, curbZ, length, opposite - curbZ)
    const stripe = (v, w, color) => {
      ctx.fillStyle = color
      ctx.fillRect(xMin, v - w / 2, length, w)
    }
    stripe(curbZ - 0.1, 0.2, '#9ea8b2')
    stripe(curbZ - 0.035, 0.045, white)
    stripe(curbZ + 0.045, 0.09, '#414851')
    stripe(opposite - 0.14, 0.1, white)
    for (const dir of [-1, 1]) {
      stripe(z + 0.114 * dir, 0.115, '#ffcc40')
      ctx.fillStyle = white
      for (let x = xMin + 7; x < xMax - 3; x += 17) {
        ctx.save()
        ctx.translate(x, z + dir * 1.87)
        ctx.scale(dir, 1)
        ctx.beginPath()
        ctx.moveTo(1.52, 0)
        ctx.lineTo(0, 0.5)
        ctx.lineTo(0.24, 0.12)
        ctx.lineTo(-1.4, 0.12)
        ctx.lineTo(-1.4, -0.12)
        ctx.lineTo(0.24, -0.12)
        ctx.lineTo(0, -0.5)
        ctx.fill()
        ctx.restore()
      }
    }
    for (let x = xMin; x < xMax; x += 1.6) ctx.fillRect(x, shoulder - 0.05, 0.8, 0.1)
    const center = (curbZ + shoulder) / 2
    for (let i = 1; i < parkedCars.length; i++) {
      const rear = parkedCars[i - 1],
        front = parkedCars[i]
      const a = front.x + front.length / 2 + 0.18,
        b = rear.x - rear.length / 2 - 0.18
      ctx.fillStyle = 'rgba(41,223,202,.19)'
      ctx.fillRect(a, curbZ + 0.13, b - a, 2.24)
      ctx.strokeStyle = '#a1fff0'
      ctx.lineWidth = 0.095
      for (const end of [a, b]) {
        const inset = end + (end === a ? 0.65 : -0.65)
        ctx.beginPath()
        ctx.moveTo(inset, curbZ + 0.18)
        ctx.lineTo(end, curbZ + 0.18)
        ctx.lineTo(end, shoulder - 0.14)
        ctx.lineTo(inset, shoulder - 0.14)
        ctx.stroke()
      }
      ctx.save()
      ctx.translate((a + b) / 2, center)
      ctx.rotate(-PI / 2)
      ctx.fillStyle = '#d3fff7'
      ctx.font = 'bold 1.7px Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('P', 0, 0.59)
      ctx.restore()
    }
    for (const { x, z, length, width } of parkedCars) {
      shade(ctx, x, z, 0.68 * length, 0.82 * width, 0.78)
      for (const dx of [-1.35, 1.35]) {
        shade(ctx, x + dx, z, 1.5, 1.2, 0.75)
        for (const side of [-1, 1])
          shade(ctx, x + dx, z + side * (width * 0.5 - 0.12), 0.51, 0.33, 0.8)
      }
    }
    const fade = ctx.createLinearGradient(xMin, 0, xMax, 0)
    for (const u of [0, 0.065, 0.935, 1])
      fade.addColorStop(u, u === 0 || u === 1 ? 'transparent' : 'black')
    ctx.globalCompositeOperation = 'destination-in'
    ctx.fillStyle = fade
    ctx.fillRect(xMin, curbZ - margin, length, width)
  })
  plane.name = 'Parallel parking lane'
  plane.position.set((xMin + xMax) / 2, 0, (curbZ + opposite) / 2)
  return plane
}

// The same four models that drive on the highway. Bake the wheels at rest
// and normalize the bumper extremities to match the collision surfaces.
function parkedTraffic() {
  const create = createCars()
  const colors = [
    0x456580, 0x843441, 0xbac3c5, 0x405752, 0xb29d84, 0x30465c, 0x762d23, 0xc1cad0, 0x43695e,
    0xdad8d3, 0x425572, 0x545861,
  ]
  const parts = []
  let finish
  for (const [i, { x, z, yaw, model, length }] of [...parkedCars, ...lotCars].entries()) {
    const car = create(model, colors[i])
    const bounds = new T.Box3().setFromObject(car)
    car.scale.x = length / (bounds.max.x - bounds.min.x)
    car.rotation.y = yaw
    car.position.set(x, 0, z)
    car.translateX(-(bounds.max.x + bounds.min.x) * car.scale.x * 0.5)
    car.updateMatrixWorld()
    for (const mesh of car.children) {
      finish = mesh.material
      parts.push(mesh.geometry.clone().applyMatrix4(mesh.matrixWorld))
    }
  }
  const fleet = new T.Mesh(mergeGeometries(parts), finish)
  fleet.name = 'Parked vehicles'
  for (const part of parts) part.dispose()
  return fleet
}

// Roll a rounded square rubber foot, hollow tip, vinyl skirt and two
// reflective collars into a single indexed mesh shared by all the cones.
function markerGeometry() {
  const positions = [],
    colors = [],
    faces = []
  const black = 0x24262c,
    orange = 0xff5308,
    silver = 0xfffdf2
  function band(color, profile, round = 1) {
    const tint = new T.Color(color)
    const curve = (t) => Math.sign(t) * Math.pow(Math.abs(t), round)
    for (const [j, [h, r]] of profile.entries()) {
      const start = positions.length / 3
      for (let i = 0; i < 32; i++) {
        const a = (i * PI) / 16
        positions.push(curve(cos(a)) * r, h, curve(sin(a)) * r)
        colors.push(tint.r, tint.g, tint.b)
        if (j) {
          const u = start + i,
            v = start + ((i + 1) % 32)
          faces.push(u - 32, u, v, v, v - 32, u - 32)
        }
      }
    }
  }
  band(
    black,
    [
      [0, 0],
      [0, 0.195],
      [0.008, 0.206],
      [0.034, 0.206],
      [0.044, 0.198],
      [0.044, 0],
    ],
    0.245,
  )
  band(0xcf3704, [
    [0.043, 0.188],
    [0.056, 0.188],
    [0.067, 0.162],
  ])
  band(orange, [
    [0.066, 0.163],
    [0.08, 0.154],
    [0.273, 0.116],
  ])
  band(silver, [
    [0.273, 0.116],
    [0.369, 0.097],
  ])
  band(orange, [
    [0.369, 0.097],
    [0.453, 0.08],
  ])
  band(silver, [
    [0.453, 0.08],
    [0.561, 0.059],
  ])
  band(orange, [
    [0.561, 0.059],
    [0.68, 0.035],
    [0.709, 0.035],
    [0.721, 0.032],
    [0.721, 0.024],
  ])
  band(0x772503, [
    [0.721, 0.024],
    [0.667, 0.024],
    [0.667, 0],
  ])
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}

// Low-contrast dashed guides on the grid. The two loops touch at the
// crossing and the slalom crosses its centreline between successive pylons.
function practiceLines() {
  const path = []
  function dashed(count, point) {
    const segment = new T.Vector3()
    for (let i = 0; i < count; i++) {
      const a = point(i / count),
        b = point((i + 0.51) / count)
      segment.subVectors(b, a).normalize()
      const dx = segment.z * 0.051,
        dz = -segment.x * 0.051
      const p = [a.x + dx, 0, a.z + dz],
        q = [b.x - dx, 0, b.z - dz]
      path.push(...p, b.x + dx, 0, b.z + dz, ...q, ...q, a.x - dx, 0, a.z - dz, ...p)
    }
  }
  const start = Math.max(...slalom.map((c) => c.x))
  const end = Math.min(...slalom.map((c) => c.x))
  const line = slalom.reduce((sum, c) => sum + c.z, 0) / slalom.length
  // Exclude the two pairs of cones forming the entry and exit gates.
  dashed(
    55,
    (t) =>
      new T.Vector3(
        T.MathUtils.lerp(start, end, t),
        0,
        line + 2.1 * sin((slalom.length - 4) * PI * t),
      ),
  )
  const radius = Math.abs(loops[1].x - loops[0].x) * 0.5
  for (const { x, z } of loops)
    dashed(36, (t) => new T.Vector3(x + radius * cos(t * PI * 2), 0, z + radius * sin(t * PI * 2)))
  const precision = new T.CatmullRomCurve3(gates.map(([x, z]) => new T.Vector3(x, 0, z)))
  dashed(84, (t) => precision.getPointAt(t))
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(path, 3))
  const marks = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      color: 0x608395,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      side: T.DoubleSide,
      toneMapped: false,
    }),
  )
  marks.material.forceSinglePass = true
  marks.renderOrder = -0.85
  marks.name = 'Slalom and figure eight'
  return marks
}

function makeCones(root) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.43 })
  const markers = new T.InstancedMesh(markerGeometry(), material, cones.length)
  markers.name = 'Practice cones'
  const stamp = paintedPlane(1, 1, 96, (ctx) => shade(ctx, 0.5, 0.5, 0.47, 0.45, 0.53))
  stamp.geometry.rotateX(-PI / 2)
  const shadows = new T.InstancedMesh(stamp.geometry, stamp.material, cones.length)
  shadows.name = 'Cone contact shadows'
  shadows.renderOrder = -0.4
  root.add(markers, shadows)
  const pose = new T.Object3D()
  let moving = true,
    lastCount = 0,
    previous
  return (car) => {
    const count = car.knockedCones?.size ?? 0
    if (!moving && previous === car && count === lastCount) return
    moving = false
    previous = car
    lastCount = count
    for (let i = 0; i < cones.length; i++) {
      let { x, z } = cones[i]
      let rise = 0,
        yaw = 0,
        angle = 0,
        spread = 0
      const hit = car.coneHits?.get(i)
      if (hit) {
        const speed = clamp(hit.speed / 15, 0, 1)
        const t = car.reduced ? 1 : clamp((car.courseTime - hit.time) / (0.42 + 0.28 * speed), 0, 1)
        if (t < 1) moving = true
        yaw = hit.yaw
        // The tip and the edge of the weighted base should both touch the
        // floor when the cone settles. Add a shorter second bounce.
        angle = (PI / 2 + Math.atan((0.206 - 0.032) / (0.721 - 0.044))) * smoothstep(t, 0, 0.72)
        const hop = t < 0.72 ? sin((PI * t) / 0.72) : 0.23 * sin((PI * (t - 0.72)) / 0.28)
        rise = 0.206 * sin(angle) + Math.max(0, -0.044 * cos(angle)) + hop * (0.055 + 0.28 * speed)
        const travel = (0.45 + 2.32 * speed) * t * (2 - t)
        x -= cos(yaw) * travel
        z += sin(yaw) * travel
        spread = sin(angle)
      }
      pose.position.set(x, rise, z)
      pose.rotation.set(0, yaw, angle, 'YXZ')
      pose.scale.setScalar(1)
      pose.updateMatrix()
      markers.setMatrixAt(i, pose.matrix)
      pose.position.set(x - 0.28 * spread * cos(yaw), 0, z + 0.28 * spread * sin(yaw))
      pose.rotation.set(0, yaw, 0)
      pose.scale.set(1 + 0.6 * spread, 1, 1 - 0.2 * spread)
      pose.updateMatrix()
      shadows.setMatrixAt(i, pose.matrix)
    }
    for (const mesh of [markers, shadows]) {
      mesh.instanceMatrix.needsUpdate = true
      if (!mesh.boundingSphere) {
        mesh.computeBoundingSphere()
        mesh.boundingSphere.radius += 4
      }
    }
  }
}

export function makePracticeCourse() {
  const root = new T.Group()
  root.name = 'Driving practice'
  const garage = makeCrashGarage()
  garage.root.position.set(labEntry.x, 0, labEntry.z)
  root.add(garage.root)
  addCircuit(root, paintedPlane, shade)
  root.add(parkingStreet(), parkedTraffic(), practiceLines())
  const moveCones = makeCones(root)
  const materials = new Map()
  root.traverse((part) => {
    part.layers.set(1) // Live cameras only, omit from cached cabin reflections.
    if (part.material) materials.set(part.material, part.material.opacity)
  })
  let previousFade = 1
  function update(car) {
    const fade = 1 - (car?.parking?.blend ?? 0)
    root.visible = !!car && fade > 0
    if (!root.visible) return
    root.position.set(-car.x, 0, -car.z)
    moveCones(car)
    if (fade === previousFade) return
    for (const [mat, opacity] of materials) {
      mat.opacity = opacity * fade
      if (mat.isMeshStandardMaterial) {
        mat.transparent = fade < 1
        mat.needsUpdate = previousFade === 1 || fade === 1
      }
    }
    previousFade = fade
  }
  function dispose() {
    garage.root.traverse(part => materials.delete(part.material))
    root.remove(garage.root)
    garage.dispose()
    root.traverse((part) => {
      if (part.isInstancedMesh) part.dispose()
      part.geometry?.dispose()
    })
    for (const mat of materials.keys()) {
      mat.map?.dispose()
      mat.dispose()
    }
  }
  return { root, update, dispose }
}
