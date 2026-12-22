import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Color, Group, PerspectiveCamera, Vector3 } from 'three'
import { makeWheels } from '../pearlWheels.js'
import { paintDuration, sportDuration, sportPose } from '../trailKit.js'
import { makeExploded } from './exploded.js'
import { addHeadlamps } from './headlamps.js'
import { batchParts, makeKit } from './parts.js'
import { limitSportMotion, makeSportPackage, sportLift, sportTravel } from './sportPackage.js'
import { sportRadius } from './sportWheel.js'
import { makeTrailPackage } from './trailPackage.js'

function garage() {
  const kit = makeKit()
  kit.front = (h, z) => -2.16 + 0.16 * (z / 0.82) ** 3.6
  kit.side = () => 0.91
  addHeadlamps(kit)
  const body = batchParts(kit.body)
  const parts = body.children.slice()
  const wheels = makeWheels()
  const sport = makeSportPackage(body, wheels)
  return { body, wheels, parts, sport }
}

const finish = (m) => [m.color.getHex(), m.opacity, m.envMapIntensity]
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' versus ' + b)

test('Sport lowers the body onto four spaced wheels and restores the SE hardware and lenses', () => {
  const { body, parts, wheels, sport } = garage()
  const [aero] = sport.inspectionRoots
  const lamp = (name) => parts.find((m) => m.material.name === name).material
  const lens = lamp('pearl-lens-cover'),
    drl = lamp('pearl-drl')
  const clear = finish(lens),
    optic = finish(drl)
  const stock = wheels.children.map((h) => h.position.clone())
  assert.equal(aero.parent, body)
  assert.ok(!aero.visible)
  for (const time of [1.8, 4.3, 5.8, 8.3]) {
    sport.update(sportPose(time))
    assert.equal(wheels.getObjectByName('1-inch wheel spacer'), undefined)
    assert.deepEqual(finish(lens), clear)
  }
  sport.update(sportPose(9 + paintDuration))
  assert.ok(lens.opacity > clear[1] && lens.opacity < 0.68)
  near(sport.update(sportPose(sportDuration)), sportLift)
  assert.ok(sportLift < 0)
  assert.ok(aero.visible && aero.children.every((m) => m.visible))
  assert.deepEqual(finish(lens), [0x121820, 0.68, 0.85])
  assert.deepEqual(finish(drl), optic)
  near(wheels.userData.rollingRadius, sportRadius)
  wheels.updateMatrixWorld(true)
  for (const hub of wheels.children) {
    const pieces = []
    hub.traverseVisible((m) => {
      if (m.userData.sportWheel) pieces.push(m)
    })
    assert.deepEqual(
      pieces.map((m) => m.userData.sportWheel),
      ['tire', 'rim', 'lugs', 'spacer'],
    )
    assert.ok(!hub.getObjectByName('Black alloy').visible)
    assert.ok(hub.getObjectByName('Brake rotor').visible)
    near(hub.position.y, sportRadius)
    const tire = new Box3().setFromObject(pieces[0], true)
    assert.ok(Math.abs(tire.min.y) < 0.001)
    near(Math.abs(tire.getCenter(new Vector3()).z), Math.abs(hub.position.z) + 0.0508)
  }

  function checkStock() {
    assert.deepEqual(finish(lens), clear)
    assert.deepEqual(finish(drl), optic)
    assert.equal(wheels.userData.rollingRadius, undefined)
    assert.deepEqual(
      wheels.children.map((h) => h.position),
      stock,
    )
    assert.ok(wheels.children.every((h) => h.getObjectByName('Black alloy').visible))
    assert.equal(wheels.getObjectByName('Continental SportContact 7'), undefined)
    assert.equal(wheels.getObjectByName('2-inch wheel spacer'), undefined)
  }
  near(sport.update(sportPose(0)), 0)
  assert.ok(!aero.visible)
  checkStock()
  sport.update(sportPose(sportDuration))
  sport.dispose()
  assert.equal(aero.parent, null)
  checkStock()
})

