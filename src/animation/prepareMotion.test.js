import assert from 'node:assert/strict'
import test from 'node:test'
import { createPowertrain } from './powertrain.js'
import { createChassis } from './chassis.js'
import { prepareMotion } from './prepareMotion.js'

function transferMotion(data) {
  const transfer = []
  function visit(value) {
    if (ArrayBuffer.isView(value)) transfer.push(value.buffer)
    else if (value && typeof value === 'object') {
      assert.ok(Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype)
      Object.values(value).forEach(visit)
    }
  }
  visit(data)
  assert.equal(transfer.length, new Set(transfer).size)
  const result = structuredClone(data, { transfer })
  assert.ok(transfer.every(buffer => !buffer.byteLength))
  return result
}

function compareAttribute(a, b) {
  assert.equal(a.itemSize, b.itemSize)
  assert.equal(a.normalized, b.normalized)
  assert.equal(a.array.constructor, b.array.constructor)
  const bytes = ({ array }) => Buffer.from(array.buffer, array.byteOffset, array.byteLength)
  assert.ok(bytes(a).equals(bytes(b)), 'transferred geometry differs')
}

function compareRig(build, data, views) {
  const warm = build(data), cold = build()
  const nodes = []
  function match(a, b) {
    assert.equal(a.name, b.name)
    assert.equal(a.type, b.type)
    assert.equal(a.children.length, b.children.length)
    if (a.isMesh) {
      assert.equal(a.material.type, b.material.type)
      for (const key of ['vertexColors', 'metalness', 'roughness', 'side', 'opacity'])
        assert.equal(a.material[key], b.material[key])
      assert.equal(!!a.geometry.index, !!b.geometry.index)
      if (b.geometry.index) compareAttribute(a.geometry.index, b.geometry.index)
      for (const [key, attr] of Object.entries(b.geometry.attributes))
        compareAttribute(a.geometry.attributes[key], attr)
    }
    nodes.push([a, b])
    a.children.forEach((child, i) => match(child, b.children[i]))
  }
  match(warm.root, cold.root)
  for (const view of views) {
    for (const rig of [warm, cold]) {
      rig.update(view, 1.347, 0.65)
      rig.root.updateMatrixWorld(true)
    }
    for (const [a, b] of nodes) {
      assert.equal(a.visible, b.visible, view + ' ' + a.name)
      assert.ok(a.matrixWorld.equals(b.matrixWorld), view + ' ' + a.name)
      if (b.isInstancedMesh) compareAttribute(a.instanceMatrix, b.instanceMatrix)
      if (b.isMesh) {
        assert.ok(a.material.color.equals(b.material.color))
        if (b.material.emissive) assert.ok(a.material.emissive.equals(b.material.emissive))
        if (b.geometry.attributes.color?.version)
          compareAttribute(a.geometry.attributes.color, b.geometry.attributes.color)
      }
    }
  }
  return warm.root
}

test('transferred rigs reuse draw buffers and match synchronous geometry, materials and motion', () => {
  const { power, chassis } = transferMotion(prepareMotion())
  const engine = compareRig(createPowertrain, power, [
    'engine', 'shaft', 'split', 'motor', 'generator', 'transaxle', 'battery', 'inverter',
    'rear', 'awd', 'ev', 'regen', 'all',
  ])
  assert.equal(engine.getObjectByName('Input shaft assembly').geometry.attributes.position.array,
    power.batches['Input shaft'].attributes.position.array)
  const frame = compareRig(createChassis, chassis, [
    'front', 'rear', 'steering', 'pedal', 'hydraulic', 'disc', 'chassis', 'all',
  ])
  assert.equal(frame.getObjectByName('Body structure').children[0].geometry.attributes.position.array,
    chassis.parts[0].attributes.position.array)
})
