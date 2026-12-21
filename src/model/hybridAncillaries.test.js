import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { addHybridAncillaries } from './hybridAncillaries.js'
import { addHybrid } from './hybridLayout.js'
import { addEngineInternals } from './engineInternals.js'

function capture(build) {
  const parts = []
  build((section, name, geometry, finish, travel) => {
    if (section !== 'battery' && section !== 'inverter') return
    const bounds = new Box3().setFromBufferAttribute(geometry.attributes.position)
    const point = (t) => bounds.clone().translate(new Vector3(...travel).multiplyScalar(t))
    parts.push({ section, name, geometry, finish, travel, bounds, point })
  })
  return parts
}
const parts = capture(addHybridAncillaries)
const originals = capture(addHybrid)
const get = (name) => {
  const part = parts.find((p) => p.name === name)
  assert.ok(part, name)
  return part
}

test('battery ancillaries retain the blower, plug and 70 visible cell identification plates', () => {
  const ids = originals.filter(
    (p) =>
      p.name.startsWith('Li-ion cell C') &&
      p.bounds.getSize(new Vector3()).x > 0.022 &&
      p.bounds.min.y > 0.55,
  )
  assert.equal(ids.length, 70)
  for (const name of [
    'Blower motor',
    'Impeller blade',
    'Service disconnect',
    'Disconnect lever',
    'Main relay',
  ]) {
    assert.ok(originals.some((p) => p.name === name))
    assert.ok(parts.every((p) => p.name !== name))
  }
  const lever = originals.find((p) => p.name === 'Disconnect lever')
  assert.deepEqual(get('Handle grip rib').travel, lever.travel)
  assert.equal(get('Battery voltage sensor board').section, 'battery')
  assert.equal(get('Battery air intake elbow').section, 'battery')
  for (const p of parts.filter((p) => p.section === 'battery')) {
    for (const t of [0, 0.5, 1]) {
      const b = p.point(t)
      for (const id of ids)
        assert.ok(!b.intersectsBox(id.point(t)), p.name + ' crossing ' + id.name + ' at ' + t)
    }
  }
})

test('the inverter hoses reach the actual PCU collars, pump and heat exchanger', () => {
  const power = capture(addEngineInternals)
  const connects = (hose, from, to) => {
    const { geometry, section } = get(hose)
    assert.equal(section, 'inverter')
    const { path } = geometry.parameters
    for (const [node, t] of [
      [from, 0],
      [to, 1],
    ]) {
      const anchors = [...power, ...parts].filter((part) => part.name === node)
      const end = path.getPoint(t).multiplyScalar(0.001)
      assert.ok(
        anchors.some((p) => p.bounds.distanceToPoint(end) < 0.001),
        hose + ' must meet ' + node,
      )
    }
  }
  connects('PCU supply hose', 'Pump outlet', 'Coolant inlet')
  connects('PCU return hose', 'Coolant return', 'Cooler hose spigot')
  connects('Cooler to pump hose', 'Cooler hose spigot', 'Pump inlet')
  const motor = get('Inverter coolant pump')
  const rotor = get('Coolant pump impeller')
  const scroll = get('Pump scroll')
  assert.ok(motor.point(1).min.x > rotor.point(1).max.x)
  assert.ok(rotor.point(1).min.x > scroll.point(1).max.x)
})
