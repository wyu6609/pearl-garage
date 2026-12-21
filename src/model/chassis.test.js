import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { addChassisParts, chassisMotion } from './chassis.js'

const parts = []
addChassisParts((section, name, geometry, color, offset) => {
  geometry.computeBoundingBox()
  parts.push({ section, name, geometry, offset, box: geometry.boundingBox })
})
const named = (name) => parts.filter((p) => p.name === name)
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' should equal ' + b)

test('front and rear rail flanges meet both impact beams with four open hitch mounts', () => {
  for (const side of [-1, 1]) {
    const bySide = (name) => named(name).find((p) => Math.sign(p.box.min.z) === side)
    const front = bySide('Front impact beam mounting plate')
    const rear = bySide('Rear impact beam mounting plate')
    near(front.box.min.x, -1.874)
    near(rear.box.max.x, 2.095)
    const rail = bySide('Rear rail closure')
    const facing = side > 0 ? rail.box.max.z : rail.box.min.z
    near(facing, 0.536 * side)
    const material = new MeshBasicMaterial({ side: DoubleSide })
    const face = new Mesh(rail.geometry, material)
    for (const x of [1.753, 2.048]) {
      const fastener = named('Hitch weld nut').find(
        (p) => Math.sign(p.box.min.z) === side && Math.abs(p.box.getCenter(new Vector3()).x - x) < 1e-5,
      )
      assert.deepEqual(fastener.offset, rail.offset)
      const nut = new Mesh(fastener.geometry, material)
      const beam = new Raycaster(new Vector3(x, 0.485, 0.59 * side), new Vector3(0, 0, -side))
      assert.equal(beam.intersectObjects([face, nut]).length, 0)
      beam.ray.origin.y += 0.01
      assert.ok(beam.intersectObject(face).length)
      assert.ok(beam.intersectObject(nut).length)
    }
    material.dispose()
  }
})

test('the sill, liner, molding and clips move outboard on each side of the body', () => {
  const left = parts.filter((p) => p.section === 'leftTrim')
  const right = parts.filter((p) => p.section === 'rightTrim')
  assert.equal(left.length, right.length)
  assert.ok(named('Arch molding clip socket').length === 36)
  for (const side of [-1, 1]) {
    const motion = ['chassisLiner', 'chassisArchFlange', 'chassisArchSeal', 'chassisFlare'].map((a) =>
      chassisMotion(a, side, { x: 1.345 }),
    )
    for (let i = 1; i < motion.length; i++) {
      assert.equal(motion[i].section, side > 0 ? 'leftTrim' : 'rightTrim')
      assert.ok((motion[i].offset[2] - motion[i - 1].offset[2]) * side > 0)
    }
    const cap = (side > 0 ? left : right).find((p) => p.name === 'Arch retainer cap')
    assert.ok(cap.offset[2] * side > motion.at(-1).offset[2] * side)
  }
  assert.equal(chassisMotion('hood', 1, { x: 0 }), null)
  for (const p of parts) {
    assert.ok(p.geometry.attributes.position.array.every(Number.isFinite))
    assert.ok(p.geometry.attributes.normal.array.every(Number.isFinite))
    assert.ok(p.offset.every(Number.isFinite))
    assert.ok(p.box instanceof Box3 && !p.box.isEmpty())
  }
})
