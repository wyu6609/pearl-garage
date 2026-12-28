import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { finishBuild } from '../viewerLoading.js'
import { makeExploded, warmBody } from './exploded.js'
import { indexGeometry } from './indexedParts.js'
import { makeTrailPackage } from './trailPackage.js'

function panel(material, ...assemblies) {
  let end = 0
  const pieces = []
  const planes = assemblies.map((assembly, i) => {
    const g = new PlaneGeometry(1, 1, 4, 4).translate(i, 0, 0).toNonIndexed()
    pieces.push({ assembly, end: end += g.attributes.position.count })
    return g
  })
  const geometry = mergeGeometries(planes)
  geometry.userData.pieces = pieces
  indexGeometry(geometry)
  assert.ok(geometry.userData.indexedParts)
  return new Mesh(geometry, material)
}

function open(parts, bodyCache, animated = false, trail = null) {
  // Isolate the car body from wheels and unrelated mechanical batches.
  const prepared = { guard: false, common: [], internals: [] }
  return makeExploded(parts, new Group(), trail, null, null, [], { bodyCache, prepared, animated })
}

test('warming uses closed hinges, hidden Park trim and engine bay without disturbing the parked car', () => {
  const hood = new Group(), pivot = new Group(), bay = new Group()
  const trim = panel(new MeshStandardMaterial(), 'hood')
  const engine = panel(new MeshStandardMaterial(), 'cover')
  hood.userData.panel = 'hood'
  hood.position.x = 2
  pivot.position.x = -2
  hood.rotation.z = 0.7
  hood.add(pivot)
  pivot.add(trim)
  bay.name = 'engine-bay'
  bay.add(engine)
  bay.visible = trim.visible = false
  const parts = [hood, bay]
  const cache = new Map()
  const warm = warmBody(parts, cache, [trim])
  assert.equal(warm.next().done, false)
  while (!cache.size) assert.equal(warm.next().done, false)
  warm.return()
  assert.equal(cache.size, 1, 'an interrupted build only exposes completed finishes')
  const first = cache.get(trim.material.id)
  finishBuild(warmBody(parts, cache, [trim]))
  assert.equal(cache.size, 2)
  assert.equal(hood.rotation.z, 0.7)
  assert.equal(bay.visible, false)
  assert.equal(trim.visible, false)
  assert.equal(hood.matrixWorld.elements[12], 0)

  hood.rotation.z = 0
  trim.visible = bay.visible = true
  const second = cache.get(engine.material.id)
  const stock = makeTrailPackage(new Group().add(...parts), new Group())
  stock.update({ spoiler: 0, wheels: 0 })
  assert.equal(stock.fitment.spoiler, false)
  const inspection = open(parts, cache, false, stock.fitment)
  const tour = open(parts, cache, true, stock.fitment)
  assert.equal(cache.get(trim.material.id), first)
  assert.equal(cache.get(engine.material.id), second)
  const a = inspection.root.getObjectByName('shell').geometry
  const b = tour.root.getObjectByName('shell').geometry
  assert.ok(tour.root.getObjectByName('bay'))
  assert.notEqual(a, b)
  assert.equal(a.attributes.position, trim.geometry.attributes.position)
  inspection.dispose()
  assert.equal(a.index, null)
  assert.equal(b.index, trim.geometry.index)
  assert.equal(b.attributes.position, trim.geometry.attributes.position)
  tour.dispose()
  stock.dispose()
})

test('cached panel splits and merges preserve faces, motion, bounds and private viewer state', () => {
  const paint = new MeshStandardMaterial()
  const parts = [panel(paint, 'windscreen', 'moonroof', 'pillarLiner'), panel(paint, 'windscreen')]
  const cache = new Map()
  const reference = open(parts)
  const a = open(parts, cache)
  paint.color.set(0x123456)
  const b = open(parts, cache, true)
  const shell = view => view.root.getObjectByName('shell')
  const first = shell(a), second = shell(b)
  assert.equal(second.material, paint)
  assert.deepEqual(first.userData.ranges, shell(reference).userData.ranges)
  assert.deepEqual(first.geometry.index.array, shell(reference).geometry.index.array)
  assert.equal(first.userData.ranges.length, 3)
  assert.notEqual(first.geometry.attributes.position, second.geometry.attributes.position)
  assert.equal(first.geometry.attributes.position.array, second.geometry.attributes.position.array)
  assert.equal(first.geometry.morphAttributes.position[0].array, second.geometry.morphAttributes.position[0].array)
  assert.notEqual(first.userData.ranges[0].bounds, second.userData.ranges[0].bounds)
  const point = new Vector3()
  for (const t of [0, 0.5, 1]) {
    first.morphTargetInfluences[0] = t
    assert.equal(second.morphTargetInfluences[0], 0)
    for (let i = 0; i < first.geometry.attributes.position.count; i++) {
      first.getVertexPosition(i, point)
      assert.ok(first.geometry.boundingSphere.distanceToPoint(point) < 1e-6)
    }
  }
  reference.dispose()
  a.dispose()
  b.dispose()
})

test('only affected finishes rebuild when the pose, geometry, ranges or visibility change', () => {
  const a = panel(new MeshStandardMaterial(), 'roofSkin')
  const b = panel(new MeshStandardMaterial(), 'cover')
  const cache = new Map()
  const update = () => {
    open([a, b], cache).dispose()
    return cache.get(a.material.id)
  }
  let entry = update()
  const stable = cache.get(b.material.id)
  for (const change of [
    () => { a.position.x = 1 },
    () => { a.geometry.attributes.position.needsUpdate = true },
    () => { a.geometry.userData.pieces[0].assembly = 'moonroof' },
    () => { a.geometry.setAttribute('position', a.geometry.attributes.position.clone()) },
  ]) {
    change()
    const next = update()
    assert.notEqual(next, entry)
    assert.equal(next, update())
    assert.equal(stable, cache.get(b.material.id))
    assert.equal(cache.size, 2)
    entry = next
  }
  a.visible = false
  assert.equal(update(), undefined)
  assert.equal(cache.size, 1)
  open([a, b], cache, false, { inspectionRoots: [new Group()] }).dispose()
  assert.equal(cache.size, 0)
})
