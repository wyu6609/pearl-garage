import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Vector3 } from 'three'
import { createPowertrain } from './powertrain.js'

const { root, update } = createPowertrain()
const part = name => root.getObjectByName(name)
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, actual + ' != ' + expected)

test('pistons stay on the bore axis and all connecting rods stay pinned to the crank', () => {
  for (const time of [0, 0.26, 1.7, 12, 15.33]) {
    update('engine', time, 0.29)
    const crank = part('Crankshaft')
    for (let i = 1; i <= 4; i++) {
      const piston = part('Piston ' + i), rod = part('Connecting rod ' + i)
      const pin = new Vector3(0, i === 1 || i === 4 ? 0.05174 : -0.05174, rod.position.z)
      pin.applyQuaternion(crank.quaternion).add(crank.position)
      near(pin.distanceTo(rod.position), 0)
      near(piston.position.x, crank.position.x)
      const tip = new Vector3(0, 0.159, 0).applyQuaternion(rod.quaternion).add(rod.position)
      near(tip.distanceTo(piston.position), 0)
    }
    near(part('Intake cam').rotation.z * 2, crank.rotation.z)
  }
})

test('the follow shot keeps the input shaft engaged and turning with the crank and carrier', () => {
  const shaft = part('Input shaft'), crank = part('Crankshaft'), carrier = part('Planet carrier')
  function span(name) {
    const mesh = part(name + ' assembly')
    mesh.geometry.computeBoundingBox()
    return mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld)
  }
  update('engine', 17)
  assert.ok(shaft.visible && part('Seated splines').visible && !part('Exposed splines').visible)
  for (const t of [18, 19.4, 20.79]) {
    update('shaft', t, (t - 18) / 2.8)
    root.updateMatrixWorld(true)
    assert.ok(shaft.visible && crank.visible && part('Power split').visible && part('Carrier plate').visible)
    assert.ok(!part('Engine').visible && part('Exposed splines').visible && !part('Seated splines').visible)
    near(shaft.rotation.z, crank.rotation.z)
    near(carrier.rotation.z, crank.rotation.z)
    for (const axis of ['x', 'y']) {
      near(shaft.position[axis], crank.position[axis])
      near(shaft.position[axis], carrier.position[axis])
    }
    const splines = span('Exposed splines')
    assert.ok(splines.max.z - splines.min.z > 0.19)
    assert.ok(span('Crankshaft').max.z >= span('Input shaft').min.z)
    assert.ok(span('Input shaft').max.z >= splines.min.z)
    assert.ok(splines.max.z >= span('Carrier plate').min.z)
  }
  update('split', 21)
  near(part('Power split').position.z, 0)
  assert.ok(!shaft.visible)
})

test('the planet set, both electric drives and the axles remain geared together', () => {
  for (const view of ['awd', 'ev', 'regen']) {
    update(view, 3.72)
    const angle = name => part(name).rotation.z
    const road = angle('Front differential'), carrier = angle('Planet carrier'), ring = angle('Ring gear')
    near(30 * angle('Sun gear') + 78 * ring, 108 * carrier)
    near(23 * angle('Planet 1'), 78 * (ring - carrier))
    near(angle('Sun gear'), angle('MG1 rotor'))
    near(16 * angle('MG2 rotor'), 53 * ring)
    near(15 * angle('Rear rotor'), -41 * angle('Rear countershaft'))
    near(angle('Rear differential'), road)
    assert.ok(road > 0)
    if (view !== 'awd') {
      near(carrier, 0)
      assert.ok(angle('MG1 rotor') < 0)
    }
  }
})

test('tracers reverse between propulsion and recovery, with rear assist only during AWD', () => {
  const tracer = part('Battery power flow')
  function firstX(view, time) {
    update(view, time)
    assert.ok(tracer.visible)
    assert.equal(part('Rear power flow').visible, view === 'awd')
    const matrix = new Matrix4()
    tracer.getMatrixAt(0, matrix)
    return matrix.elements[12]
  }
  for (const view of ['ev', 'awd']) assert.ok(firstX(view, 0.6) > firstX(view, 0.7))
  assert.ok(firstX('regen', 0.6) < firstX('regen', 0.7))
})

test('MG2 rotates independently of the fixed coils, and their field illustration clears on exit', () => {
  const coils = part('MG2 coils')
  const color = coils.children[0].geometry.attributes.color
  update('awd', 3)
  const copper = color.array.slice()
  update('motor', 3)
  const rotor = part('MG2 rotor').rotation.z
  const first = color.array.slice()
  assert.notDeepEqual(first, copper)
  update('motor', 3.3)
  assert.notDeepEqual(color.array, first)
  assert.ok(part('MG2 rotor').rotation.z > rotor)
  near(coils.rotation.z, 0)
  update('generator', 3)
  assert.ok(part('MG2 rotor').rotation.z > 0)
  assert.notDeepEqual(color.array, first)
  update('transaxle', 31)
  assert.deepEqual(color.array, copper)
})

test('each shot is isolated and seeking restores visible transforms without a rebuild', () => {
  function snapshot(view) {
    update(view, 13.61, 0.34)
    root.updateMatrixWorld(true)
    const matrices = []
    root.traverseVisible(obj => {
      if (!obj.isMesh) return
      matrices.push([obj.id, ...obj.matrixWorld.elements, ...(obj.instanceMatrix?.array ?? [])])
    })
    assert.ok(matrices.length > 0 && matrices.length < 90)
    assert.ok(matrices.every(matrix => matrix.every(Number.isFinite)))
    return matrices
  }
  for (const view of ['all', 'engine', 'shaft', 'split', 'transaxle', 'battery', 'inverter', 'motor', 'generator', 'rear', 'ev', 'awd', 'regen']) {
    const before = snapshot(view)
    update('all', 91.2, 1)
    update('motor', 44.4, 0.52)
    assert.deepEqual(snapshot(view), before)
  }
  update('motor', 1)
  assert.deepEqual(root.children.filter(obj => obj.visible).map(obj => obj.name), ['MG2'])
})
