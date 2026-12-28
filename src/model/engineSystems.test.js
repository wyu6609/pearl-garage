import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, PerspectiveCamera, Vector3 } from 'three'
import { addEngineSystems } from './engineSystems.js'
import { makeExploded } from './exploded.js'

const parts = new Map()
const batches = new Set()
let triangles = 0
addEngineSystems((section, name, geometry, color, move, metal, rough) => {
  const { position, normal } = geometry.attributes
  assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite), name)
  assert.ok(move.every(Number.isFinite) && move.some(Boolean), name)
  const bounds = new Box3().setFromBufferAttribute(position)
  if (!parts.has(name)) parts.set(name, [])
  parts.get(name).push({ section, move, bounds, path: geometry.parameters?.path })
  batches.add([section, metal, rough].join('/'))
  triangles += (geometry.index?.count ?? position.count) / 3
  geometry.dispose()
})

test('port and direct injectors follow all four bores, with both rails fed by the tank line', () => {
  for (const name of ['Port injector', 'Direct injector tip', 'Intake clamp', 'Exhaust socket']) {
    const centers = parts
      .get(name)
      .map(({ bounds }) => Math.round(bounds.getCenter(new Vector3()).z * 1000))
    assert.deepEqual(centers, [-295, -195, -95, 5])
  }
  const checkEnd = (name, t, point) =>
    assert.ok(parts.get(name)[0].path.getPoint(t).distanceTo(new Vector3(...point)) < 1e-6, name)
  checkEnd('Low pressure fuel feed', 0, [-1168, 571, 350])
  checkEnd('Port rail supply branch', 1, [-1747, 835, 38])
  checkEnd('High pressure fuel pipe', 1, [-1767, 741, 35])
  assert.ok(parts.get('Downpipe flange')[0].bounds.containsPoint(new Vector3(-1.297, 0.616, -0.138)))
})

test('cooling spans the radiator, pump and cabin heater with independent service travel', () => {
  assert.equal(parts.get('Radiator fan blade').length, 7)
  assert.equal(parts.get('Water pump rotor swept vane').length, 7)
  assert.equal(parts.get('Water pump stator winding').length, 10)
  assert.equal(parts.get('Cabin heater flat tube').length, 27)
  const shift = (name) => parts.get(name)[0].move
  assert.notDeepEqual(shift('Water pump cover motor cap'), shift('Water pump rotor shaft'))
  assert.notDeepEqual(shift('Thermostat wax capsule'), shift('Water pump cover inlet flange'))
  assert.deepEqual(shift('Cabin heater inlet pipe'), shift('Cabin heater core'))
  assert.deepEqual(shift('Cabin heater return pipe'), shift('Cabin heater core'))
  assert.ok(batches.size <= 6 && triangles < 36000)
})

test('inspection isolates the three service assemblies and restores them in Engine', () => {
  const view = makeExploded([], new Group())
  const camera = new PerspectiveCamera(18, 1.5)
  const visible = (mode, amount) => {
    view.frame(camera, 0.45, 0.36, 1, { mode, amount })
    return view.root.children.filter((mesh) => mesh.visible && mesh.userData.ranges)
  }
  for (const mode of ['cooling', 'manifold', 'fuel']) {
    const expected = [...parts.values()].flat().filter((part) => part.section === mode).length
    for (const amount of [0, 1, 0.36, 0]) {
      const meshes = visible(mode, amount)
      assert.ok(meshes.every((mesh) => mesh.name === mode))
      assert.equal(meshes.flatMap((mesh) => mesh.userData.ranges).length, expected)
    }
    assert.ok(visible('engine', 1).some((mesh) => mesh.name === mode))
  }
  assert.ok(visible('underside', 0).some((mesh) => mesh.name === 'manifold'))
  view.dispose()
})
