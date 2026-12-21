import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { addBodyHarness } from './bodyHarness.js'

const parts = []
addBodyHarness((section, name, g, color, move, metal, roughness) =>
  parts.push({ section, name, g, color, move, metal, roughness }),
)

test('Body wiring uses the two loom material batches with finite inspection geometry', () => {
  const batches = new Set()
  let count = 0
  for (const { section, name, g, move, color, metal, roughness } of parts) {
    assert.equal(section, 'wiring')
    assert.ok(name)
    assert.ok(move.length === 3 && move.every(Number.isFinite))
    assert.notEqual(color, 0xff6714, 'Tractive high-voltage sheathing belongs to the hybrid harness')
    assert.ok(g.attributes.position.array.every(Number.isFinite))
    assert.ok(g.attributes.normal.array.every(Number.isFinite))
    count += g.attributes.position.count
    batches.add([metal, roughness].join('/'))
  }
  assert.equal(batches.size, 2)
  assert.ok(count < 48000)
})

test('Cabin looms mate to engine bay pass-throughs, door bellows, tank, rear lamps and liftgate', () => {
  function meets(label, point) {
    const target = new T.Vector3(...point)
    const near = parts
      .filter(({ name }) => name === label)
      .some(({ g }) => {
        g.computeBoundingBox()
        return g.boundingBox.distanceToPoint(target) < 0.002
      })
    assert.ok(near, label)
  }
  meets('Firewall · Instrument panel harness', [-1.21, 0.835, 0.361])
  meets('Auxiliary battery · 12 V feed', [-1.21, 0.732, -0.375])
  for (const s of [-1, 1]) {
    const side = s > 0 ? 'Left ' : 'Right '
    meets(side + 'front door connector', [-0.795, 0.754, s * 0.823])
    meets(side + 'rear door connector', [0.214, 0.754, s * 0.823])
    meets(side + 'fuel level sender', [0.518, 0.41, s * 0.339])
    meets(side + 'rear lamp connector', [2.074, 1.166, s * 0.766])
    meets(side + 'liftgate feed', [1.803, 1.541, s * 0.34])
  }
  meets('Auxiliary battery · 12 V', [1.885, 0.676, -0.623])
})

test('Door and liftgate wiring follows the fitted sockets and moves together at each hinge', () => {
  function tip(name, expected) {
    const branch = parts.find((p) => p.name === name && p.g.type === 'TubeGeometry')
    assert.ok(branch, name)
    const terminal = branch.g.parameters.path.getPoint(1)
    assert.ok(terminal.distanceTo(new T.Vector3(...expected)) < 2, name)
  }
  function together(prefix) {
    const group = parts.filter((p) => p.name.startsWith(prefix))
    assert.ok(group.length)
    for (const part of group) assert.deepEqual(part.move, group[0].move)
  }
  for (const s of [-1, 1]) {
    const side = s > 0 ? 'Left ' : 'Right '
    for (const back of [false, true]) {
      const prefix = side + (back ? 'rear' : 'front') + ' door · '
      together(prefix)
      tip(prefix + 'Speaker', [back ? 375 : -645, 679, 796 * s])
      tip(prefix + 'Window switch', [back ? 528 : s > 0 ? -427 : -424, 820, 709 * s])
      tip(prefix + 'Window lift motor', [back ? 344 : -477, 834, 817 * s])
      tip(prefix + 'Latch actuator', [back ? 830 : 107, back ? 745 : 835, 823 * s])
      if (!back) tip(prefix + 'Mirror adjustment and turn signal', [-627, 1205, 982 * s])
    }
    tip('Liftgate · ' + side + 'reverse lamp', [2161, 1181, 541 * s])
    tip('Liftgate · ' + side + 'plate lamp', [2258, 1088, 207 * s])
  }
  together('Liftgate · ')
  tip('Liftgate · Backup camera', [2296, 1088, 77])
  tip('Liftgate · High-mounted stop lamp', [1995, 1585, 0])
  tip('Liftgate · Lock actuator', [2186, 757, 0])
  tip('Liftgate · Rear wiper motor', [2152, 1303, -167])
  const pivot = new T.Vector3(2149, 1307, -46)
  for (const { name, g } of parts) {
    if (!name.startsWith('Liftgate · ')) continue
    for (let i = 0; i < g.attributes.position.count; i++) {
      const p = new T.Vector3().fromBufferAttribute(g.attributes.position, i).multiplyScalar(1000)
      assert.ok(Math.hypot(p.y - pivot.y, p.z - pivot.z) > 40, 'Wiper gearbox clearance')
    }
  }
})

test('Fixed hardware can be isolated and the headliner loom clears the moonroof', () => {
  const fixed = new Set(),
    routes = new Set(),
    overhead = new Set()
  let checked = 0
  addBodyHarness(
    (section, name) => routes.add(name),
    (section, name) => fixed.add(name),
    (section, name, g, color) => {
      overhead.add(name)
      if (name !== 'Roof rail · Rear dome lamp' || g.type !== 'TubeGeometry' || g.parameters.radius < 5)
        return
      assert.equal(color, 0x586d83)
      const p = new T.Vector3()
      for (let i = 0; i < g.attributes.position.count; i++) {
        p.fromBufferAttribute(g.attributes.position, i)
        if (p.x >= -0.082 && p.x <= 0.471) {
          checked++
          assert.ok(p.z > 0.53 && p.z < 0.665)
        }
      }
    },
  )
  assert.ok(fixed.has('Auxiliary battery · 12 V'))
  assert.ok(fixed.has('Cabin fuse panel · Mini blade fuses'))
  assert.ok(!routes.has('Roof rail · Rear dome lamp'))
  assert.ok(overhead.has('Roof rail · Rear dome lamp'))
  assert.ok(checked > 0)
  assert.ok(!fixed.has('Roof rail · Rear dome lamp'))
})

test('Fuse stack travels with the dashboard and floor branches clear the seat bases', () => {
  const stack = parts.filter(
    (p) => p.name.startsWith('Cabin fuse') || p.name.startsWith('Instrument panel junction'),
  )
  const dash = stack[0].move
  assert.deepEqual(dash.slice(0, 2), [-0.22, 1.07])
  for (const part of stack) assert.deepEqual(part.move, dash)
  for (const { name, g, move } of parts) {
    if (!/sill and rear body|front seat harness|fuel level sender|12 V feed/.test(name)) continue
    assert.ok(Math.abs(move[2]) > 0.22)
    // The rear seat base begins at 426 mm and the front at 451 mm.
    const p = new T.Vector3()
    for (let i = 0; i < g.attributes.position.count; i++) {
      p.fromBufferAttribute(g.attributes.position, i)
      const z = Math.abs(p.z)
      if (z < 0.66 && p.x > 0.45 && p.x < 1.025) assert.ok(p.y < 0.426, name)
      if (z < 0.61 && p.x > -0.359 && p.x < 0.085) assert.ok(p.y < 0.451, name)
    }
  }
})
