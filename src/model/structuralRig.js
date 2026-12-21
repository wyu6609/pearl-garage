import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { approachGap, roofStroke } from '../structuralTests.js'

const ink = 0x202934,
  steel = 0x526679,
  silver = 0xbbccd8,
  paint = 0x23649a
const yellow = 0xffbd15,
  orange = 0xff5a14,
  white = 0xf4f8ff
const sides = [-1, 1]
const { smoothstep, degToRad } = T.MathUtils

// One draw per rigid assembly. The steelwork, guides, and platen move in
// their own local frame while the suspension borrows Pearl's existing hubs.
function fixture(name, draw) {
  const parts = []
  const tint = new T.Color()
  function add(geometry, color, x, y, z, angle = 0) {
    geometry.rotateZ(angle).translate(x, y, z)
    const rgb = new T.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3)
    tint.setHex(color)
    for (let i = 0; i < rgb.count; i++) rgb.setXYZ(i, tint.r, tint.g, tint.b)
    geometry.setAttribute('color', rgb)
    parts.push(geometry)
  }
  const box = (color, x, y, z, w, h, d, angle) =>
    add(new T.BoxGeometry(w, h, d), color, x, y, z, angle)
  const cylinder = (color, x, y, z, r, h, top = r, n = 16) =>
    add(new T.CylinderGeometry(top, r, h, n), color, x, y, z)
  draw({ box, cylinder, add })
  const mesh = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.43,
      metalness: 0.32,
    }),
  )
  mesh.name = name
  mesh.layers.set(1)
  for (const part of parts) part.dispose()
  return mesh
}

function disposeRig(root) {
  root.removeFromParent()
  root.traverse((obj) => {
    obj.geometry?.dispose()
    obj.material?.dispose()
  })
}

// Lightweight safety outriggers and skid shoes, separate from the tires
// used to measure lift. They follow the body roll, clear of the cone gates.
function outriggers() {
  return fixture('Fishhook safety outriggers', ({ box, cylinder, add }) => {
    for (const s of sides) {
      box(steel, 0.15, 0.283, s * 1.116, 0.098, 0.095, 0.76)
      for (const v of sides) {
        const brace = new T.BoxGeometry(0.052, 0.052, 0.761).rotateY(-v * s * 0.628)
        add(brace, silver, 0.15 + v * 0.224, 0.288, s * 1.137)
        cylinder(steel, 0.15 + v * 0.456, 0.305, s * 0.83, 0.04, 0.14)
        cylinder(silver, 0.15 + v * 0.118, 0.317, s * 1.51, 0.024, 0.073, 0.024, 6)
      }
      box(ink, 0.15, 0.244, s * 1.54, 0.37, 0.039, 0.187)
      box(yellow, 0.15, 0.295, s * 1.54, 0.37, 0.065, 0.187)
      for (let i = -2; i <= 2; i++)
        box(ink, 0.15 + i * 0.064, 0.295, s * 1.635, 0.03, 0.056, 0.004, 0.4)
    }
  })
}

function fishhookRig({ body, wheels, shadow }, test) {
  const root = fixture('Fishhook reference gates', ({ box, cylinder }) => {
    for (const [d, lateral] of test.motion.gates) {
      for (const s of sides) {
        const z = lateral + s * 2.02
        box(ink, -d, 0.024, z, 0.39, 0.048, 0.39)
        cylinder(orange, -d, 0.31, z, 0.158, 0.53, 0.032)
        for (const y of [0.286, 0.429]) {
          const radius = 0.169 - 0.237 * (y - 0.038)
          cylinder(white, -d, y, z, radius, 0.076, radius - 0.018)
        }
        cylinder(ink, -d, 0.577, z, 0.024, 0.005)
        box(yellow, -d, 0.001, z - s * 0.46, 0.12, 0.003, 0.32)
      }
    }
  })
  const skids = outriggers()
  body.add(skids)
  const hubs = wheels.children.map((hub) => ({ hub, y: hub.position.y }))
  const opacity = shadow.material.opacity
  function update({ motion }) {
    root.position.set(motion.distance, 0, -motion.lateral)
    for (const { hub, y } of hubs) {
      const inside = hub.position.z * motion.roll < 0
      hub.position.y = y + (inside ? motion.lift : 0)
    }
    shadow.material.opacity = opacity * (1 - 3 * motion.lift)
  }
  function dispose() {
    for (const { hub, y } of hubs) hub.position.y = y
    wheels.userData.roll(0, 0)
    shadow.material.opacity = opacity
    disposeRig(skids)
    disposeRig(root)
  }
  return { root, update, dispose }
}

