import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createTrip, advance } from './trip.js'
import { createConditions, updateConditions } from './weather.js'
import { atmosphere } from './atmosphere.js'
import { makeRain } from './rain.js'

const local = (hour, minute = 0) => new Date(2026, 11, 20, hour, minute).getTime()

test('Device-local time distinguishes midnight, noon and both twilight periods', () => {
  const state = createConditions(local(0), 0)
  for (const [h, m, time, night, twilight] of [
    [0, 0, '12:00 AM', 1, 0],
    [5, 30, '5:30 AM', 1, 0],
    [6, 0, '6:00 AM', 0.5, 1],
    [6, 30, '6:30 AM', 0, 0],
    [12, 4, '12:04 PM', 0, 0],
    [17, 30, '5:30 PM', 0, 0],
    [18, 0, '6:00 PM', 0.5, 1],
    [18, 30, '6:30 PM', 1, 0],
    [23, 59, '11:59 PM', 1, 0],
    [0, 1, '12:01 AM', 1, 0],
  ]) {
    updateConditions(state, 1, local(h, m))
    assert.equal(state.localTime, time)
    assert.equal(state.morning, h < 12)
    assert.equal(state.night, night)
    assert.equal(state.twilight, twilight)
    assert.equal(state.weather, 'Clear')
  }
})

test('Fresh and reloaded drives rotate through dry skies before rain', async (t) => {
  const saved = new Map()
  const original = globalThis.window
  t.after(() => {
    if (original === undefined) delete globalThis.window
    else globalThis.window = original
  })
  globalThis.window = {
    localStorage: {
      getItem: (key) => saved.get(key) ?? null,
      setItem: (key, value) => saved.set(key, value),
    },
  }
  const starts = []
  for (let i = 0; i < 11; i++) {
    const weather = await import('./weather.js?reload=' + i)
    starts.push(weather.createConditions(local(12)).weather)
  }
  assert.deepEqual(starts.slice(0, 3), ['Clear', 'Partly cloudy', 'Overcast'])
  assert.equal(new Set(starts).size, 5)
  assert.equal(starts.filter((v) => v === 'Rain').length, 1)
  for (let i = 1; i < starts.length; i++) assert.notEqual(starts[i], starts[i - 1])
  globalThis.window = {
    get localStorage() {
      throw Error('Blocked')
    },
  }
  const blocked = await import('./weather.js?blocked')
  assert.equal(blocked.createConditions().weather, 'Clear')
  assert.equal(blocked.createConditions().weather, 'Partly cloudy')
})

test('Every forecast can start a drive and each change blends to a different one', () => {
  for (const [roll, expected] of [
    [0, 'Clear'],
    [0.48, 'Partly cloudy'],
    [0.72, 'Overcast'],
    [0.9, 'Rain'],
    [0.98, 'Fog'],
  ]) {
    const state = createConditions(local(12), roll)
    assert.equal(state.weather, expected)
    for (let i = 0; i < 24; i++) {
      const from = state.current,
        to = state.next,
        end = state.changeAt
      assert.notEqual(from.name, to.name)
      updateConditions(state, end - 14, local(12))
      assert.equal(state.weather, from.name)
      updateConditions(state, end - 7, local(12))
      for (const key of ['cloud', 'rain', 'mist'])
        assert.equal(state[key], (from[key] + to[key]) / 2)
      updateConditions(state, end, local(12))
      assert.equal(state.weather, to.name)
      assert.ok(state.changeAt - end >= 42 && state.changeAt - end <= 62)
      for (const key of ['cloud', 'rain', 'mist']) assert.equal(state[key], to[key])
    }
  }
})

test('Rain and cloud motion follow the trip across the exit and boulevard', () => {
  const rain = makeRain()
  const conditions = createConditions(local(13), 0.9)
  const start = conditions.cloudShift
  const d = { conditions, distance: 500, elapsed: 27, offset: -90, speed: 11, yaw: -0.42 }
  updateConditions(conditions, d.elapsed, local(13))
  assert.notEqual(conditions.cloudShift, start)
  rain.update(d, true)
  const { lane, lateral } = rain.mesh.material.uniforms
  assert.ok(rain.mesh.visible)
  assert.equal(lane.value, -90)
  assert.equal(lateral.value, d.speed * Math.tan(d.yaw))
  d.conditions = createConditions(local(13), 0)
  rain.update(d, true)
  assert.equal(rain.mesh.visible, false)
  rain.mesh.geometry.dispose()
  rain.mesh.material.dispose()
})

test('Pause freezes the simulation. Resuming samples clock changes without rerolling weather', (t) => {
  let now = local(13, 12)
  t.mock.method(Date, 'now', () => now)
  const d = createTrip()
  const initial = structuredClone(d.conditions)
  d.paused = true
  now = local(22, 38)
  advance(d, 10)
  assert.deepEqual(d.conditions, initial)
  d.paused = false
  advance(d, 1 / 60)
  assert.equal(d.conditions.localTime, '10:38 PM')
  assert.equal(d.conditions.night, 1)
  assert.equal(d.conditions.changeAt, initial.changeAt)
  assert.equal(d.conditions.weather, initial.weather)
})

test('Night lighting fades with the highway and restores the studio on Park', () => {
  const scene = new T.Scene(),
    outside = new T.Scene()
  const lights = [
    new T.DirectionalLight(),
    new T.DirectionalLight(),
    new T.HemisphereLight(),
    new T.DirectionalLight(),
  ]
  const sky = {
    userData: {
      update(c, fog) {
        assert.ok(fog.isColor)
      },
    },
  }
  const environment = atmosphere(outside, sky, [45])
  const d = { distance: 45, conditions: createConditions(local(0), 0.77) }
  environment.update(d.conditions)
  const dark = outside.environmentIntensity
  environment.vehicle(scene, ...lights, d, 1)
  assert.ok(scene.environmentIntensity < 0.4)
  const pool = lights[0].intensity
  d.distance += 20
  environment.vehicle(scene, ...lights, d, 1)
  assert.ok(lights[0].intensity < pool)
  environment.vehicle(scene, ...lights, null, 0)
  assert.equal(scene.environmentIntensity, 0.81)
  assert.equal(lights[0].color.getHex(), 0xfffcf8)
  assert.equal(lights[1].color.getHex(), 0xf7f9ff)
  assert.deepEqual(
    lights.slice(0, 3).map((l) => l.intensity),
    [0.89, 0.82, 0.51],
  )
  environment.update(createConditions(local(12), 0.1))
  assert.ok(outside.environmentIntensity > dark)
})
