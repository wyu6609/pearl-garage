import assert from 'node:assert/strict'
import test from 'node:test'
import { applyBuild, canToggleAccessoryPanel, captureBuild, isInstalling, skipInstall } from './buildMounts.js'
import { buildPresets, normalizeBuild, readLibrary } from './builds.js'
import { aboardAt, bikeOuting } from './ride.js'
import { roofDuration, roofSequence } from './roofKit.js'
import { trailSequence } from './trailKit.js'

function garage() {
  const camera = { azimuth: 0.6, elevation: 0.17, zoom: 1.2 }
  const carrier = bikeOuting(camera)
  const roof = roofSequence(camera)
  return [trailSequence(camera, carrier, roof), carrier, roof, camera]
}

test('Accessories permits six hinges and reserves only those needed for fitting', () => {
  const [trail, carrier] = garage()
  const keys = ['hood', 'hatch', 'frontRight', 'rearRight', 'frontLeft', 'rearLeft']
  const hits = [...keys, 'plate', 'trailerDoor', 'lampLeft', 'lampRight', null]
  const available = () => hits.filter(key => canToggleAccessoryPanel(key, trail, carrier))
  assert.deepEqual(available(), keys)
  trail.toggle('grille', false)
  assert.deepEqual(available(), keys.slice(1))
  trail.finish()
  trail.toggle('ditch', false)
  assert.deepEqual(available(), keys.slice(1))
  trail.finish()
  trail.toggle('carrier', false)
  assert.deepEqual(available(), keys.filter(key => key !== 'hatch'))
  trail.finish()
  assert.deepEqual(available(), keys)
  trail.toggle('carrier', true)
  carrier.toggle(false)
  assert.deepEqual(available(), ['hood', 'frontLeft', 'rearLeft'])
  carrier.finish()
  assert.deepEqual(available(), keys)
  trail.toggle('sport', false)
  assert.deepEqual(available(), keys)
})

test('a fresh garage hides the spoiler until fitted and Original Pearl removes it again', () => {
  const mounts = garage()
  const [trail] = mounts
  applyBuild(readLibrary(null).current, ...mounts)
  assert.equal(trail.pose.spoiler, 0)
  assert.equal(isInstalling(...mounts), false)
  trail.toggle('spoiler', true)
  const current = captureBuild(...mounts)
  assert.equal(current.spoiler, true)
  applyBuild(readLibrary({ current }).current, ...mounts)
  assert.equal(trail.config.spoiler, true)
  applyBuild(buildPresets[0].build, ...mounts)
  assert.equal(trail.pose.spoiler, 0)
})

test('changing parts keeps the selected paint throughout a fitting', () => {
  const [trail, carrier, roof] = garage()
  const paint = '#37afe6'
  applyBuild(normalizeBuild({ paint }), trail, carrier, roof)
  trail.toggle('sport', false)
  const target = normalizeBuild({ paint, sport: true })
  assert.deepEqual(captureBuild(trail, carrier, roof, paint), target)
  skipInstall(trail, carrier, roof)
  assert.deepEqual(captureBuild(trail, carrier, roof, paint), target)
})

test('loading presets replaces moving hardware without starting playback or moving the camera', () => {
  const mounts = garage()
  const [trail, carrier, roof, camera] = mounts
  for (const { build } of buildPresets) {
    trail.toggle('sport', false)
    trail.step(2)
    const before = { ...camera }
    applyBuild(build, ...mounts)
    assert.deepEqual(captureBuild(...mounts), build)
    assert.equal(isInstalling(...mounts), false)
    assert.equal(carrier.passenger, build.hitch === 'bikes' ? aboardAt : 0)
    assert.equal(roof.time, build.roof === 'tent' ? roofDuration : 0)
    assert.equal(trail.pose?.shot ?? null, null)
    assert.deepEqual(camera, before)
  }
})

test('snapshots follow the intended wheel package even mid-swap or on reversal', () => {
  const mounts = garage()
  const [trail] = mounts
  const sport = normalizeBuild({ spoiler: false, sport: true, ditch: true, lit: false })
  applyBuild(sport, ...mounts)
  trail.toggle('wheels', false)
  trail.step(1)
  assert.equal(isInstalling(...mounts), true)
  assert.deepEqual(captureBuild(...mounts), { ...sport, sport: false, wheels: true })
  trail.toggle('wheels', false)
  skipInstall(...mounts)
  assert.deepEqual(captureBuild(...mounts), sport)
  assert.equal(trail.pose.spoiler, 0)
  assert.equal(trail.pose.drop, 1)
  assert.equal(trail.pose.lit, false)
  trail.toggle('ditch', true)
  const noLights = captureBuild(...mounts)
  assert.equal(noLights.lit, true)
  applyBuild(noLights, ...mounts)
  trail.toggle('roof', true)
  assert.equal(trail.pose.lit, true)
})

test('queued replacements survive a skip or reload without resurrecting old roof gear', () => {
  for (const [next, roof, hitch] of [
    ['tent', 'tent', 'spare'],
    ['box', 'box', 'spare'],
    ['bike', 'rack', 'bikes'],
  ]) {
    const mounts = garage()
    const [trail, carrier, bars] = mounts
    applyBuild({ roof: 'rack', hitch: 'spare', stowedBikes: true, lit: false }, ...mounts)
    trail.toggle(next === 'bike' ? 'carrier' : 'roof', false, next)
    trail.step(0.3)
    const saved = captureBuild(...mounts)
    assert.deepEqual(saved, normalizeBuild({ roof, hitch, stowedBikes: true, lit: false }))
    skipInstall(...mounts)
    assert.equal(isInstalling(...mounts), false)
    assert.deepEqual(captureBuild(...mounts), saved)
    applyBuild(saved, ...mounts)
    assert.deepEqual(captureBuild(...mounts), saved)
    if (roof === 'tent') bars.removeTent(true)
    else if (roof === 'box') bars.toggle(true)
    else trail.toggle('roof', true)
    assert.equal(captureBuild(...mounts).roof, 'none')
    if (hitch === 'spare') {
      trail.toggle('carrier', false)
      assert.equal(captureBuild(...mounts).hitch, 'bikes')
      skipInstall(...mounts)
    }
    assert.equal(carrier.passenger, aboardAt)
    carrier.toggle(false)
    assert.equal(captureBuild(...mounts).hitch, 'none')
    skipInstall(...mounts)
    assert.equal(carrier.passenger, 0)
    assert.equal(carrier.time, 0)
  }
})

test('skip settles mounts while leaving deliberate lid and tent actions alone', () => {
  const mounts = garage()
  const [, carrier, roof] = mounts
  roof.toggle(false)
  assert.equal(isInstalling(...mounts), true)
  skipInstall(...mounts)
  roof.toggleLid(true)
  carrier.toggle(false)
  skipInstall(...mounts)
  assert.equal(roof.lid, 1)
  roof.toggleTent(false)
  assert.equal(isInstalling(...mounts), true)
  skipInstall(...mounts)
  assert.equal(roof.kind, 'tent')
  assert.equal(roof.deploy, 0)
  roof.toggleTent(false)
  assert.equal(isInstalling(...mounts), false)
  skipInstall(...mounts)
  assert.equal(roof.busy, true)
  roof.step(10)
  assert.equal(roof.deploy, 1)
  roof.removeTent(false)
  assert.equal(isInstalling(...mounts), true)
  skipInstall(...mounts)
  assert.equal(roof.time, 0)
  assert.equal(roof.busy, false)
})
