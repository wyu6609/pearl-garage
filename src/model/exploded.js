import * as T from 'three'
import { boxModel } from '../roofKit.js'
import { addEngineInternals } from './engineInternals.js'
import { addHybrid } from './hybridLayout.js'
import { addUnderpinnings } from './underpinnings.js'

// The garage batches by finish. Inspection keeps those batches, with one
// translation vector per vertex. Every triangle in a part moves rigidly.
const systems = {
  engineCore: ['engine'],
  transaxle: ['transaxle'],
  inverter: ['inverter'],
  battery: ['battery'],
  rear: ['rear'],
  exhaust: ['exhaust'],
  suspension: ['brakes', 'suspension'],
  floor: ['floor'],
  engine: ['engine', 'transaxle', 'bay', 'inverter'],
  hybrid: ['inverter', 'transaxle', 'battery', 'cables', 'rear'],
  underside: ['suspension', 'exhaust', 'floor', 'rear', 'brakes'],
}
const doors = {
  frontRight: 'Front passenger door',
  frontLeft: 'Driver door',
  rearRight: 'Right rear door',
  rearLeft: 'Left rear door',
}
const side = (z) => (z < 0 ? -1 : 1)
const layer = (section, name, ...offset) => ({ section, name, offset })

function bodyMotion(panel, assembly, center, extent, source) {
  const { x, y, z } = center,
    s = side(z)
  const name = source.name
  if (panel === 'hood') return layer('shell', 'Hood and insulation', -0.43, 2.02, 0)
  if (panel === 'hatch') return layer('shell', 'Liftgate', 1.15, 1.55, 0)
  if (doors[panel]) {
    const forward = panel.startsWith('front')
    const glass = (y > 1.24 && !forward) || y > 1.28
    const mirror = Math.abs(z) > 0.965
    const trim = Math.abs(z) < 0.824 && !glass
    return layer(
      'shell',
      mirror ? 'Door mirror' : doors[panel] + (glass ? ' glass' : trim ? ' trim' : ''),
      forward ? -0.23 : 0.29,
      1.02 + (glass ? 0.24 : 0),
      s * (mirror ? 1.68 : trim ? 0.69 : 1.1),
    )
  }
  switch (assembly) {
    case 'bulkhead':
      return layer('shell', 'Engine bay structure', 0.17, 1.06, 0.16 * z)
    case 'intake':
      return layer('bay', 'Intake manifold', -0.19, 0.18, -0.32)
    case 'cover':
      return layer('bay', 'Engine cover', -0.14, 0.65, -0.35)
    case 'inverterLid':
      return layer('inverter', 'Power control unit cover', 0.08, 0.25, 0.38)
    case 'inverterBolts':
      return layer('inverter', 'Cover fastener', 0.08, 0.305, 0.38)
    case 'inverter':
      return layer('inverter', 'High-voltage connector and loom', 0.08, 0.37, 0.38)
    case 'coolant':
      return layer('bay', 'Coolant reservoir', -0.35, 0.32, 0.6 * s)
    case 'airbox':
      return layer('bay', 'Air intake and electrical hardware', 0.04, 0.54, 0.73 * s)
    case 'bay':
      return layer('bay', 'Radiator support', -0.65, 0.13, 0)
    case 'outlet':
      return layer('exhaust', 'Exhaust outlet', 0, -1.44, 0)
    case 'seats':
      return layer(
        'shell',
        x > 0.15 ? 'Rear seat' : 'Front seat',
        x > 0.15 ? 0.08 : -0.12,
        1.03 + 0.24 * y,
        0.32 * z,
      )
    case 'dash':
      return layer('shell', name || 'Dashboard and console', -0.22, 1.07, 0.08 * z)
    case 'trim':
      return layer('shell', 'Interior trim', 0.07 * x, 0.67 + 0.29 * y, 0.18 * z)
    case 'nose':
      return layer(
        'shell',
        name || (y > 0.82 && Math.abs(z) > 0.48 ? 'Headlight' : 'Front grille and bumper'),
        -1.09 - 0.12 * (y < 0.48),
        0.56 + 0.26 * y,
        0.24 * z,
      )
    case 'tail':
      return layer(
        'shell',
        name || (y < 0.3 ? 'Hitch receiver' : y > 0.83 ? 'Rear lighting' : 'Rear bumper'),
        0.76,
        0.55 + 0.18 * y,
        0.22 * z,
      )
    case 'roof':
      if (x < -0.76) return layer('shell', 'Windshield and cowl', -0.2, 1.67, 0)
      return layer(
        'shell',
        y > 1.58 ? 'Roof and rails' : 'Pillars and quarter glass',
        0.08 * x,
        y > 1.58 ? 1.88 : 1.48,
        0.14 * z,
      )
    default:
      if (x < -2.03 && extent.z > 1) return layer('shell', 'Front fascia', -1.09, 0.74, 0)
      if (x > 2.06 && extent.z > 1) return layer('shell', 'Rear valance', 0.76, 0.65, 0)
      if (y < 0.4 && extent.x > 3.9) return layer('shell', 'Floor pan', 0, 0.48, 0)
      if (Math.abs(z) > 0.55)
        return layer(
          'shell',
          x > 1 ? 'Rear quarter panel' : x < -0.98 ? 'Front fender' : 'Rocker trim',
          0.15 * x,
          0.79 + 0.16 * y,
          0.65 * z,
        )
      return layer('shell', name || 'Body structure', 0.13 * x, 0.87, 0.39 * z)
  }
}

