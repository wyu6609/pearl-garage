import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')

test('share metadata favors compact icon-based previews', () => {
  assert.doesNotMatch(html, /(?:property|name)="(?:og|twitter):image(?::[^"]*)?"/)
  assert.match(html, /name="twitter:card" content="summary"/)
  assert.match(html, /rel="apple-touch-icon" sizes="180x180" href="\/icons\/pearl-180\.png[^"]*"/)
  const icon = readFileSync(new URL('../public/icons/pearl-180.png', import.meta.url))
  assert.equal(icon.readUInt32BE(16), 180)
  assert.equal(icon.readUInt32BE(20), 180)
  assert.match(html, /property="og:title"/)
  assert.match(html, /property="og:description"/)
  assert.match(html, /property="og:url"/)
})
