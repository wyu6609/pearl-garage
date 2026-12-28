import React, { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowRight, BatteryCharging, Captions, CarFront, ChevronDown, CircleDot, Cog, Disc3, Download, Gauge,
  Languages, ListVideo, Orbit, Pause, Play, RotateCcw, SkipBack, SkipForward, Tags, Volume2, VolumeX, X, Zap,
} from 'lucide-react'
import { chapters, duration, parseCaptions, shotAt, shots } from './timeline.js'
import { playback } from './playback.js'
import { translations } from './translations.js'
import { captionLanguage, tourNames, tourVideo } from '../routes.js'

const files = import.meta.glob('./*.srt', { eager: true, query: '?raw', import: 'default' })
const subtitles = Object.fromEntries(Object.entries(files).map(([path, data]) => [path.slice(2, -4), parseCaptions(data)]))
const paths = {
  engine: ['Pistons', 'Rods', 'Crankshaft'],
  shaft: ['Crankshaft', 'Input shaft', 'Carrier'],
  split: ['Crankshaft', 'Carrier', 'Planets'],
  transaxle: ['MG1', 'Sun gear', 'Engine rpm'],
  battery: ['Cells', 'Busbars', 'Inverter'],
  ev: ['Battery', 'Inverter', 'MG2'],
  pedal: ['Pedal', 'Sensor', 'Controller'],
  awd: ['Inverter', 'Rear motor', 'Rear axle'],
  rearDrive: ['Rear motor', 'Gears', 'Rear axle'],
  chassis: ['Wheel', 'Spring', 'Body'],
  steering: ['Column', 'Rack', 'Tie rods'],
  hydraulic: ['Pedal', 'Controller', 'Brakes'],
  disc: ['Pressure', 'Pads', 'Disc'],
  regen: ['MG2', 'Inverter', 'Battery'],
}
const icons = {
  Battery: BatteryCharging, Cells: BatteryCharging, Wheel: CircleDot, Inverter: Zap, Sensor: Gauge,
  Controller: Gauge, Brakes: Disc3, Disc: Disc3, Body: CarFront, 'Engine rpm': Gauge, Pressure: Gauge,
  MG2: Zap, MG1: Zap, 'Rear motor': Zap, 'Rear axle': CircleDot,
}
const clock = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
const home = () => ({ yaw: 0, pitch: 0, zoom: 1 })

function Flow({ view, end, labels }) {
  const path = paths[view] ?? (view === 'generator' ? paths.regen
    : view === 'front' || view === 'rear' ? paths.chassis : paths.ev)
  if (end) return <div className="tour-mpg">
    <span><b>41</b> {labels?.['Hybrid SE'] ?? 'Hybrid SE'}</span>
    <span><b>27</b> {labels?.['Gas AWD XLE'] ?? 'Gas AWD XLE'}</span>
  </div>
  return (
    <div className="tour-flow">
      {path.map((name, i) => {
        const Icon = icons[name] ?? Cog
        return <React.Fragment key={name}>
          {i > 0 && <ArrowRight size={17} />}
          <span><Icon size={20} />{labels?.[name] ?? name}</span>
        </React.Fragment>
      })}
    </div>
  )
}

function Tool({ label, Icon, ...props }) {
  return <button type="button" aria-label={label} title={label} {...props}><Icon size={19} /></button>
}

