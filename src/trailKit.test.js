import assert from 'node:assert/strict'
import test from 'node:test'
import { bikeOuting } from './ride.js'
import { roofSequence } from './roofKit.js'
import { paintDuration, trailSequence } from './trailKit.js'

function garage() {
  const camera = { azimuth: 0.8, elevation: 0.2, zoom: 1.1 }
  const carrier = bikeOuting(camera)
  const roof = roofSequence(camera)
  const kit = trailSequence(camera, carrier, roof)
  const sounds = []
  const step = (dt, blocked = false) => kit.step(dt, blocked, { trail: (s) => sounds.push(s) })
  return { camera, carrier, roof, kit, step, sounds }
}

const slots = ['ditch', 'wheels', 'carrier', 'roof']

test('the base mesh spoiler reverses in place and stays independent of wheel packages', () => {
  const { kit, step } = garage()
  assert.deepEqual(kit.config, { spoiler: true })
  assert.equal(kit.pose, null)
  kit.toggle('spoiler', false)
  step(1.2)
  const halfway = kit.pose
  assert.ok(halfway.spoiler > 0 && halfway.spoiler < 1)
  assert.equal(halfway.shot.weight, 1)
  kit.toggle('spoiler', false)
  assert.deepEqual(kit.pose, halfway)
  step(0.2)
  assert.ok(kit.pose.spoiler > halfway.spoiler)
  step(5)
  assert.equal(kit.pose, null)
  kit.toggle('spoiler', true)
  for (const id of ['sport', 'wheels', 'sport']) {
    kit.toggle(id, true)
    assert.deepEqual(kit.config, { [id]: true })
    assert.equal(kit.pose.spoiler, 0)
  }
  kit.toggle('spoiler', true)
  assert.ok(kit.pose.sport && kit.pose.spoiler === 1)
  kit.toggle('sport', true)
  assert.equal(kit.pose, null)
  kit.toggle('spoiler', false)
  step(1)
  kit.clear()
  assert.deepEqual(kit.config, { spoiler: true })
  assert.equal(kit.pose, null)
})

test('each off-road part can be added or removed with every other combination installed', () => {
  const slots = ['ditch', 'wheels', 'carrier', 'roof', 'grille', 'guard']
  for (let mask = 0; mask < 2 ** slots.length; mask++) {
    const { kit } = garage()
    const selected = slots.filter((_, i) => (mask >> i) & 1)
    for (const id of selected) kit.toggle(id, true)
    const before = kit.pose
    assert.deepEqual(Object.keys(kit.config), ['spoiler', ...selected])
    for (const id of slots) {
      kit.toggle(id, true)
      for (const key of slots) {
        const expected = (key === id) !== selected.includes(key)
        assert.equal(kit.pose?.[key] ?? 0, Number(expected))
      }
      kit.toggle(id, true)
      assert.deepEqual(kit.pose, before)
    }
  }
})

test('wait for closed panels, fit the 1-inch spacers, torque five nuts and settle the lift', () => {
  const { kit, step, sounds } = garage()
  kit.toggle('wheels', false)
  step(3, true)
  assert.equal(kit.pose.wheels, 0)
  assert.equal(kit.rackState, null)
  assert.deepEqual(sounds, [])
  step(4.6)
  assert.equal(kit.caption, 'Fitting 1-inch wheel spacers')
  step(5)
  assert.equal(kit.pose.wheels, 1)
  assert.equal(kit.pose.carrier, 0)
  assert.equal(kit.pose.roof, 0)
  assert.equal(kit.pose.ditch, 0)
  assert.equal(sounds.filter((s) => s === 'loosen').length, 5)
  assert.equal(sounds.filter((s) => s === 'tighten').length, 5)
  assert.ok(sounds.includes('lock'))
  assert.equal(kit.pose.shot, null)
  kit.toggle('wheels', false)
  step(9)
  assert.equal(kit.pose, null)
})

