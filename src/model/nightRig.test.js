import test from 'node:test'
import assert from 'node:assert/strict'
import { Color, DirectionalLight, Fog, Scene } from 'three'
import { nightTest, laneWidth } from '../nightTest.js'
import { makeNightRig } from './nightRig.js'

test('Night rig follows the sampled positions, rewinds and restores the studio', () => {
  const scene = new Scene()
  const fill = new DirectionalLight(0xffeeee, 0.7)
  scene.add(fill)
  const sky = (scene.background = new Color(0xeeeeff))
  const fog = (scene.fog = new Fog(sky, 1, 20))
  const settings = { variant: 'high', mph: 40 }
  const { sample } = nightTest(settings)
  const rig = makeNightRig({ scene }, settings)
  scene.add(rig.root)
  const probes = rig.root.getObjectByName('Photometers')
  const car = rig.root.getObjectByName('Toyota Camry XV80')
  const road = rig.root.getObjectByName('Headlight range')
  let disposed = false
  road.material.uniforms.beam.value.addEventListener('dispose', () => {
    disposed = true
  })
  const merge = sample(13.5)
  rig.update({ motion: merge })
  assert.ok(!probes.visible)
  assert.equal(car.position.x, merge.passingX)
  assert.equal(car.position.z, laneWidth - merge.lateral)
  assert.ok(fill.intensity < 0.7)
  rig.update({ motion: sample(7.5) })
  assert.ok(probes.visible && probes.position.x < 0)
  assert.equal(road.material.uniforms.alert.value, 0)
  rig.dispose()
  assert.ok(disposed)
  assert.equal(scene.fog, fog)
  assert.equal(scene.background, sky)
  assert.equal(scene.environmentIntensity, 1)
  assert.equal(fill.color.getHex(), 0xffeeee)
  assert.equal(fill.intensity, 0.7)
  assert.deepEqual(scene.children, [fill])
})
