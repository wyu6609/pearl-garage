import { duration } from './timeline.js'
import { garageBase } from '../routes.js'

// Use the narration as the master clock, even while muted. If a browser
// blocks audio, continue the same 3D timeline from the last good frame.
export function playback(audio, report) {
  let seconds = 0, playing = false, silent = false, pending = false
  let previous = 0, attempt = 0, stallTimer
  let events
  const listen = (name, handler) => audio.addEventListener(name, handler, { signal: events.signal })
  const notify = () => report({ playing, silent, pending, muted: audio.muted })
  function fallback() {
    if (silent || events.signal.aborted) return
    attempt++
    clearTimeout(stallTimer)
    silent = true
    pending = false
    audio.pause()
    previous = performance.now()
    notify()
  }
  function waiting() {
    if (silent || !playing || pending) return
    pending = true
    stallTimer = setTimeout(fallback, 5500)
    notify()
  }
  function ready() {
    clearTimeout(stallTimer)
    pending = false
    notify()
  }
  function start() {
    const request = ++attempt
    waiting()
    audio.play().catch(() => {
      if (request === attempt) fallback()
    })
  }
  function play(active) {
    if (!events || events.signal.aborted) {
      events = new AbortController()
      listen('playing', ready)
      listen('waiting', waiting)
      listen('error', fallback)
      listen('ended', () => { if (!silent) seek(duration) })
    }
    playing = active
    previous = performance.now()
    if (!playing) {
      attempt++
      audio.pause()
      ready()
      return
    }
    if (seconds >= duration) seek(0)
    if (!silent) start()
    notify()
  }
  function seek(time) {
    seconds = Math.max(0, Math.min(duration, time))
    previous = performance.now()
    if (seconds === duration) play(false)
    if (!silent) audio.currentTime = seconds
    return seconds
  }
  function tick(now) {
    if (playing) {
      if (silent) seconds += Math.max(0, now - previous) / 1000
      else if (!pending && !audio.seeking) seconds = audio.currentTime
      previous = now
      if (seconds >= duration) seek(duration)
    }
    return seconds
  }
  function language(id) {
    attempt++
    audio.pause()
    silent = false
    ready()
    audio.src = garageBase + 'audio/tour/' + id + '.mp3'
    audio.currentTime = seconds
    if (playing) start()
    notify()
  }
  function toggleMute() {
    if (silent) {
      silent = audio.muted = false
      audio.load()
      audio.currentTime = seconds
      if (playing) start()
    } else audio.muted = !audio.muted
    notify()
  }
  return {
    tick, seek, language, toggleMute, play,
    get playing() { return playing },
    get seconds() { return seconds },
    dispose() {
      attempt++
      clearTimeout(stallTimer)
      events?.abort()
      audio.pause()
    },
  }
}
