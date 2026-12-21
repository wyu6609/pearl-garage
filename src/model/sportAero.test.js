import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Raycaster, Vector3 } from 'three'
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

test('the lowered kit clears the steering sweep, door bottoms, exhausts and tow receiver', (t) => {
  const { root, update } = kit(t)
  // Front tyre at any steering angle. The two axles are 2.69 m apart.
  const sweep = Math.hypot(sportRadius, 0.255 / 2)
  const rearView = new Raycaster(new Vector3(), new Vector3(-1, 0, 0), 0, 1)
  for (let i = 1; i <= 40; i++) {
    update(i / 40)
    root.updateMatrixWorld(true)
    root.traverseVisible((m) => {
      if (!m.isMesh) return
      const { min, max } = new Box3().setFromObject(m)
      assert.ok(min.y + sportLift > 0, m.name)
      if (i === 40) assert.ok(min.y + sportLift > 0.14, m.name)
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
