import * as T from 'three'

// All people in sight share one set of GPU buffers. Shapes are expressed
// in the local axes of a person, with the ground at Y=0 and forward at +X.
export function crowdKit() {
  const group = new T.Group()
  group.name = 'Sidewalks and cycle paths'
  function batch(name, geometry, material, capacity) {
    const mesh = new T.InstancedMesh(geometry, material, capacity)
    mesh.name = name
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.count = 0
    group.add(mesh)
    return mesh
  }
  // Subtle fabric grain. Use a fixed seed to keep the driving RNG independent.
  const pixels = new Uint8Array(32 * 32 * 4)
  for (let i = 0; i < 1024; i++) {
    const tone = 244 + Math.round(6 * Math.sin(i * 132.87)) + 4 * (i % 2)
    pixels.set([tone, tone, tone, 255], 4 * i)
  }
  const cloth = new T.DataTexture(pixels, 32, 32)
  cloth.magFilter = T.LinearFilter
  cloth.minFilter = T.LinearMipmapLinearFilter
  cloth.generateMipmaps = true
  cloth.needsUpdate = true
  const fabric = new T.MeshLambertMaterial({ map: cloth })
  const rounded = new T.IcosahedronGeometry(1, 0)
  rounded.scale(1.176, 1.176, 1.176)
  const bodies = batch('Clothing and limbs', rounded, fabric, 5800)
  const details = batch('Faces, bags and trim', new T.BoxGeometry(2, 2, 2), fabric, 2000)
  const wheels = batch(
    'Bicycle wheels',
    new T.TorusGeometry(1, 0.078, 5, 18),
    new T.MeshLambertMaterial({ color: 0x191e24 }),
    64,
  )
  const footprint = new T.CircleGeometry(1, 12)
  footprint.rotateX(-Math.PI / 2)
  const shadows = batch(
    'Contact shadows',
    footprint,
    new T.MeshBasicMaterial({
      color: 0x201a26,
      opacity: 0.26,
      depthWrite: false,
      transparent: true,
    }),
    280,
  )
  const person = new T.Object3D()
  const shape = new T.Object3D()
  const tint = new T.Color()
  const matrix = new T.Matrix4()
  const axis = new T.Vector3(0, 1, 0)
  const direction = new T.Vector3()
  function place(x, y, z, yaw, height = 1) {
    person.position.set(x, y, z)
    person.rotation.y = yaw
    person.scale.setScalar(height)
    person.updateMatrix()
  }
  function add(target, color) {
    if (target.count >= target.instanceMatrix.count) return
    shape.updateMatrix()
    target.setMatrixAt(target.count, matrix.multiplyMatrices(person.matrix, shape.matrix))
    if (color !== undefined) target.setColorAt(target.count, tint.setHex(color))
    target.count++
  }
  function ellipsoid(mesh) {
    return (color, x, y, z, rx, ry, rz, angle = 0) => {
      shape.position.set(x, y, z)
      shape.rotation.set(0, 0, angle)
      shape.scale.set(rx, ry, rz)
      add(mesh, color)
    }
  }
  function link(color, ax, ay, az, bx, by, bz, r) {
    direction.set(bx - ax, by - ay, bz - az)
    const len = direction.length()
    if (len < 1e-6) return
    shape.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5)
    shape.quaternion.setFromUnitVectors(axis, direction.multiplyScalar(1 / len))
    shape.scale.set(r, len * 0.54 + r * 0.3, r)
    add(bodies, color)
  }
  function wheel(x, y, z, r) {
    shape.position.set(x, y, z)
    shape.rotation.set(0, 0, 0)
    shape.scale.setScalar(r)
    add(wheels)
  }
  function shadow(x, z, rx, rz) {
    shape.position.set(x, 0.014, z)
    shape.rotation.set(0, 0, 0)
    shape.scale.set(rx, 1, rz)
    add(shadows)
  }
  function begin() {
    for (const mesh of group.children) mesh.count = 0
  }
  function upload(attr, count) {
    attr.clearUpdateRanges()
    attr.addUpdateRange(0, count * attr.itemSize)
    attr.needsUpdate = true
  }
  function finish() {
    for (const mesh of group.children) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      upload(mesh.instanceMatrix, mesh.count)
      if (mesh.instanceColor) upload(mesh.instanceColor, mesh.count)
    }
  }
  return {
    group,
    place,
    part: ellipsoid(bodies),
    box: ellipsoid(details),
    wheel,
    link,
    shadow,
    begin,
    finish,
  }
}