function wheelMotion(name, z) {
  const s = side(z)
  if (/strut|coil|damper/i.test(name)) return layer('brakes', name, 0, -0.22, 0.65 * s)
  if (/caliper|rotor/i.test(name))
    return layer('brakes', name, 0, -0.52, (name === 'Caliper' ? 0.8 : 0.92) * s)
  const out = /tire|casing/i.test(name) ? 1.24 : /cap|lug/i.test(name) ? 1.91 : 1.61
  return layer('wheels', name, 0, -0.49, out * s)
}

const vec = () => new T.Vector3()
function measure(position, first, last, transform) {
  const bounds = new T.Box3(),
    point = vec()
  for (let i = first; i < last; i++) bounds.expandByPoint(point.fromBufferAttribute(position, i))
  return transform ? bounds.applyMatrix4(transform) : bounds
}

// Pack the newly modeled mechanical internals in a few indexed draws.
// Each range retains its source name for hit testing, including small fixings.
function mechanicalBatches(output) {
  const buckets = new Map()
  function add(section, name, g, color, move, metalness = 0.45, roughness = 0.4) {
    const key = [section, metalness, roughness].join('/')
    if (!buckets.has(key)) buckets.set(key, { section, metalness, roughness, items: [] })
    buckets.get(key).items.push({ name, g, color, move })
  }
  addEngineInternals(add)
  addHybrid(add)
  addUnderpinnings(add)
  for (const { section, metalness, roughness, items } of buckets.values()) {
    let count = 0,
      indices = 0
    for (const { g } of items) {
      count += g.attributes.position.count
      indices += g.index?.count ?? g.attributes.position.count
    }
    const g = new T.BufferGeometry()
    const xyz = new Float32Array(count * 3),
      normals = new Float32Array(count * 3),
      rgb = new Float32Array(count * 3)
    const index = count > 65535 ? new Uint32Array(indices) : new Uint16Array(indices)
    let n = 0,
      k = 0
    const pieces = []
    for (const { g: part, name, color, move } of items) {
      const position = part.attributes.position
      if (!part.attributes.normal) part.computeVertexNormals()
      xyz.set(position.array, n * 3)
      normals.set(part.attributes.normal.array, n * 3)
      const tint = new T.Color(color)
      for (let i = 0; i < position.count; i++) tint.toArray(rgb, (n + i) * 3)
      const size = part.index?.count ?? position.count
      for (let i = 0; i < size; i++) index[k++] = n + (part.index ? part.index.getX(i) : i)
      pieces.push({
        name,
        first: n,
        end: n + position.count,
        until: k,
        offset: move,
        bounds: measure(position, 0, position.count),
      })
      n += position.count
      part.dispose()
    }
    g.setAttribute('position', new T.BufferAttribute(xyz, 3))
    g.setAttribute('normal', new T.BufferAttribute(normals, 3))
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    g.setIndex(new T.BufferAttribute(index, 1))
    output(
      section,
      g,
      new T.MeshStandardMaterial({ metalness, roughness, vertexColors: true, side: T.DoubleSide }),
      pieces,
    )
  }
}

