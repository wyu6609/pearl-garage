import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { barTop, barX, boxCenter } from '../roofKit.js'
import { makeRoofTent } from './roofTent.js'

const bounds = (object) => new Box3().setFromObject(object, true)
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, `${a} != ${b}`)

test('the folded case lands on both WingBars and stays shut until the clamps engage', () => {
  const { root, pose } = makeRoofTent()
  const lid = root.getObjectByName('Hinged hard shell')
  assert.equal(root.visible, false)
  pose(0.4, 0, 0)
  assert.ok(root.position.y > barTop)
  pose(1, 0.7, 1)
  assert.equal(lid.rotation.z, 0)
  pose(1, 1, 0)
  const shell = bounds(root)
  near(shell.max.y, barTop + 0.211)
  assert.ok(shell.min.x > boxCenter - 1.07 && shell.max.x < boxCenter + 1.1)
  const clamps = root.children.filter((c) => c.name === 'Bar clamp')
  assert.equal(clamps.length, 4)
  for (const x of barX)
    for (const z of [-0.34, 0.34]) {
      const point = new Vector3(x, barTop - 0.034, z)
      assert.ok(clamps.some((c) => bounds(c).containsPoint(point)))
    }
  assert.ok(!root.getObjectByName('Ripstop walls').visible)
  assert.ok(!root.getObjectByName('Telescoping ladder').visible)
})

test('canvas reaches the front hinge and lid, with an open driver-side door and rear window', () => {
  const { root, pose } = makeRoofTent()
  const walls = root.getObjectByName('Side entrance and rear window')
  const lid = root.getObjectByName('Hinged hard shell')
  for (const t of [0.32, 0.54, 1]) {
    pose(1, 1, t)
    root.updateMatrixWorld(true)
    // Sample the fabric just below the moving lid at the hinge end and peak.
    for (const d of [310, 1840]) {
      const p = lid.localToWorld(new Vector3(d, -32, 1200))
      const hits = new Raycaster(p, new Vector3(0, 0, -1)).intersectObject(walls)
      assert.ok(hits.some((h) => h.point.z > 0.55) && hits.some((h) => h.point.z < -0.55))
    }
  }
  const side = new Raycaster(new Vector3(0.61, 2.24, 2), new Vector3(0, 0, -1)).intersectObject(
    walls,
  )
  assert.ok(side.length && side.every((h) => h.point.z < -0.55))
  const rear = new Raycaster(new Vector3(2.4, 2.38, 0), new Vector3(-1, 0, 0))
  assert.equal(rear.intersectObject(walls).length, 0)
  near(bounds(lid).max.y, 3.24853)
})

test('the ladder hooks onto the platform, telescopes to the floor and reverses exactly', () => {
  const { root, pose } = makeRoofTent()
  const ladder = root.getObjectByName('Telescoping ladder')
  const feet = root.getObjectByName('Rubber feet')
  const states = []
  function sample(t) {
    pose(1, 1, t)
    root.updateMatrixWorld(true)
    const matrices = []
    root.traverse((o) => matrices.push(o.visible, ...o.matrixWorld.elements))
    return matrices
  }
  let y = Infinity
  for (let i = 0; i <= 50; i++) {
    states.push(sample(i / 50))
    if (i < 37) continue
    const base = bounds(feet)
    assert.ok(base.min.y <= y + 1e-5 && base.min.y >= -1e-5)
    y = base.min.y
  }
  near(y, 0)
  assert.ok(bounds(feet).min.z > 1.4)
  assert.ok(bounds(ladder.children[0]).min.x > 1.15)
  assert.ok(bounds(ladder.children[0]).max.y > barTop)
  for (let i = 50; i >= 0; i--) assert.deepEqual(sample(i / 50), states[i])
})
