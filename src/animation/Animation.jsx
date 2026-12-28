import React, { useLayoutEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { captionLanguage, garageBase, tourVideo } from '../routes.js'
import { loadingProgress, runStartup } from '../viewerLoading.js'
import './animation.css'

const chineseSteps = {
  'Scene files': '加载场景', 'Studio lighting': '设置灯光', 'Body panels': '组装车身',
  'Cabin and glass': '安装座舱和玻璃', 'Dashboard and seats': '安装仪表板和座椅',
  'Paint and trim': '应用车漆和饰件', 'Model geometry': '构建车辆模型',
  'Wheels and mirrors': '安装车轮和后视镜', 'Rendering the garage': '渲染车库',
  'Loading animation files': '加载动画文件', 'Preparing the engine bay': '准备发动机舱',
  'Separating body panels': '拆分车身面板', 'Connecting cooling and fuel lines': '连接冷却和燃油管路',
  'Assembling subframes': '组装副车架', 'Fitting the body': '安装车身', 'Mounting wheels': '安装车轮',
  'Connecting pistons and gears': '连接活塞和齿轮', 'Fitting suspension, steering and brakes': '安装悬架、转向和制动系统',
  'Lighting the studio': '设置灯光', 'Preparing playback': '准备播放', Ready: '准备就绪',
}

// Prime one element on the original tap, including iOS. Its clock starts
// after the scene has drawn, so a slow build cannot skip the opening shot.
export function prepareNarration(language) {
  const audio = new Audio(garageBase + 'audio/tour/' + language + '.mp3')
  audio.play().catch(() => {})
  audio.pause()
  return audio
}

export function Animation({ controls, primed, ready, unavailable, stage, language, changeTour, exitTour }) {
  const dialog = useRef(null)
  const [audio] = useState(() => primed ?? new Audio(garageBase + 'audio/tour/' + language + '.mp3'))
  const [progress, report] = useState([6, 'Loading animation files'])
  const [player, setPlayer] = useState(null)
  const [failed, fail] = useState(false)
  const [showProgress, setShowProgress] = useState(!primed)
  useLayoutEffect(() => {
    if (!primed || player || failed) return
    const timer = setTimeout(() => setShowProgress(true), 250)
    return () => clearTimeout(timer)
  }, [primed, player, failed])
  useLayoutEffect(() => {
    const screen = dialog.current
    screen.showModal()
    return () => {
      audio.pause()
      screen.close()
    }
  }, [audio])
  useLayoutEffect(() => {
    if (!ready || unavailable || !controls.current) return
    const screen = dialog.current
    const viewer = controls.current
    const canvas = screen.parentElement.querySelector('canvas')
    let stale = false, cancel, tour
    viewer.setCovered(true)
    viewer.hybrid.setInspecting(true)
    canvas.addEventListener('webglcontextlost', exitTour)
    function error(err) {
      if (stale) return
      if (import.meta.env.DEV) console.error(err)
      fail(true)
    }
    Promise.all([import('./studio.js'), import('./TourPlayer.jsx'), viewer.prepareTour()]).then(([studio, ui]) => {
      if (stale) return
      report([15, 'Preparing the engine bay'])
      const context = viewer.tourStudio(studio.createRigCache)
      cancel = runStartup(studio.buildTour(context), report, result => {
        tour = result
        report([100, 'Ready'])
        setPlayer({ Viewer: ui.TourPlayer, tour })
      }, error, context.prepared ? 6 : 0)
    }).catch(error)
    return () => {
      stale = true
      cancel?.()
      tour?.dispose()
      canvas.removeEventListener('webglcontextlost', exitTour)
      viewer.hybrid.setInspecting(false)
    }
  }, [controls, ready, unavailable])
  const base = !ready && loadingProgress(stage, false, true)
  const [progressValue, progressStep] = progress
  const value = base ? base.percent : primed ? progressValue : Math.round(55 + progressValue * .45)
  const step = base ? base.detail : progressStep
  const zh = captionLanguage(language) === 'zh'
  return (
    <dialog ref={dialog} className="tour" lang={zh ? 'zh-Hans' : undefined} aria-label={zh ? 'Pearl 混动系统动画' : 'Pearl hybrid animation'} onCancel={e => { e.preventDefault(); exitTour() }}>
      {player && !failed && !unavailable ? (
        <player.Viewer audio={audio} tour={player.tour} close={exitTour} onError={fail}
          lang={language} changeTour={changeTour} autoplay={!!primed} />
      ) : (
        <div className="tour-prep" data-loading={showProgress || failed || !!unavailable}>
          <button type="button" className="tour-leave" aria-label={zh ? '退出动画' : 'Exit animation'} onClick={exitTour}><X size={20} /> {zh ? '退出' : 'Exit'}</button>
          <div role="status" hidden={!showProgress && !failed && !unavailable}>
            <small>PEARL &nbsp; / &nbsp; RAV4 HYBRID SE</small>
            {failed || unavailable ? (
              <>
                <h2>{zh ? '无法播放动画' : 'Animation unavailable'}</h2>
                <p>{zh ? '请返回车库重试，或下载视频。' : 'Return to the garage to retry, or watch the video offline.'}</p>
                <a className="tour-download" download href={tourVideo(language)}>{zh ? '下载 MP4' : 'Download MP4'}</a>
              </>
            ) : (
              <>
                <h2>{zh ? '正在准备动画' : 'Preparing animation'}</h2>
                <progress aria-label={zh ? '加载动画' : 'Loading animation'} value={value} max="100" />
                <p>{zh ? chineseSteps[step] ?? '正在加载' : step}<b>{value}%</b></p>
              </>
            )}
          </div>
        </div>
      )}
    </dialog>
  )
}
