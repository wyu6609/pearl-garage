import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshBasicMaterial, PlaneGeometry, Texture } from 'three'
import { labGlass } from './labGlass.js'

test('Fractures follow the windscreen folds and rewind without changing the garage glass', () => {
  const pane = new Mesh(
    new PlaneGeometry(1.5, 0.68).rotateY(Math.PI / 2),
    new MeshBasicMaterial({ name: 'windshield' }),
  )
  pane.geometry.morphAttributes.position = [pane.geometry.attributes.position.clone()]
  pane.updateMorphTargets()
  const original = pane.geometry
  for (const side of [-1, 0, 1]) {
    assert.equal(labGlass([pane], side, 10), undefined)
    const texture = new Texture()
    let disposed = false
    texture.addEventListener('dispose', () => {
      disposed = true
    })
    const effect = labGlass([pane], side, 150, () => texture)
    const cracks = pane.children[0]
    const before = { crush: 0, intrusion: 0 }
    effect.update(before)
    assert.equal(cracks.visible, false)
    pane.morphTargetInfluences[0] = 0.9
    effect.update({ crush: 1.57, intrusion: 0.58 })
    assert.equal(cracks.visible, true)
    assert.equal(cracks.morphTargetInfluences[0], 0.9)
    assert.ok(cracks.geometry.attributes.uv.array.every(Number.isFinite))
    effect.update(before)
    assert.equal(cracks.visible, false)
    effect.dispose()
    assert.equal(disposed, true)
    assert.equal(pane.children.length, 0)
    assert.equal(pane.geometry, original)
  }
  pane.material.dispose()
  pane.geometry.dispose()
})
