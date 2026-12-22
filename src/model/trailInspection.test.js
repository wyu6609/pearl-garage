import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { makeWheels } from '../pearlWheels.js'
import { makeTrailPackage } from './trailPackage.js'
import { makeRoofKit } from './roofBox.js'
import { roofDuration } from '../roofKit.js'
import { makeExploded } from './exploded.js'
import { addCurtHitch } from './curtHitch.js'
import { makeKit, batchParts } from './parts.js'
import { panels } from '../inspection.js'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' versus ' + b)

test('the Prinsu tent, grille and guard separate as fitted without duplicating the platform', t => {
  const body = batchParts(makeKit().body)
  const wheels = makeWheels()
  const trail = makeTrailPackage(body, wheels)
  const mount = makeRoofKit(body)
  mount(roofDuration, 'tent')
  const equipment = { grille: 1, guard: 1, lit: true }
  trail.update(equipment, 0)
  const installed = trail.fitment
  const view = makeExploded([], wheels, installed, null, null, mount.inspectionRoots)
  t.after(() => { view.dispose(); trail.dispose() })
  const camera = new PerspectiveCamera(18, 0.58)
  view.accessories(body.children)
  function show(mode) {
    view.frame(camera, 0.5, 0.3, 1, { mode, amount: 1 }, false, true, 'tent')
    return view.root.children.filter(m => m.visible && m.userData.ranges)
  }
  const parts = mode => show(mode).flatMap(m => m.userData.ranges.map(p => p.name))
  assert.ok(view.tentMounted)
  const whole = parts('all')
  assert.ok(!whole.includes('Radiator support splash shield'))
  assert.ok(whole.includes('Radiator support crossbar'))
  assert.equal(whole.filter(n => n === 'Prinsu crossbar 8').length, 1)
  assert.equal(whole.filter(n => n.endsWith('Prinsu tent mount')).length, 4)
  assert.ok(!show('all').some(m => ['bars', 'roofkit', 'trailPanel', 'trailGear'].includes(m.name)))
  assert.ok(parts('trailTent').includes('Roof tent'))
  assert.ok(!parts('trailRoof').includes('Roof tent'))
  for (const mode of ['trailGrille', 'trailGuard']) {
    const list = show(mode)
    assert.ok(list.length > 0 && list.every(m => m.name === mode))
  }
  const front = parts('frontBumper')
  assert.ok(front.includes('Tubular bumper guard'))
  assert.ok(front.includes('Grille light harness'))
  assert.equal(front.filter(n => n.endsWith('grille light')).length, 4)
  assert.equal(front.filter(n => n.endsWith('red bow shackle')).length, 2)
  trail.update({ ...equipment, lit: false }, 0)
  assert.equal(trail.fitment, installed)
  trail.update({ guard: 1, lit: true }, 0)
  assert.equal(trail.fitment.inspectionRoots.length, 1)
  trail.update({}, 0)
  assert.equal(trail.fitment.inspectionRoots.length, 0)
})

test('ditch hardware follows the hood and appears only once in inspection', () => {
  const kit = makeKit()
  kit.section('hood', () => kit.box(kit.m.paint, [-1.56, 1.16, 0], [1, 0.013, 1.26]))
  const body = batchParts(kit.body)
  const hood = body.getObjectByName('hood')
  hood.position.set(...panels.hood.pivot)
  hood.children[0].position.copy(hood.position).negate()
  const wheels = makeWheels()
  const trail = makeTrailPackage(body, wheels)
  trail.update({ ditch: 1, lit: true }, 0)
  const [lights] = trail.fitment.inspectionRoots
  const lamps = ['Left', 'Right'].map((side) => lights.getObjectByName(side + ' ditch light'))
  const centers = lamps.map((lamp) => lamp.getWorldPosition(new Vector3()))
  for (const t of [0.25, 0.5, 0.75, 1, 0]) {
    hood.rotation.z = t * panels.hood.angle
    for (const [i, lamp] of lamps.entries()) {
      const expected = centers[i].clone().sub(hood.position).applyQuaternion(hood.quaternion).add(hood.position)
      near(lamp.getWorldPosition(new Vector3()).distanceTo(expected), 0)
    }
  }
  const view = makeExploded(body.children, wheels, trail.fitment)
  const ranges = (section) => view.root.children
    .filter((m) => m.name === section)
    .flatMap((m) => m.userData.ranges)
  assert.equal(ranges('shell').filter((p) => p.name === 'Hood and insulation').length, 1)
  const parts = ranges('trailDitch')
  assert.equal(parts.filter((p) => p.name.endsWith('Hood mount')).length, 2)
  assert.equal(parts.filter((p) => p.name.endsWith('hinge bolt')).length, 4)
  view.dispose()
  trail.update({ ditch: 0 }, 0)
  assert.equal(lights.parent, null)
  trail.dispose()
})

