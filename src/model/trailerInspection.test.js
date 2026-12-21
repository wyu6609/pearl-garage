import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three'
import { makeKit, batchParts } from './parts.js'
import { addCurtHitch } from './curtHitch.js'
import { makeExploded } from './exploded.js'
import { makeTrailPackage } from './trailPackage.js'
import { makeTrailer } from './trailer.js'
import { trailerSections } from './trailerInspection.js'

const kit = makeKit()
addCurtHitch(kit)
const body = batchParts(kit.body)
const wheels = new Group()
const trailer = makeTrailer(new Group(), new Group(), new MeshBasicMaterial())
const roots = trailer.inspectionRoots(0)
const view = makeExploded(body.children, wheels, { lift: 0, trailer: true }, roots)
const camera = new PerspectiveCamera(18, 1.5)
function show(mode, amount, part, azimuth = 2.02) {
  view.frame(camera, azimuth, 0.36, 1, { mode, amount, part }, false, false)
  camera.updateMatrixWorld(true)
  view.root.updateMatrixWorld(true)
  return view.root.children.filter((m) => m.visible && m.userData.ranges)
}
function locate(meshes, name) {
  const bounds = new Box3()
  for (const m of meshes) {
    for (const p of m.userData.ranges) {
      if (p.name !== name) continue
      const shift = new Vector3().fromArray(p.offset)
        .multiplyScalar(m.morphTargetInfluences[0]).add(m.userData.travel)
      bounds.union(p.bounds.clone().translate(shift))
    }
  }
  assert.ok(!bounds.isEmpty(), name)
  return bounds
}
const center = (meshes, name) => locate(meshes, name).getCenter(new Vector3())
const sections = (meshes) => new Set(meshes.map((m) => m.name))

test('direct inspection of the parked rig includes the load behind a closed door', () => {
  const whole = show('all', 0)
  for (const section of ['hitch', ...trailerSections]) assert.ok(sections(whole).has(section), section)
  assert.equal(roots[3].visible, false)
  assert.ok(center(whole, 'Gaming PC').x > 5)
  assert.equal(whole.filter((m) => m.material === trailer.plate.material).length, 1)
  assert.deepEqual(sections(show('trailer', 1)), new Set(['hitch', ...trailerSections]))
  for (const section of trailerSections) {
    const expected = section === 'towLink' ? ['hitch', section] : [section]
    assert.deepEqual(sections(show(section, 1)), new Set(expected))
  }
  const cargo = show('towCargo', 1)
  for (const name of ['Gaming PC', 'Curved ultrawide monitor', 'Mechanical keyboard', 'Gaming headset']) {
    assert.ok(center(cargo, name).x > 4)
  }
})

test('chains and loom retain their installed paths, pin releases before the shank slides', () => {
  const installed = show('towLink', 0)
  const shank = center(installed, 'Receiver shank')
  const pin = center(installed, 'Receiver pin and retainer')
  for (const part of ['Right safety chain and hook', 'Left safety chain and hook',
    'Four-flat trailer plug and lighting loom']) {
    const span = locate(installed, part)
    assert.ok(span.min.x > 2 && span.min.x < 2.4 && span.max.x > 2.7 && span.max.x < 3.2, part)
  }
  const free = show('towLink', 0.2)
  assert.ok(Math.abs(center(free, 'Receiver shank').x - shank.x - 0.16) < 1e-6)
  assert.ok(center(free, 'Receiver pin and retainer').z - pin.z < -0.29)
  assert.ok(center(show('towLink', 1), 'Receiver shank').x > shank.x + 1.1)
  assert.ok(center(show('towLink', 0), 'Receiver shank').distanceTo(shank) < 1e-6)
})

test('the floor lifts clear of the frame and stays under the moving load throughout the overview', () => {
  for (let step = 0; step <= 20; step++) {
    const meshes = show('trailer', step / 20)
    const floor = locate(meshes, 'Plywood cargo floor')
    const pan = locate(meshes, 'Steel deck pan')
    const cargo = meshes.filter((m) => m.name === 'towCargo')
    for (const m of cargo) {
      for (const p of m.userData.ranges) {
        const bottom = p.bounds.min.y + m.userData.travel.y + p.offset[1] * m.morphTargetInfluences[0]
        assert.ok(bottom >= floor.max.y - 1e-6, p.name + ' at step ' + step)
      }
    }
    assert.ok(floor.min.y >= pan.max.y - 1e-6)
  }
})

test('portrait and landscape keep the complete assembly in frame through separation', () => {
  for (const aspect of [390 / 844, 1.5]) {
    camera.aspect = aspect
    for (const mode of ['all', 'trailer', ...trailerSections]) {
      for (const amount of [0, 0.45, 1]) {
        for (const mesh of show(mode, amount)) {
          for (const p of mesh.userData.ranges) {
            const shift = new Vector3().fromArray(p.offset)
              .multiplyScalar(mesh.morphTargetInfluences[0]).add(mesh.userData.travel)
            for (const point of [p.bounds.min, p.bounds.max]) {
              const projected = point.clone().add(shift).project(camera)
              assert.ok(projected.toArray().every((n) => Math.abs(n) < 1), mode + ' ' + p.name)
            }
          }
        }
      }
    }
  }
})

test('the shared plate is pickable and its highlight follows scrubbing in either direction', () => {
  const name = 'Trailer license plate'
  const door = show('towDoor', 0, null, Math.PI)
  const plate = center(door, name)
  const pt = plate.clone().project(camera)
  assert.equal(view.pick(camera, pt.x, pt.y), name)
  const selected = view.root.children.find((m) => m.visible && !m.userData.ranges)
  for (const t of [0.45, 1, 0.5, 0]) {
    const offset = center(show('towDoor', t, name), name).sub(plate)
    assert.ok(selected.position.distanceTo(offset) < 1e-6)
  }
  show('towFrame', 1)
  assert.equal(selected.visible, false)
})

test('changing the hitch load invalidates a cached inspection without affecting the stock view', () => {
  const kit = makeTrailPackage(body, wheels)
  kit.update({ trailer: 0 }, 0)
  const plain = kit.fitment
  kit.update({ trailer: 1 }, 0)
  const towing = kit.fitment
  assert.notEqual(towing, plain)
  kit.update({ trailer: 1 }, 0)
  assert.equal(kit.fitment, towing)
  kit.update({ trailer: 0 }, 0)
  assert.notEqual(kit.fitment, towing)
  const stock = makeExploded(body.children, wheels, kit.fitment)
  stock.frame(camera, 1, 0.3, 1, { mode: 'all', amount: 1 }, false, false)
  assert.ok(!stock.root.children.some((m) => trailerSections.includes(m.name)))
  stock.dispose()
  kit.dispose()
})
test.after(() => view.dispose())
