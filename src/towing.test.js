import assert from 'node:assert/strict'
import test from 'node:test'
import { trailerDoor, trailerMotion, trailerSignals } from './towing.js'
import { trailSequence } from './trailKit.js'

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} differs from ${expected}`)
}

function garage() {
  const camera = { azimuth: -2.6, elevation: 0.2, zoom: 1.35 }
  const sounds = []
  const audio = { trailer: (...cue) => sounds.push(cue) }
  return { camera, audio, sounds }
}

test('unplugging cuts power, and connected hazards work with running lights off', () => {
  const braking = { braking: true, signal: 0, blink: 0 }
  const dark = { running: 0, left: 0, right: 0 }
  assert.deepEqual(trailerSignals(true, braking, true, false), dark)
  assert.deepEqual(trailerSignals(false, braking, false, true), dark)
  assert.deepEqual(trailerSignals(false, null, true, true), { running: 0, left: 1, right: 1 })
  assert.deepEqual(trailerSignals(true, braking, false, true), { running: 1, left: 1, right: 1 })
})

test('parked running lights leave both stop lamps at zero without driving input', () => {
  const parked = { running: 1, left: 0, right: 0 }
  assert.deepEqual(trailerSignals(true, null, false, true), parked)
  assert.deepEqual(trailerSignals(true, {}, false, true), parked)
})

test('each turn signal interrupts braking only on its own side', () => {
  for (const signal of [1, -1]) {
    const lamps = (braking, blink) => trailerSignals(true, { braking, signal, blink }, false, true)
    const side = signal === 1 ? 'left' : 'right'
    const other = signal === 1 ? 'right' : 'left'
    assert.deepEqual(lamps(false, signal), { running: 1, [side]: 1, [other]: 0 })
    assert.deepEqual(lamps(true, signal), { running: 1, left: 1, right: 1 })
    assert.deepEqual(lamps(true, 0), { running: 1, [side]: 0, [other]: 1 })
  }
})

test('signed wheel travel drives trailer tires forward and backward, resetting on vehicle changes', () => {
  const motion = trailerMotion()
  const car = { wheelDistance: 10, distance: 50, yaw: 0 }
  const rest = { yaw: 0, distance: 0 }
  assert.deepEqual(motion(car), rest)
  car.wheelDistance += 4
  close(motion(car).distance, 4)
  car.wheelDistance -= 6
  close(motion(car).distance, -2)
  const next = { distance: 9, yaw: 0.4 }
  assert.deepEqual(motion(next), rest)
  next.distance += 1
  close(motion(next).distance, 1)
  next.distance += 20
  assert.deepEqual(motion(next), rest)
  next.yaw += 0.3
  assert.ok(motion(next).yaw < 0)
  assert.deepEqual(motion(null), rest)
  assert.deepEqual(motion(next), rest)
})

test('trailer yaw takes the shortest turn across the wrap and clamps in either direction', () => {
  for (const direction of [1, -1]) {
    const motion = trailerMotion()
    const car = { yaw: direction * (Math.PI - 0.01) }
    motion(car)
    car.yaw *= -1
    const turn = motion(car).yaw * direction
    assert.ok(turn < 0 && turn > -0.04)
    car.yaw += direction * 1.5
    assert.equal(motion(car).yaw, -direction)
  }
})

test('the door pans to the rear, rolls, then returns to the original camera on closing', () => {
  const { camera, audio, sounds } = garage()
  const origin = { ...camera }
  const door = trailerDoor(camera)
  door.toggle(false, audio)
  assert.equal(door.step(0.5, audio), true)
  assert.ok(door.focus > 0 && door.focus < 1)
  assert.ok(camera.azimuth < origin.azimuth)
  assert.equal(door.position, 0)
  assert.deepEqual(sounds, [['unlatch']])
  assert.equal(door.step(3, audio), false)
  assert.equal(door.focus, 1)
  assert.equal(door.position, 1)
  close(camera.azimuth, -Math.PI)
  close(camera.zoom, 1)
  assert.deepEqual(sounds, [['unlatch'], ['roll', 1.68], ['stop']])
  door.toggle(false, audio)
  assert.equal(door.step(3, audio), false)
  assert.equal(door.position, 0)
  assert.equal(door.focus, 0)
  assert.deepEqual(camera, origin)
  assert.deepEqual(sounds.slice(3).map(([cue]) => cue), ['roll', 'latch'])
})

test('reversing the door retraces its path and manual orbit keeps the camera', () => {
  const { camera, audio, sounds } = garage()
  const door = trailerDoor(camera)
  door.toggle(false, audio)
  door.step(1.5, audio)
  const partial = door.position
  assert.ok(partial > 0 && partial < 1)
  door.toggle(false, audio)
  assert.equal(door.position, partial)
  close(sounds.at(-1)[1], 0.58)
  door.step(0.25, audio)
  assert.ok(door.position < partial)
  door.toggle(false, audio)
  door.step(0.25, audio)
  close(door.position, partial)
  door.cancelLook()
  camera.azimuth = 0.7
  door.step(3, audio)
  assert.equal(camera.azimuth, 0.7)
  assert.equal(door.focus, 0)
  assert.equal(door.position, 1)
  assert.equal(door.busy, false)
})

test('camper close-ups blend directly and each opening reverses independently', () => {
  for (const firstSide of [true, false]) {
    const { camera, audio, sounds } = garage()
    const start = { ...camera }
    const door = trailerDoor(camera)
    const toggle = side => door.toggle(false, audio, true, side)
    toggle(firstSide)
    door.step(3, audio)
    const first = { ...camera }
    toggle(!firstSide)
    assert.deepEqual(camera, first)
    door.step(0.4, audio)
    close(door.focus + door.sideFocus, 1)
    assert.ok(door.focus > 0 && door.sideFocus > 0)
    door.step(0.85, audio)
    const opening = () => firstSide ? door.position : door.cabinPosition
    const partial = opening()
    assert.ok(partial > 0 && partial < 1)
    toggle(!firstSide)
    door.step(0.18, audio)
    assert.ok(opening() < partial)
    toggle(!firstSide)
    door.step(0.18, audio)
    close(opening(), partial)
    door.step(3, audio)
    assert.equal(door.cabinPosition + door.position, 2)
    toggle(!firstSide)
    door.step(3, audio)
    assert.deepEqual(camera, first)
    toggle(firstSide)
    door.step(3, audio)
    assert.deepEqual(camera, start)
    assert.ok(sounds.every(([event]) => ['latch', 'unlatch'].includes(event)))
    door.toggle(true, audio, true, true)
    door.toggle(true, audio, true)
    assert.equal(door.cabinPosition + door.position, 2)
    door.clear()
    assert.equal(door.busy || door.open || door.cabinOpen, false)
    assert.equal(door.focus + door.sideFocus + door.cabinPosition + door.position, 0)
  }
})

test('brake test runs for three seconds, cancels on a second tap and leaves an open door framed', () => {
  const { camera } = garage()
  const door = trailerDoor(camera)
  door.testBrakes()
  assert.equal(door.testing, true)
  assert.equal(camera.azimuth, 2.19)
  assert.equal(door.step(2.5), true)
  assert.equal(door.step(0.5), false)
  assert.equal(door.testing, false)
  door.toggle(true)
  const rear = { ...camera }
  door.testBrakes()
  assert.deepEqual(camera, rear)
  door.testBrakes()
  assert.equal(door.testing, false)
  door.testBrakes()
  door.clear()
  assert.equal(door.testing || door.open || door.busy, false)
  assert.equal(door.position, 0)
})

test('reduced motion opens and shuts the trailer door immediately and silently', () => {
  const { camera, audio, sounds } = garage()
  const door = trailerDoor(camera)
  for (const position of [1, 0]) {
    door.toggle(true, audio)
    assert.equal(door.position, position)
    assert.equal(door.busy, false)
    assert.equal(door.step(4, audio), false)
  }
  assert.deepEqual(sounds, [])
})

test('trailer fit and removal play one rolling sound each and reverse the hookup order', () => {
  const { camera, audio, sounds } = garage()
  const kit = trailSequence(camera)
  function toggle(rate) {
    kit.toggle('trailer', false)
    let frames = 0
    while (frames < 240 && kit.busy) {
      kit.step(0.05, false, audio)
      frames++
    }
    assert.equal(kit.busy, false)
    assert.ok(Math.abs(frames * 0.05 - 10.45 / rate) < 0.051)
    close(sounds.find(([cue]) => cue === 'slide')[1], 1.376 / rate)
    close(sounds.find(([cue]) => cue === 'wheels')[1], 3.36 / rate)
    return sounds.splice(0)
  }
  const fit = toggle(1.55)
  assert.equal(kit.pose.trailer, 1)
  assert.deepEqual(fit.map(([cue]) => cue), [
    'slide', 'pin', 'clip', 'wheels', 'couple', 'chains', 'plug',
  ])
  const remove = toggle(1.85)
  assert.equal(kit.pose, null)
  assert.deepEqual(remove.map(([cue]) => cue), [
    'unplug', 'chains', 'release', 'wheels', 'clip', 'pin', 'slide',
  ])
  assert.ok(remove[3][1] > 0 && remove[3][1] < fit[3][1])
})

test('instant trailer changes leave no pending sounds or camera movement', () => {
  const { camera, audio, sounds } = garage()
  const origin = { ...camera }
  const kit = trailSequence(camera)
  for (const installed of [true, false]) {
    kit.toggle('trailer', true)
    assert.equal(kit.busy, false)
    assert.equal(!!kit.config.trailer, installed)
    kit.step(12, false, audio)
  }
  assert.deepEqual(camera, origin)
  assert.deepEqual(sounds, [])
})
