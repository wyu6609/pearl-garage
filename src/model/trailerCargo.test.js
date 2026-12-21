import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Raycaster, Vector3 } from 'three'
import { makeTrailerCargo } from './trailerCargo.js'

const load = makeTrailerCargo()
load.updateMatrixWorld(true)

test('the moving load rests on the deck and clears the rails and both legs of the door track', () => {
  const bay = new Box3(new Vector3(1.17, 0.48 - 1e-6, -0.67), new Vector3(3.53, 1.85, 0.67))
  const bounds = new Box3().setFromObject(load, true)
  assert.ok(bay.containsBox(bounds))
  assert.ok(Math.abs(bounds.min.y - 0.48) < 1e-6)
  for (const { geometry } of load.children) {
    for (const attr of Object.values(geometry.attributes))
      assert.ok(attr.array.every(Number.isFinite))
  }
})

function fromDoor(y, z) {
  const ray = new Raycaster(new Vector3(3.66, y, z), new Vector3(-1, 0, 0))
  return ray.intersectObject(load)
}

test('the open doorway exposes the PC, keyboard, monitor, drawers, handles and boxes', () => {
  const firstHit = (y, z) => fromDoor(y, z)[0]?.object.name
  assert.equal(firstHit(0.97, 0.32), 'Tempered glass')
  assert.equal(firstHit(1.47, 0.101), 'Curved ultrawide')
  assert.equal(firstHit(1.33, -0.4), 'Gaming PC and peripherals')
  assert.equal(firstHit(0.938, -0.371), 'Walnut')
  assert.equal(firstHit(0.857, -0.373), 'Hardware')
  assert.equal(firstHit(1.7, -0.44), 'Moving cartons')
})

test('both edges of the ultrawide curve towards the viewer', () => {
  const center = fromDoor(1.47, 0.101)[0].point.x
  for (const side of [-1, 1]) {
    const edge = fromDoor(1.47, 0.101 + side * 0.397)[0]
    assert.equal(edge.object.name, 'Curved ultrawide')
    assert.ok(edge.point.x - center > 0.078 && edge.point.x - center < 0.092)
  }
})

test('the PC window shows the cooling rings behind the glass', () => {
  const [window, ...inside] = fromDoor(0.995, 0.504)
  assert.equal(window.object.name, 'Tempered glass')
  assert.ok(window.object.material.transparent && window.object.material.opacity < 0.5)
  assert.ok(inside.some(hit => hit.object.name === 'Cooling rings and accents'))
})

test('exploded cargo uses complete triangle spans and one motion per item across finishes', () => {
  const parts = new Map()
  const point = new Vector3(), delta = new Vector3()
  for (const { name, geometry } of load.children) {
    if (name === 'Cargo contact') {
      assert.equal(geometry.userData.pieces, undefined)
      continue
    }
    assert.equal(geometry.index, null)
    const position = geometry.attributes.position
    let first = 0
    for (const { end, assembly } of geometry.userData.pieces) {
      assert.ok(end > first && end % 3 === 0)
      assert.equal(assembly.section, 'towCargo')
      assert.equal(assembly.offset.length, 3)
      assert.ok(assembly.offset.every(Number.isFinite))
      const item = parts.get(assembly.name) ?? { assembly, bounds: new Box3() }
      assert.deepEqual(assembly, item.assembly)
      delta.fromArray(assembly.offset)
      for (let i = first; i < end; i++)
        item.bounds.expandByPoint(point.fromBufferAttribute(position, i).add(delta))
      parts.set(assembly.name, item)
      first = end
    }
    assert.equal(first, position.count)
  }
  assert.equal(parts.size, 24)
  for (const [name, { bounds }] of parts)
    for (const [other, { bounds: box }] of parts)
      if (name < other) assert.ok(!bounds.intersectsBox(box), name + ' overlaps ' + other)
})

test('door-facing surfaces pick the separate electronics and webbing', () => {
  function label(y, z) {
    const [{ object, faceIndex }] = fromDoor(y, z)
    return object.geometry.userData.pieces.find(p => p.end > faceIndex * 3).assembly.name
  }
  assert.equal(label(0.97, 0.32), 'Tempered glass side panel')
  assert.equal(label(0.60, 0.32), 'Gaming PC')
  assert.equal(label(1.47, 0.101), 'Curved ultrawide monitor')
  assert.equal(label(1.33, -0.4), 'Mechanical keyboard')
  assert.equal(label(1.48, -0.437), 'Gaming headset')
  assert.equal(label(0.72, 0.30), 'Lower tie-down strap')
  assert.equal(label(1.56, 0.30), 'Upper tie-down strap')
  assert.equal(label(1.11, 0.32), 'Tower top cap')
  assert.equal(label(0.52, 0.32), 'Tower packing foam')
  assert.equal(label(1.66, 0.32), 'Monitor carton and corner guards')
  assert.equal(label(1.25, -0.29), 'Padded accessory carton')
  assert.equal(label(0.857, -0.373), 'Walnut dresser')
})
