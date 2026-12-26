import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Color, Group, Ray, Vector3 } from 'three'
import { addTripCargo } from './tripCargo.js'
import { makeKennels } from './kennels.js'
import { disposeTree } from './renderResources.js'

test('two compact carriers fit across each tier with clearance on both sides', () => {
  const { root, beds } = makeKennels()
  const carrier = new Box3()
  const pair = new Box3()
  for (const name of ['Carrier shells', 'Carrier hardware']) {
    const part = root.getObjectByName(name)
    assert.equal(part.count, 4)
    part.geometry.computeBoundingBox()
    carrier.union(part.geometry.boundingBox)
    pair.expandByObject(part)
  }
  const size = carrier.getSize(new Vector3())
  assert.ok(size.x < 0.52 && size.y <= 0.301 && size.z < 0.36)
  assert.ok(pair.min.z > -0.37 && pair.max.z < 0.37)
  assert.ok(Math.abs(pair.min.y - 0.75) < 0.001)
  for (const i of [0, 2]) {
    const left = beds[i].position
    const right = beds[i + 1].position
    assert.ok(left.z - right.z > size.z + 0.015)
    assert.equal(left.y, right.y)
  }
  // Top carriers step forward below the glass, with their feet on the lids.
  const upper = beds[0].position
  const lower = beds[2].position
  assert.ok(upper.x < lower.x)
  assert.ok(Math.abs(upper.y - lower.y - size.y) < 0.01)
})

test('carrier finishes read light blue, gray, orange, beige without tinting the fittings', () => {
  const { root } = makeKennels()
  const shells = root.getObjectByName('Carrier shells')
  // Sample the unshaded brow above the door. The renderer multiplies its
  // warm base color by each instance tint in linear space.
  const { position, color } = shells.geometry.attributes
  let brow = 0
  while (brow < position.count && (position.getX(brow) < 0.215 || position.getY(brow) < 0.273)) {
    brow++
  }
  assert.ok(brow < position.count && shells.material.vertexColors && shells.instanceColor)
  const base = new Color().fromBufferAttribute(color, brow).multiply(shells.material.color)
  const [blue, gray, orange, beige] = [0, 1, 2, 3].map((i) => {
    const tint = new Color()
    shells.getColorAt(i, tint)
    return tint.multiply(base)
  })
  assert.ok(blue.b > blue.g && blue.g > blue.r && blue.g > 0.35)
  assert.ok(gray.g > 0.15 && gray.g < 0.65)
  assert.ok(Math.max(gray.r, gray.g, gray.b) - Math.min(gray.r, gray.g, gray.b) < 0.1)
  assert.ok(orange.r > orange.g * 1.5 && orange.g > orange.b * 1.5)
  assert.equal(beige.getHex(), 0xe6dcd2)
  for (const name of ['Carrier hardware', 'Wire doors', 'Folding handles', 'Padded mats']) {
    assert.equal(root.getObjectByName(name).instanceColor, null, name)
  }
})

test('four individual cats stay clear of their carrier walls and each gate can be selected', () => {
  const car = new Group()
  const cargo = addTripCargo(car)
  for (const panic of [0, 1]) {
    for (let i = 0; i < 4; i++) {
      const bed = car.getObjectByName('Carrier bed ' + (i + 1))
      assert.equal(bed.children.length, 1)
      assert.equal(bed.children[0].name, 'Travel cat ' + (i + 1))
      const target = cargo.update({
        time: 2.63 * i,
        mouths: Array(4).fill(panic),
        panic,
        index: i,
        focus: 1,
      })
      car.updateMatrixWorld(true)
      const cat = new Box3().setFromObject(bed, true).translate(bed.position.clone().negate())
      // The tray tapers toward the mat. Check against the narrow interior,
      // leaving the extended paws behind the curved wire door.
      assert.ok(cat.min.x > -0.222 && cat.max.x < 0.222)
      assert.ok(cat.min.y >= -0.002 && cat.max.y < 0.25)
      assert.ok(cat.min.z > -0.129 && cat.max.z < 0.129)
      const ray = new Ray(target.center.clone().add(new Vector3(1, 0, 0)), new Vector3(-1, 0, 0))
      assert.equal(cargo.pick(ray), i)
    }
  }
  // Neither the gap down the middle nor the newly exposed cargo floor
  // should select one of the former, wider gates.
  for (const y of [0.9, 1.2]) {
    for (const z of [-0.4, 0, 0.4]) {
      assert.equal(cargo.pick(new Ray(new Vector3(3, y, z), new Vector3(-1, 0, 0))), -1)
    }
  }
})

test('distant cargo loads detail once, keeps the same focus and releases both levels', () => {
  const car = new Group()
  const cargo = addTripCargo(car, { distant: true })
  const bed = car.getObjectByName('Carrier bed 1')
  const state = { time: 2.15, mouths: [1, 0, 0.4, 0], panic: 0.93, index: 0, focus: 1 }
  const center = cargo.update(state).center.clone()
  const ray = new Ray(center.clone().add(new Vector3(1, 0, 0)), new Vector3(-1, 0, 0))
  assert.equal(cargo.pick(ray), 0)
  assert.equal(bed.children.length, 1)
  const compact = bed.children[0]
  const skins = car.getObjectsByProperty('isSkinnedMesh', true)
  assert.equal(skins.length, 4)
  for (const mesh of skins) {
    assert.ok(mesh.geometry.index.count / 3 < 3000)
    assert.equal(mesh.material.map, null)
    mesh.skeleton.computeBoneTexture()
  }
  const farHead = compact.getObjectByName('Head and whiskers')
  const pose = farHead.quaternion.clone()
  cargo.setDetailed(true)
  assert.ok(cargo.update(state).center.equals(center))
  assert.equal(cargo.pick(ray), 0)
  const close = bed.children[1]
  assert.ok(close.visible && !compact.visible)
  assert.ok(close.getObjectByName('Head and whiskers').quaternion.equals(pose))
  assert.equal(close.getObjectByName('Mouth').visible, true)
  const fur = new Set()
  const eyes = new Set()
  car.traverseVisible((part) => {
    if (part.name === 'Head and whiskers') fur.add(part.material.map)
    if (part.name === 'Irides') eyes.add(part.material.map)
  })
  assert.equal(fur.size, 1)
  assert.equal(eyes.size, 4)
  for (const active of [false, true, true, false]) {
    cargo.setDetailed(active)
    assert.equal(bed.children.length, 2)
    assert.equal(close.visible, active)
    assert.equal(compact.visible, !active)
  }
  cargo.setVisible(false)
  assert.equal(cargo.update(state), null)
  let released = 0
  for (const texture of [...fur, ...eyes, ...skins.map((mesh) => mesh.skeleton.boneTexture)])
    texture.addEventListener('dispose', () => released++)
  disposeTree(car)
  assert.equal(released, 9)
})
