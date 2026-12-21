import test from 'node:test'
import assert from 'node:assert/strict'
import { impactSound } from './impactSound.js'

const rate = 24000
const context = {
  sampleRate: 48000,
  createBuffer(channels, frames, frequency) {
    assert.equal(channels, 1)
    assert.equal(frequency, rate)
    const samples = new Float32Array(frames)
    return { getChannelData: () => samples }
  },
}

function render(kind, speed, hit, cabin = false) {
  let seed = 357
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const { buffer, pan } = impactSound(context, kind, speed, cabin, hit, random)
  const data = buffer.getChannelData(0)
  assert.equal(data[0], 0)
  assert.ok(data.at(-1) === 0)
  assert.ok(data.every((v) => Number.isFinite(v) && Math.abs(v) < 1))
  function rms(start, end) {
    const samples = data.slice(Math.round(start * rate), Math.round(end * rate))
    return Math.sqrt(samples.reduce((acc, x) => acc + x * x, 0) / samples.length)
  }
  return { rms, pan, data }
}

test('a square hit loads the body, while glancing contact extends the scrape', () => {
  const tap = render('car', 0.8)
  const hard = render('car', 15)
  const slide = render('car', 0.8, { tangentialSpeed: 15, localZ: -0.82, barrier: true })
  assert.ok(hard.rms(0, 0.2) > 2 * tap.rms(0, 0.2))
  assert.ok(hard.rms(0.15, 0.23) > 3 * tap.rms(0.15, 0.23))
  assert.ok(slide.rms(0.29, 0.39) > 10 * tap.rms(0.29, 0.39))
  assert.ok(slide.pan > 0)
})

test('the cabin softens treble, volume and pan for the same contact', () => {
  const hit = { localZ: 0.93, side: true }
  const outside = render('car', 13, hit)
  const inside = render('car', 13, hit, true)
  const edges = ({ data }) =>
    data.reduce((sum, x, i) => sum + Math.abs(x - (data[i - 1] ?? 0)), 0)
  assert.ok(inside.pan < 0 && outside.pan < inside.pan)
  assert.ok(inside.rms(0, 0.25) < outside.rms(0, 0.25))
  assert.ok(edges(inside) < edges(outside) * 0.5)
})

test('trim snaps once, then clatters on the two contact frames after drawing delay', () => {
  const hit = { part: 'rearBumperValance', landAfter: 0.36, reboundAfter: 0.57, age: 0.03 }
  const { rms } = render('trim', 11, hit)
  assert.ok(rms(0, 0.03) > 0.01)
  assert.equal(rms(0.15, 0.33), 0)
  assert.ok(rms(0.33, 0.36) > 0.02)
  assert.ok(rms(0.54, 0.57) > 0.009)
  assert.ok(rms(0.54, 0.57) < rms(0.33, 0.36))
})

test('hollow cones settle at the animation timing, including the second bounce', () => {
  for (const speed of [1, 9, 16]) {
    const { rms } = render('cone', speed)
    const fall = 0.42 + 0.28 * Math.min(speed / 15, 1)
    assert.ok(rms(0, 0.04) > 0.01)
    assert.equal(rms(0.22, 0.72 * fall), 0)
    assert.ok(rms(0.72 * fall, 0.72 * fall + 0.04) > 0.01)
    assert.ok(rms(fall, fall + 0.04) > 0.005)
  }
})