test('the fitted build separates reversibly, including the receiver, wheel spacers and roof equipment', () => {
  const kit = makeKit()
  addCurtHitch(kit)
  const body = batchParts(kit.body)
  const wheels = makeWheels()
  const trail = makeTrailPackage(body, wheels)
  trail.update({ wheels: 1, roof: 1, ditch: 1, carrier: 1, lit: true }, 0)
  const view = makeExploded([body], wheels, trail.fitment)
  const camera = new PerspectiveCamera(18, 1.4)

  function show(mode, amount, part) {
    view.frame(camera, 0.26, 0.16, 1, { mode, amount, part }, false, false)
    camera.updateMatrixWorld(true)
    view.root.updateMatrixWorld(true)
    return view.root.children.filter((m) => m.visible && m.userData.ranges)
  }
  const sections = (list) => new Set(list.map((m) => m.name))
  const parts = (list) => list.flatMap((m) => m.userData.ranges)
  const whole = show('all', 0)
  assert.ok(!sections(whole).has('wheels'))
  const road = whole.filter((m) => m.name === 'trailWheels')
  assert.equal(road.length, 16)
  assert.equal(parts(road).filter((p) => p.name.startsWith('1-inch')).length, 4)
  assert.equal(parts(whole).filter((p) => p.name === 'BFGoodrich KO2 spare tire').length, 1)
  assert.ok(parts(whole).some((p) => p.name === 'Red fuel pack'))
  assert.ok(parts(whole).some((p) => p.name === 'Prinsu crossbar 8'))
  assert.deepEqual(
    sections(show('trail', 1)),
    new Set([
      'trailWheels',
      'trailRoof',
      'trailLights',
      'trailDitch',
      'trailGear',
      'trailPanel',
      'trailCarrier',
      'hitch',
    ]),
  )
  assert.deepEqual(sections(show('trailRoof', 1)), new Set(['trailRoof', 'trailLights']))
  assert.deepEqual(sections(show('trailGear', 1)), new Set(['trailGear']))
  assert.deepEqual(sections(show('trailPanel', 1)), new Set(['trailPanel']))
  assert.deepEqual(sections(show('hitch', 1)), new Set(['trailCarrier', 'hitch']))

  // Sample the actual morphed vertices, in both directions. The lock pin
  // must leave the receiver bore before the tongue can move rearward.
  const carrier = show('trailCarrier', 0)
  const find = (name) => carrier.find((m) => m.userData.ranges[0].name === name)
  const tongue = find('2-inch tongue and swing pivot')
  const pin = find('Receiver lock pin')
  const point = (m) => m.getVertexPosition(0, new Vector3()).applyMatrix4(m.matrixWorld)
  const start = point(tongue),
    locked = point(pin)
  for (const t of [0.15, 0.56, 1, 0.56, 0.15, 0]) {
    show('trailCarrier', t)
    const move = point(tongue).sub(start)
    const pull = point(pin).sub(locked)
    near(move.y, -0.52 * t)
    near(move.x, 0.8 * t + (t >= 0.56 ? 0.52 : 0))
    near(pull.x, move.x)
    if (t) assert.ok(pull.z > 0.25)
    else near(pull.length(), 0)
  }
  for (const mode of ['frontWheel', 'rearWheel']) {
    const list = show(mode, 1)
    assert.deepEqual(sections(list), new Set(['brakes', 'trailWheels']))
    const items = list.filter((m) => m.name === 'trailWheels')
    assert.equal(items.length, 4)
    const [spacer, tire, rim, lugs] = items.sort(
      (a, b) => a.userData.ranges[0].offset[2] - b.userData.ranges[0].offset[2],
    )
    assert.match(spacer.userData.ranges[0].name, /1-inch/)
    assert.match(tire.userData.ranges[0].name, /KO2/)
    assert.match(rim.userData.ranges[0].name, /bronze/)
    assert.match(lugs.userData.ranges[0].name, /lug nuts/)
    const p = spacer.userData.ranges[0]
    const aim = p.bounds
      .getCenter(new Vector3())
      .add(new Vector3(...p.offset))
      .project(camera)
    assert.equal(view.pick(camera, aim.x, aim.y), p.name)
    const highlight = view.root.children.at(-1)
    assert.equal(highlight.geometry.attributes.position.count, p.until)
    show(mode, 0, p.name)
    near(highlight.position.z, -p.offset[2])
  }
  // Park owns the original buffers and materials across inspection changes.
  let freed = 0
  wheels.traverseVisible((m) => {
    if (m.userData.ko2) {
      m.geometry.addEventListener('dispose', () => freed++)
      m.material.addEventListener('dispose', () => freed++)
    }
  })
  view.dispose()
  assert.equal(freed, 0)
  trail.dispose()
  assert.ok(freed > 0)
  assert.ok(wheels.children.every((hub) => hub.getObjectByName('Black alloy').visible))
})

