import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Group, Raycaster, Vector3 } from 'three'
import { roofDuration } from '../roofKit.js'
import { tentSeat } from './trailRoof.js'
import { makeRoofKit } from './roofBox.js'
import { makeRoofTent } from './roofTent.js'

const bounds = (object) => new Box3().setFromObject(object, true)
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, `${a} != ${b}`)

test('the folded case lands on Prinsu rails and stays shut until the fasteners engage', () => {
  const { root, pose } = makeRoofTent()
  const lid = root.getObjectByName('Hinged hard shell')
  assert.equal(root.visible, false)
  pose(0.4, 0, 0)
  assert.ok(root.position.y > tentSeat)
  pose(1, 0.7, 1)
  assert.equal(lid.rotation.z, 0)
  pose(1, 1, 0)
  const shell = bounds(root)
  near(shell.max.y, tentSeat + 0.211)
  near(bounds(root.getObjectByName('Aluminium platform')).min.y, 1.78)
  assert.ok(shell.min.x > -0.56 && shell.max.x < 1.61)
  assert.equal(root.getObjectByName('Bar clamp'), undefined)
  assert.ok(!root.getObjectByName('Ripstop walls').visible)
  assert.ok(!root.getObjectByName('Telescoping ladder').visible)
})

test('four low-profile Prinsu mounts bridge the extrusions and both tent channels', () => {
  const car = new Group()
  const pose = makeRoofKit(car)
  pose(roofDuration, 'tent')
  car.updateMatrixWorld(true)
  const platform = car.getObjectByName('Prinsu platform')
  const mounts = car.getObjectByName('Prinsu tent mounts')
  const rails = car.getObjectByName('Aluminium platform')
  const underside = new Vector3(0, 1, 0)
  const top = new Vector3(0, -1, 0)
  for (const x of [-0.115, 1.24]) {
    for (const z of [-0.34, 0.34]) {
      const down = new Raycaster(new Vector3(x, 2, z), top)
      const up = new Raycaster(new Vector3(x, 1.6, z), underside)
      near(down.intersectObject(platform)[0].point.y, 1.764)
      near(up.intersectObject(mounts)[0].point.y, 1.764)
      near(down.intersectObject(mounts)[0].point.y, 1.78)
      near(up.intersectObject(rails)[0].point.y, 1.78)
    }
  }
  // The unloaded fairing and antenna must clear the shell and its rails.
  assert.ok(tentSeat - bounds(platform).max.y > 0.006)
  const antenna = new Raycaster(new Vector3(1.445, 1.756, 0), underside)
  assert.ok(antenna.intersectObject(rails)[0].distance > 0.05)
})

test('the Prinsu tent kit has its own platform, lighting and reversible lock sequence', () => {
  const car = new Group()
  const pose = makeRoofKit(car)
  const bars = car.getObjectByName('WingBar Edge')
  const empty = pose.inspectionRoots
  pose(roofDuration, 'box')
  assert.ok(bars.visible)
  pose(0, 'box')
  pose(2.6, 'tent')
  const platform = car.getObjectByName('Prinsu tent rack')
  const tent = car.getObjectByName('Wedge roof tent')
  const mounts = platform.getObjectByName('Prinsu tent mounts')
  const screw = platform.getObjectByName('Tent locking bolts')
  const light = platform.getObjectByName('LED reflector cells')
  const roots = pose.inspectionRoots
  assert.deepEqual(roots, [platform])
  assert.ok(platform.visible && mounts.visible && !screw.visible && !tent.visible)
  assert.ok(!bars.visible && !car.getObjectByName('Thule Motion 3 XL Low').visible)
  for (const name of ['Camping case', 'Recovery boards', 'Bedroll', 'Awning', 'Starlink Mini'])
    assert.equal(platform.getObjectByName(name), undefined)
  pose(4.08, 'tent')
  near(tent.position.y, tentSeat)
  assert.ok(!screw.visible)
  pose(4.25, 'tent')
  assert.ok(screw.visible && Math.abs(screw.position.z) > 0.34)
  near(light.material.emissiveIntensity, 0)
  pose(roofDuration, 'tent')
  near(Math.abs(screw.position.z), 0.34)
  assert.ok(light.material.emissiveIntensity > 0)
  pose(roofDuration, 'tent', 0, 0, 0, false)
  near(light.material.emissiveIntensity, 0)
  assert.equal(pose.inspectionRoots, roots)
  pose(2.6, 'tent')
  assert.ok(platform.visible && mounts.visible && !screw.visible && !tent.visible)
  pose(0, 'tent')
  assert.ok(!bars.visible && !platform.visible)
  assert.equal(pose.inspectionRoots, empty)
  pose(roofDuration, 'box')
  assert.ok(bars.visible && !platform.visible && !tent.visible)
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
  near(bounds(lid).max.y, 3.22753)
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
  assert.ok(bounds(ladder.children[0]).max.y > tentSeat)
  for (let i = 50; i >= 0; i--) assert.deepEqual(sample(i / 50), states[i])
})
