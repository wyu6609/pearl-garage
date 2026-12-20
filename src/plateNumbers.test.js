import test from 'node:test'
import assert from 'node:assert/strict'
import { plateStates, randomPlate } from './plateNumbers.js'

test('passenger plates respect state-specific serial positions and ranges', () => {
  const cases = {
    NJ: [
      ['T10AAA', 'X99ZTX'],
      ['A09BCD', 'A10TAA', 'A10XAA', 'A10AQB', 'O10ABC'],
    ],
    NY: [
      ['ABC1234', 'KAA1000'],
      ['ABC0999', 'KIO1000', 'BQQ8888', 'KAA-1234'],
    ],
    DE: [
      ['10000', '123456'],
      ['9999', '000123', '01234', 'C12345', '1234567'],
    ],
    CA: [
      ['001AAA1', '123BOB5', '999ZZZ9'],
      ['000AAA1', '123IAB1', '123AAQ1', '123ABC0'],
    ],
  }
  for (const [state, [valid, invalid]] of Object.entries(cases)) {
    const { pattern, example } = plateStates[state]
    for (const serial of [...valid, example]) assert.match(serial, pattern)
    for (const serial of invalid) assert.doesNotMatch(serial, pattern)
  }
})

test('generated plates fit every state, including both ends of the random range', () => {
  let seed = 42
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const [state, { pattern }] of Object.entries(plateStates)) {
    for (const n of [0, 1 - Number.EPSILON])
      assert.match(
        randomPlate(state, () => n),
        pattern,
      )
    const samples = new Set(Array.from({ length: 500 }, () => randomPlate(state, random)))
    assert.ok(samples.size > 450)
    for (const serial of samples) assert.match(serial, pattern)
  }
  assert.equal(
    randomPlate('CA', () => 0),
    '001AAA1',
  )
  assert.throws(() => randomPlate('XX'), RangeError)
})
