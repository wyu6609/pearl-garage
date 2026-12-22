import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { makeCamperBody } from './camperBody.js'

const pearlPlate = new MeshBasicMaterial()
const { group, door, plate, update } = makeCamperBody(pearlPlate)
const part = name => group.getObjectByName(name)
const ray = (origin, direction) =>
  new Raycaster(new Vector3(...origin), new Vector3(...direction)).intersectObject(group, true)

test('the Abode fits its published height and every visible panel has a service motion', () => {
  update(0)
  const bounds = new Box3().setFromObject(group, true)
  assert.ok(Math.abs(bounds.min.y - 0.433) < 0.001)
  assert.ok(Math.abs(bounds.max.y - 1.734) < 0.001)
  assert.equal(part('Composite floor').userData.assembly.deck, true)
  group.traverse(mesh => {
    if (!mesh.isMesh || !mesh.material.visible) return
    const count = mesh.geometry.attributes.position.count
    const pieces = mesh.geometry.userData.pieces ?? [{ end: count, assembly: mesh.userData.assembly }]
    let start = 0
    for (const { end, assembly } of pieces) {
      assert.ok(end > start && (end % 3 === 0 || mesh.geometry.index))
      assert.ok(['towBox', 'towDoor'].includes(assembly.section), mesh.name)
      assert.ok(assembly.name && assembly.offset.length === 3 && assembly.offset.every(Number.isFinite))
      start = end
    }
    assert.equal(start, count, mesh.name)
  })
})

test('doors clear real openings independently and remain clickable from outside', () => {
  for (const [galley, cabin] of [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]) {
    update(galley, {}, cabin)
    group.updateMatrixWorld(true)
    for (const s of [-1, 1]) {
      const hits = ray([1.8, 0.8, s * 2], [0, 0, -s])
      assert.ok(hits[0].object.userData.camperDoor)
      assert.equal(hits.some(hit => hit.object.material.visible), !cabin)
    }
    const rear = ray([4, 0.98, 0.2], [-1, 0, 0])
    assert.ok(rear[0].object.userData.trailerDoor)
    assert.equal(rear.find(hit => hit.object.material.visible).object.name,
      galley ? 'Cabin roof' : 'Composite hatch and fittings')
  }
})

test('gas springs telescope between the same two ball joints throughout the hatch arc', () => {
  update(0)
  const local = ['Left', 'Right'].map(side => {
    const cylinder = part(side + ' hatch strut')
    const rod = part(side + ' hatch strut piston')
    return { cylinder, rod, socket: door.worldToLocal(rod.position.clone()) }
  })
  for (let i = 0; i <= 20; i++) {
    update(i / 20)
    for (const { cylinder, rod, socket } of local) {
      const reach = rod.position.clone().sub(cylinder.position)
      assert.ok(reach.length() > 0.44 && reach.length() < 0.84)
      assert.ok(door.localToWorld(socket.clone()).distanceTo(rod.position) < 1e-6)
      const axis = new Vector3(0, 1, 0).applyQuaternion(cylinder.quaternion)
      assert.ok(reach.normalize().distanceTo(axis) < 1e-6)
      assert.ok(rod.quaternion.equals(cylinder.quaternion))
    }
  }
})

test('the Pearl plate moves with the hatch while the stop and turn lamps stay on the posts', () => {
  update(0)
  group.updateMatrixWorld(true)
  assert.equal(plate.material, pearlPlate)
  assert.equal(plate.userData.plate, true)
  assert.equal(ray([4, 0.628, 0.399], [-1, 0, 0])[0].object, plate)
  const intensity = name => part(name).material.emissiveIntensity
  const left = 'Left stop and turn', right = 'Right stop and turn'
  assert.equal(intensity(left), 0)
  const lamps = new Box3().setFromObject(part(left), true)
  update(1, { running: 1, left: 1, right: 0 })
  group.updateMatrixWorld(true)
  assert.ok(plate.getWorldPosition(new Vector3()).y > 1.8)
  assert.ok(lamps.equals(new Box3().setFromObject(part(left), true)))
  assert.ok(intensity(left) > intensity(right) && intensity(right) > 0)
  assert.ok(intensity('License plate lamp') > 0)
  update(0, { right: 1 })
  assert.ok(intensity(right) > intensity(left))
  assert.equal(intensity('License plate lamp'), 0)
})