// A 72 by 30 inch plate. Use its normal for travel, force and deflection,
// so the driver-side A-pillar, roof rail and glazing stay behind the face.
const orientation = new T.Euler(degToRad(25), 0, degToRad(5))
const normal = new T.Vector3(0, 1, 0).applyEuler(orientation)
const width = 1.8288,
  depth = 0.762
const centerX = 0.22,
  centerZ = 0.64
const heightAt = (x, y, z) => x * normal.x + y * normal.y + z * normal.z

function roofMeshes(parts) {
  const candidates = []
  let contact = -Infinity
  for (const obj of parts) {
    for (const mesh of obj.userData.panel ? obj.children[0].children : [obj]) {
      const g = mesh.geometry
      if (!g?.userData.pieces) continue
      if (!g.boundingBox) g.computeBoundingBox()
      const { min, max } = g.boundingBox
      if (max.y < 1.08 || max.x < -1.04 || min.x > 1.51 || max.z < -0.1) continue
      const { position: p } = g.attributes
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i)
        if (Math.abs(x - centerX) < 0.86 && Math.abs(z - centerZ) < 0.32) {
          contact = Math.max(contact, heightAt(x, p.getY(i), z))
        }
      }
      candidates.push(mesh)
    }
  }
  return {
    candidates,
    contact: Number.isFinite(contact) ? contact : heightAt(centerX, 1.68, centerZ),
  }
}

function deformRoof(mesh, contact) {
  const original = mesh.geometry
  const { position, normal: normals } = original.attributes
  const previous = mesh.morphTargetInfluences
  const names = mesh.morphTargetDictionary
  const delta = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const tilt = new T.BufferAttribute(new Float32Array(position.count * 3), 3)

  // A smooth plastic hinge at the beltline and a crease across the roof
  // behind the B-pillar. The contact term keeps the outer skin below steel.
  function travel(x, y, z) {
    const end = 1 - smoothstep(x, 0.39, 0.95)
    const shoulder = smoothstep(z, 0.08, 0.63)
    const fold = 1 - smoothstep(Math.abs(y - 1.39), 0, 0.063)
    const crease = 1 - smoothstep(Math.abs(x - 0.414 + 0.45 * (z - 0.6)), 0, 0.096)
    const bend = ((0.83 + 0.21 * crease) * smoothstep(y, 1.13, 1.61) + 0.11 * fold) * shoulder * end
    const gap = contact - heightAt(x, y, z)
    return Math.max(roofStroke * bend, roofStroke - gap)
  }
  const n = new T.Vector3(),
    gradient = new T.Vector3()
  let moved = false
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    if (y < 1.11 || z < 0.07 || x < -1.04 || x > 1.51) continue
    const amount = travel(x, y, z)
    if (amount < 1e-6) continue
    moved = true
    delta.setXYZ(i, -amount * normal.x, -amount * normal.y, -amount * normal.z)
    // Cofactor of the displacement gradient transports the original smooth
    // normals through the crease without faceting the nonindexed panels.
    const h = 0.001
    gradient
      .set(travel(x + h, y, z) - amount, travel(x, y + h, z) - amount, travel(x, y, z + h) - amount)
      .divideScalar(h)
    n.fromBufferAttribute(normals, i)
    const dot = n.dot(normal)
    n.multiplyScalar(Math.max(0.001, 1 - normal.dot(gradient)))
      .addScaledVector(gradient, dot)
      .normalize()
    tilt.setXYZ(i, n.x - normals.getX(i), n.y - normals.getY(i), n.z - normals.getZ(i))
  }
  if (!moved) return

  // Borrow the source attributes. Only the press owns these two targets.
  const g = new T.BufferGeometry()
  g.userData = original.userData
  for (const [name, attr] of Object.entries(original.attributes)) g.setAttribute(name, attr)
  g.morphTargetsRelative = true
  g.morphAttributes.position = [delta]
  g.morphAttributes.normal = [tilt]
  mesh.geometry = g
  mesh.updateMorphTargets()
  return {
    mesh,
    dispose() {
      mesh.geometry = original
      mesh.morphTargetInfluences = previous
      mesh.morphTargetDictionary = names
      for (const name of Object.keys(original.attributes)) g.deleteAttribute(name)
      g.dispose()
    },
  }
}

