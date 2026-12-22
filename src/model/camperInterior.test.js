import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, MeshStandardMaterial, Raycaster, Vector3 } from 'three'
import { makeCamperBody } from './camperBody.js'
import { makeCamperInterior } from './camperInterior.js'

const interior = makeCamperInterior()
const shell = makeCamperBody(new MeshStandardMaterial())
shell.update(1, {}, 1)
shell.group.updateMatrixWorld()
interior.updateMatrixWorld()
const targets = [...interior.children]
shell.group.traverseVisible(m => {
  if (m.isMesh && m.material.visible) targets.push(m)
})

function pick(origin, direction = [-1, 0, 0]) {
  const ray = new Raycaster(new Vector3(...origin), new Vector3(...direction))
  const [hit] = ray.intersectObjects(targets, false)
  const ranges = hit.object.geometry.userData.pieces
  return ranges?.find(p => p.end > hit.faceIndex * 3)?.assembly.name
}

test('the raised hatch exposes the galley and both cabin doors open onto the bed', () => {
  const rear = (y, z) => pick([4.7, y, z])
  assert.equal(rear(0.62, 0.37), 'Insulated picnic cooler')
  assert.equal(rear(0.76, -0.25), 'Canvas gear tote')
  assert.equal(rear(0.96, 0.33), 'Two-burner camp stove')
  assert.equal(rear(1.19, 0.47), 'Stovetop espresso maker')
  assert.equal(rear(1.15, -0.35), 'Spice tin 3')
  assert.equal(rear(0.994, -0.24), 'Pine enamel mug')
  assert.equal(rear(0.994, -0.443), 'Rust enamel mug')
  assert.equal(rear(1.485, 0), 'Galley bulkhead')
  for (const s of [-1, 1]) {
    const side = s > 0 ? 'Left' : 'Right'
    assert.equal(pick([1.865, 0.671, s * 1.1], [0, 0, -s]), 'Woven striped throw')
    assert.equal(pick([1.551, 0.685, s * 1.1], [0, 0, -s]), side + ' linen pillow')
    assert.equal(pick([2, 1.232, s * 0.486], [1, 0, 0]), side + ' fleece roll')
  }
  assert.equal(pick([2, 1.232, 0], [1, 0, 0]), 'Trail guides')
})

test('the camper preserves the sleeping area, counter height and storage clearance', () => {
  const part = name => {
    const bounds = new Box3()
    for (const { geometry } of interior.children) {
      let first = 0
      for (const { end, assembly } of geometry.userData.pieces) {
        if (assembly.name === name) {
          const v = new Vector3()
          for (let i = first; i < end; i++)
            bounds.expandByPoint(v.fromBufferAttribute(geometry.attributes.position, i))
        }
        first = end
      }
    }
    assert.ok(!bounds.isEmpty(), name)
    return bounds
  }
  const mattress = part('Queen foam mattress')
  const size = mattress.getSize(new Vector3())
  assert.ok(Math.abs(mattress.min.y - 0.46) < 1e-6)
  assert.ok(size.x > 1.95 && size.z > 1.45)
  assert.ok(mattress.max.x < part('Footwell partition').min.x)
  const top = part('Galley countertop')
  assert.ok(Math.abs(top.max.y - 36.25 * 0.0254) < 1e-6)
  assert.ok(top.min.y > part('Insulated picnic cooler').max.y)
  assert.ok(top.min.y > part('Canvas gear tote').max.y)
  assert.ok(Math.abs(top.max.y - part('Two-burner camp stove').min.y) < 1e-6)
})

test('inspection ranges cover every triangle and separate without overlap', () => {
  const parts = new Map(), v = new Vector3()
  for (const { geometry } of interior.children) {
    assert.equal(geometry.index, null)
    for (const attr of Object.values(geometry.attributes)) assert.ok(attr.array.every(Number.isFinite))
    const { position } = geometry.attributes
    let first = 0
    for (const { end, assembly } of geometry.userData.pieces) {
      assert.ok(end > first && end % 3 === 0)
      assert.ok(['towCargo', 'towGalley'].includes(assembly.section))
      const bounds = new Box3()
      for (let i = first; i < end; i++) bounds.expandByPoint(v.fromBufferAttribute(position, i))
      bounds.translate(v.fromArray(assembly.offset))
      for (const [name, other] of parts)
        assert.ok(!bounds.intersectsBox(other), name + ' overlaps ' + assembly.name)
      parts.set(assembly.name, bounds)
      first = end
    }
    assert.equal(first, position.count)
  }
  assert.ok(parts.size >= 28)
})
