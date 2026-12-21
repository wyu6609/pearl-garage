import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { makeWheels } from '../pearlWheels.js'
import { makeKit, batchParts } from './parts.js'
import { makeCrashDeformation } from './crashDeformation.js'
import { labPaint } from './labPaint.js'
import { applyLabTargets } from './labTargets.js'

function compile(mesh) {
  const shader = { ...T.ShaderLib.standard }
  mesh.material.onBeforeCompile(shader)
  return shader
}

test('optical film follows the original panel coordinates on folded and detached paint', () => {
  const { m, box, body, assembly, section } = makeKit()
  assembly('body', () => box(m.paint, [-1.345, 0.995, 0.924], [0.23, 0.14, 0.02]))
  section('hood', () =>
    assembly('body', () => box(m.paint, [-1.595, 1.1, -0.416], [0.3, 0.01, 0.27])),
  )
  batchParts(body)
  const parts = body.children.slice()
  const deformation = makeCrashDeformation(parts, 150)
  const restore = labPaint(parts)
  const panel = body.getObjectByName('hood').children[0].children[0]
  const home = panel.material
  const removeTargets = applyLabTargets({ parts, wheels: new T.Group(), debris: deformation.root })
  const shader = compile(panel)
  assert.match(shader.vertexShader, /vLabSheet = position/)
  assert.match(shader.fragmentShader, /labFilm\(vLabSheet\)/)
  assert.match(shader.fragmentShader, /vSheet\.w/)
  for (const name of ['hood right', 'fender left']) {
    const shard = deformation.root
      .getObjectByName(name)
      .children.find((obj) => obj.material.name === 'pearl-paint')
    const { labRest, position } = shard.geometry.attributes
    assert.equal(labRest.count, position.count)
    assert.ok(labRest.getX(0) < -1.2 && Math.abs(position.getX(0)) < 0.5)
    assert.match(compile(shard).vertexShader, /vLabSheet = labRest/)
    assert.notEqual(shard.material.customProgramCacheKey(), panel.material.customProgramCacheKey())
  }
  removeTargets()
  assert.equal(panel.material, home)
  restore()
  deformation.dispose()
  assert.equal(panel.material, m.paint)
})

test('rim targets clear the cap, share buffers, turn with each wheel and leave no hardware', () => {
  const wheels = makeWheels()
  const removeTargets = applyLabTargets({ parts: [], wheels })
  const marks = wheels.children.map((hub) => hub.getObjectByName('Hub optical target'))
  wheels.userData.roll(0.37)
  for (const [i, hub] of wheels.children.entries()) {
    const cap = hub.getObjectByName('Toyota center cap and bezel')
    cap.geometry.computeBoundingBox()
    const clearance = marks[i].position.z - cap.geometry.boundingBox.max.z
    assert.ok(clearance > 0 && clearance < 0.001)
    assert.equal(marks[i].parent, cap.parent)
    assert.equal(marks[i].geometry, marks[0].geometry)
  }
  removeTargets()
  assert.ok(marks.every((mark) => !mark.parent))
})
