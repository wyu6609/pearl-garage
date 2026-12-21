import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { makeTripCat } from './tripCats.js'

test('all four cats have distinct coats and finite facial geometry in every morph', () => {
  const coats = []
  for (let i = 0; i < 4; i++) {
    const { root } = makeTripCat(i)
    const head = root.getObjectByName('Head and whiskers')
    const colors = head.geometry.attributes.color.array
    for (const other of coats) assert.notDeepEqual(colors, other, root.name)
    coats.push(colors)
    const { attributes, morphAttributes } = head.geometry
    assert.notDeepEqual(morphAttributes.position[0].array, attributes.position.array, 'jaw moves')
    head.traverse(({ geometry, name }) => {
      if (!geometry) return
      const { position } = geometry.attributes
      assert.ok(position.count > 0, name)
      for (const attr of [position, ...(geometry.morphAttributes.position ?? [])]) {
        assert.equal(attr.count, position.count, name)
        assert.ok(attr.array.every(Number.isFinite), name)
      }
    })
  }
})

// The eyes share one mesh. Measure each side separately to catch a one-sided blink.
function eyeHeights(eyes) {
  const bounds = [new Box3(), new Box3()]
  const point = new Vector3()
  for (let i = 0; i < eyes.geometry.attributes.position.count; i++) {
    eyes.getVertexPosition(i, point)
    bounds[point.z < 0 ? 0 : 1].expandByPoint(point)
  }
  return bounds.map((box) => box.getSize(point).y)
}

for (let i = 0; i < 4; i++) {
  test(`cat ${i + 1} blinks, turns, moves both ears and meows, then settles with reduced motion`, () => {
    const { root, pose } = makeTripCat(i)
    const head = root.getObjectByName('Head and whiskers')
    const eyes = head.getObjectByName('Irides')
    const mouth = head.getObjectByName('Mouth')
    const ears = head.getObjectsByProperty('name', 'Pinna')
    assert.equal(ears.length, 2)

    const rotations = () => [head.rotation.y, ...ears.map((ear) => ear.quaternion.toArray())]
    pose(0, 0, 0, true)
    const still = rotations()
    const open = eyeHeights(eyes)
    for (let frame = 0; frame < 300; frame++) {
      pose(frame / 30)
      if (eyes.morphTargetInfluences[0] > 0.95) break
    }
    eyeHeights(eyes).forEach((height, side) => assert.ok(height < open[side] * 0.5))
    pose(2, 1, 1)
    rotations().forEach((rotation, j) => assert.notDeepEqual(rotation, still[j]))
    assert.equal(head.morphTargetInfluences[0], 1)
    assert.ok(mouth.visible)

    pose(7, 1, 1, true)
    assert.deepEqual(rotations(), still)
    assert.deepEqual(eyeHeights(eyes), open)
    assert.equal(head.morphTargetInfluences[0], 0)
    assert.ok(!mouth.visible)
  })
}