function copyAssembly(source, kind, output) {
  source.updateWorldMatrix(true, false)
  const transform = source.matrixWorld
  const g = source.geometry,
    position = g.attributes.position
  if (!position || !source.material.visible) return
  const ranges = g.userData.pieces ?? [{ end: position.count }]
  const groups = new Map()
  let first = 0
  for (const { end, assembly } of ranges) {
    const start = first
    first = end
    if (assembly === 'occlusion' || start === end) continue
    const bounds = measure(position, start, end, transform)
    const center = bounds.getCenter(vec())
    let motion
    if (kind === 'wheel') motion = wheelMotion(source.name, center.z)
    else if (kind === 'rack') motion = layer('bike', 'Yakima hitch carrier', 1.66, 0.35, 0)
    else if (kind === 'bike')
      motion = layer('bike', 'Trek road bike', center.x > 2.86 ? 2.24 : 1.85, 0.67, 0)
    else if (kind === 'bars') motion = layer('bars', source.name || 'Crossbar', 0, 2.2, 0)
    else if (kind === 'box') motion = layer('roofkit', boxModel, 0, 2.56, 0)
    else if (kind === 'tent') motion = layer('tentkit', 'Roof tent', 0, 2.56, 0)
    else
      motion = bodyMotion(
        kind,
        assembly ?? source.userData.assembly ?? kind,
        center,
        bounds.getSize(vec()),
        source,
      )
    if (!groups.has(motion.section)) groups.set(motion.section, [])
    groups.get(motion.section).push({ ...motion, bounds, first: start, end })
  }
  for (const [section, pieces] of groups) {
    // Share the original positions, normals, UVs and finishes. The ordinary
    // car and its panel hinges never receive an exploded transform.
    const copy = new T.BufferGeometry()
    for (const [key, attribute] of Object.entries(g.attributes)) copy.setAttribute(key, attribute)
    if (g.index) {
      copy.setIndex(g.index)
      pieces[0].until = g.index.count
    } else {
      let length = 0
      for (const p of pieces) p.until = length += p.end - p.first
      if (length !== position.count) {
        const indices = new Uint32Array(length)
        let cursor = 0
        for (const p of pieces) for (let i = p.first; i < p.end; i++) indices[cursor++] = i
        copy.setIndex(new T.BufferAttribute(indices, 1))
      }
    }
    output(section, copy, source.material, pieces, transform)
  }
}

