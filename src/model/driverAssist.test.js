import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { addDriverAssist } from './driverAssist.js'
import { frontBumperMotion } from './frontBumper.js'
import { liftgateMotion } from './liftgate.js'
import { backupLens } from './rearCamera.js'

const parts = new Map()
addDriverAssist((section, name, geometry, finish, offset) => {
  if (!parts.has(name)) parts.set(name, { section, offset, bounds: new Box3(), terminals: 0 })
  const part = parts.get(name)
  assert.equal(part.section, section)
  assert.deepEqual(offset, part.offset)
  geometry.computeBoundingBox()
  part.bounds.union(geometry.boundingBox)
  if (finish === 0xdeb15d) part.terminals++
  geometry.dispose()
})

const center = (name) => parts.get(name).bounds.getCenter(new Vector3())
const spread = (name) =>
  parts
    .get(name)
    .bounds.clone()
    .translate(new Vector3(...parts.get(name).offset))

test('the forward camera and grille radar occupy separate SE sensor locations', () => {
  const camera = 'Toyota Safety Sense · Forward camera'
  const radar = 'Millimeter-wave radar'
  assert.equal(parts.get(camera).section, 'wiring')
  assert.ok(center(camera).y > 1.48 && Math.abs(center(camera).z) < 0.06)
  assert.ok(center('Windshield camera mounting shoe').y > center(camera).y)
  assert.ok(spread(camera).max.y < spread('Windshield camera mounting shoe').min.y)
  assert.ok(spread(camera).max.x < spread('Forward camera connector').min.x)
  assert.equal(parts.get(radar).section, 'frontBumper')
  assert.ok(Math.abs(center(radar).z) < 1e-5 && Math.abs(center(radar).y - 0.91) < 1e-5)
  const dx = parts.get(radar).offset[0]
  assert.ok(frontBumperMotion('frontBumperEmblem', 1).offset[0] < dx)
  assert.ok(frontBumperMotion('frontBumperGrille', 1).offset[0] > dx)
  assert.ok(spread(radar).max.x < spread(radar + ' bracket').min.x)
})

test('the backup bezel follows the existing liftgate camera and clears the plug at full spread', () => {
  const module = liftgateMotion('gateCamera', 1)
  const ring = parts.get(module.name)
  assert.equal(ring.section, module.section)
  assert.deepEqual(ring.offset, module.offset)
  assert.ok(center(module.name).distanceTo(backupLens().position) < 0.01)
  assert.ok(spread(module.name).min.x > spread('Backup camera mounting bracket').max.x)
  assert.ok(
    spread('Backup camera mounting bracket').min.x > spread('Backup camera connector').max.x,
  )
  assert.equal(parts.get('Backup camera connector').terminals, 4)
})

test('rear radar modules face symmetrically outboard with removable sealed connectors', () => {
  const left = 'Left · Blind spot radar'
  const right = 'Right · Blind spot radar'
  for (const suffix of ['', ' bracket', ' connector']) {
    const a = center(left + suffix)
    const b = center(right + suffix)
    assert.equal(parts.get(left + suffix).section, 'rearBumper')
    assert.ok(a.z > 0.7 && b.z < -0.7)
    assert.ok(Math.abs(a.x - b.x) < 0.002 && Math.abs(a.z + b.z) < 0.002)
  }
  for (const name of [left, right]) {
    assert.ok(spread(name).min.x > spread(name + ' bracket').max.x)
    assert.equal(parts.get(name + ' connector').terminals, 6)
  }
})

test('the two camera optical trains separate in imaging order without clipping their housings', () => {
  for (const camera of ['Forward camera', 'Backup camera']) {
    const front = camera === 'Forward camera'
    const stages = ['Sensor PCB', 'Optical filter', 'Lens barrel', 'Lens element', 'Lens retainer']
    const names = stages.map((label) => camera + ' · ' + label)
    const section = front ? 'wiring' : 'liftgate'
    const z = front ? 0.044 : 0.077
    for (const name of names) {
      assert.equal(parts.get(name).section, section)
      assert.ok(Math.abs(center(name).z - z) < 1e-5)
    }
    assert.ok(parts.get(names[0]).terminals >= 8)
    const stack = names.map(spread)
    if (front) {
      stack.unshift(spread('Toyota Safety Sense · Forward camera'))
      stack.reverse()
      assert.ok(spread('Forward camera · Glare hood').max.y < stack[0].min.y)
    } else {
      stack.unshift(spread('Backup camera mounting bracket'), spread('Backup camera mounting screws'))
      // The original gateCamera solid extends forward of the new bezel.
      // Include its full depth when checking the clearance of the lens.
      const housing = spread('Backup camera')
      const origin = parts.get('Backup camera').offset[0] + 2.3062
      housing.min.x = origin - 0.0105
      housing.max.x = origin + 0.017
      stack.splice(-1, 0, housing)
    }
    for (let i = 1; i < stack.length; i++)
      assert.ok(stack[i - 1].max.x < stack[i].min.x, camera + ' layer ' + i)
  }
})