test('Sport holds all four hubs bare for one short spray pass and reverses at the current coverage', () => {
  const { kit, step, sounds } = garage()
  kit.toggle('sport', false)
  step(4.11 + paintDuration / 2)
  const { shot, spray, wheels } = kit.pose
  assert.ok(Math.abs(spray - 0.5) < 1e-6 && paintDuration <= 1.4)
  assert.equal(wheels, 0.45)
  assert.ok(shot.x < -1.345 && shot.width < 0.7)
  assert.equal(kit.caption, 'Spraying the calipers blue')
  assert.equal(sounds.filter(cue => cue === 'spray').length, 1)
  kit.toggle('sport', false)
  assert.equal(kit.pose.spray, spray)
  assert.ok(kit.pose.sprayingGray)
  assert.equal(kit.caption, 'Spraying the calipers gray')
  step(0.1)
  assert.ok(kit.pose.spray < spray && kit.pose.wheels === wheels)
  kit.finish()
  assert.equal(kit.pose, null)
})

test('Sport highlights the 2-inch adapters before seating the 22-inch wheels, including on reversal', () => {
  const { kit, step, sounds } = garage()
  kit.toggle('sport', false)
  step(4.5 + paintDuration)
  assert.equal(kit.caption, 'Fitting 2-inch wheel spacers')
  const { x, width } = kit.pose.shot
  assert.equal(x, -1.345)
  assert.ok(width < 1)
  assert.equal(sounds.includes('lock'), false)
  step(0.5)
  assert.equal(kit.caption, 'Fitting 22-inch Sport wheels')
  assert.equal(sounds.filter((s) => s === 'lock').length, 1)
  kit.toggle('sport', false)
  step(0.5 / 1.42)
  assert.equal(kit.caption, 'Removing 2-inch wheel spacers')
  assert.equal(kit.pose.shot.width, width)
  step(5)
  assert.equal(kit.pose, null)
})

test('each install reverses in place, and manual orbit cancels the camera without stopping work', () => {
  for (const id of [...slots, 'sport']) {
    const { kit, camera, step } = garage()
    kit.toggle(id, false)
    step(2.18)
    const partial = kit.pose
    const key = id === 'sport' ? 'wheels' : id
    assert.equal(partial.shot.weight, 1)
    kit.toggle(id, false)
    assert.deepEqual(kit.pose, partial)
    step(0.2)
    assert.ok(kit.pose[key] < partial[key])
    kit.toggle(id, false)
    kit.cancelLook()
    camera.azimuth = 2.74
    step(3)
    assert.equal(kit.pose.shot, null)
    assert.equal(camera.azimuth, 2.74)
    step(20)
    assert.equal(kit.pose[key], 1)
    assert.equal(kit.busy, false)
    kit.toggle(id, false)
    step(21)
    assert.equal(kit.pose, null)
  }
})

test('the hitch locks before loading and torquing the spare, independent of the roof and road wheels', () => {
  const { kit, step, sounds } = garage()
  kit.toggle('carrier', false)
  assert.equal(kit.rackState, 'moving')
  step(4)
  assert.equal(kit.caption, 'Mounting the KO2 spare')
  assert.ok(sounds.includes('lock'))
  assert.ok(!sounds.includes('tighten'))
  step(4.4)
  assert.equal(kit.caption, 'Fitting the hub camera')
  assert.equal(sounds.filter((s) => s === 'tighten').length, 5)
  step(3)
  assert.equal(kit.rackState, 'loaded')
  assert.deepEqual(kit.config, { spoiler: true, carrier: true })
})

test('hood opens for the hinge fasteners and closes before the pods seat in either direction', () => {
  const { kit, step } = garage()
  kit.toggle('ditch', false)
  step(2.2)
  assert.equal(kit.pose.hood, 1)
  assert.match(kit.caption, /under the hood/)
  step(2)
  assert.equal(kit.pose.hood, 0)
  assert.equal(kit.pose.lit, true)
  kit.toggle('ditch', false)
  step(2 / 1.42)
  assert.equal(kit.pose.hood, 1)
  step(1.4)
  assert.equal(kit.pose.hood, 0)
})

test('one light power setting follows only fitted lights and persists when swapping other equipment', () => {
  for (const [first, second] of [
    ['guard', 'grille'],
    ['grille', 'ditch'],
    ['roof', 'guard'],
    ['roof', 'ditch'],
    ['ditch', 'roof'],
  ]) {
    const { kit, step, sounds } = garage()
    kit.toggle(first, false)
    step(11)
    assert.ok(sounds.includes('power'))
    kit.toggleLights()
    kit.toggle('wheels', true)
    kit.toggle(second, false)
    step(12)
    assert.equal(kit.pose.lit, false)
    assert.equal(sounds.filter((s) => s === 'power').length, 1)
    kit.toggle(first, true)
    assert.equal(kit.pose.lit, false)
    kit.toggle(second, true)
    kit.toggle(second, true)
    assert.equal(kit.pose.lit, true)
  }
})

