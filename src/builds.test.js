import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildName, buildPresets, createBuildStore, editSaved, normalizeBuild, readLibrary,
} from './builds.js'
import { ORIGINAL_PAINT } from './paint.js'

test('older and malformed colors restore Pearl while custom colors distinguish matching hardware', () => {
  const library = readLibrary({
    current: { paint: '37AFE6' },
    saved: [
      { name: 'Original', build: {} },
      { name: 'Trailer', build: { hitch: 'trailer', paint: '#ff' } },
    ],
  })
  assert.equal(library.current.paint, '#37afe6')
  assert.equal(buildName(library), 'Custom')
  assert.equal(library.saved[0].build.paint, ORIGINAL_PAINT)
  assert.equal(library.saved[1].build.paint, ORIGINAL_PAINT)
  assert.equal(library.saved[1].build.hitch, 'trailer')
  const saved = editSaved(library, { action: 'save', name: 'Lagoon' }).saved
  assert.equal(buildName({ ...library, saved }), 'Lagoon')
})

test('only supported hardware and compatible combinations are restored', () => {
  const stock = normalizeBuild()
  assert.equal(stock.spoiler, false)
  assert.deepEqual(normalizeBuild({ hitch: 'bad', roof: [], stowedBikes: true, lit: false,
    wheels: 'yes', plate: 'private', camera: {} }), stock)
  assert.deepEqual(normalizeBuild({ sport: true, wheels: true }), { ...stock, sport: true })
  assert.deepEqual(normalizeBuild({ ditch: true, lit: false }), { ...stock, ditch: true, lit: false })
  for (const { name, build } of buildPresets) {
    assert.equal(buildName(readLibrary({ current: build })), name)
  }
  assert.equal(buildName(readLibrary(null)), 'Original Pearl')
  assert.equal(buildName(readLibrary({ current: { spoiler: true } })), 'Custom')
})

test('malformed storage does not prevent loading the garage or other valid builds', () => {
  assert.deepEqual(readLibrary({ saved: 'bad', instant: 1 }), readLibrary(null))
  const saved = [null, {}, { name: ' ', build: {} }, { name: 'Bad', build: [] },
    { name: 'Very'.repeat(15), build: {} }, { name: '  Night   ride  ', build: { roof: 'box' } },
    { name: 'night RIDE', build: {} }]
  assert.deepEqual(readLibrary({ saved }).saved, [
    { name: 'Night ride', build: normalizeBuild({ roof: 'box' }) },
  ])
})

test('the current build, named copy and instant preference survive independent reloads', () => {
  let data
  const reload = () => createBuildStore(
    () => data && JSON.parse(data),
    (key, library) => {
      assert.equal(key, 'builds')
      data = JSON.stringify(library)
      return true
    },
  )
  const store = reload()
  const current = normalizeBuild({ paint: '#005bd6', hitch: 'spare', stowedBikes: true, spoiler: false, roof: 'rack', lit: false })
  const first = store.save({ current })
  store.save(editSaved(first, { action: 'save', name: 'Trail' }))
  store.save({ instant: true })
  assert.deepEqual(reload().open(), { current, saved: [{ name: 'Trail', build: current }], instant: true })
  reload().save({ current: normalizeBuild() })
  const second = reload().open()
  assert.deepEqual(second.current, normalizeBuild())
  assert.deepEqual(second.saved[0].build, current)
  assert.equal(second.instant, true)
})

test('rename and duplicate retain hardware, replace updates only its target, delete leaves the car alone', () => {
  const library = readLibrary({ saved: [{ name: 'First', build: { roof: 'tent' } }] })
  const edit = (action, target, name) => {
    const result = editSaved(library, { action, target, name })
    if (result.saved) library.saved = result.saved
    return result.error
  }
  assert.ok(edit('save', null, '  FIRST '))
  assert.ok(edit('save', null, '     '))
  assert.ok(edit('rename', 'Missing', 'New'))
  assert.ok(edit('duplicate', 'First', 'first'))
  assert.equal(edit('duplicate', 'First', 'Second'), undefined)
  assert.equal(edit('rename', 'First', 'New'), undefined)
  assert.ok(edit('rename', 'New', 'second'))
  assert.equal(edit('replace', 'Second'), undefined)
  assert.deepEqual(library.saved.map(({ name, build }) => [name, build.roof]), [
    ['Second', 'none'], ['New', 'tent'],
  ])
  assert.equal(edit('delete', 'Second'), undefined)
  assert.equal(library.saved.length, 1)
  assert.deepEqual(library.current, normalizeBuild())
})

test('instant installs starts off even with reduced motion and honors only a saved boolean', (t) => {
  const original = globalThis.matchMedia
  globalThis.matchMedia = () => ({ matches: true })
  t.after(() => {
    if (original) globalThis.matchMedia = original
    else delete globalThis.matchMedia
  })
  for (const raw of [null, {}, { current: { sport: true } }, { instant: 'true' }, { instant: false }]) {
    assert.equal(createBuildStore(() => raw).open().instant, false)
  }
  assert.equal(createBuildStore(() => ({ instant: true })).open().instant, true)
})

test('storage failure preserves the live session and displays a temporary-save warning', () => {
  let fail = true
  let stored
  const store = createBuildStore(() => stored, (_, value) => {
    if (fail) return false
    stored = value
    return true
  })
  const current = normalizeBuild({ sport: true })
  assert.equal(store.save({ current }).temporary, true)
  assert.deepEqual(store.open().current, current)
  fail = false
  store.save({ instant: true })
  assert.deepEqual(store.open(), { current, instant: true, saved: [] })
})
