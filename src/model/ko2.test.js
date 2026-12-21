import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from 'three'
import { ko2Lugs, ko2Offset, ko2Radius, ko2Width, makeKo2Wheel } from './ko2.js'

const wheel = makeKo2Wheel()
const [rubber, alloy, nuts] = wheel.children

test('KO2 shoulders, tread and lettering fit the same envelope on the ground and on the gate', () => {
  const { position, color } = rubber.geometry.attributes
  const width = new Box3().setFromObject(wheel).getSize(new Vector3()).z
  assert.ok(Math.abs(width - ko2Width) < 1e-6)
  assert.ok(width / 2 + ko2Offset > 0.115)
  let radius = 0
  const lettering = new Set()
  const shoulders = new Set()
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    const z = position.getZ(i)
    const r = Math.hypot(position.getX(i), y)
    radius = Math.max(radius, r)
    if (color.getX(i) > 0.7) {
      assert.ok(r > 0.265 && r < 0.31 && z > 0.121)
      lettering.add(Math.sign(y))
    }
    if (r > 0.31 && r < 0.33 && Math.abs(z) > 0.122) shoulders.add(Math.sign(z))
  }
  assert.ok(Math.abs(radius - ko2Radius) < 1e-6)
  assert.equal(lettering.size, 2)
  assert.equal(shoulders.size, 2)
})

test('offset wheel seats at the original rotor face and all five stud bores open under the nuts', () => {
  const ray = new Raycaster(new Vector3(0.047, 0, -0.14), new Vector3(0, 0, 1))
  const pad = ray.intersectObject(alloy, false)[0].point.z
  assert.ok(Math.abs(pad + ko2Offset - 0.03) < 1e-6)
  assert.equal(ko2Lugs.length, 5)
  assert.equal(nuts.name, 'Lug nuts')
  for (const [x, y, z] of ko2Lugs) {
    assert.ok(Math.abs(Math.hypot(x, y) - 0.05715) < 1e-6)
    ray.set(new Vector3(x, y, 0.15), new Vector3(0, 0, -1))
    assert.equal(ray.intersectObject(alloy, false).length, 0)
    assert.ok(Math.abs(ray.intersectObject(nuts, false)[0].point.z - z) < 1e-6)
  }
})

test('Toyota emblem sits inside a center cap flush with the bronze wheel face', () => {
  const { position, color } = alloy.geometry.attributes
  const front = (x) =>
    new Raycaster(new Vector3(x, 0, 0.13), new Vector3(0, 0, -1)).intersectObject(alloy, false)[0]
  const face = front(0.034).point.z
  const emblem = front(0.021)
  const backing = front(0.012)
  assert.ok(color.getX(emblem.face.a) > 0.5 && emblem.point.z > backing.point.z)
  let capDepth = -Infinity
  for (let i = 0; i < position.count; i++) {
    if (Math.hypot(position.getX(i), position.getY(i)) < 0.03)
      capDepth = Math.max(capDepth, position.getZ(i))
  }
  assert.ok(Math.abs(capDepth - face) < 1e-6)
})

test('all five KO2s share the same three batches without duplicating brakes', () => {
  assert.equal(wheel.children.length, 3)
  for (const part of wheel.children) {
    assert.ok(part.isMesh && !part.name.includes('Brake'))
    for (const attr of Object.values(part.geometry.attributes))
      assert.ok(attr.array.every(Number.isFinite))
  }
  for (let n = 0; n < 4; n++) {
    const copy = wheel.clone()
    copy.children.forEach((m, i) => {
      assert.equal(m.material, wheel.children[i].material)
      assert.equal(m.geometry, wheel.children[i].geometry)
    })
  }
})
