import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Color, Group, Raycaster, Vector3 } from 'three'
import { makeSportAero } from './sportAero.js'
import { sportLift } from './sportPackage.js'
import { sportRadius } from './sportWheel.js'

function kit(t) {
  const kit = makeSportAero()
  t.after(kit.dispose)
  return kit
}

test('installation stages front, sides, then rear and reverses from any partial fit', (t) => {
  const { root, update } = kit(t)
  const sections = () => [
    ...new Set(root.children.filter((m) => m.visible).map((m) => m.userData.sportPart.section)),
  ]
  const pose = () => root.children.map((m) => [m.visible, ...m.position, m.material.opacity])
  assert.ok(!root.visible)
  update(0.32)
  assert.deepEqual(sections(), ['sportFront'])
  update(0.48)
  assert.deepEqual(sections(), ['sportFront', 'sportSides'])
  const partial = pose()
  update(1)
  assert.equal(sections().length, 3)
  for (const mesh of root.children) {
    assert.ok(mesh.visible && !mesh.material.transparent && mesh.material.depthWrite)
    assert.equal(mesh.position.length(), 0)
  }
  update(0.48)
  assert.deepEqual(pose(), partial)
  update(0)
  assert.deepEqual(sections(), [])
  assert.ok(!root.visible)
})

test('all molded aero surfaces share the right skirt gloss black, including the bevels', (t) => {
  const { root } = kit(t)
  const color = new Color()
  for (const { name, geometry, material } of root.children) {
    const finishes = new Set()
    const tint = geometry.attributes.color
    for (let i = 0; i < tint.count; i++) {
      finishes.add(color.fromBufferAttribute(tint, i).multiply(material.color).getHex())
    }
    const expected = new Set([0x121419])
    if (name.endsWith('splitter stay')) expected.add(0xc3c8cf)
    assert.deepEqual(finishes, expected, name)
    assert.ok(material.vertexColors && material.roughness < 0.18, name)
  }
})

test('splitter, mirrored lips, blades and diffuser channels face outward', (t) => {
  const { root, update } = kit(t)
  update(1)
  root.updateMatrixWorld(true)
  // Probe at the exterior skin. An inverted strip exposes the opposite
  // wall through the part, or returns a back face on a double-sided mesh.
  function check(name, surface, outward) {
    const normal = new Vector3(...outward)
    const origin = new Vector3(...surface).addScaledVector(normal, 0.01)
    const [hit] = new Raycaster(origin, normal.clone().negate(), 0, 0.013).intersectObject(root)
    assert.ok(hit?.object.name.endsWith(name), name)
    assert.ok(hit.face.normal.dot(normal) > 0.85, hit.object.name)
  }
  check('Front splitter', [-2.343, 0.185, 0], [-1, 0, 0])
  for (const s of [-1, 1]) {
    check('Splitter winglet', [-2.262, 0.19, 0.675 * s], [-1, 0, 0])
    check('Side skirt', [0, 0.19, 0.927 * s], [0, 0, s])
    check('Side skirt', [0.7, 0.25, 0.951 * s], [0, 0, s])
    check('Rear skirt', [2.015, 0.274, 0.878 * s], [0, 0, s])
    check('Twin-channel diffuser', [2.291, 0.307, 0.206 * s], [1, 0, 0])
  }
})

test('the lowered kit clears the steering sweep, door bottoms, exhausts and tow receiver', (t) => {
  const { root, update } = kit(t)
  // Include the 2-inch spacer in the outer shoulder's steering sweep.
  const sweep = Math.hypot(sportRadius, 0.255 / 2 + 0.0508)
  const rearView = new Raycaster(new Vector3(), new Vector3(-1, 0, 0), 0, 1)
  for (let i = 1; i <= 40; i++) {
    update(i / 40)
    root.updateMatrixWorld(true)
    root.traverseVisible((m) => {
      if (!m.isMesh) return
      const { min, max } = new Box3().setFromObject(m)
      // Assembly happens at service height. The suspension drops only
      // after the diffuser has stopped moving.
      assert.ok(min.y > 0, m.name)
      if (i === 40) assert.ok(min.y + sportLift > 0.029, m.name)
      for (const axle of [-1.345, 1.345])
        assert.ok(max.x < axle - sweep || min.x > axle + sweep, m.name)
      if (m.userData.sportPart.section === 'sportSides') assert.ok(max.y < 0.31)
      if (m.userData.sportPart.section !== 'sportRear') return
      for (const z of [-0.637, -0.6, -0.555, 0.555, 0.6, 0.637]) {
        rearView.ray.origin.set(2.45, 0.279, z)
        assert.equal(rearView.intersectObject(m).length, 0, m.name)
      }
      for (const z of [-0.039, 0, 0.039]) {
        rearView.ray.origin.set(2.28, 0.271, z)
        assert.equal(rearView.intersectObject(m).length, 0, m.name)
      }
    })
  }
})

test('splitter, winglets, stays, skirts, diffuser and its fins separate for inspection', (t) => {
  const { root, update } = kit(t)
  update(1)
  const bounds = new Map()
  for (const mesh of root.children) {
    const { section, name, offset } = mesh.userData.sportPart
    assert.ok(['sportFront', 'sportSides', 'sportRear'].includes(section))
    assert.equal(name, mesh.name)
    assert.equal(mesh.geometry.index, null)
    const box = new Box3().setFromObject(mesh).translate(new Vector3(...offset))
    for (const [other, b] of bounds) assert.ok(!b.intersectsBox(box), name + ' overlaps ' + other)
    bounds.set(name, box)
  }
  assert.equal(bounds.size, 16)
})

test('removing the kit releases its component geometry and materials', () => {
  const { root, dispose } = makeSportAero()
  new Group().add(root)
  const resources = new Set(root.children.flatMap((m) => [m.geometry, m.material]))
  for (const item of resources) item.addEventListener('dispose', () => resources.delete(item))
  dispose()
  assert.equal(resources.size, 0)
  assert.equal(root.parent, null)
})

test('guard rails get two reversible, capped openings in the Sport splitter', t => {
  const { root, update } = kit(t)
  const front = root.getObjectByName('Front splitter')
  const original = front.geometry
  const infills = () => root.getObjectByName('Splitter infills')
  update(1, 0.06)
  assert.equal(front.geometry, original)
  update(1, 0.105)
  const halfway = infills().position.clone()
  assert.ok(halfway.x < -0.1 && halfway.y < 0)
  update(1, 0.15)
  assert.equal(infills(), undefined)
  root.updateMatrixWorld(true)
  for (const z of [-0.315, 0.315]) {
    const path = new Raycaster(new Vector3(-2.4, 0.194, z), new Vector3(1, 0, 0))
    assert.equal(path.intersectObject(front).length, 0)
    for (const sign of [-1, 1]) {
      const side = new Raycaster(new Vector3(-2.32, 0.186, z), new Vector3(0, 0, sign))
      const [hit] = side.intersectObject(front)
      assert.ok(Math.abs(hit.distance - 0.029) < 1e-6)
      assert.ok(hit.face.normal.z * sign < -0.99)
    }
  }
  update(0.1, 1)
  assert.ok(front.position.y < 0 && front.position.x === 0)
  update(1, 0.105)
  assert.deepEqual(infills().position, halfway)
  update(1, 0)
  assert.equal(front.geometry, original)
  assert.equal(infills(), undefined)
})
