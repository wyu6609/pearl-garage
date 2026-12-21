import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizePaint, ORIGINAL_PAINT, paintIsLight, paintName, paintRGB, paints, parsePaint, withChannel } from './paint.js'

test('the palette uses distinct six-digit sRGB colors and names', () => {
  assert.equal(new Set(paints.map(([hex]) => hex)).size, paints.length)
  for (const [hex, name] of paints) {
    assert.equal(parsePaint(hex), hex)
    assert.equal(paintName(hex), name)
  }
  assert.equal(paintName('#37afe6'), 'Custom color')
  assert.equal(paintName('#37afe6', '#37AFE6'), '#37AFE6')
  assert.equal(paintIsLight(ORIGINAL_PAINT), true)
  assert.equal(paintIsLight('#0000ff'), false)
  assert.equal(paintIsLight('#00ff00'), true)
})

test('partial or malformed input never becomes a persisted CSS color', () => {
  assert.equal(parsePaint('  #37AFE6 '), '#37afe6')
  assert.equal(parsePaint('00aF97'), '#00af97')
  for (const value of [undefined, null, 0, {}, ['123456'], '', '#000', '#12345g', '#12345600', 'red', 'var(--x)']) {
    assert.equal(parsePaint(value), null)
    assert.equal(normalizePaint(value), ORIGINAL_PAINT)
  }
})

test('every byte round-trips independently with leading zeros and channel limits', () => {
  const base = '#37afe6'
  for (const index of [0, 1, 2]) {
    for (let byte = 0; byte <= 255; byte++) {
      const expected = [55, 175, 230]
      expected[index] = byte
      assert.deepEqual(paintRGB(withChannel(base, index, byte)), expected)
    }
  }
  assert.equal(withChannel(base, 0, -1), '#00afe6')
  assert.equal(withChannel(base, 1, 300), '#37ffe6')
})