function platen() {
  return fixture('Roof strength platen', ({ box, cylinder }) => {
    box(silver, 0, 0.026, 0, width, 0.052, depth)
    box(yellow, 0, 0.119, 0, width, 0.078, depth)
    for (const s of sides) {
      for (let i = -7; i <= 7; i++) box(ink, i * 0.117, 0.119, s * 0.382, 0.048, 0.06, 0.003, -0.47)
      // Guide posts telescope through the fixed crosshead.
      cylinder(silver, s * 0.812, 0.962, 0, 0.041, 1.65)
      cylinder(steel, s * 0.812, 0.18, 0, 0.078, 0.058)
      for (const t of sides) {
        const x = s * 0.536,
          z = t * 0.215
        cylinder(ink, x, 0.066, z, 0.092, 0.029)
        cylinder(steel, x, 0.187, z, 0.11, 0.058)
        cylinder(silver, x, 0.627, z, 0.063, 0.866)
      }
    }
    cylinder(ink, 0, 0.066, 0, 0.092, 0.029)
  })
}

function crosshead() {
  return fixture('Four-ram hydraulic crosshead', ({ box, cylinder, add }) => {
    box(steel, 0, 1.378, 0, 2.08, 0.19, 0.965)
    for (const s of sides) {
      cylinder(ink, s * 0.812, 1.289, 0, 0.089, 0.24)
      cylinder(steel, s * 0.812, 1.16, 0, 0.072, 0.052)
      for (const t of sides) {
        const x = s * 0.536,
          z = t * 0.215
        cylinder(paint, x, 1.067, z, 0.109, 0.447)
        cylinder(ink, x, 0.838, z, 0.086, 0.055)
        for (const y of [0.876, 1.243]) {
          cylinder(steel, x, y, z, 0.129, 0.057)
          for (let j = 0; j < 8; j++) {
            const a = (j * Math.PI) / 4
            cylinder(
              silver,
              x + 0.109 * Math.sin(a),
              y - 0.033,
              z + 0.109 * Math.cos(a),
              0.012,
              0.014,
              0.012,
              6,
            )
          }
        }
        const hose = new T.CatmullRomCurve3([
          new T.Vector3(x, 0.961, z),
          new T.Vector3(x * 0.52, 0.937, z),
          new T.Vector3(x * 0.39, 1.077, z),
          new T.Vector3(x * 0.39, 1.301, z),
        ])
        add(new T.TubeGeometry(hose, 14, 0.018, 8), ink, 0, 0, 0)
      }
    }
  })
}

// Cantilever from the passenger side so the crushed corner stays visible.
function frame(origin) {
  return fixture('Anchored roof press', ({ box, cylinder, add }) => {
    for (const s of sides) {
      const point = new T.Vector3(s * 0.557, 1.447, 0).applyEuler(orientation).add(origin)
      const { x, y, z } = point
      const center = (z - 1.75) / 2
      box(steel, x, 0.06, -1.75, 0.77, 0.12, 1.24)
      for (const u of sides)
        for (const v of sides)
          cylinder(silver, x + u * 0.3, 0.15, -1.75 + 0.52 * v, 0.046, 0.07, 0.046, 6)
      box(paint, x, y / 2, -1.75, 0.18, y, 0.45)
      for (const v of sides) box(steel, x, y / 2, -1.75 + v * 0.212, 0.38, y, 0.049)
      box(paint, x, y + 0.207, center, 0.137, 0.44, z + 2.43)
      for (const h of [0.009, 0.406]) box(steel, x, y + h, center, 0.338, 0.06, z + 2.43)
      box(steel, x, y - 0.106, z, 0.218, 0.22, 0.363)
      // Wheel chocks on either side of the contact patches.
      for (const v of sides)
        for (const k of sides) {
          const section = new T.Shape()
          section.moveTo(0, 0)
          section.lineTo(k * 0.185, 0)
          section.lineTo(k * 0.185, 0.14)
          section.lineTo(k * 0.126, 0.14)
          const wedge = new T.ExtrudeGeometry(section, { depth: 0.265, bevelEnabled: false })
          add(mergeVertices(wedge), yellow, s * 1.345 + k * 0.163, 0, v * 0.805 - 0.1325)
          wedge.dispose()
        }
    }
  })
}

function pressRig({ parts }) {
  const root = new T.Group()
  const { candidates, contact } = roofMeshes(parts)
  const batches = candidates.map((mesh) => deformRoof(mesh, contact)).filter(Boolean)
  const head = crosshead(),
    plate = platen()
  head.rotation.copy(orientation)
  head.position.set(centerX, (contact - heightAt(centerX, 0, centerZ)) / normal.y, centerZ)
  head.add(plate)
  root.add(frame(head.position), head)
  function update({ motion }) {
    plate.position.y = approachGap - motion.press * (approachGap + roofStroke)
    for (const { mesh } of batches) mesh.morphTargetInfluences[0] = motion.crush
  }
  function dispose() {
    for (const batch of batches) batch.dispose()
    disposeRig(root)
  }
  return { root, update, dispose }
}

export function makeStructuralRig(ctx, test) {
  return test.program === 'roof' ? pressRig(ctx) : fishhookRig(ctx, test)
}
