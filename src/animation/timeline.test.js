import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import { chapters, duration, parseCaptions, shotAt, shots } from './timeline.js'
import { playback } from './playback.js'
import { translations } from './translations.js'
import { captionLanguage, tourNames } from '../routes.js'

test('each translation has matching chapter titles, shot descriptions and shaft labels', () => {
  for (const lang of Object.keys(tourNames)) {
    if (lang === 'en') continue
    const copy = translations[captionLanguage(lang)]
    assert.equal(copy.chapters.length, chapters.length)
    assert.equal(copy.shots.length, shots.length)
    assert.ok(copy.shots.every(([title, why]) => title && why))
    assert.ok(copy.labels['Input shaft'])
  }
})

test('the nine chapters cover every camera cut, including a direct seek to the final frame', () => {
  assert.equal(chapters.length, 9)
  assert.equal(shots.length, 29)
  assert.equal(shotAt(18).cue.view, 'shaft')
  assert.equal(shotAt(20.8).cue.view, 'split')
  assert.equal(shots[0].start, 0)
  for (const [i, [start]] of chapters.entries()) {
    const cut = shotAt(start)
    assert.equal(cut.cue.start, start)
    assert.equal(cut.chapter, i)
  }
  for (const [i, shot] of shots.entries()) {
    assert.equal(shotAt(shot.start).index, i)
    if (i > 0) assert.equal(shotAt(shot.start - .001).index, i - 1)
    assert.ok(shot.why && shot.title)
  }
  for (let frame = 0; frame <= duration * 30; frame++) {
    const { spread, yaw, pitch } = shotAt(frame / 30)
    assert.ok(spread >= 0 && spread <= 1 && Number.isFinite(yaw + pitch))
  }
  assert.equal(shotAt(duration).spread, 0)
  assert.equal(shotAt(10.99).spread, 1)
  assert.equal(shotAt(132).cue.view, 'regen')
})

for (const lang of Object.keys(tourNames)) {
  test(lang + ' narration and captions cover the full timeline', () => {
    const textLang = captionLanguage(lang)
    const cues = parseCaptions(readFileSync(new URL('./' + textLang + '.srt', import.meta.url), 'utf8'))
    const { size } = statSync(new URL('../../public/audio/tour/' + lang + '.mp3', import.meta.url))
    assert.ok(Math.abs(size / 8000 - duration) < .2)
    assert.equal(cues.length, textLang === 'zh' ? 37 : 53)
    assert.ok(cues[0].start < 1 && cues.at(-1).end > duration - 2)
    for (const [i, cue] of cues.entries()) {
      assert.ok(cue.text.trim())
      assert.ok(cue.start >= (cues[i - 1]?.end ?? 0), 'cue ' + i)
      assert.ok(cue.start < cue.end && cue.end <= duration)
    }
  })
}

function mockTrack() {
  const audio = new EventTarget()
  audio.currentTime = 0
  audio.muted = false
  audio.play = async () => { audio.dispatchEvent(new Event('playing')) }
  audio.pause = () => {}
  audio.load = () => {}
  const state = {}
  const player = playback(audio, update => Object.assign(state, update))
  return { player, audio, state }
}
test('narration owns the playhead through pause, mute, language changes, buffering and replay', () => {
  const { player, audio, state } = mockTrack()
  player.play(true)
  audio.currentTime = 15
  assert.equal(player.tick(42000), 15)
  audio.dispatchEvent(new Event('waiting'))
  assert.ok(state.pending)
  assert.equal(player.tick(52000), 15)
  audio.dispatchEvent(new Event('playing'))
  player.play(false)
  player.seek(130)
  player.toggleMute()
  player.language('zh')
  assert.ok(state.muted && !state.playing && !state.pending)
  assert.ok(audio.src.endsWith('audio/tour/zh.mp3'))
  assert.equal(audio.currentTime, 130)
  player.play(true)
  player.language('cmn')
  assert.ok(state.muted && state.playing && !state.pending)
  assert.ok(audio.src.endsWith('audio/tour/cmn.mp3'))
  assert.equal(audio.currentTime, 130)
  audio.dispatchEvent(new Event('ended'))
  assert.equal(player.tick(54000), duration)
  assert.equal(state.playing, false)
  player.play(true)
  assert.equal(player.tick(56000), 0)
  player.dispose()
  audio.dispatchEvent(new Event('error'))
  assert.equal(state.silent, false)
})

test('blocked narration preserves seeking and silent playback, with an explicit retry', async () => {
  const { player, audio, state } = mockTrack()
  const ok = audio.play
  audio.play = () => Promise.reject(new Error('blocked'))
  player.seek(98)
  player.play(true)
  await Promise.resolve()
  assert.ok(state.silent && state.playing && !state.pending)
  assert.ok(player.tick(performance.now() + 1000) >= 99)
  audio.play = ok
  player.toggleMute()
  assert.equal(state.silent, false)
  assert.equal(audio.currentTime, player.seconds)
  player.dispose()
})
