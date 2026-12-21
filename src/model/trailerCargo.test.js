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
  assert.equal(firstHit(1.07, 0.32), 'Tempered glass')
  assert.equal(firstHit(1.59, 0.101), 'Curved ultrawide')
  assert.equal(firstHit(1.3, 0.101), 'Gaming PC and peripherals')
  assert.equal(firstHit(0.938, -0.371), 'Walnut')
  assert.equal(firstHit(0.857, -0.373), 'Hardware')
  assert.equal(firstHit(1.7, -0.44), 'Moving cartons')
})

test('both edges of the ultrawide curve towards the viewer', () => {
  const center = fromDoor(1.59, 0.101)[0].point.x
  for (const side of [-1, 1]) {
    const edge = fromDoor(1.59, 0.101 + side * 0.397)[0]
    assert.equal(edge.object.name, 'Curved ultrawide')
    assert.ok(edge.point.x - center > 0.078 && edge.point.x - center < 0.092)
  }
})

test('the PC window shows the cooling rings behind the glass', () => {
  const [window, ...inside] = fromDoor(1.079, 0.504)
  assert.equal(window.object.name, 'Tempered glass')
  assert.ok(window.object.material.transparent && window.object.material.opacity < 0.5)
  assert.ok(inside.some(hit => hit.object.name === 'Cooling rings and accents'))
})
