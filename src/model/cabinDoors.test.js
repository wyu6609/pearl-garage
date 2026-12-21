import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { doors, panels } from '../inspection.js'
import { cabinDoorAt } from './cabinDoors.js'
import { addDoorTrim } from './doorTrim.js'
import { cabinCamera } from './driverCamera.js'
import { smokedPane } from './glazing.js'
import { batchParts, makeKit } from './parts.js'

function cabin() {
  const kit = { ...makeKit(), belt: (x) => 1.158 + x * 0.072 }
  const { m, box, section, assembly } = kit
  for (const key of doors) {
    section(key, () => {
      const side = key.endsWith('Left') ? 1 : -1
      const rear = key.startsWith('rear')
      assembly('doorCard', () => addDoorTrim(kit, side, rear))
      if (!rear) {
        assembly('doorPane', () => box(smokedPane(.77), [-.24, 1.33, .785 * side], [.4, .24, .005]))
        assembly('mirror', () => box(m.dark, [-.55, 1.21, .98 * side], [.08, .13, .21]))
      }
    })
  }
  const body = batchParts(kit.body)
  for (const hinge of body.children) {
    hinge.position.set(...panels[hinge.name].pivot)
    hinge.children[0].position.copy(hinge.position).negate()
  }
  const camera = new PerspectiveCamera(65, 16 / 9, .024, 300)
  function target(key, point, open) {
    const hinge = body.getObjectByName(key)
    hinge.rotation.y = open * panels[key].angle
    body.updateMatrixWorld(true)
    camera.updateMatrixWorld()
    const { x, y } = point.clone().applyMatrix4(hinge.children[0].matrixWorld).project(camera)
    return cabinDoorAt(body, camera, x, y)
  }
  return { body, camera, target, box, m }
}

for (const driving of [false, true]) {
  const mode = driving ? 'Drive' : 'Park'
  test(mode + ' cabin can open and close visible doors throughout the swing on desktop and phone', () => {
    const { camera, target } = cabin()
    for (const aspect of [1280 / 720, 390 / 844]) {
      camera.aspect = aspect
      for (const side of [1, -1]) {
        cabinCamera(camera, side * 1.1, -.5, 1, driving)
        const key = side > 0 ? 'frontLeft' : 'frontRight'
        for (const open of [0, .5, 1]) {
          assert.equal(target(key, new Vector3(-.24, .952, .733 * side), open), key)
          assert.equal(target(key, new Vector3(-.24, 1.33, .785 * side), open), null)
          assert.equal(target(key, new Vector3(-.55, 1.21, .98 * side), open), null)
        }
      }
    }
  })
}

test('the parked cabin can still pick the passenger door after lifting or lowering the vehicle', () => {
  const { body, camera, target } = cabin()
  for (const height of [-.143, .0508]) {
    body.position.y = height
    cabinCamera(camera, -1.1, -.5, 1.2, false)
    camera.position.y += height
    for (const open of [0, 1]) {
      assert.equal(target('frontRight', new Vector3(-.24, .952, -.733), open), 'frontRight')
    }
  }
})

test('a visible rear pull follows the body, while a seat or the screen edge blocks it', () => {
  const { body, camera, target, box, m } = cabin()
  body.position.set(12, .18, -6)
  body.rotation.set(.1, 1.4, .06)
  body.updateMatrixWorld()
  cabinCamera(camera, -1.43, -.3, 1, true)
  camera.applyMatrix4(body.matrixWorld)
  const pull = new Vector3(.55, 1.015, -.698)
  const seat = box(m.dark, [.24, 1.18, -.152], [.35, .6, .23])
  assert.equal(target('rearRight', pull, 0), null)
  seat.visible = false
  assert.equal(target('rearRight', pull, 0), 'rearRight')
  assert.equal(target('rearLeft', new Vector3(.55, 1.015, .698), 0), null)
  assert.equal(cabinDoorAt(body, camera, 1.1, 0), null)
  assert.equal(cabinDoorAt(body, camera, 0, -1.1), null)
})
