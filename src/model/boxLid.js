import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { boxSize } from '../roofKit.js'
import { ease } from '../rack.js'
import { makeBoxLuggage } from './boxLuggage.js'

// Box-local millimetres. The handles move with the cover while the
// SlideLock, key and indicator stay on the lower shell.
function latch(root, side, metal, dark) {
  const lock = new T.Group()
  lock.rotation.y = side < 0 ? Math.PI : 0
  root.add(lock)
  function plate(x, y, z, w, h, d, material) {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material)
    mesh.position.set(x, y, z)
    lock.add(mesh)
    return mesh
  }
  const key = plate(-75, 11, 412, 2, 10, 1, dark)
  const slide = plate(7, 11, 409, 65, 26, 5, metal)
  const grip = plate(46, 11, 410.5, 10, 22, 3, metal)
  const indicator = plate(29, 11, 410.7, 20, 17, 1, new T.MeshBasicMaterial({ color: 0xed322b }))
  return (t, drop) => {
    lock.visible = drop > 0.13
    key.rotation.z = (side * ease(t, 0, 0.09) * Math.PI) / 2
    const offset = 33 * ease(t, 0.06, 0.17)
    slide.position.x = 7 - offset
    grip.position.x = 46 - offset
    indicator.visible = offset > 0
    indicator.scale.x = offset / 33
    indicator.position.x = 39 - 10 * indicator.scale.x
  }
}

// The end stays fold at the elbow. Solve for the intersection of two
// circles in the YZ plane so neither arm stretches during the lift.
function foldingStay(tray, cover, x, bottom, top, length, metal, dark) {
  const bar = new T.BoxGeometry(12, length, 22)
  const pin = new T.CylinderGeometry(14, 14, 32, 16).rotateZ(Math.PI / 2)
  const lower = new T.Mesh(bar, dark)
  const upper = new T.Mesh(bar, dark)
  const pivot = new T.Mesh(pin, metal)
  const foot = new T.Mesh(pin, metal)
  const tip = new T.Mesh(pin, metal)
  foot.position.set(x, bottom, 0)
  tip.position.set(x, top, 0)
  tray.add(lower, upper, pivot, foot)
  cover.add(tip)
  function span(mesh, a, b) {
    mesh.position.addVectors(a, b).multiplyScalar(0.5)
    mesh.rotation.x = Math.atan2(b.z - a.z, b.y - a.y)
  }
  const end = new T.Vector3()
  return (lid, side) => {
    end.copy(tip.position).applyQuaternion(lid.quaternion).add(lid.position)
    const dy = end.y - bottom
    const dz = end.z
    const k = side * Math.sqrt(Math.max(0, length ** 2 / (dy * dy + dz * dz) - 0.25))
    pivot.position.set(x, bottom + dy / 2 - dz * k, dz / 2 + dy * k)
    span(lower, foot.position, pivot.position)
    span(upper, pivot.position, end)
    lower.position.x -= 6
    upper.position.x += 6
  }
}

function interior(root, lid, skin, rows, dark, metal) {
  const tray = new T.Group()
  const cover = new T.Group()
  root.add(tray)
  lid.add(cover)
  const lining = new T.MeshStandardMaterial({ color: 0xadb1b3, roughness: 0.78, side: T.BackSide })
  cover.add(new T.Mesh(skin, lining))
  tray.add(makeBoxLuggage())

  // Follow the actual curved perimeter and underside of the moulding.
  const ribs = []
  const rail = (points, radius) => new T.TubeGeometry(new T.CatmullRomCurve3(points), 96, radius, 6)
  for (const side of [-1, 1]) {
    for (const index of [5, -1]) {
      const points = rows.map(({ x, lid }) => {
        const [y, z] = lid.at(index)
        return new T.Vector3(x - boxSize.length * 500, y - (index === -1 ? 1 : 5), side * z)
      })
      ribs.push(rail(points, index === -1 ? 3 : 4))
    }
    for (const x of [-623, 0, 623]) {
      ribs.push(new T.BoxGeometry(74, 16, 13).translate(x, 63, side * 407))
    }
  }
  cover.add(new T.Mesh(mergeGeometries(ribs), dark))
  // A loop of nylon unfolds from the handle and hangs under gravity.
  const strap = new T.Group()
  const webbing = new T.Mesh(
    mergeGeometries([
      new T.BoxGeometry(18, 189, 2).translate(0, -94, 0),
      new T.BoxGeometry(18, 180, 2).translate(0, -98, 14),
      new T.BoxGeometry(18, 3, 16).translate(0, -189, 7),
    ]),
    dark,
  )
  strap.add(webbing)
  tray.add(strap)
  const front = foldingStay(tray, cover, -858, -30, 184, 259, metal, dark)
  const rear = foldingStay(tray, cover, 864, -16, 249, 287, metal, dark)
  return (side, t) => {
    tray.visible = cover.visible = t > 0
    front(lid, side)
    rear(lid, side)
    strap.position
      .set(215, 128, side * 410 - 7)
      .applyQuaternion(lid.quaternion)
      .add(lid.position)
    strap.rotation.z = -1.5 * (1 - ease(t, 0.14, 0.82))
  }
}

export function makeBoxLid(root, lid, skin, rows, dark) {
  const metal = new T.MeshStandardMaterial({ color: 0x767b80, metalness: 0.6, roughness: 0.35 })
  const left = latch(root, 1, metal, dark)
  const right = latch(root, -1, metal, dark)
  const hinge = new T.Vector3()
  let packed
  return (opening, drop) => {
    left(Math.max(0, opening), drop)
    right(Math.max(0, -opening), drop)
    const side = Math.sign(opening) || 1
    const t = ease(Math.abs(opening), 0.14, 1)
    // Rotate about the opposite long edge, never about the box centre.
    const angle = -side * 0.71 * t
    lid.rotation.x = angle
    hinge.set(0, 52, -425 * side)
    lid.position.copy(hinge).sub(hinge.applyQuaternion(lid.quaternion))
    if (t && !packed) packed = interior(root, lid, skin, rows, dark, metal)
    packed?.(side, t)
  }
}
