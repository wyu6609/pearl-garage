import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { packGeometry, restoreGeometry } from '../motionGeometry.js'

// As in Pearl's model builders, positive X is aft, Y up and Z towards the
// driver's side. Dimensions and pivots below are in millimetres.
export const steel = 0x818e9a,
  bright = 0xd4dce1,
  cast = 0x465463
export const rubber = 0x1b222b,
  blue = 0x0079ef,
  copper = 0xd57432,
  brass = 0xe7b255
export const up = new T.Vector3(0, 1, 0)
export const V = (p) => new T.Vector3(...p)

export function group(parent, name, origin = [0, 0, 0]) {
  const node = new T.Group()
  node.name = name
  node.position.fromArray(origin)
  parent.add(node)
  return node
}

// One vertex-colour draw per rigid part. The origin is its real pivot, so all
// animations can be computed directly from time with no previous-frame state.
// Identically named left and right components have different geometry.
// Bind by creation order, independent of the order in which batches finish.
export function createParts(prepared, capture) {
  let next = 0
  return (parent, name, origin = [0, 0, 0]) => {
    const id = next++
    return parts(parent, name, origin, prepared?.parts[id], capture, id)
  }
}

function parts(parent, name, origin, prepared, capture, id) {
  const node = group(parent, name, origin)
  const pieces = []
  function add(color, geometry) {
    if (prepared) return
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.deleteAttribute('uv')
    g.translate(-origin[0], -origin[1], -origin[2])
    const tint = new T.Color(color)
    const rgb = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    pieces.push(g)
  }
  function rod(color, a, b, radius, segments = 20, endRadius = radius) {
    if (prepared) return
    const axis = V(b).sub(V(a))
    const g = new T.CylinderGeometry(endRadius, radius, axis.length(), segments)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, axis.normalize()))
    add(color, g.translate(...V(a).lerp(V(b), 0.5).toArray()))
  }
  function box(color, point, size, bevel = 0, angle = 0) {
    if (prepared) return
    const g = bevel ? new RoundedBoxGeometry(...size, 2, bevel) : new T.BoxGeometry(...size)
    add(color, g.rotateZ(angle).translate(...point))
  }
  function tube(color, path, radius, segments = 28) {
    const curve = new T.CatmullRomCurve3(path.map(V))
    if (!prepared) add(color, new T.TubeGeometry(curve, segments, radius, 9))
    return curve
  }
  function finish(metalness = 0.45, roughness = 0.37, side = T.FrontSide) {
    const mat = new T.MeshStandardMaterial({ vertexColors: true, metalness, roughness, side })
    const geometry = prepared ? restoreGeometry(prepared) : mergeGeometries(pieces)
    if (capture) capture.parts[id] = packGeometry(geometry)
    node.add(new T.Mesh(geometry, mat))
    pieces.length = 0
    return node
  }
  return { node, add, rod, box, tube, finish, ready: !!prepared }
}