test('each mount updates independently, retaining the KO2 spare across changes of ride height', () => {
  const body = makeKit().body
  const wheels = makeWheels()
  const trail = makeTrailPackage(body, wheels)
  const setup = { wheels: 1, carrier: 0, ditch: 0, roof: 0, lit: true }
  const spacers = () => wheels.children.filter((hub) => hub.getObjectByName('1-inch wheel spacer'))
  const lift = trail.update(setup, 0)
  assert.ok(lift > 0.0508)
  assert.equal(spacers().length, 4)
  assert.equal(trail.fitment.inspectionRoots.length, 0)
  assert.equal(trail.fitment.carrierEye, undefined)
  setup.carrier = 1
  near(trail.update(setup, 0), lift)
  const [mount] = trail.fitment.inspectionRoots
  assert.ok(mount.userData.trailCarrier)
  assert.ok(trail.fitment.carrierEye)
  setup.wheels = 0
  near(trail.update(setup, 0), 0)
  assert.equal(spacers().length, 0)
  assert.equal(trail.fitment.inspectionRoots[0], mount)
  assert.equal(wheels.userData.rollingRadius, undefined)
  assert.ok(wheels.children.every((hub) => hub.getObjectByName('Black alloy').visible))
  setup.ditch = 1
  setup.roof = 1
  trail.update(setup, 0)
  const full = trail.fitment
  assert.equal(full.inspectionRoots.length, 3)
  setup.lit = false
  trail.update(setup, 0.5)
  assert.equal(trail.fitment, full)
  assert.ok(trail.update({ ...setup, sport: true, wheels: 1, tint: 1, aero: 1 }, 0) < 0)
  assert.notEqual(trail.fitment, full)
  assert.equal(spacers().length, 0)
  for (const root of full.inspectionRoots) assert.ok(trail.fitment.inspectionRoots.includes(root))
  setup.wheels = 1
  setup.carrier = 0
  near(trail.update(setup, 0), lift)
  assert.equal(spacers().length, 4)
  assert.equal(mount.parent, null)
  assert.equal(trail.fitment.carrierEye, undefined)
  assert.equal(trail.fitment.inspectionRoots.length, 2)
  trail.dispose()
  assert.equal(spacers().length, 0)
  assert.equal(wheels.userData.rollingRadius, undefined)
})
