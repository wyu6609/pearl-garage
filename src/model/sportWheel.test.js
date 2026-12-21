import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { makeSportWheel, sportLugs, sportRadius } from './sportWheel.js'

const wheel = makeSportWheel()
const [tire, rim, nuts] = wheel.children
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b)
const front = (mesh, x, y) =>
  new Raycaster(new Vector3(x, y, 0.14), new Vector3(0, 0, -1)).intersectObject(mesh, false)[0]
    ?.point.z

test('SportContact has the rolling envelope of a 255/45 R20 and four recessed rain channels', () => {
  near(sportRadius, 0.254 + 0.255 * 0.45)
  near(new Box3().setFromObject(tire).getSize(new Vector3()).z, 0.255)
  const { position } = tire.geometry.attributes
  let radius = 0,
    bead = Infinity
  for (let i = 0; i < position.count; i++) {
    const r = Math.hypot(position.getX(i), position.getY(i))
    radius = Math.max(radius, r)
    bead = Math.min(bead, r)
  }
  near(bead, 0.254)
  near(radius, sportRadius)
  const crown = (z) =>
    new Raycaster(new Vector3(0.4, 0, z), new Vector3(-1, 0, 0)).intersectObject(tire, false)[0]
      .point.x
  for (const z of [-0.064, -0.018, 0.025, 0.0645]) {
    assert.ok(crown(z) < 0.361)
    assert.ok(crown(z - 0.009) > 0.364)
    assert.ok(crown(z + 0.009) > 0.364)
  }
})

test('five dished spokes join the barrel, the Toyota cap and nuts sit below the hub face', () => {
  assert.deepEqual(
    wheel.children.map((m) => m.userData.sportWheel),
    ['tire', 'rim', 'lugs'],
  )
  const face = front(rim, 0.034, 0)
  const emblem = front(rim, 0.0201, 0)
  assert.ok(emblem > front(rim, 0.012, 0) && emblem <= face)
  assert.equal(sportLugs.length, 5)
  for (const [x, y, z] of sportLugs) {
    near(Math.hypot(x, y), 0.05715)
    assert.equal(front(rim, x, y), undefined)
    near(front(nuts, x, y), z)
    assert.ok(z < face)
    const a = Math.atan2(y, x)
    const profile = (r, t) => front(rim, r * Math.cos(t), r * Math.sin(t))
    assert.equal(profile(0.16, a), undefined)
    const spoke = a + Math.PI / 5
    assert.ok(profile(0.16, spoke) > profile(0.1, spoke))
    assert.ok(profile(0.215, spoke) > profile(0.16, spoke))
  }
  const mountingPad = new Raycaster(new Vector3(0.044, 0, -0.14), new Vector3(0, 0, 1))
  near(mountingPad.intersectObject(rim, false)[0].point.z, 0.03)
})