export function makeExploded(parts, wheels) {
  const root = new T.Group(),
    batches = [],
    extras = new Set()
  root.name = 'Exploded view'
  const point = vec(),
    direction = vec()
  function output(section, g, mat, pieces, transform) {
    const deltas = new Float32Array(g.attributes.position.count * 3)
    const inverse = transform ? new T.Matrix3().setFromMatrix4(transform).invert() : null
    for (const piece of pieces) {
      direction.fromArray(piece.offset)
      if (inverse) direction.applyMatrix3(inverse)
      for (let i = piece.first; i < piece.end; i++) direction.toArray(deltas, i * 3)
    }
    g.morphTargetsRelative = true
    g.morphAttributes.position = [new T.BufferAttribute(deltas, 3)]
    const mesh = new T.Mesh(g, mat)
    if (transform) mesh.applyMatrix4(transform)
    mesh.name = section
    mesh.frustumCulled = false
    mesh.userData.ranges = pieces
    batches.push(mesh)
    root.add(mesh)
  }
  mechanicalBatches(output)
  for (const unit of parts) {
    const kind =
      unit.name === 'engine-bay' ? 'bay' : (unit.userData.panel ?? unit.userData.assembly)
    unit.traverseVisible((mesh) => {
      if (mesh.isMesh) copyAssembly(mesh, kind, output)
    })
  }
  wheels.traverse((mesh) => {
    if (mesh.isMesh) copyAssembly(mesh, 'wheel', output)
  })
  function accessories(children) {
    for (const obj of children) {
      const kind = {
        'WingBar Edge': 'bars',
        [boxModel]: 'box',
        'Wedge roof tent': 'tent',
        'Yakima RidgeBack 2': 'rack',
        'Trek Madone road bike': 'bike',
      }[obj.name]
      if (!kind || extras.has(obj) || !obj.visible) continue
      extras.add(obj)
      obj.traverseVisible((mesh) => {
        if (mesh.isMesh) copyAssembly(mesh, kind, output)
      })
    }
  }
  const selected = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshBasicMaterial({
      color: 0xff3616,
      opacity: 0.63,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  )
  selected.visible = false
  selected.frustumCulled = false
  root.add(selected)
  const ray = new T.Raycaster(),
    focus = vec()
  function pick(camera, x, y) {
    selected.visible = false
    ray.setFromCamera({ x, y }, camera)
    const hit = ray.intersectObjects(
      batches.filter((m) => m.visible),
      false,
    )[0]
    if (!hit) return null
    const { object, faceIndex } = hit
    const part = object.userData.ranges.find((p) => p.until > faceIndex * 3)
    if (!part) return null
    const g = object.geometry
    focus.copy(hit.point)
    const ranges = object.userData.ranges
    const previous = ranges[ranges.indexOf(part) - 1]
    const start = previous?.until ?? 0
    const vertices = new Float32Array(3 * (part.until - start))
    for (let i = start; i < part.until; i++) {
      object.getVertexPosition(g.index ? g.index.getX(i) : i, point)
      point.applyMatrix4(object.matrixWorld).toArray(vertices, 3 * (i - start))
    }
    selected.geometry.dispose()
    selected.geometry = new T.BufferGeometry().setAttribute(
      'position',
      new T.BufferAttribute(vertices, 3),
    )
    selected.visible = true
    return part.name
  }
  let previousMode, previousAmount
  const center = vec()
  function frame(camera, a, e, zoom, { mode, amount, part }, bike, roof, kind = 'box') {
    if (!part || mode !== previousMode || amount !== previousAmount) selected.visible = false
    previousMode = mode
    previousAmount = amount
    const extents = new T.Box3()
    const installed = {
      bike: !!bike,
      bars: !!roof,
      roofkit: roof && kind === 'box',
      tentkit: roof && kind === 'tent',
    }
    for (const mesh of batches) {
      mesh.visible =
        mode === 'all' ? (installed[mesh.name] ?? true) : systems[mode].includes(mesh.name)
      if (!mesh.visible) continue
      mesh.morphTargetInfluences[0] = amount
      for (const p of mesh.userData.ranges) {
        direction.fromArray(p.offset).multiplyScalar(amount)
        extents.expandByPoint(point.copy(p.bounds.min).add(direction))
        extents.expandByPoint(point.copy(p.bounds.max).add(direction))
      }
    }
    extents.getCenter(center)
    // Fit the projected bounds of each part, including detached hardware.
    // Nearer parts get more space. Recompute for portrait and landscape.
    camera.fov = 18
    camera.near = 0.02
    camera.far = 140
    camera.zoom = zoom
    const out = vec().set(-Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e))
    const right = vec().crossVectors(camera.up, out).normalize()
    const top = vec().crossVectors(out, right)
    let radius = 1
    const slope = Math.tan((camera.fov * Math.PI) / 360) * 0.91
    for (const axis of [top, right])
      for (const sign of [-1, 1]) {
        const n = axis
          .clone()
          .multiplyScalar(sign / (slope * (axis === top ? 1 : camera.aspect)))
          .add(out)
        for (const mesh of batches)
          if (mesh.visible)
            for (const p of mesh.userData.ranges) {
              const { min, max } = p.bounds
              point.set(n.x < 0 ? min.x : max.x, n.y < 0 ? min.y : max.y, n.z < 0 ? min.z : max.z)
              point.addScaledVector(direction.fromArray(p.offset), amount).sub(center)
              radius = Math.max(radius, point.dot(n))
            }
      }
    if (selected.visible) center.lerp(focus, T.MathUtils.smoothstep(zoom, 1, 2.5))
    camera.position.copy(center).addScaledVector(out, radius)
    camera.lookAt(center)
    camera.updateProjectionMatrix()
  }
  return { root, frame, accessories, pick }
}