export function TourPlayer({ tour, audio, close, onError, lang, changeTour, autoplay }) {
  const [time, setTime] = useState(0)
  const [status, update] = useState({})
  const textLang = captionLanguage(lang)
  const zh = textLang === 'zh'
  const languageLabel = zh ? '解说与字幕' : 'Narration and captions'
  const playLabel = zh ? ['播放', '暂停', '重播'] : ['Play', 'Pause', 'Replay']
  const audioLabel = zh ? ['静音', '取消静音', '重试解说'] : ['Mute', 'Unmute', 'Retry narration']
  const copy = translations[textLang]
  const track = useRef(lang)
  const [started, setStarted] = useState(autoplay)
  const [cc, setCC] = useState(true)
  const [menu, setMenu] = useState(false)
  const [manual, setManual] = useState(false)
  const [labels, showLabels] = useState(true)
  const markers = useRef(null)
  const [clockwork] = useState(() => playback(audio, update))
  const orbit = useRef(home()), viewport = useRef(null), drag = useRef(null)
  const invalidate = useRef(() => {})
  const { playing, muted, silent, pending } = status
  const { cue, index, chapter } = shotAt(time)
  const { view } = cue
  const [title, why] = copy?.shots[index] ?? [cue.title, cue.why]
  const ended = time >= duration
  const caption = cc && subtitles[textLang].find(c => time >= c.start && time < c.end)

  function reset() {
    orbit.current = home()
    setManual(false)
    invalidate.current()
  }
  function seek(t) {
    reset()
    setTime(clockwork.seek(t))
    setMenu(false)
    viewport.current?.focus({ preventScroll: true })
  }
  function toggle() {
    setMenu(false)
    setStarted(true)
    clockwork.play(!clockwork.playing)
    invalidate.current()
  }
  function adjust(dx, dy, factor = 1) {
    const o = orbit.current
    o.yaw += dx
    o.pitch = Math.max(-85, Math.min(85, o.pitch + dy))
    o.zoom = Math.max(.65, Math.min(2.8, o.zoom * factor))
    setManual(true)
    invalidate.current()
  }

  useLayoutEffect(() => {
    let frame, last = 0, shown = -1, lastShot = 0
    const stage = viewport.current
    const events = new AbortController()
    const signal = events.signal
    function schedule() {
      if (!frame && !document.hidden) frame = requestAnimationFrame(draw)
    }
    invalidate.current = schedule
    function draw(now) {
      frame = null
      const seconds = clockwork.tick(now)
      const current = shotAt(seconds).index
      if (lastShot !== current) {
        orbit.current = home()
        setManual(false)
        lastShot = current
      }
      try {
        tour.render(seconds, orbit.current, last && clockwork.playing ? (now - last) / 1000 : 0,
          markers.current, translations[captionLanguage(track.current)]?.labels)
      } catch (error) {
        if (import.meta.env.DEV) console.error(error)
        onError(true)
        return
      }
      if (Math.abs(seconds - shown) > .064 || !clockwork.playing || seconds === 0) {
        shown = seconds
        setTime(seconds)
      }
      last = now
      if (clockwork.playing) schedule()
    }
    const resize = new ResizeObserver(schedule)
    resize.observe(stage)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clockwork.play(false)
      else schedule()
    }, { signal })
    stage.addEventListener('wheel', e => {
      e.preventDefault()
      adjust(0, 0, Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * .002))
    }, { signal, passive: false })
    stage.focus({ preventScroll: true })
    clockwork.play(autoplay && !document.hidden)
    schedule()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      events.abort()
      clockwork.dispose()
    }
  }, [clockwork, tour, onError, autoplay])

  useLayoutEffect(() => {
    if (track.current === lang) return
    track.current = lang
    clockwork.language(lang)
    invalidate.current()
  }, [lang, clockwork])

  function onKey(e) {
    if (e.altKey || e.metaKey || e.ctrlKey || e.target.tagName === 'SELECT') return
    if (e.key === 'Escape' && menu) { e.preventDefault(); setMenu(false); return }
    if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle() }
    if (e.key.toLowerCase() === 's') setCC(v => !v)
    if (e.key.toLowerCase() === 'm') clockwork.toggleMute()
    if (e.target.tagName === 'INPUT') return
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      seek(time + (e.key === 'ArrowRight' ? 5 : -5))
    }
    if (e.key === 'Home') seek(0)
    if (e.key === '+' || e.key === '=') adjust(0, 0, 1.2)
    if (e.key === '-') adjust(0, 0, 1 / 1.2)
  }
  function selectLanguage(e) {
    changeTour(e.target.value)
  }
  return (
    <div className="tour-ui" lang={zh ? 'zh-Hans' : lang} onKeyDown={onKey}
      onPointerDown={e => { if (!e.target.closest('.tour-picker')) setMenu(false) }}>
      <div className="tour-top">
        <div className="tour-brand"><CarFront size={23} /> Pearl <span>RAV4 Hybrid SE</span></div>
        <div className="tour-picker">
          <button aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <ListVideo size={19} /> {zh ? '章节' : 'Chapters'} <ChevronDown size={15} />
          </button>
          {menu && (
            <div className="tour-menu" role="group" aria-label={zh ? '跳转到部件' : 'Jump to a part'}>
              {chapters.map(([start, label], i) => (
                <div key={start}>
                  <button className="tour-chapter" onClick={() => seek(start)} aria-current={chapter === i}>
                    {String(i + 1).padStart(2, '0')} &nbsp;{copy?.chapters[i] ?? label}<time>{clock(start)}</time>
                  </button>
                  {shots.map((part, k) => part.start >= start && part.start < (chapters[i + 1]?.[0] ?? duration) &&
                    <button key={k} onClick={() => seek(part.start)} aria-current={k === index}>
                      {copy?.shots[k][0] ?? part.title}<time>{clock(part.start)}</time>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        <label className="tour-language" title={languageLabel}>
          <Languages size={18} /><span>{tourNames[lang]}</span>
          <select aria-label={languageLabel} value={lang} onChange={selectLanguage}>
            {Object.entries(tourNames).map(([id, name]) => <option value={id} lang={id} key={id}>{name}</option>)}
          </select>
        </label>
        <a className="tour-download" href={tourVideo(lang)} download
          aria-label={zh ? '下载 MP4' : 'Download MP4'} title={zh ? '下载 MP4' : 'Download MP4'}>
          <Download size={17} /><span>MP4</span>
        </a>
        <button type="button" className="tour-leave" aria-label={zh ? '退出动画' : 'Exit animation'} onClick={close}><X size={18} /> {zh ? '退出' : 'Exit'}</button>
      </div>
      <div ref={viewport} className="tour-viewport" role="group" tabIndex={0}
        aria-label={zh ? '拖动旋转，滚动缩放。空格键暂停，左右方向键快退或快进五秒。' : 'Drag to orbit, scroll to zoom. Space pauses. Left and right skip five seconds.'}
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerMove={e => {
          if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return
          adjust((drag.current.x - e.clientX) * .32, (e.clientY - drag.current.y) * .28)
          drag.current = { x: e.clientX, y: e.clientY }
        }}
        onLostPointerCapture={() => { drag.current = null }}
        onDoubleClick={reset}
      >
        <div className="tour-labels" ref={markers} hidden={!labels} aria-hidden="true">
          {[0, 1, 2].map(i => <div key={i} hidden><i /><span /></div>)}
        </div>
      </div>
      {!started && !playing && <button className="tour-start" onClick={toggle}>
        <Play size={22} fill="currentColor" /> {{ zh: '播放动画', hi: 'एनिमेशन चलाएँ', 'bn-BD': 'অ্যানিমেশন চালান' }[textLang] ?? 'Play animation'}
      </button>}
      <div className="tour-overlay">
        {manual ? <button onClick={reset}><RotateCcw size={15} /> {zh ? '重置视角' : 'Reset view'}</button>
          : <span><Orbit size={16} /> {zh ? '拖动旋转' : 'Drag to orbit'}</span>}
        {silent && <span role="status">{zh ? '点击音量按钮重试' : 'Audio unavailable · Tap sound to retry'}</span>}
        {pending && <span role="status">{zh ? '正在缓冲音频' : 'Buffering audio'}</span>}
      </div>
      <div className="tour-bottom">
        <div className="tour-subtitles">{caption && <span>{caption.text}</span>}</div>
        <div className="tour-info">
          <div className="tour-copy">
            <small>{String(chapter + 1).padStart(2, '0')} / 09 &nbsp; {copy?.chapters[chapter] ?? chapters[chapter][1]}</small>
            <h2>{title}</h2>
            <p>{why}</p>
          </div>
          <Flow view={view} end={cue.start === 159.5} labels={copy?.labels} />
        </div>
        <div className="tour-track">
          <div><i style={{ width: (time / duration * 100) + '%' }} />
            {chapters.slice(1).map(([t]) => <b key={t} style={{ left: (t / duration * 100) + '%' }} />)}
          </div>
          <input type="range" min="0" max={duration} step=".05" value={time}
            aria-label={zh ? '动画进度' : 'Animation timeline'} aria-valuetext={clock(time) + (zh ? ' / ' : ' of ') + clock(duration)}
            onChange={e => { reset(); setTime(clockwork.seek(+e.target.value)) }} />
        </div>
        <div className="tour-actions">
          <Tool label={zh ? '上一个部件' : 'Previous part'} Icon={SkipBack} onClick={() => seek(shots[Math.max(0, index - 1)].start)} />
          <Tool className="tour-play" label={playLabel[ended ? 2 : playing ? 1 : 0]}
            Icon={ended ? RotateCcw : playing ? Pause : Play} onClick={toggle} />
          <Tool label={zh ? '下一个部件' : 'Next part'} Icon={SkipForward} disabled={index === shots.length - 1}
            onClick={() => seek(shots[index + 1].start)} />
          <time>{clock(time)} <span>/ {clock(duration)}</span></time>
          <Tool label={zh ? '部件名称' : 'Part labels'} Icon={Tags} aria-pressed={labels} onClick={() => { showLabels(!labels); invalidate.current() }} />
          <Tool label={zh ? '字幕' : 'Captions'} Icon={Captions} aria-pressed={cc} onClick={() => setCC(!cc)} />
          <Tool label={audioLabel[silent ? 2 : muted ? 1 : 0]} Icon={muted || silent ? VolumeX : Volume2}
            onClick={() => clockwork.toggleMute()} />
        </div>
      </div>
    </div>
  )
}
