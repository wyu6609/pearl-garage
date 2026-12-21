import * as T from 'three'
import { arm, shoulderWebbing } from './crashDummy.js'
import { raiseLabBench } from './labBench.js'
import { batchParts, makeKit } from './parts.js'
import { addSeats } from './seats.js'
import { hub } from './steering.js'

// The shell would hide the extension and rebound. Mount Pearl's upright
// seats on a separate open sled so the garage seat trim stays untouched.
function seatRig(root) {
  const kit = makeKit()
  addSeats(kit)
  raiseLabBench(kit.body.children)
  const bounds = new T.Box3()
  for (const part of [...kit.body.children]) {
    bounds.setFromObject(part, true)
    const { min, max } = bounds
    if (min.z > 0.62 || max.z < -0.62) {
      // The ATDs supply the fastened shoulder belts. Omit the parked ones.
      if (max.y > 0.8 || (min.y > 0.45 && min.x > 0.1 && max.x < 0.25)) {
        kit.body.remove(part)
        part.geometry.dispose()
      }
      continue
    }
    if (max.y < 1.25 || (min.z < 0.2 && max.z > -0.2)) continue
    const rear = min.x > 0.5
    if (part.material === kit.m.metal) {
      // Extend the posts into the raised pad.
      const p = part.geometry.attributes.position
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.25) p.setY(i, 1.38)
    } else if (min.y > 1.2) {
      part.userData.panel = rear ? 'Rear pads' : 'Front pads'
      // Level each pad and put the contact face at its local X origin.
      part.geometry.applyMatrix4(part.matrix)
      part.geometry.translate(rear ? -1.063 : -0.068, rear ? -1.303 : -1.324, 0)
      part.geometry.rotateZ(-0.216).translate(0.072, rear ? 1.397 : 1.388, 0)
      part.position.set(0, 0, 0)
      part.quaternion.identity()
    }
  }
  const seats = batchParts(kit.body)
  root.add(seats)
  const front = seats.getObjectByName('Front pads')
  const rear = seats.getObjectByName('Rear pads')
  const backs = []
  for (const mesh of seats.children) {
    if (!mesh.isMesh) continue
    const g = mesh.geometry
    g.computeBoundingBox()
    if (g.boundingBox.max.y < 0.7) continue
    const p = g.attributes.position
    const bent = p.clone()
    for (let i = 0; i < p.count; i++) {
      const weight = T.MathUtils.smoothstep(p.getY(i), 0.7, 1.21)
      bent.setX(i, p.getX(i) + 0.05 * weight)
    }
    g.morphAttributes.position = [bent]
    mesh.updateMorphTargets()
    backs.push(mesh)
  }
  return ({ gap, flex, compression }) => {
    for (const mesh of backs) mesh.morphTargetInfluences[0] = flex / 0.05
    // The skull starts at -31 mm. Keep the back of the pad on the posts
    // during compression and push its face back by the actual indentation.
    front.position.x = -0.031 + gap + flex + compression
    rear.position.x = 0.966 + front.position.x
    rear.scale.x = front.scale.x = 1 - compression / 0.144
  }
}

// Use the same ATD castings with independent transforms. The four stations
// receive the same pulse so one arm solution and belt mesh serve all four.
function beltedOccupants(root, dummy, borrowed) {
  const station = new T.Group()
  function segment(name) {
    const { geometry, material } = dummy.root.getObjectByName(name)
    borrowed.add(geometry)
    borrowed.add(material)
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    station.add(mesh)
    return mesh
  }
  const torso = segment('ATD torso')
  const head = segment('ATD head')
  const neck = segment('ATD neck')
  segment('ATD pelvis and legs')
  const belt = shoulderWebbing()
  station.add(belt.mesh)
  const arms = [arm(1, head.material, station), arm(-1, head.material, station)]
  const hip = new T.Vector3(-0.134, 0.748, hub.z)
  const offset = new T.Vector3()
  const copies = []
  for (const rear of [false, true]) {
    for (const side of [1, -1]) {
      const mount = station.clone()
      const width = rear ? 0.87 : 0.93
      // Use the bench height and spacing without shrinking the measured gap.
      mount.scale.set(1, rear ? 0.936 : 1, width * side)
      mount.position.set(
        rear ? 0.966 : 0,
        rear ? 0.098 : 0,
        side * ((rear ? 0.406 : hub.z) - width * hub.z),
      )
      root.add(mount)
      copies.push(mount)
    }
  }
  return (motion) => {
    torso.rotation.z = -Math.asin(motion.torso / 0.473)
    torso.position.copy(hip).sub(offset.copy(hip).applyQuaternion(torso.quaternion))
    torso.updateMatrix()
    belt.update(torso)
    for (const place of arms) place(torso, 0, Math.max(0, -motion.head * 7), 0, 0, 0, true)
    neck.position.set(-0.11, 1.221, hub.z).applyMatrix4(torso.matrix)
    // Solve the arc of the back of the skull around the neck joint. Its
    // contact point is 105 mm behind and 150 mm above the head pivot,
    // which sits another 67 mm above and 26 mm ahead of the neck base.
    const arc = (motion.head - neck.position.x - 0.005) / Math.hypot(0.105, 0.217)
    const angle = Math.atan2(0.105, 0.217) - Math.asin(arc)
    neck.rotation.z = head.rotation.z = angle
    head.position.set(0, 0.067, 0).applyQuaternion(neck.quaternion).add(neck.position)
    head.position.x -= 0.026
    station.children.forEach((src, i) => {
      for (const mount of copies) {
        mount.children[i].position.copy(src.position)
        mount.children[i].quaternion.copy(src.quaternion)
      }
    })
  }
}