test('Sport paints only the four caliper castings strut blue and restores them on removal or a KO2 swap', (t) => {
  const wheels = makeWheels()
  const kit = makeTrailPackage(new Group(), wheels)
  t.after(kit.dispose)
  const blue = wheels.getObjectByName('Blue front damper and spring perch').material.color.getHex()
  const brakes = wheels.children.map((hub) => {
    const { attributes, userData } = hub.getObjectByName('Caliper').geometry
    const rotor = hub.getObjectByName('Brake rotor').geometry.attributes.color
    const i = userData.pieces.findIndex((p) => p.assembly === 'Caliper')
    const start = userData.pieces[i - 1].end
    const end = userData.pieces[i].end
    const color = attributes.color
    return { color, start, end, stock: color.clone(), rotor, disc: rotor.array.slice() }
  })
  const shade = new Color()
  const read = (color, i) => shade.fromBufferAttribute(color, i).getHex()
  const faces = () => brakes.map(({ color, start }) => read(color, start))
  const stock = () => brakes.forEach(({ color, stock }) => assert.deepEqual(color.array, stock.array))
  kit.update(sportPose(3.9))
  stock()
  const middle = 4.11 + paintDuration / 2
  kit.update(sportPose(middle))
  const partial = brakes.map(({ color, start, end }) => {
    const shades = new Set()
    for (let i = start; i < end; i++) shades.add(read(color, i))
    assert.ok(shades.has(blue) && shades.has(0x979a9b) && shades.size > 3)
    return color.array.slice()
  })
  function checkTools(tint) {
    for (const hub of wheels.children) {
      const gun = hub.getObjectByName('Caliper spray gun')
      assert.equal(read(gun.geometry.attributes.color, 0), tint)
      assert.ok(gun.getObjectByName('Caliper paint mist').material.uniforms.flow.value > 0.9)
      assert.equal(hub.getObjectByName('2-inch wheel spacer').visible, false)
      assert.equal(hub.getObjectByName('SE wheel withdrawal').visible, false)
      assert.equal(hub.getObjectByName('Continental SportContact 7').visible, false)
      const impact = gun.localToWorld(new Vector3(0, 0, -0.167))
      const point = hub.getObjectByName('Caliper').worldToLocal(impact)
      assert.ok(point.x > 0.11 && point.x < 0.15 && Math.abs(point.y) < 0.001)
      assert.ok(point.z > 0.025 && point.z < 0.04)
    }
  }
  checkTools(blue)
  // Reversing an install can change the paint before the clock moves.
  kit.update(sportPose(middle, false))
  checkTools(0x979a9b)
  kit.update(sportPose(sportDuration))
  assert.equal(wheels.getObjectByName('Caliper spray gun'), undefined)
  assert.deepEqual(faces(), [blue, blue, blue, blue])
  for (const { color, start, end, stock, rotor, disc } of brakes) {
    assert.deepEqual(rotor.array, disc)
    assert.deepEqual(color.array.subarray(0, start * 3), stock.array.subarray(0, start * 3))
    assert.deepEqual(color.array.subarray(end * 3), stock.array.subarray(end * 3))
    for (let i = start; i < end; i++) {
      const before = read(stock, i)
      assert.equal(read(color, i), before === 0x979a9b ? blue : before)
    }
  }
  kit.update(sportPose(middle, false))
  checkTools(0x979a9b)
  brakes.forEach(({ color }, i) => assert.deepEqual(color.array, partial[i]))
  kit.update(sportPose(0))
  assert.equal(wheels.getObjectByName('Caliper spray gun'), undefined)
  stock()
  kit.update(sportPose(sportDuration))
  kit.update({ wheels: 1 })
  stock()
})

test('Sport airs down after assembly and raises for service without unseating the wheels', (t) => {
  const { wheels, sport } = garage()
  t.after(sport.dispose)
  const [kit] = sport.inspectionRoots
  const heights = []
  for (let i = 0; i <= 90; i++) {
    const pose = sportPose(8.8 + paintDuration + i / 10)
    const y = sport.update(pose)
    heights.push(y)
    if (pose.aero < 1) near(y, 0)
    if (i) assert.ok(y <= heights[i - 1])
    for (const hub of wheels.children) near(hub.position.y, sportRadius)
    kit.updateMatrixWorld(true)
    for (const part of kit.children) {
      if (part.visible) assert.ok(new Box3().setFromObject(part).min.y + y > 0.029, part.name)
    }
  }
  near(heights.at(-1), -0.143)
  assert.ok(heights.some((y) => y < -0.05 && y > -0.12))
  const gap = (section) => Math.min(...kit.children
    .filter((part) => part.userData.sportPart.section === section)
    .map((part) => new Box3().setFromObject(part, true).min.y + sportLift))
  near(gap('sportFront'), 0.03)
  near(gap('sportSides'), 0.037)
  assert.ok(gap('sportRear') > 0.034 && gap('sportRear') < 0.036)
  const done = sportPose(sportDuration)
  near(sport.update(done, 1), sportLift + 0.048)
  near(sport.update(done, 0, sportTravel(10)), sportLift + 0.016)
  for (let i = heights.length - 1; i >= 0; i--)
    near(sport.update(sportPose(8.8 + paintDuration + i / 10)), heights[i])
})