test('the two front accessories have independent, reversible fittings and a shared power switch', () => {
  const { kit, step, sounds } = garage()
  kit.toggle('grille', false)
  step(2)
  assert.match(kit.caption, /Clipping/)
  const before = kit.pose.grille
  assert.ok(kit.pose.shot.x < -2.2 && kit.pose.shot.y > 0.8)
  kit.toggle('grille', false)
  step(0.35)
  assert.ok(kit.pose.grille < before)
  kit.toggle('grille', false)
  step(3)
  assert.match(kit.caption, /Connecting lamp/)
  assert.equal(kit.pose.hood, 1)
  step(4.2)
  assert.equal(kit.pose.hood, 0)
  assert.equal(kit.pose.grille, 1)
  assert.equal(sounds.filter(c => c === 'power').length, 1)
  kit.toggleLights()
  kit.toggle('guard', false)
  step(1.92)
  assert.match(kit.caption, /undertray/)
  step(2.56)
  assert.match(kit.caption, /Jacking/)
  step(1.51)
  assert.match(kit.caption, /washers/)
  step(2)
  assert.match(kit.caption, /shackles/)
  assert.equal(kit.pose.grille, 1)
  assert.equal(kit.pose.lit, false)
  assert.ok(kit.pose.shot.y < 0.6)
  step(3)
  assert.equal(sounds.filter(c => c === 'power').length, 1)
  kit.toggle('grille', true)
  assert.equal(kit.pose.guard, 1)
  assert.equal(kit.pose.lit, false)
  kit.toggle('guard', true)
  assert.equal(kit.pose, null)
  kit.toggleTent(true)
  assert.equal(kit.pose.lit, true)
  kit.toggleLights()
  kit.toggle('guard', true)
  assert.equal(kit.pose.lit, false)
})

test('Sport replaces only the KO2 road wheels and lift, with reversible aero and lens tint', () => {
  const { kit, step } = garage()
  for (const id of slots) kit.toggle(id, true)
  kit.toggle('sport', false)
  step((9.35 - 4.11) / 1.42 + (9.2 + paintDuration - 4.11))
  const partial = kit.pose
  assert.ok(partial.tint > 0 && partial.tint < 1)
  assert.ok(partial.aero > 0 && partial.aero < 1)
  kit.toggle('sport', false)
  assert.deepEqual(kit.pose, partial)
  kit.toggle('sport', false)
  kit.finish()
  assert.deepEqual(kit.config, { spoiler: true, sport: true, ditch: true, carrier: true, roof: true })
  assert.equal(kit.pose.tint, 1)
  kit.toggle('wheels', true)
  assert.equal(kit.pose.sport, undefined)
  assert.equal(kit.pose.tint, undefined)
  for (const id of slots) assert.equal(kit.pose[id], 1)
})

test('the spare can restore bikes without bringing back displaced roof gear', () => {
  const { carrier, roof, kit } = garage()
  carrier.toggle(true)
  roof.toggleTent(true)
  roof.toggleTent(true)
  assert.equal(roof.deployed, true)
  kit.toggle('sport', true)
  kit.toggle('ditch', true)
  assert.equal(carrier.active, true)
  kit.toggle('carrier', true)
  assert.equal(carrier.active, false)
  assert.equal(roof.tent, true)
  kit.toggle('roof', true)
  assert.equal(roof.tent, false)
  kit.toggle('carrier', true)
  assert.equal(carrier.active, true)
  assert.equal(carrier.boarding, false)
  assert.equal(roof.tent, false)
  kit.toggle('roof', true)
  assert.equal(roof.tent, false)
  assert.equal(roof.time, 0)
  assert.equal(roof.deployed, false)
  assert.deepEqual(kit.config, { spoiler: true, sport: true, ditch: true })
  kit.toggle('carrier', true)
  kit.toggle('roof', true)
  kit.clear()
  assert.equal(kit.pose, null)
  assert.equal(roof.tent, false)
  assert.equal(carrier.active, false)
})