function sledRig(root) {
  const { body, box, line, m, section } = makeKit()
  const yellow = new T.MeshStandardMaterial({ color: 0xffb819, roughness: 0.5 })
  const sensor = new T.MeshBasicMaterial({ color: 0x21bde8 })
  const slab = (material, center, dims) => box(material, center, dims, 0)
  // Rail bed and hydraulic launch cylinder travel with the hall.
  section('Guide rails', () => {
    for (const side of [-1, 1]) {
      slab(m.gunmetal, [-1.65, 0.063, side * 0.56], [9.7, 0.115, 0.17])
      slab(m.chrome, [-1.65, 0.135, side * 0.56], [9.7, 0.03, 0.108])
      slab(m.dark, [-1.65, 0.021, side * 0.92], [9.7, 0.032, 0.106])
      for (let j = -25; j <= 12; j++) {
        slab(yellow, [j * 0.25, 0.04, side * 0.92], [0.034, 0.006, j % 4 ? 0.052 : 0.1])
      }
    }
    for (let j = -6; j <= 3; j++) slab(m.dark, [j, 0.03, 0], [0.19, 0.054, 1.58])
    box(m.dark, [2.36, 0.219, 0], [1.24, 0.29, 0.56], 0.03)
    box(yellow, [1.72, 0.282, 0], [0.12, 0.31, 0.43], 0.018)
    line(
      m.gunmetal,
      [
        [1.56, 0.283, 0],
        [1.7, 0.283, 0],
      ],
      0.118,
    )
  })
  // Four sliding shoes, a stiff bed and outboard belt anchors.
  box(m.gunmetal, [0.2, 0.32, 0], [2.43, 0.17, 1.59], 0.014)
  box(m.dark, [0.2, 0.414, 0], [2.44, 0.024, 1.6], 0.005)
  for (const side of [-1, 1]) {
    const z = side * 0.798
    // Inclined toepan at the front and raised heel support behind it.
    box(m.dark, [-0.85, 0.536, side * 0.394], [0.315, 0.022, 0.475], 0.007).rotation.z =
      -Math.PI / 4
    box(m.dark, [0.32, 0.459, side * 0.406], [0.35, 0.04, 0.447], 0.006)
    for (const sign of [-1, 1]) {
      const edge = side * 0.394 + sign * 0.205
      slab(m.gunmetal, [-0.967, 0.526, edge], [0.025, 0.2, 0.018])
      slab(m.gunmetal, [-0.86, 0.526, edge], [0.308, 0.023, 0.018]).rotation.z = -Math.PI / 4
    }
    slab(yellow, [0.2, 0.321, z], [2.395, 0.089, 0.009])
    for (let j = -7; j <= 11; j++) {
      slab(m.black, [0.12 * j, 0.321, z + side * 0.006], [0.05, 0.086, 0.006]).rotation.z = -0.45
    }
    for (const x of [-0.69, 1.09]) {
      box(m.dark, [x, 0.193, side * 0.56], [0.38, 0.085, 0.2], 0.009)
      slab(m.metal, [x, 0.195, side * 0.662], [0.22, 0.032, 0.01])
    }
    for (const x of [0.22, 1.172]) {
      box(m.gunmetal, [x, 0.869, side * 0.692], [0.049, 0.894, 0.05], 0.006)
      box(m.dark, [x, 1.304, side * 0.68], [0.085, 0.071, 0.09], 0.008)
      box(sensor, [x, 1.304, side * 0.728], [0.049, 0.029, 0.009], 0.002)
      box(m.metal, [x, 0.45, side * 0.692], [0.136, 0.048, 0.091], 0.005)
    }
  }
  // Skip Pearl's bumper curvature pass on the straight rails.
  for (const part of body.children) part.geometry.userData.shaped = true
  const guide = batchParts(body).getObjectByName('Guide rails')
  const piston = new T.Mesh(new T.CylinderGeometry(0.075, 0.075, 1, 20), m.metal)
  piston.rotation.z = Math.PI / 2
  root.add(body, piston)
  return ({ distance, compression }) => {
    guide.position.x = distance
    piston.scale.y = 0.2 + distance
    piston.position.set(1.5 + distance / 2, 0.283, 0)
    sensor.color.setHex(compression > 0 ? 0xff6c19 : 0x21bde8)
  }
}

export function makeRestraintRig({ body, dummy }) {
  const root = new T.Group()
  root.name = 'Head restraint sled'
  const vehicle = body.parent
  const visible = vehicle.visible
  const borrowed = new Set()
  const seats = seatRig(root)
  const occupants = beltedOccupants(root, dummy, borrowed)
  const sled = sledRig(root)
  function update({ motion }) {
    vehicle.visible = false
    seats(motion)
    occupants(motion)
    sled(motion)
  }
  function dispose() {
    vehicle.visible = visible
    root.removeFromParent()
    const owned = new Set()
    root.traverse(({ geometry, material }) => {
      if (geometry) owned.add(geometry)
      if (material) owned.add(material)
      if (material?.map) owned.add(material.map)
    })
    for (const item of owned) if (!borrowed.has(item)) item.dispose()
  }
  return { root, update, dispose }
}
