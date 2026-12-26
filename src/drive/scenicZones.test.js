import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { makeScenery } from './scenicZones.js'
import { createHighway } from './world.js'
import { createTrip } from './trip.js'
import { avenueZ, tourStation } from './tour.js'
import {
  approachLength, harborStart, narrowsAt, narrowsEnd, bridgeAt, downtownAt,
  coneyAt, parkwayAt, centralAt, walkAt, turnAt, shoreAt, portAt, meadowsAt,
  palisadesAt, cityAt, suburbsAt, tunnelAt, jerseyAt, routeLength,
} from './route.js'

// Use the real procedural builders and Three objects, with no rasterization.
function browser(t) {
  const jobs = new Set()
  const context = new Proxy({
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  }, { get: (obj, key) => obj[key] ?? (() => ({ addColorStop() {} })) })
  globalThis.document = { createElement: () => ({ getContext: () => context }) }
  globalThis.requestIdleCallback = (fn) => { jobs.add(fn); return fn }
  globalThis.cancelIdleCallback = (fn) => jobs.delete(fn)
  t.after(() => {
    delete globalThis.document
    delete globalThis.requestIdleCallback
    delete globalThis.cancelIdleCallback
  })
  return jobs
}

test('the next landmark warms once, survives context release and leaves no jobs on Park', (t) => {
  const jobs = browser(t)
  const highway = createHighway(null, { particles: 0.5, mirrorScale: 0.5 })
  const camera = new T.PerspectiveCamera(75, 2, 0.1, 600)
  camera.userData.viewportHeight = 420
  const drive = createTrip({ tour: true })
  drive.preset = 'cabin'
  let world, target
  const renderer = {
    render(scene) { world = scene },
    setRenderTarget(value) { if (value) target = value },
    clearDepth() {},
    clear() {},
  }
  function draw(distance) {
    drive.distance = distance
    drive.elapsed++
    highway.driveCamera(camera, true, 0, -0.1, 1, drive)
    highway.draw(renderer, camera, 'cabin', drive)
  }
  draw(0)
  const core = world.children.length
  draw(25)
  assert.equal(jobs.size, 1)
  const [prepare] = jobs
  jobs.delete(prepare)
  prepare()
  assert.equal(world.children.length, core + 1)
  const harbor = world.getObjectByName('New York Harbor')
  assert.equal(harbor.visible, false)
  draw(520)
  assert.equal(harbor.visible, true)
  assert.equal(harbor.position.x, 520 - harborStart)
  const [stale] = jobs
  let released = 0
  target.addEventListener('dispose', () => released++)
  highway.releaseContext()
  assert.equal(released, 1)
  assert.equal(jobs.size, 0)
  stale()
  assert.equal(world.children.length, core + 1)
  const replacement = new T.Texture()
  highway.restoreContext(replacement)
  assert.equal(world.environment, replacement)
  draw(530)
  assert.equal(world.getObjectByName('New York Harbor'), harbor)
  assert.equal(harbor.position.x, 530 - harborStart)
  drive.preset = 'pedals'
  draw(535)
  assert.equal(harbor.visible, false)
  drive.preset = 'cabin'
  draw(540)
  assert.equal(harbor.visible, true)

  // Jump past the pending bridge before the idle callback runs.
  draw(approachLength + centralAt + 20)
  assert.equal(harbor.parent, null)
  const park = world.getObjectByName('Central Park South')
  assert.equal(park.position.z, avenueZ - drive.offset)
  const atlas = world.getObjectByName('Highway woodland').material.map
  let atlasDisposals = 0, parkDisposals = 0
  atlas.addEventListener('dispose', () => atlasDisposals++)
  park.getObjectByProperty('isMesh', true).geometry.addEventListener('dispose', () => parkDisposals++)
  drive.preset = 'pedals'
  draw(shoreAt)
  assert.equal(parkDisposals, 1)
  assert.equal(atlasDisposals, 0)
  assert.equal(world.children.length, core)
  drive.preset = 'cabin'
  draw(shoreAt)
  assert.ok(world.getObjectByName('Sandy Hook Shore'))
  draw(routeLength + 10)
  assert.equal(jobs.size, 1)
  const [afterPark] = jobs
  highway.dispose()
  assert.equal(jobs.size, 0)
  afterPark()
  assert.equal(world.children.length, core)
  assert.equal(atlasDisposals, 1)
})

test('all overlapping and disjoint scenery windows keep their original boundaries', (t) => {
  const jobs = browser(t)
  const world = new T.Scene()
  const zones = makeScenery(world, new T.Texture())
  const drive = createTrip({ tour: true })
  const a = approachLength
  const windows = [
    [harborStart - 570, narrowsEnd + 570],
    [bridgeAt - 365 - 570, downtownAt + 850],
    [narrowsAt - 525, narrowsAt + 910 + 525],
    [coneyAt - 350, coneyAt + 800 + 350],
    [coneyAt - 150, coneyAt + 1310, true],
    [parkwayAt - 350, parkwayAt + 2450 + 350],
    [a + cityAt - 270, a + cityAt + 670],
    [a + centralAt - 350, a + centralAt + 1200 + 350],
    [a + tunnelAt - 265, a + jerseyAt + 265],
    [a + jerseyAt - 265, a + walkAt + 265],
    [a + jerseyAt - 150, a + turnAt + 1310, true],
    [a + walkAt - 350, a + walkAt + 1160 + 350],
    [a + turnAt - 350, a + turnAt + 1000 + 350],
    [a + turnAt + 210, a + turnAt + 790],
    [a + suburbsAt - 270, a + suburbsAt + 670],
    [shoreAt - 350, shoreAt + 2450 + 350],
    [portAt - 350, portAt + 2300 + 350],
    [meadowsAt - 350, meadowsAt + 2450 + 350],
    [palisadesAt - 350, palisadesAt + 3400 + 350],
  ]
  const edges = windows.flatMap(([lo, hi]) => [lo, hi]).sort((x, y) => x - y)
  for (const edge of edges) {
    for (const lap of [edge - 0.1, edge, edge + 0.1]) {
      if (lap >= routeLength) continue
      zones.update(lap, tourStation(lap), drive, drive.conditions)
      const active = windows.filter(([lo, hi, closed]) =>
        closed ? lap >= lo && lap <= hi : lap > lo && lap < hi)
      assert.equal(world.children.filter((g) => g.visible).length, active.length, String(lap))
      assert.ok(jobs.size <= 1)
      for (const prepare of jobs) {
        jobs.delete(prepare)
        prepare()
      }
      assert.ok(world.children.length <= active.length + 1)
    }
  }
  zones.cancel()
})
