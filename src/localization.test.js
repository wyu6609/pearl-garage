import assert from 'node:assert/strict'
import test from 'node:test'
import { localization, validLanguage } from './localization.js'
import { garageStrings } from './garageStrings.js'
import { overviewStrings } from './overviewStrings.js'
import { recordStrings } from './recordStrings.js'
import { viewerStrings } from './viewerStrings.js'
import { animationLanguage, animationRoute, captionLanguage, tourNames } from './routes.js'
import { persist, read } from './storage.js'

const dictionaries = { garageStrings, overviewStrings, recordStrings, viewerStrings }
const tracks = Object.keys(tourNames)
const written = [...new Set(tracks.map(captionLanguage))].filter(code => code !== 'en')
const fields = text => [...new Set(text.match(/\{\w+\}/g))].sort()

test('each garage dictionary supplies complete labels with matching placeholders', () => {
  const languages = written.map(localization)
  const english = localization('en')
  const seen = new Set()
  let total = 0
  for (const [name, dictionary] of Object.entries(dictionaries)) {
    const entries = Object.entries(dictionary)
    assert.ok(entries.length, name)
    total += entries.length
    for (const [key, row] of entries) {
      assert.ok(!seen.has(key), 'Duplicate translation for ' + key)
      seen.add(key)
      assert.equal(english.t(key), key)
      assert.ok(Array.isArray(row), key)
      assert.equal(row.length, languages.length, key)
      for (const [i, value] of row.entries()) {
        const context = name + ' / ' + written[i] + ' / ' + key
        assert.ok(typeof value === 'string' && value.trim(), context)
        assert.deepEqual(fields(value), fields(key), context)
        assert.equal(languages[i].t(key), value, context)
      }
    }
  }
  assert.equal(seen.size, total)
})

test('the written locale formats dates while the original narration track survives navigation', () => {
  const expected = { en: 'en-US', cmn: 'zh-Hans', zh: 'zh-Hans', hi: 'hi-IN', 'bn-BD': 'bn-BD' }
  const when = new Date(2026, 9, 14, 12)
  for (const track of tracks) {
    const language = localization(track)
    assert.equal(language.track, track)
    assert.equal(animationLanguage(animationRoute(language.track)), track)
    if (Object.hasOwn(expected, track)) assert.equal(language.locale, expected[track])
    const date = when.toLocaleDateString(language.locale, { dateStyle: 'medium' })
    assert.ok(language.t('Est. {date}', { date }).includes(date))
  }
  const mandarin = localization('cmn'), cantonese = localization('zh')
  assert.notEqual(mandarin.track, cantonese.track)
  assert.equal(mandarin.locale, cantonese.locale)
  for (const dictionary of Object.values(dictionaries)) {
    for (const key of Object.keys(dictionary)) assert.equal(mandarin.t(key), cantonese.t(key))
  }
  assert.equal(mandarin.t('Odometer'), '总里程')
  assert.equal(localization('hi').t('Odometer'), 'ओडोमीटर')
  assert.equal(localization('bn-BD').t('Odometer'), 'ওডোমিটার')
})

test('unsupported stored languages fall back to English and non-UI content stays intact', () => {
  for (const invalid of [undefined, null, false, 0, ['hi'], {}, '', 'not-a-track', 'constructor', '__proto__']) {
    assert.equal(validLanguage(invalid), 'en')
    assert.equal(localization(invalid).t('Odometer'), 'Odometer')
  }
  const item = { title: 'Pearl', cost: 0 }
  for (const track of tracks) {
    const { t } = localization(track)
    for (const value of [item, null, 0, false, 'Toyota A25A-FXS', 'toString', '__proto__']) {
      assert.equal(t(value), value)
    }
    assert.equal(t('{n} mi left', { n: 0 }), t('{n} mi left').replace('{n}', '0'))
    assert.equal(t('{n} mi left', {}), t('{n} mi left'))
    assert.equal(t('{name} / {ref}', { name: '$& {ref}' }), '$& {ref} / {ref}')
  }
})

test('language persists independently of mileage and recovers from bad or blocked storage', t => {
  // Avoid touching the host's storage, including Node's optional Web Storage accessor.
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const data = new Map()
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  const reload = () => validLanguage(read('language', 'en'))
  assert.equal(reload(), 'en')
  assert.ok(persist('odo', { miles: 59000 }))
  for (const id of tracks) {
    assert.ok(persist('language', id))
    assert.equal(reload(), id)
  }
  assert.equal(data.size, 2)
  assert.ok([...data.keys()].every(key => typeof key === 'string' && key.length))
  assert.deepEqual(read('odo', null), { miles: 59000 })
  assert.ok(persist('language', 'bad-language'))
  assert.equal(reload(), 'en')
  storage.getItem = () => '{invalid JSON'
  assert.equal(reload(), 'en')
  storage.getItem = storage.setItem = () => { throw new Error('Storage blocked') }
  assert.equal(persist('language', 'cmn'), false)
  assert.equal(reload(), 'en')
})