test('Sport limits pitch, roll and heave together at parking and driving heights', () => {
  const body = new Group()
  for (const speed of [0, 1.5, 4, -5, 20]) {
    const travel = sportTravel(speed)
    assert.ok(travel >= 0 && travel <= 0.016)
    for (const pitch of [-0.046, 0, 0.046]) {
      body.rotation.set(0.057, 0, pitch)
      body.position.set(0.46 * Math.sin(pitch), -0.014, -0.46 * Math.sin(0.057))
      limitSportMotion(body, travel)
      for (const x of [-1.345, 1.345]) for (const z of [-0.93, 0.93]) {
        const liner = body.localToWorld(new Vector3(x, 0.835, z))
        assert.ok(liner.y + sportLift + travel > 2 * sportRadius)
      }
    }
  }
})

test('Sport inspection separates the installed aero, smoked optics and wheel stacks into pickable parts', (t) => {
  const { parts, wheels, sport } = garage()
  sport.update(sportPose(sportDuration))
  const view = makeExploded(parts, wheels, sport)
  t.after(() => {
    view.dispose()
    sport.dispose()
  })
  const camera = new PerspectiveCamera(18, 1.44)
  function show(mode, a, e, amount = 1) {
    view.frame(camera, a, e, 1, { mode, amount })
    view.root.updateMatrixWorld(true)
    camera.updateMatrixWorld(true)
    return view.root.children.filter((m) => m.visible && m.userData.ranges)
  }
  function pick(range) {
    const aim = range.bounds
      .getCenter(new Vector3())
      .add(new Vector3(...range.offset))
      .project(camera)
    assert.equal(view.pick(camera, aim.x, aim.y), range.name)
  }
  const whole = show('all', 1.02, 0.39, 0)
  assert.equal(whole.filter((m) => m.name === 'sportWheels').length, 16)
  assert.ok(!whole.some((m) => ['trailWheels', 'wheels'].includes(m.name)))
  const list = show('sport', 1.02, 0.39)
  const calipers = list.filter((m) => m.name === 'brakes')
  assert.equal(calipers.length, 4)
  const blue = wheels.getObjectByName('Blue front damper and spring perch').material.color.getHex()
  for (const mesh of calipers) {
    assert.deepEqual(mesh.userData.ranges.map((p) => p.name), ['Blue brake caliper'])
    assert.equal(new Color().fromBufferAttribute(mesh.geometry.attributes.color, 0).getHex(), blue)
  }
  const lenses = list.filter((m) => m.material.name === 'pearl-lens-cover')
  assert.deepEqual(new Set(lenses.map((m) => m.name)), new Set(['lampRight', 'lampLeft']))
  for (const lens of lenses) {
    assert.equal(lens.userData.ranges[0].name, 'Smoked wraparound lens')
    near(lens.material.opacity, 0.68)
  }
  pick(lenses.find((m) => m.name === 'lampLeft').userData.ranges[0])
  const headlight = show('lampLeft', 1.23, 0.62).flatMap((m) => m.userData.ranges)
  assert.ok(headlight.some((part) => part.name === 'Smoked wraparound lens'))
  assert.ok(!headlight.some((part) => part.name === 'Clear wraparound lens'))
  for (const [mode, a, e, part] of [
    ['sportFront', 0.51, 0.45, 'Front splitter'],
    ['sportRear', 2.77, 0.33, 'Twin-channel diffuser'],
    ['sportSides', 0.93, 0.48, 'Left · Side skirt'],
  ]) {
    const aero = show(mode, a, e)
    assert.ok(aero.every((m) => m.name === mode))
    pick(aero.flatMap((m) => m.userData.ranges).find((p) => p.name === part))
  }
  for (const mode of ['frontWheel', 'rearWheel']) {
    const stack = show(mode, 0.26, 0.16).filter((m) => m.name === 'sportWheels')
    assert.equal(stack.length, 4)
    assert.ok(stack.some((m) => m.userData.ranges[0].name.includes('255/25 R22')))
    assert.ok(stack.some((m) => m.userData.ranges[0].name.includes('2-inch wheel spacer')))
    for (const m of stack) {
      const range = m.userData.ranges[0]
      if (!range.nuts) pick(range)
      else {
        // The five nuts surround an empty bore. Aim at an actual nut
        // after the 36-degree clocking on the adapter, not the axle.
        const tip = m.getVertexPosition(0, new Vector3()).applyMatrix4(m.matrixWorld).project(camera)
        assert.equal(view.pick(camera, tip.x, tip.y), range.name)
      }
    }
  }
  for (const mode of ['frontBrake', 'rearBrake']) {
    const brakes = show(mode, Math.PI / 2, 0.16)
    const painted = brakes.filter((m) => calipers.includes(m))
    assert.equal(painted.length, 1)
    pick(painted[0].userData.ranges[0])
  }
})
