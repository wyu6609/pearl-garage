import { MathUtils, Matrix4, Mesh } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { hitchMotion } from './curtHitch.js'

export const trailerSections = ['towLink', 'towFrame', 'towBox', 'towDoor', 'towCargo']
export const towSections = [...trailerSections, 'towGalley']
const [beamX, beamY] = hitchMotion('curtBeam').offset
const hand = (side) => side > 0 ? 'Left' : 'Right'
const link = (name, offset, stage) => ({ section: 'towLink', name, offset, stage })
const chain = (side) => link(hand(side) + ' safety chain and hook', [0.6, -0.16, side * 0.34], 'release')
const harness = link('Four-flat trailer plug and lighting loom', [0.42, -0.16, 0.56], 'release')
const connections = {
  'Receiver pin and retainer': link('Receiver pin and retainer', [0, 0, -0.31], 'release'),
  'Receiver shank': link('Receiver shank', [0.34, 0, 0], 'slide'),
  'Rise post': link('Rise post', [0.34, 0.14, 0], 'slide'),
  'Two-inch hitch ball and locking saddle': link('Two-inch hitch ball and locking saddle', [0.34, 0.31, 0], 'slide'),
  'AV socket and lifting handle': link('AV socket and lifting handle', [0.76, 0.38, 0], 'socket'),
  'Coupler handwheel': link('Coupler handwheel', [0.76, 0.57, 0], 'socket'),
  'CURT 56434 four-flat socket': link('CURT 56434 four-flat socket', [0, 0, 0.26], 'release'),
  'Four-flat trailer plug': harness,
}

// Most service parts are marked where the garage batches their finishes.
// These are the remaining single components, including the moving door.
export function trailerPart({ name }, center) {
  const side = Math.sign(center.z)
  if (name === 'Safety S-hook') return chain(side)
  if (connections[name]) return connections[name]
  if (name === 'Grooved trailer radial') {
    return { section: 'towFrame', name: hand(side) + ' trailer tire', offset: [0, -0.4, side * 0.8] }
  }
  const section = 'towDoor'
  if (name === 'Trailer license plate') return { section, name, offset: [0.22, -0.09, 0] }
  if (name === 'License plate lamp') return { section, name, offset: [0.18, 0.01, 0] }
  if (name.endsWith(' stop and turn')) return { section, name, offset: [0.18, 0, side * 0.18] }
  if (name.startsWith('Shutter panel ')) {
    const i = Number(name.slice('Shutter panel '.length))
    const label = i ? 'Roll-up door slat ' + (i + 1) : 'Lower door rail and latch'
    return { section, name: label, offset: [0.39, (i - 5.5) * 0.021, 0] }
  }
}

// Bake the flexible connections at their installed lengths. Each chain
// gets one inspection mesh, even though its links cross the centerline.
function copyConnections(source, copy) {
  const chains = source.name === 'Crossed safety chains'
  const count = chains ? source.count / 2 : source.count
  const matrix = new Matrix4()
  source.updateWorldMatrix(true, false)
  for (let start = 0; start < source.count; start += count) {
    const spans = []
    for (let i = start; i < start + count; i++) {
      source.getMatrixAt(i, matrix)
      spans.push(source.geometry.clone().applyMatrix4(matrix))
    }
    const mesh = new Mesh(mergeGeometries(spans), source.material)
    mesh.applyMatrix4(source.matrixWorld)
    mesh.userData.assembly = chains ? chain(start ? 1 : -1) : harness
    copy(mesh)
    mesh.geometry.dispose()
    for (const span of spans) span.dispose()
  }
}

export function forEachTrailerPart(roots, copy) {
  // The load's parent stays hidden in Park while the roll-up door is shut.
  for (const root of roots) {
    root.traverse((mesh) => {
      if (!mesh.isMesh || !mesh.visible || !mesh.material.visible || mesh.name === 'Cargo contact') return
      if (mesh.isInstancedMesh) copyConnections(mesh, copy)
      else copy(mesh)
    })
  }
}

const { smoothstep } = MathUtils
export function spreadTrailer(mesh, amount, mode) {
  const { travel, origin, ranges } = mesh.userData
  const { section, stage, offset, deck } = ranges[0]
  let weight = amount
  travel.set(0, 0, 0)
  if (section === 'towLink') {
    // Match the receiver's displacement. Unpin before withdrawing the
    // drawbar, and lift the socket vertically before it travels rearward.
    travel.set(beamX * amount, beamY * amount, 0)
    if (stage === 'release') weight = smoothstep(amount, 0, 0.2)
    if (stage === 'socket') {
      weight = smoothstep(amount, 0.14, 0.6)
      travel.y += offset[1] * (smoothstep(amount, 0.03, 0.24) - weight)
    }
    if (stage === 'slide') {
      weight = smoothstep(amount, 0.23, 0.67)
      travel.y += offset[1] * (smoothstep(amount, 0.57, 0.95) - weight)
    }
  } else if (mode === 'all' || mode === 'trailer') {
    const roll = smoothstep(amount, 0.14, 0.54)
    const lift = smoothstep(amount, 0.03, 0.19)
    const open = smoothstep(amount, 0.28, 0.9)
    const unpack = smoothstep(amount, 0.48, 1)
    travel.set(beamX * amount + 1.12 * roll, beamY * amount + 0.1 * lift, 0)
    weight = unpack
    // Separate the complete moving load from the frame and lift the box
    // over it. Reserve the full packing breakdown for the Cargo filter.
    if (section === 'towGalley') {
      travel.x += 0.46 * unpack
      travel.y += 0.58 * unpack
      weight *= 0.38
    } else if (section === 'towCargo') {
      travel.y += 0.58 * unpack
      weight *= 0.27
    } else if (deck) {
      // Lift the pan clear of the frame, keeping the floor below the load.
      travel.y += 0.22 * unpack
    } else if (section === 'towBox') {
      travel.y += 2.43 * open
      // Pull the tie rails inward only after they clear the moving boxes.
      weight = smoothstep(amount, 0.67, 1)
    } else if (section === 'towDoor') {
      travel.x += 0.93 * smoothstep(amount, 0.19, 0.56)
      travel.y += 1.48 * open
    }
  }
  mesh.position.copy(origin).add(travel)
  mesh.morphTargetInfluences[0] = weight
}
