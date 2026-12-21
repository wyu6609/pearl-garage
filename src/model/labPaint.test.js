import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three'
import { labPaint } from './labPaint.js'

test('Damaged sheets share a temporary finish and return to the factory paint on exit', () => {
  const paint = new MeshStandardMaterial({ name: 'pearl-paint' })
  const folding = new PlaneGeometry()
  folding.morphAttributes.position = [folding.attributes.position.clone()]
  const panels = [
    new Mesh(folding, paint),
    new Mesh(folding, paint),
    new Mesh(new PlaneGeometry(), paint),
  ]
  const door = new Group()
  door.add(panels[1], panels[2])
  const restore = labPaint([panels[0], door])
  const damage = panels[0].material
  assert.notEqual(damage, paint)
  assert.equal(damage, panels[1].material)
  assert.equal(panels[2].material, paint)
  let released = 0
  damage.addEventListener('dispose', () => {
    released++
  })
  restore()
  assert.ok(panels.every((p) => p.material === paint))
  assert.equal(released, 1)
  folding.dispose()
  panels[2].geometry.dispose()
  paint.dispose()
})
