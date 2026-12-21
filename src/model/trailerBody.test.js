import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, MeshBasicMaterial, Raycaster, Texture, Vector3 } from 'three'
import { makeTrailerBody } from './trailerBody.js'

const pearlPlate = new MeshBasicMaterial({ map: new Texture() })
const { group, door, aperture, plate, update } = makeTrailerBody(pearlPlate)
const panels = door.children.filter((part) => part.name.startsWith('Shutter panel'))
const intensity = (name) => group.getObjectByName(name).material.emissiveIntensity

test('inspection maps every shell vertex to a rigid part and keeps the vinyl on its walls', () => {
  const byName = new Map()
  const vertex = new Vector3()
  const batches = [
    'AV box and roof', 'Deck and tie rails', 'Sill and registration',
    'Rear clearance lamps', 'Amber clearance lamps',
  ]
  for (const name of batches) {
    const { geometry } = group.getObjectByName(name)
    const { position, uv } = geometry.attributes
    let start = 0
    for (const { end, assembly } of geometry.userData.pieces) {
      assert.ok(end > start && end % 3 === 0)
      assert.ok(['towBox', 'towDoor'].includes(assembly.section))
      assert.equal(assembly.offset.length, 3)
      assert.ok(assembly.offset.every(Number.isFinite))
      const previous = byName.get(assembly.name)
      if (previous) assert.deepEqual(assembly, previous.assembly)
      const bounds = previous?.bounds ?? new Box3()
      const offset = new Vector3().fromArray(assembly.offset)
      for (let i = start; i < end; i++) {
        bounds.expandByPoint(vertex.fromBufferAttribute(position, i).add(offset))
        if (name === 'AV box and roof' && Math.abs(uv.getY(i) - 0.16) > 0.0001)
          assert.equal(assembly.name, 'Wrapped front and side walls')
      }
      byName.set(assembly.name, { assembly, bounds })
      start = end
    }
    assert.equal(start, position.count)
  }
  const layers = [
    'Steel deck pan', 'Plywood cargo floor', 'Wrapped front and side walls',
    'Roof bows', 'Aluminum roof and seams',
  ]
  for (let i = 1; i < layers.length; i++)
    assert.ok(byName.get(layers[i - 1]).bounds.max.y < byName.get(layers[i]).bounds.min.y, layers[i])
  assert.equal(byName.get('License plate bracket').assembly.section, 'towDoor')
  assert.equal(byName.get('Right rear side marker').assembly.section, 'towBox')
  assert.equal(byName.get('Rear clearance lamps').assembly.section, 'towDoor')
  const left = byName.get('Left amber side marker').assembly.offset
  assert.deepEqual(left, byName.get('Left rear side marker').assembly.offset)
  assert.ok(left[2] > byName.get('Left side marker mounts').assembly.offset[2])
})

test('the editable Pearl plate stays on the sill and uses the same live map as the RAV4', () => {
  assert.equal(plate.userData.plate, true)
  assert.equal(plate.material, pearlPlate)
  const ray = new Raycaster(new Vector3(4, 0.367, 0.399), new Vector3(-1, 0, 0))
  for (const position of [0, 0.5, 1, 0]) {
    update(position)
    group.updateMatrixWorld(true)
    assert.equal(ray.intersectObject(group, true)[0]?.object, plate)
    assert.equal(plate.material.map, pearlPlate.map)
  }
})

test('the overhead door follows the two rails at constant pitch and clears the load', () => {
  assert.equal(panels.length, 12)
  const load = new Box3(new Vector3(1.17, 0.48, -0.661), new Vector3(3.53, 1.84, 0.661))
  const hinge = new Vector3()
  const bounds = new Box3()
  for (let step = 0; step <= 40; step++) {
    update(step / 40)
    group.updateMatrixWorld(true)
    for (const [i, part] of panels.entries()) {
      bounds.setFromObject(part, true)
      assert.ok(bounds.max.y < 2.004, part.name + ' hits ceiling')
      assert.ok(!bounds.intersectsBox(load), part.name + ' hits cargo')
      if (i) assert.ok(hinge.distanceTo(part.position) < 0.00001, 'hinge gap ' + i)
      hinge.set(0, 0.125, 0).applyMatrix4(part.matrix)
    }
  }
  assert.ok(panels[0].position.y > 1.95)
  assert.ok(panels.at(-1).position.x < 2.25)
  update(0)
  assert.equal(panels[0].position.y, 0.48)
})

test('door hit area works from the rear in either position and is not visible from inside', () => {
  for (const amount of [0, 1]) {
    update(amount)
    group.updateMatrixWorld(true)
    for (const z of [-0.56, 0.062, 0.535]) {
      const ray = new Raycaster(new Vector3(4, 1.18, z), new Vector3(-1, 0, 0))
      assert.ok(ray.intersectObject(aperture).length)
      assert.equal(ray.intersectObjects(panels).length > 0, amount === 0)
      ray.set(new Vector3(3, 1.18, z), new Vector3(1, 0, 0))
      assert.equal(ray.intersectObject(aperture).length, 0)
    }
  }
  assert.equal(aperture.material.visible, false)
})

test('each rear combination lamp responds to its own circuit and plate light follows the markers', () => {
  const left = 'Left stop and turn', right = 'Right stop and turn'
  update(0, { running: 1 })
  const tail = intensity(left)
  assert.ok(tail > 0 && intensity('License plate lamp') > 0)
  update(0, { running: 1, left: 1 })
  assert.ok(intensity(left) > tail)
  assert.equal(intensity(right), tail)
  update(1, { running: 1, right: 1 })
  assert.ok(intensity(right) > tail)
  assert.equal(intensity(left), tail)
  update(0, { running: 1, left: 1, right: 1 })
  assert.ok(intensity(left) === intensity(right) && intensity(right) > tail)
  update(0)
  for (const name of [left, right, 'License plate lamp', 'Amber clearance lamps', 'Rear clearance lamps'])
    assert.equal(intensity(name), 0)
})
