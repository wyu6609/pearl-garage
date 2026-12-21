import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createFreeDrive, stepFreeDrive } from '../freeDrive.js'
import { makeKit, batchParts } from './parts.js'
import { makeCrashDamage } from './crashDamage.js'
import { practiceFeedback } from '../practiceFeedback.js'

function model() {
  const kit = makeKit()
  const { m, box, assembly, section, body } = kit
  assembly('frontBumperCover', () => box(m.paint, [-2.2, 0.7, 0], [0.12, 0.26, 0.5]))
  assembly('frontBumperChin', () => box(m.black, [-2.2, 0.27, 0], [0.1, 0.08, 1.1]))
  assembly('rearBumperValance', () => box(m.black, [2.23, 0.4, 0], [0.12, 0.27, 1.38]))
  for (const s of [1, -1])
    section(s > 0 ? 'frontLeft' : 'frontRight', () => {
      assembly('sideMolding', () => box(m.black, [-0.3, 0.81, s * 0.9], [0.95, 0.04, 0.02]))
    })
  batchParts(body)
  const decals = [-2.29, 2.25].map((x) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(0.3, 0.14))
    mesh.position.x = x
    mesh.userData.plate = true
    body.add(mesh)
    return mesh
  })
  const meshes = []
  body.traverse((o) => {
    if (o.isMesh) meshes.push([o, o.geometry, o.geometry.attributes.position.array.slice()])
  })
  const damage = makeCrashDamage(body.children)
  return { damage, decals, meshes }
}

test('real frontal contact bends only the nose, releases actual trim once and restores clean meshes', () => {
  const { damage, decals, meshes } = model()
  const car = { ...createFreeDrive(), speed: 16, x: -9, z: -10.5, preset: 'chase' }
  stepFreeDrive(car, 0.16, 1)
  assert.equal(car.hits.length, 1)
  damage.update(car)
  assert.equal(car.trimDrops.length, 1)
  const [drop] = car.trimDrops
  assert.equal(drop.part, 'frontBumperChin')
  assert.ok(drop.reboundAfter > drop.landAfter && drop.landAfter > 0)
  assert.ok(decals[0].position.x > -2.29)
  assert.equal(decals[1].position.x, 2.25)
  const [paint, home] = meshes.find(([o]) => o.material.name === 'pearl-paint')
  assert.notEqual(paint.geometry, home)
  assert.ok(paint.geometry.attributes.position.getX(0) > home.attributes.position.getX(0))
  assert.ok(paint.geometry.attributes.normal.array.every(Number.isFinite))
  const loose = damage.root.getObjectByName(drop.part)
  assert.ok(loose.children.length > 0)
  const after = paint.geometry.attributes.position.array.slice()
  damage.update(car)
  assert.deepEqual(paint.geometry.attributes.position.array, after)
  assert.equal(car.trimDrops.length, 1)
  const sounds = []
  car.audio = true
  practiceFeedback(car, { impact: (...args) => sounds.push(args) })
  assert.ok(sounds.some(([kind]) => kind === 'trim'))
  const front = decals[0].position.x
  car.hits.push({ ...car.hits[0], localX: 2.34, normalX: -1, speed: 5 })
  damage.update(car)
  assert.equal(decals[0].position.x, front)
  assert.ok(decals[1].position.x < 2.25)
  assert.ok(damage.root.getObjectByName('rearBumperValance'))
  damage.dispose()
  assert.deepEqual(
    decals.map((m) => m.position.x),
    [-2.29, 2.25],
  )
  for (const [mesh, geometry, original] of meshes) {
    assert.equal(mesh.geometry, geometry)
    assert.deepEqual(mesh.geometry.attributes.position.array, original)
  }
})

test('a side impact strips only the contacted door and reset restores the panel', () => {
  const { damage, meshes } = model()
  const car = createFreeDrive()
  car.hits.push({ x: 0, z: 0, yaw: 0, speed: 7, side: true, localX: -0.25, localZ: 0.955, time: 0 })
  damage.update(car)
  const [trim] = car.trimDrops
  assert.equal(trim.part, 'sideMolding')
  assert.ok(trim.localZ > 0)
  const door = (key) => meshes.find(([m]) => m.parent?.parent?.name === key)
  const [l, lg] = door('frontLeft'),
    [r, rg] = door('frontRight')
  assert.notEqual(l.geometry, lg)
  assert.equal(r.geometry, rg)
  damage.dispose()
  assert.equal(l.geometry, lg)
})
