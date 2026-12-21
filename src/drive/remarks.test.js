import test from 'node:test'
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { highwayRate } from './entrance.js'
import { newConversation, syncRemarks, updateRemarks } from './remarks.js'

test('Drive preloads the voice tracks and resumes a muted caption at the correct syllable', () => {
  const drive = { chat: newConversation(), elapsed: 17, mph: 60, conditions: { rain: 0 } }
  const clips = []
  const audio = {
    prepareRemarks(tracks) {
      assert.ok(tracks.size > 0)
      for (const id of tracks) {
        const file = new URL('../../public/audio/remarks-' + id + '.mp3', import.meta.url)
        assert.ok(statSync(file).size > 0)
      }
    },
    remark: (line, at) => clips.push([line, at]),
  }
  syncRemarks(drive, audio)
  assert.equal(clips.length, 0)
  updateRemarks(drive, null)
  assert.ok(drive.remark.text)
  drive.elapsed += 0.6 * highwayRate
  syncRemarks(drive, audio)
  assert.equal(clips.length, 1)
  assert.equal(clips[0][0], drive.remark)
  assert.ok(Math.abs(clips[0][1] - 0.6) < 1e-6)
})

test('Nearby drivers and replies have separate, non-overlapping voiced cues', (t) => {
  t.mock.method(Math, 'random', () => 0)
  const drive = {
    chat: { ...newConversation(), neighbor: true },
    elapsed: 17,
    mph: 35,
    yaw: 0,
    offset: 0,
    spots: [{ x: 0, y: 0, z: 3, speed: 12, yaw: 0, kind: 'car', style: 0 }],
  }
  const clips = []
  const audio = {
    endRemark: () => clips.push(null),
    remark: (line) => {
      assert.ok(line.duration > 0 && line.offset >= 0 && line.track)
      assert.ok(line.until - line.start > line.duration * highwayRate)
      clips.push(line)
    },
  }
  updateRemarks(drive, audio)
  assert.equal(clips[0].speaker, 'Other driver')
  assert.ok(clips[0].pan < 0)
  drive.elapsed = drive.chat.next
  updateRemarks(drive, audio)
  assert.equal(clips[1], null)
  assert.equal(clips[2].speaker, 'Driver')
  assert.equal(clips[2].pan, 0)
  assert.ok(clips[2].start > clips[0].until)
  drive.spots[0].style = 12
  drive.chat.neighbor = true
  drive.elapsed = drive.chat.next
  updateRemarks(drive, audio)
  assert.equal(clips[3], null)
  assert.equal(clips[4].speaker, 'Cab driver')
  assert.equal(new Set(clips.filter(Boolean).map((l) => l.track + '/' + l.offset)).size, 3)
})
