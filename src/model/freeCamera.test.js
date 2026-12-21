import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { createFreeDrive } from '../freeDrive.js'
import { addDriver } from './driver.js'
import { freeCockpit } from './freeCamera.js'
import { mirrorCenter, seatedEye } from './sightlines.js'
import { hub } from './steering.js'

test('Free Drive frames both wing mirrors, the rearview and the road from one eye', () => {
  const car = { ...createFreeDrive(), preset: 'cabin' }
  for (const aspect of [320 / 740, 390 / 844, 1, 1090 / 710, 16 / 9, 844 / 390, 3]) {
    const camera = new PerspectiveCamera(36, aspect)
    freeCockpit(camera, car, [], 1 / 60)
    camera.updateMatrixWorld()
    assert.ok(camera.position.equals(seatedEye))
    const ahead = seatedEye.clone().add(new Vector3(-10, 0, 0)).project(camera)
    assert.ok(Math.abs(ahead.x) < 0.12 && Math.abs(ahead.y) < 0.3)
    for (const side of [-1, 0, 1]) {
      // Enclose each glass face, including the different toe-in of the two wings.
      const depth = side < 0 ? 0.05 : side ? 0.026 : 0
      for (const u of [-1, 1])
        for (const v of [-1, 1]) {
          const offset = new Vector3(depth * u, 0.066 * v, (side ? 0.103 * side : 0.12) * u)
          const p = mirrorCenter(side).add(offset).project(camera)
          assert.ok(Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.8 && Math.abs(p.z) < 1)
        }
    }
  }
})

test('Only the wide Free Drive cabin hides the chest while keeping hands and lap', () => {
  const body = new Group()
  const wheel = new Group()
  wheel.name = 'steering-wheel'
  wheel.position.copy(hub)
  body.add(wheel)
  const update = addDriver(body)
  const car = { ...createFreeDrive(), preset: 'cabin', elapsed: 0 }
  const jacket = body.getObjectByName('Driver full-zip fleece')
  update(car, true, false)
  assert.equal(jacket.visible, false)
  const visible = new Set()
  body.traverseVisible((part) => visible.add(part.name))
  for (const name of ['driver-body', 'left-grip', 'right-grip', 'left-shoe', 'right-shoe'])
    assert.ok(visible.has(name))
  update(car, false, false)
  assert.equal(jacket.visible, true)
  update({ ...car, preset: 'pedals' }, true, false)
  assert.equal(jacket.visible, true)
  update({ ...car, free: false }, true, false)
  assert.equal(jacket.visible, true)
})