test('removing a replacement leaves no roof gear after any box, tent or Prinsu swap', () => {
  const options = ['box', 'tent', 'roof']
  for (const reduced of [false, true]) for (const first of options) for (const replacement of options) {
    if (first === replacement) continue
    const { roof, kit, step } = garage()
    kit.toggle('ditch', true)
    kit.toggleLights()
    function install(item) {
      if (item === 'roof') {
        kit.toggle('roof', reduced)
        step(10)
      } else {
        if (kit.config.roof) {
          const next = kit.toggle('roof', reduced, item) ?? step(3)
          assert.equal(next, item)
        }
        if (item === 'box') roof.toggle(reduced)
        else roof.toggleTent(reduced)
        roof.step(10)
      }
      assert.equal(roof.active, item === 'box')
      assert.equal(roof.tent, item === 'tent')
      assert.equal(kit.pose.roof, Number(item === 'roof'))
    }
    install(first)
    install(replacement)
    if (replacement === 'roof') kit.toggle('roof', reduced)
    else if (replacement === 'box') roof.toggle(reduced)
    else roof.removeTent(reduced)
    step(10)
    roof.step(10)
    assert.equal(kit.busy || roof.busy || roof.active || roof.tent, false)
    assert.equal(roof.time, 0)
    assert.equal(kit.pose.roof, 0)
    assert.equal(kit.pose.ditch, 1)
    assert.equal(kit.pose.lit, false)
  }
})

test('reversing a Prinsu installation does not remount the folded tent or its bars', () => {
  const { roof, kit, step } = garage()
  roof.toggleTent(true)
  kit.toggle('roof', false)
  step(2)
  assert.ok(kit.pose.roof > 0 && kit.pose.roof < 1)
  kit.toggle('roof', false)
  step(10)
  assert.equal(roof.tent, false)
  assert.equal(roof.time, 0)
  assert.equal(kit.pose, null)
})

test('changing a single mount hands off once and keeps the rest of the build intact', () => {
  for (const item of ['bike', 'tent', 'box']) {
    const { kit, step, carrier, roof } = garage()
    carrier.toggle(true)
    roof.toggle(true)
    for (const id of slots) kit.toggle(id, true)
    const id = item === 'bike' ? 'carrier' : 'roof'
    kit.toggle(id, false, item)
    assert.equal(step(0.5), undefined)
    assert.equal(item === 'tent' ? kit.finish() : step(4), item)
    assert.equal(kit.finish(), null)
    assert.equal(carrier.active, false)
    assert.equal(roof.active, false)
    for (const key of slots) assert.equal(kit.pose[key], Number(key !== id))
  }
})

test('direct wheel swaps never refit SE wheels or remove an unrelated part between sets', () => {
  for (const [from, to] of [
    ['sport', 'wheels'],
    ['wheels', 'sport'],
  ]) {
    const { kit, step, sounds } = garage()
    kit.toggle('carrier', true)
    kit.toggle(from, true)
    kit.toggle(to, false)
    assert.equal(!!kit.pose.sport, from === 'sport')
    const types = new Set()
    const captions = new Set()
    for (let i = 0; i < 500 && kit.busy; i++) {
      step(0.05)
      assert.equal(kit.pose.carrier, 1)
      assert.ok(kit.pose.wheels >= 0.45 - 1e-6)
      types.add(!!kit.pose.sport)
      captions.add(kit.caption)
    }
    assert.equal(kit.busy, false)
    assert.equal(types.size, 2)
    const fromSize = from === 'sport' ? 2 : 1
    assert.ok(captions.has('Removing ' + fromSize + '-inch wheel spacers'))
    assert.ok(captions.has('Spraying the calipers ' + (to === 'sport' ? 'blue' : 'gray')))
    assert.equal(sounds.filter(cue => cue === 'spray').length, 1)
    assert.ok(captions.has('Fitting ' + (3 - fromSize) + '-inch wheel spacers'))
    assert.ok(![...captions].some((caption) => caption.includes('SE wheels')))
    assert.equal(!!kit.pose.sport, to === 'sport')
    assert.equal(sounds.filter((cue) => cue === 'loosen').length, 5)
    assert.equal(sounds.filter((cue) => cue === 'tighten').length, 5)
    kit.toggle(from, false)
    step(1.75)
    const pose = kit.pose
    kit.toggle(from, false)
    assert.deepEqual(kit.pose, pose)
    step(23)
    assert.equal(kit.config[to], true)
    assert.equal(!!kit.pose.sport, to === 'sport')
  }
})
