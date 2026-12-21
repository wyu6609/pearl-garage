import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Triangle, Vector3 } from 'three'
import { barX, boxCenter } from '../roofKit.js'
import { makeBoxLuggage } from './boxLuggage.js'

const load = makeBoxLuggage()
load.updateMatrixWorld(true)

test('the roof luggage sits on the liner without touching adjacent bags or the lid supports', () => {
  const liner = load.getObjectByName('Non-slip liner')
  const floor = new Box3().setFromObject(liner, true)
  assert.equal(floor.min.y, 17)
  const packed = load.children.filter((item) => item !== liner)
  assert.equal(packed.length, 6)
  const bounds = packed.map((item) => new Box3().setFromObject(item, true))
  for (const [i, box] of bounds.entries()) {
    assert.ok(Math.abs(box.min.y - floor.max.y) < 0.01, packed[i].name)
    for (let j = 0; j < i; j++)
      assert.ok(!box.intersectsBox(bounds[j]), packed[i].name + ' overlaps ' + packed[j].name)
  }
  const envelope = new Box3(new Vector3(-805, 17, -317), new Vector3(805, 210, 317))
  assert.ok(envelope.containsBox(new Box3().setFromObject(load, true)))
})

test('the packed surfaces clear the mounting feet and follow the falling nose of the lid', () => {
  const keepOut = []
  for (const bar of barX)
    for (const side of [-1, 1]) {
      const center = new Vector3((bar - boxCenter) * 1000, 28, side * 290)
      keepOut.push(new Box3().setFromCenterAndSize(center, new Vector3(188, 56, 72)))
    }
  for (const [x, height] of [
    [-700, 135],
    [-590, 165],
    [-460, 190],
  ])
    keepOut.push(new Box3(new Vector3(-805, height, -317), new Vector3(x, 210, 317)))

  // The front cubes taper under the lid. Test their actual triangles where
  // a whole-bag bounding box straddles two different height limits.
  const face = new Triangle()
  for (const item of load.children) {
    const bounds = new Box3().setFromObject(item, true)
    const nearby = keepOut.filter((box) => box.intersectsBox(bounds))
    if (!nearby.length) continue
    const { index, attributes } = item.geometry
    const point = (v, i) =>
      v
        .fromBufferAttribute(attributes.position, index ? index.getX(i) : i)
        .applyMatrix4(item.matrixWorld)
    const count = index?.count ?? attributes.position.count
    for (let i = 0; i < count; i += 3) {
      point(face.a, i)
      point(face.b, i + 1)
      point(face.c, i + 2)
      for (const box of nearby) assert.ok(!box.intersectsTriangle(face), item.name)
    }
  }
})
