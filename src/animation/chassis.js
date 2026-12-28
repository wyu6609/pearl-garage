import * as T from 'three'
import { brakeSet } from '../pearlWheels.js'
import { addChassisParts } from '../model/chassis.js'
import { group, createParts } from './chassis/parts.js'
import { packGeometry, restoreGeometry } from './motionGeometry.js'
import { accelerator, hydraulics } from './chassis/controls.js'
import { suspension } from './chassis/suspension.js'
import { steering } from './chassis/steering.js'

// Garage normally batches the pad and caliper into one stationary draw.
// Separate their existing vertex ranges so the pads can close independently.
function frontBrake(parent, { caliper, rotor }) {
  parent.position.set(-1.345, 0.364, 0.805)
  parent.add(rotor)
  const { attributes, userData } = caliper.geometry
  const sliders = []
  let start = 0
  for (const { assembly, end } of userData.pieces) {
    const geometry = new T.BufferGeometry()
    for (const [name, attr] of Object.entries(attributes)) {
      const sub = attr.array.subarray(start * attr.itemSize, end * attr.itemSize)
      geometry.setAttribute(name, new T.BufferAttribute(sub, attr.itemSize, attr.normalized))
    }
    const mesh = new T.Mesh(geometry, caliper.material)
    mesh.name = assembly
    mesh.rotation.z = Math.PI
    parent.add(mesh)
    const side =
      assembly === 'Inboard brake pad' || assembly === 'Caliper piston'
        ? -1
        : assembly === 'Outboard brake pad' || assembly === 'Caliper'
          ? 1
          : 0
    if (side) sliders.push({ mesh, side })
    start = end
  }
  // Brake torque rises for one second, holds the disc still, then releases.
  // Integrating the speed curve makes scrubbing independent of frame rate.
  return (seconds, spread) => {
    const t = (seconds + 1) % 4
    const pressure = T.MathUtils.smoothstep(t, 1, 2) - T.MathUtils.smoothstep(t, 2.8, 3.8)
    const roll = t < 1 ? t : t < 2 ? 1.5 - 0.5 * (2 - t) ** 2 : t < 3 ? 1.5 : 1.5 + 0.5 * (t - 3) ** 2
    rotor.rotation.z = Math.PI * roll
    // Exaggerate running clearance and use amber as a heat cue.
    const clearance = (0.004 + 0.062 * spread) * (1 - pressure) - 0.00024 * pressure
    for (const { mesh, side } of sliders) mesh.position.z = side * clearance
    rotor.material.emissive.setHex(0xd45112).multiplyScalar(0.32 * pressure)
  }
}

// Both sides share one set of brake geometry. The close-up front pads
// continue to use subarrays of the caliper instead of a second copy.
function axleBrakes(front, prepared, capture) {
  const key = front ? 'front' : 'rear'
  if (prepared) {
    const restore = ({ name, geometry, material }) => {
      const mesh = new T.Mesh(restoreGeometry(geometry), new T.MeshStandardMaterial(material))
      mesh.name = name
      return mesh
    }
    return { rotor: restore(prepared[key].rotor), caliper: restore(prepared[key].caliper) }
  }
  const set = brakeSet(front)
  if (capture) {
    const pack = ({ name, geometry, material }) => {
      const { side, vertexColors, metalness, roughness } = material
      return { name, geometry: packGeometry(geometry), material: { side, vertexColors, metalness, roughness } }
    }
    capture[key] = { rotor: pack(set.rotor), caliper: pack(set.caliper) }
  }
  return set
}

export function createChassis(prepared, capture) {
  const root = new T.Group()
  const parts = createParts(prepared, capture)
  const assembly = group(root, 'Running gear')
  assembly.scale.setScalar(0.001)
  const frame = parts(assembly, 'Body structure')
  if (!prepared) {
    addChassisParts((section, name, geometry, color) => {
      if (section === 'chassis' || section === 'sparePan') frame.add(color, geometry.scale(1000, 1000, 1000))
    })
  }
  // The folded rails are open sheet-metal surfaces viewed from both sides.
  frame.finish(0.31, 0.4, T.DoubleSide)
  const front = group(assembly, 'Front suspension')
  const rear = group(assembly, 'Rear suspension')
  const [struts, shocks] = suspension(front, rear, parts)
  const pedal = group(assembly, 'Accelerator')
  const column = group(assembly, 'Steering')
  const hydraulic = group(assembly, 'Brake controls')
  const disc = group(root, 'Front brake')
  const press = accelerator(pedal, parts),
    turn = steering(column, parts),
    brake = hydraulics(hydraulic, parts)
  const brakes = group(root, 'Four-wheel disc brakes')
  const rotors = []
  const set = axleBrakes(true, prepared, capture)
  for (const frontAxle of [true, false]) {
    const { rotor, caliper } = frontAxle ? set : axleBrakes(false, prepared, capture)
    const x = frontAxle ? -1.345 : 1.345
    for (const s of [-1, 1]) {
      const hub = group(brakes, 'Wheel hub', [x, 0.364, 0.805 * s])
      const casting = caliper.clone()
      casting.rotation.z = x * s < 0 ? Math.PI : 0
      if (s < 0) hub.rotation.y = Math.PI
      const disc = rotor.clone()
      rotors.push({ disc, s })
      hub.add(casting, disc)
    }
  }
  // Keep the animated heat cue independent from the complete chassis.
  set.rotor.material = set.rotor.material.clone()
  const stop = frontBrake(disc, set)
  function update(view, seconds, spread = 0) {
    const all = view === 'all' || view === 'chassis'
    frame.node.visible = all
    front.visible = all || view === 'front'
    rear.visible = all || view === 'rear'
    pedal.visible = all || view === 'pedal'
    column.visible = all || view === 'steering'
    hydraulic.visible = all || view === 'hydraulic'
    disc.visible = view === 'disc'
    brakes.visible = all
    const roll = all ? seconds * 0.48 : 0
    if (all) for (const { disc, s } of rotors) disc.rotation.z = s * roll
    if (front.visible) struts(seconds, !all, roll)
    if (rear.visible) shocks(seconds, !all, roll)
    if (pedal.visible) press(all ? 57.15 : seconds)
    if (column.visible) turn(all ? 0 : seconds, all)
    if (hydraulic.visible) brake(all ? 0 : seconds)
    if (disc.visible) stop(seconds, spread)
  }
  update('all', 0)
  return { root, update }
}
