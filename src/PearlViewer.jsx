import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  SkipForward,
  Check,
  Luggage,
  Layers3,
  Camera,
  Info,
  Maximize,
  Minus,
  RotateCw,
  SlidersHorizontal,
  Rotate3D,
  Plus,
  RotateCcw,
  RectangleEllipsis,
  Volume2,
  VolumeX,
  Power,
  ChevronDown,
  CirclePlay,
} from 'lucide-react'
import { Photo } from './ui'
import { useLanguage } from './language.jsx'
import { PlateEditor, savedPlate } from './PlateEditor'
import { persist } from './storage'
import { CinemaControls } from './CinemaControls'
import { Animation, prepareNarration } from './animation/Animation.jsx'
import { DriveControls } from './DriveControls'
// import { DriveButton } from './DriveControls'
import {
  createEntrance,
  createParking,
  greeting,
  nextJoke,
  tickDrive,
  introRackTilt,
  panelPose,
  returnPan,
  parkedAt,
} from './drive/entrance'
import { createCatAudio } from './catAudio.js'
import { createCatTrip } from './catTrip.js'
import { createGarageAudio } from './garageAudio'
import { newConversation, syncRemarks, updateRemarks } from './drive/remarks.js'
import { createTrip, presets } from './drive/trip'
import { freeLookAt, nextFreeView, panFreeCamera } from './freeLook.js'
import { createHybrid } from './hybrid'
import { aboardAt, bikeOuting, passengerDoors } from './ride.js'
import { trailSequence } from './trailKit.js'
import { roofSequence } from './roofKit.js'
import { buildStore, editSaved, frontLights, sameBuild, towable } from './builds.js'
import { ORIGINAL_PAINT, normalizePaint } from './paint.js'
import { applyBuild, canToggleAccessoryPanel, captureBuild, isInstalling, skipInstall } from './buildMounts.js'
import { createBuildSequence } from './buildSequence.js'
import { trailerDoor } from './towing.js'
import { BuildPanel, WorkshopPanel } from './BuildPanel.jsx'
import { rackAngle, ease } from './rack.js'
import { createPassengerIdle, noticeCamera } from './model/passengerLife.js'
import {
  constrainCabin,
  cameras,
  createPanels,
  allPanels,
  panels,
  doors,
  isHeadlamp,
} from './inspection'
import './viewer.css'
import { ExplodedControls } from './ExplodedControls'
import {
  advanceCrashTest,
  createCrashTest,
  createLabPreview,
  enteringLab,
  labApproach,
  seekCrashTest,
} from './crashTest.js'
import { makeCrashAudio } from './crashAudio.js'
import { programSettings } from './labPrograms.js'
import { FreeDriveControls } from './FreeDriveControls'
import './garageDock.css'
import { advanceFreeDrive, beginFreePark, createFreeDrive, freeMapFrame } from './freeDrive.js'
import { createLockFeedback } from './lockFeedback.js'
import { practiceFeedback, resumePracticeVoice, selectorSound } from './practiceFeedback.js'
import { createDriveAudio } from './drive/audio.js'
import { loadingProgress, runStartup } from './viewerLoading.js'
import { presets as graphicsPresets } from './renderQuality.js'

const views = { exterior: 'Exterior', cabin: 'Cabin', hood: 'Engine', hatch: 'Trunk' }
const angles = {
  exterior: [0.035, 1.44],
  cabin: [-1.51, 1.51],
  hood: [0.39, 1.22],
  hatch: [-0.07, 0.38],
}
const station = (drive) => Math.floor(drive.distance / 10) * 10
const driveAction = (trip) =>
  trip?.routeLabel ??
  (trip?.braking
    ? 'Braking'
    : trip?.pass?.returning
      ? 'Merging'
      : trip?.pass
        ? 'Passing'
        : 'I-80 W')
const minZoom = 0.76
const maxZoom = (view) => (view === 'cabin' ? 3.8 : 1.9)
const clamp = (x, low, high) => Math.max(low, Math.min(high, x))

// Keep input and animation off React's render path. A still model needs no render loop.
function connectViewer(
  canvas,
  scene,
  markers,
  update,
  fail,
  welcome,
  reportDriveError,
  editPlate,
  initialInspection,
  inspectionFailed,
) {
  let view = 'exterior'
  const garage = createGarageAudio()
  let effects = true
  const camera = { azimuth: cameras.exterior[0], elevation: cameras.exterior[1], zoom: 1 }
  const carrier = bikeOuting(camera, scene.passengerExitAt)
  const roof = roofSequence(camera)
  const trail = trailSequence(camera, carrier, roof)
  let library = buildStore.open()
  scene.setPaint(library.current.paint)
  applyBuild(library.current, trail, carrier, roof)
  const sequence = createBuildSequence(trail, carrier, roof)
  const door = trailerDoor(camera)
  const installing = () => sequence.active || isInstalling(trail, carrier, roof)
  const passengerIdle = createPassengerIdle()
  const feedback = createLockFeedback(() => {
    if (effects) garage.chirp()
  })
  let free
  let crashAudio
  let testNumber = 0
  const assembly = createPanels(
    (key, open, duration, from) => {
      if (!drive && effects && !covered && inView && !document.hidden && garage.unlock())
        garage.panel(key, open, duration, from)
    },
    () => trail.rackState ?? carrier.rackState,
  )
  // The parking sequence restores the garage exactly as it was. Door
  // changes during a trip use the same hinges with independent targets.
  const roadDoors = createPanels((key, open, duration, from) => {
    if ((drive?.audio || free?.audio) && !drive?.paused && !covered && inView && !document.hidden)
      garage.panel(key, open, duration, from)
  })
  let exteriorCamera, cabinCamera
  let exploded, savedView, spreadMotion
  let cinema = null,
    drive = null,
    parked,
    disposed = false
  const fingers = new Map()
  const events = new AbortController()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  let switches = []
  let inView = true,
    covered = false
  let frame,
    idleTimer,
    lastTime,
    spinning = !reduced.matches,
    ready = false
  let contextLost = false, pendingMode, hoverFrame, hoverEvent
  let continuous = false
  let inputPending = false, orbitUntil = 0
  let dragWidth = 1, dragHeight = 1
  const noSwitches = []
  // Synchronous simulation inputs only. Never hand mutable frame data to React.
  const renderState = {}, catState = {}

  const meows = createCatAudio()
  let preparedForCats = null
  const cats = createCatTrip((index, panic) => {
    const audible = drive ? !!drive.audio : free ? !!free.audio : effects
    if (audible && garage.context) meows.play(garage.context, index, panic, view === 'cabin')
  })
  const hybrid = createHybrid(
    () => {
      publish()
      requestDraw()
    },
    { inspecting: initialInspection },
  )
  function placeSwitches() {
    const atWheel = drive?.preset === 'cabin' && !drive.intro && drive.mirror == null
    switches = !free && view === 'cabin' && (!drive || atWheel) ? scene.locateControls(!!drive) : noSwitches
    if (!atWheel && !markers.navigation.hidden) markers.navigation.hidden = true
    for (const target of switches) {
      const icon = markers[target.name]
      if (!icon) continue
      if (icon.hidden === target.visible) icon.hidden = !target.visible
      if (target.visible && (target.x !== target.lastX || target.y !== target.lastY)) {
        target.lastX = target.x
        target.lastY = target.y
        icon.style.transform =
          'translate3d(' + target.x + 'px,' + target.y + 'px,0) translate(-50%,-50%)'
      }
    }
  }
  function switchAt(x, y, touch, targets = switches) {
    const rect = canvas.getBoundingClientRect()
    const radius = touch ? 22 : free ? 13 : Math.max(13, 12 * camera.zoom)
    for (const target of targets) {
      if (!target.visible) continue
      const distance = Math.hypot(x - rect.left - target.x, y - rect.top - target.y)
      if (distance <= radius) return target.name
    }
    if (
      scene.consoleAt(
        (2 * (x - rect.left)) / rect.width - 1,
        1 - (2 * (y - rect.top)) / rect.height,
      )
    )
      return 'console'
    return null
  }
  function highlight(name) {
    canvas.style.cursor = name ? 'pointer' : ''
    canvas.title =
      name === 'console'
        ? cabinCamera
          ? canvas.dataset.returnLabel
          : canvas.dataset.consoleLabel
        : name
          ? markers[name].dataset.label
          : ''
    for (const key in markers) markers[key].classList.toggle('pointed', key === name)
  }
  function publish() {
    const caption = trail.busy
      ? trail.caption
      : carrier.boarding && !roof.busy
        ? carrier.caption
        : roof.caption || trail.caption || carrier.caption
    update({
      ready,
      graphics: scene.getGraphics(),
      spinning,
      rackOn: carrier.active,
      library,
      installing: installing(),
      catFocused: cats.selected != null,
      boxOpen: roof.boxOpen,
      tentOpen: roof.deployed,
      trailerOpen: door.open,
      camperOpen: door.cabinOpen,
      testingBrakes: door.testing,
      exploded: exploded && { ...exploded },
      manual: free && {
        mph: Math.round(free.mph),
        gear: free.gear,
        remark: free.remark,
        sound: !!free.audio,
        preset: free.preset,
        monitor: free.monitor,
        gpsFrame: freeMapFrame(free),
        parking: !!free.parking,
        arriving: !!free.parking?.lab,
        test: free.test && { ...free.test, driverView: isDummyCamera(free) },
        staged: free.staged,
      },
      rackProgress: sequence.progress,
      rackCaption: sequence.progress ? caption
        : !installing() && towable(library.current.hitch) && !roof.busy
          ? door.testing ? 'Brake lights on' : library.current.hitch === 'camper'
            ? 'Tap a side door or the galley hatch' : door.open ? 'Tap cargo to close the trailer' : 'Tap the rear door to see the cargo'
          : caption,
      cinematic: !!cinema,
      driveView: drive?.preset,
      entering: !!drive?.intro,
      caption: greeting(drive?.intro),
      remark: drive?.remark,
      parking: !!drive?.intro?.parking,
      effects,
      drivePaused: drive?.paused,
      navigation: !!drive?.navigation,
      driveMph: drive && Math.round(drive.mph),
      driveStation: drive && station(drive),
      conditions: drive && { ...drive.conditions },
      gas: Math.round((drive?.throttle ?? 0) * 100),
      brake: Math.round((drive?.brake ?? 0) * 100),
      action: driveAction(drive),
      driveSound: !!drive?.audio,
      driveSoundError: drive?.soundError,
      consoleView: !!cabinCamera,
      view,
      opened: { ...assembly.targets },
      zoom: camera.zoom,
      ...hybrid.state(),
    })
  }
  function requestDraw() {
    if (contextLost || disposed || pendingMode) return
    if (idleTimer) {
      clearTimeout(idleTimer)
      idleTimer = null
    }
    if (!frame && (inView || exploded) && !covered && !document.hidden) frame = requestAnimationFrame(draw)
  }
  function animateNext() {
    continuous = true
    requestDraw()
  }
  function settle() {
    // Refresh at most one pending reflection per frame at the settled DPR.
    // These are isolated renders, not timing samples from continuous motion.
    if (!renderState.dragging && scene.pendingMirrors()) return requestDraw()
    // A final sharp frame after animation or orbit stops. Further input
    // cancels this timer, so a drag can't keep resizing the drawing buffer.
    if (scene.needsSettle()) idleTimer = setTimeout(requestDraw, 260)
  }
  function draw(time) {
    frame = null
    const sample = continuous
    continuous = false
    if (contextLost || pendingMode || disposed || document.hidden || (!inView && !exploded) || covered || !canvas.clientWidth || !canvas.clientHeight) return
    const elapsed = lastTime ? Math.max(0, (time - lastTime) * 0.001) : 0
    const dt = Math.min(0.15, elapsed)
    // Keep one resolution through gaps in a drag, pinch or scroll burst.
    // Time comes from the frame so a busy first draw cannot miss the boost.
    if (inputPending) orbitUntil = time + 220
    inputPending = false
    // Keep Pearl facing the viewer until the title has cleared and both
    // lamps have finished their welcome. Count visible frames only.
    if (typeof welcome.current === 'number' && ready) {
      welcome.current += Math.min(dt, 0.1) / 1.9
      if (welcome.current >= 1) welcome.current = null
    }
    if (spinning && welcome.current === null) {
      camera.azimuth += Math.min(0.05, dt) * (cinema ? 0.112 : 0.185)
    }
    lastTime = time
    if (spreadMotion) {
      const track = spreadMotion
      track.elapsed += dt
      const p = ease(track.elapsed, 0, track.duration)
      if (track.entry) {
        const { azimuth, elevation, zoom } = track.entry
        const pullBack = ease(track.elapsed, 0, track.duration * 0.56)
        if (exploded.equipment.trailer) {
          // Clear an end-on view of the trailer without crossing the car.
          const side = Math.sin(azimuth) < 0 ? -1 : 1
          const angle = side * (Math.cos(azimuth) < 0 ? Math.PI - 1.28 : 1.28) - azimuth
          camera.azimuth = azimuth + Math.atan2(Math.sin(angle), Math.cos(angle)) * pullBack
        }
        camera.zoom = zoom + (1 - zoom) * pullBack
        camera.elevation = elevation + (Math.max(elevation, 0.34) - elevation) * p
      }
      exploded.amount = track.from + (exploded.target - track.from) * p
      if (p === 1) spreadMotion = null
      // Keep motion at display cadence. React only needs the slider readout.
      if (!spreadMotion || !track.published || time - track.published >= 50) {
        track.published = time
        publish()
      }
    }
    const moving = assembly.step(time)
    const doorsMoving = (drive || free) && roadDoors.step(time)
    if (drive?.mirror && !drive.intro && trackingMirror) {
      Object.assign(camera, mirrorFraming(drive.mirror))
      trackingMirror = doorsMoving
    }
    if (carrier.boarding) feedback.cancel()
    const hazards = feedback.step(dt, assembly)
    if (free?.test) {
      const { test } = free
      const tick = Math.floor(test.elapsed * 20)
      const phase = test.phase
      advanceCrashTest(test, dt)
      crashAudio?.update(test)
      if (phase !== test.phase || tick !== Math.floor(test.elapsed * 20)) publish()
    } else if (free) {
      const before = Math.round(free.mph)
      const gear = free.gear
      const previousRemark = free.remark
      const gps = freeMapFrame(free)
      advanceFreeDrive(free, dt, free.forward, free.right)
      free.mph = Math.abs(free.speed) / 0.44704
      if (free.parking && !free.parking.lab) {
        free.parking.pan = clamp((free.parking.rest - free.parking.hold) / 1.5, 0, 1)
        free.parking.blend = ease(free.parking.pan)
      }
      free.load = free.brake ? -1 : free.throttle * 3
      if (enteringLab(free)) {
        // Use the same braking, shift to P and suspension settle as Park.
        // Limit the approach to the available space inside the garage.
        const stop = parkFreeDoors()
        stop.lab = true
        stop.duration = Math.min(stop.duration, 10 / Math.max(1, free.speed))
        free.staged = false
        free.remark = null
        publish()
      } else practiceFeedback(free, garage)
      if (free.staged && (Math.abs(free.z - labApproach.z) > 3 || free.x > labApproach.x + 2)) {
        free.staged = false
        publish()
      }
      if (
        previousRemark !== free.remark ||
        before !== Math.round(free.mph) ||
        gear !== free.gear ||
        gps !== freeMapFrame(free)
      )
        publish()
    }
    const wasTesting = door.testing
    const doorMoving = door.step(dt, effects ? garage : null)
    const wasInstalling = installing()
    const caption = carrier.caption
    const roofCaption = roof.caption
    const trailCaption = trail.caption
    const swap = trail.step(
      dt,
      !assembly.targets.hatch && (assembly.positions.hatch || assembly.rackTilt),
      effects ? garage : null,
    )
    installReplacement(swap)
    const fittingRoof = roof.step(dt)
    const loadingBikes = carrier.step(
      dt,
      !!(
        ((!carrier.leaving || carrier.time > 0) &&
          (assembly.positions.hatch || assembly.rackTilt)) ||
        (carrier.boarding && (assembly.positions.frontRight || assembly.positions.rearRight))
      ),
      false,
      effects ? garage : null,
      scene.passengerInFrame,
    )
    const nextStep = !loadingBikes && !fittingRoof && sequence.advance()
    // A previous preset step may have left the gate or hood open. Clear
    // just the hinges that the incoming hardware or passenger needs.
    if (nextStep) {
      for (const key of allPanels)
        if (!canToggleAccessoryPanel(key, trail, carrier)) assembly.set(key, false)
    }
    if (
      nextStep || wasTesting !== door.testing || wasInstalling !== installing() || carrier.caption !== caption ||
      roof.caption !== roofCaption || trail.caption !== trailCaption
    ) publish()
    if (drive) {
      const { localTime, weather } = drive.conditions
      const speed = Math.round(drive.mph)
      const position = station(drive)
      const action = driveAction(drive)
      const gas = Math.round(100 * drive.throttle)
      const brake = Math.round(100 * drive.brake)
      const entering = !!drive.intro
      const speaking = greeting(drive.intro)
      const previousRemark = drive.remark
      tickDrive(drive, entering ? dt : Math.min(0.25, elapsed), drive.audio ? garage : null)
      updateRemarks(drive, drive.audio ? garage : null)
      const introChange = entering !== !!drive.intro || speaking !== greeting(drive.intro)
      const pedalChange =
        drive.preset === 'pedals' &&
        (gas !== Math.round(100 * drive.throttle) || brake !== Math.round(100 * drive.brake))
      if (
        previousRemark !== drive.remark ||
        introChange ||
        pedalChange ||
        localTime !== drive.conditions.localTime ||
        weather !== drive.conditions.weather ||
        Math.round(drive.mph) !== speed ||
        station(drive) !== position ||
        action !== driveAction(drive)
      )
        publish()
    }
    // Only the garage controls change these targets. Boarding, unloading
    // and the Drive intro animate the doors on their own timelines.
    const waiting = passengerIdle(
      dt,
      !drive && carrier.passenger === aboardAt && !carrier.boarding,
      !!assembly.targets.frontRight,
      reduced.matches,
    )
    const hatch = !free && !drive && !exploded && assembly.positions.hatch > 0.74
    const inspecting = hatch && view === 'hatch'
    const travelling = !!(drive || (free && !free.test))
    if ((hatch || travelling) && garage.context && garage.context !== preparedForCats) {
      preparedForCats = garage.context
      meows.prepare(preparedForCats)
    }
    catState.hatch = hatch
    catState.inspecting = inspecting
    catState.rack = carrier.active
    catState.travelling = travelling
    catState.mph = free?.mph ?? drive?.mph ?? 0
    catState.quiet = !!(free?.test || drive?.paused || drive?.intro || drive?.remark || free?.remark || free?.parking)
    catState.reduced = reduced.matches
    const pets = cats.step(drive?.paused ? 0 : dt, catState)
    // Reuse Drive's return sequence so a loaded carrier tips away
    // before the liftgate can open into it.
    const returning = free?.parking?.blend ?? 0
    const restorePanels = returning
      ? {
          parking: true,
          time: -returnPan * free.parking.pan,
          initial: assembly.positions,
          rackTilt: assembly.rackTilt,
        }
      : null
    let animating = false
    try {
      hybrid.frame(time, dt, renderState)
      renderState.frameInterval = sample ? dt : 0
      renderState.dragging = time < orbitUntil && !drive && !free && !exploded
      renderState.orbiting = renderState.dragging || (spinning && welcome.current === null && ready)
      renderState.welcome = welcome.current === 'waiting' ? 0 : welcome.current
      renderState.view = view
      renderState.drive = drive
      renderState.rackTime = carrier.time
      renderState.trail = trail.pose
      renderState.door = door
      renderState.roofTime = roof.time
      renderState.roofKind = roof.kind
      renderState.boxLid = roof.lid
      renderState.tentDeploy = roof.deploy
      renderState.exploded = exploded
      renderState.parkBlend = spreadMotion?.entry ? 1 - ease(exploded.amount, 0, 0.16) : 0
      renderState.roofCloseUp = roof.closeUp
      renderState.free = free
      renderState.hazards = hazards
      renderState.rackTilt = exploded ? 0 : free ? introRackTilt(restorePanels) : assembly.rackTilt
      renderState.rackCloseUp = carrier.closeUp
      renderState.passengerTime = carrier.passenger
      renderState.passengerIdle = waiting
      renderState.cats = pets
      renderState.consoleView = !drive && !free && view === 'cabin' && !!cabinCamera
      renderState.opened = restorePanels ? panelPose(restorePanels) : drive || free ? roadDoors.positions : assembly.positions
      animating = scene.draw(camera.azimuth, camera.elevation, camera.zoom, renderState)
      if (typeof animating === 'string') {
        // A construction step hasn't submitted a frame yet. Keep the
        // separation clock and audio at the start until the model exists.
        exploded.loading = animating
        lastTime = null
        publish()
        requestDraw()
        return
      }
      // Wait for the first WebGL draw, including the initial inspection build.
      if (spreadMotion?.cue && effects) {
        const { from, duration, elapsed } = spreadMotion
        if (garage.context?.state === 'running' || elapsed > 0.22) {
          spreadMotion.cue = false
          garage.inspection(from, exploded.target, duration - elapsed)
        }
      }
      if (free && !free.test) selectorSound(free, garage)
      if (free?.parking?.lab) {
        if (free.reduced || free.parking.rest >= free.parking.hold) free.labChange ??= 'ready'
      }
      if (free?.labChange) {
        // WebGL clears its framebuffer between draws. Snapshot here, even
        // when the command came from an idle inspection or test picker.
        const change = free.labChange
        delete free.labChange
        if (!free.reduced) dissolveView(change === 'ready' ? 850 : 490)
        if (change === 'stage' || change === 'leave')
          resetFreeDrive(labApproach, change === 'stage')
        else startCrashTest(change)
        return
      }
      if (free?.parking && !free.parking.lab) {
        if (free.reduced || returning === 1) {
          if (!free.reduced && savedView.view !== 'exterior') dissolveView()
          finishFreePark()
          return
        }
        if (view === 'cabin' && free.parking.stopped && free.parking.rest >= free.parking.hold) {
          dissolveView()
          free.preset = 'chase'
          free.look = freeLookAt('chase')
          view = 'exterior'
          publish()
        }
      }
      if (drive?.intro?.parking) {
        if (drive.intro.finished) {
          if (parked.view !== 'exterior') dissolveView()
          finishPark()
          return
        }
        if (view === 'cabin' && (drive.preset !== 'cabin' || drive.intro.clock >= parkedAt)) {
          dissolveView()
          setDriveView('chase')
        }
      }
      placeSwitches()
    } catch (error) {
      if (import.meta.env.DEV) console.error(error)
      if (exploded?.loading) {
        endInspection()
        inspectionFailed('loadError')
      } else if (drive) {
        finishPark()
        reportDriveError()
      } else fail()
      return
    }
    if (!ready || exploded?.loading) {
      ready = true
      if (exploded) exploded.loading = null
      publish()
    }
    if (free) {
      const test = free.test
      if (test?.paused) return settle()
      const idle = test?.phase === 'result' || (test?.phase === 'ready' && test.arrival === 1)
      if (!idle) animateNext()
      else if (!free.reduced) {
        // Keep the gallery alive at a lower cadence while the cars are still.
        idleTimer = setTimeout(requestDraw, Math.max(0, 66 - (performance.now() - time)))
      } else settle()
      return
    }
    if (drive) {
      if (!drive.paused || doorsMoving) animateNext()
      else settle()
      return
    }
    if (exploded) {
      if (spreadMotion || moving) animateNext()
      else settle()
      return
    }
    const idling = renderState.mode === 'gas' && (view !== 'cabin' || !reduced.matches)
    if (
      moving ||
      hazards ||
      feedback.active ||
      loadingBikes ||
      fittingRoof ||
      doorMoving ||
      installing() ||
      (spinning && welcome.current !== 'waiting') ||
      animating ||
      idling
    )
      animateNext()
    else if (waiting || hatch) {
      // Cap idle-only rendering. Input, doors and orbit still draw immediately.
      const interval = reduced.matches ? 64 : 32
      idleTimer = setTimeout(requestDraw, Math.max(0, interval - (performance.now() - time)))
    } else settle()
  }
  // Enter the mode synchronously so audio still unlocks on the original
  // gesture. Hold its clock until the renderer arrives. A stale import
  // cannot restart a mode after Back, Done, or a component unmount.
  function prepareMode(promise) {
    pendingMode = promise
    promise.then(() => {
      if (disposed || pendingMode !== promise) return
      pendingMode = null
      if (exploded?.loading) {
        exploded.loading = 'bay'
        publish()
      }
      lastTime = null
      requestDraw()
    }, (error) => {
      if (disposed || pendingMode !== promise) return
      pendingMode = null
      if (free) {
        finishFreePark()
        reportDriveError()
      } else if (exploded) {
        if (import.meta.env.DEV) console.error(error)
        endInspection()
        inspectionFailed('loadError')
      }
    })
  }
  function setDriveView(preset) {
    if (!drive) return
    fingers.clear()
    drive.tabletView = null
    if (preset === 'driver' && drive.preset !== preset && carrier.passenger)
      noticeCamera(drive, canvas.clientWidth < 1.38 * canvas.clientHeight ? 'phone' : 'dash')
    drive.preset = preset
    drive.mirror = null
    highlight(null)
    view = ['cabin', 'driver', 'pedals'].includes(preset) ? 'cabin' : 'exterior'
    ;[camera.azimuth, camera.elevation] = presets[preset]
    camera.zoom = 1
    publish()
    requestDraw()
  }
  let trackingMirror = false
  function mirrorFraming(side) {
    const door = side === 1 ? 'frontLeft' : 'frontRight'
    return scene.mirrorFocus(side, canvas.clientWidth / canvas.clientHeight, side && roadDoors.positions[door])
  }
  function lookInMirror(side) {
    if (side == null || drive.mirror === side) return setDriveView('cabin')
    drive.tabletView = null
    drive.mirror = side
    trackingMirror = true
    Object.assign(camera, mirrorFraming(side))
    publish()
    requestDraw()
  }
  function toggleNavigation() {
    if (drive?.preset !== 'cabin' || drive.intro || drive.mirror != null) return
    if (drive.tabletView) focusTablet()
    drive.navigation = !drive.navigation
    canvas.focus({ preventScroll: true })
    publish()
    requestDraw()
  }
  function focusTablet() {
    if (drive.tabletView) {
      Object.assign(camera, drive.tabletView)
      drive.tabletView = null
    } else {
      drive.tabletView = { ...camera }
      Object.assign(camera, scene.tabletFocus(canvas.clientWidth / canvas.clientHeight))
    }
    publish()
    requestDraw()
  }
  function tabletAt(e) {
    if (!drive?.navigation && !free?.reverse && !free?.navigation) return false
    const rect = canvas.getBoundingClientRect()
    return scene.tabletAt(
      (2 * (e.clientX - rect.left)) / rect.width - 1,
      1 - (2 * (e.clientY - rect.top)) / rect.height,
    )
  }
  function mirrorAt(e) {
    const rect = canvas.getBoundingClientRect()
    return scene.mirrorAt(
      (2 * (e.clientX - rect.left)) / rect.width - 1,
      1 - (2 * (e.clientY - rect.top)) / rect.height,
    )
  }
  function tapCabinDoor(event) {
    const rect = canvas.getBoundingClientRect()
    const key = scene.cabinDoorAt(
      2 * (event.clientX - rect.left) / rect.width - 1,
      1 - 2 * (event.clientY - rect.top) / rect.height,
    )
    if (!key) return
    roadDoors.set(key, !roadDoors.targets[key])
    requestDraw()
  }
  function parkFreeDoors() {
    const park = beginFreePark(free)
    if (doors.some((key) => roadDoors.positions[key])) park.hold = Math.max(park.hold, 0.62)
    for (const key of doors) roadDoors.set(key, false)
    return park
  }
  // Crossfade out of an interior camera without flying through the glass.
  // Copy a single freshly rendered frame before WebGL clears its buffer.
  function dissolveView(duration = 520) {
    const still = document.createElement('canvas')
    still.width = canvas.width
    still.height = canvas.height
    const paint = still.getContext('2d')
    if (!paint || !still.animate) return
    paint.drawImage(canvas, 0, 0)
    still.style.cssText = 'position:absolute;inset:0;pointer-events:none'
    still.setAttribute('aria-hidden', 'true')
    canvas.after(still)
    const fade = still.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration,
      easing: 'ease-in-out',
    })
    fade.onfinish = fade.oncancel = () => still.remove()
  }
  function garageFrame() {
    if (view !== 'exterior') return null
    const stage = canvas.parentElement
    return {
      width: canvas.clientWidth,
      height: canvas.clientHeight,
      top: stage.getBoundingClientRect().top - stage.parentElement.getBoundingClientRect().top,
    }
  }
  function startDrive(make, line) {
    if (disposed || drive || free || exploded || cinema || covered) return
    roadDoors.closeImmediately(doors)
    feedback.cancel()
    finishMounts()
    const createAudio = scene.prepareDrive(make)
    parked = { view, spinning, camera: { ...camera }, frame: garageFrame() }
    spinning = false
    markers.ignition.hidden = true
    highlight(null)
    meows.stop()
    hybrid.setDriving(true)
    garage.stop()
    const intro = reduced.matches
      ? null
      : createEntrance(
          view === 'exterior'
            ? camera
            : { azimuth: cameras.exterior[0], elevation: cameras.exterior[1], zoom: 1 },
          assembly.positions,
          line,
        )
    if (intro) intro.rackTilt = assembly.rackTilt
    drive = {
      ...createTrip({ tour: true, sport: library.current.sport }),
      chat: newConversation(),
      reduced: reduced.matches,
      createAudio,
      intro,
    }
    setDriveView('chase')
    if (effects) toggleDriveSound()
    resume()
  }
  function skipIntro() {
    if (!drive?.intro) return
    if (drive.intro.parking) return finishPark()
    garage.stop()
    drive.intro = null
    drive.paused = false
    canvas.focus({ preventScroll: true })
    publish()
    resume()
  }
  function toggleEffects() {
    effects = !effects
    if (!effects) {
      garage.stop()
      meows.stop()
    } else garage.unlock()
    publish()
  }
  function syncDriveSound() {
    const active = !contextLost && !drive?.paused && !document.hidden && inView && !covered
    if (!active) {
      garage.stop()
      meows.stop()
    }
    drive?.audio?.setActive(active)
    free?.audio?.setActive(active && !free.test, !!free.test)
    if (active && free?.audio && free.test) {
      const ctx = garage.unlock()
      if (ctx) crashAudio ??= makeCrashAudio(ctx)
    } else {
      stopCrashSound()
      if (active && free?.audio) resumePracticeVoice(free, garage)
    }
    if (!active) feedback.cancel()
    const intro = drive?.intro
    if (active && drive?.audio) {
      syncRemarks(drive, garage)
      if (intro?.speech) garage.say(intro.line, intro.speech.time)
    }
  }
  function toggleDriveSound() {
    if (!drive) return
    const trip = drive
    const failed = () => {
      if (trip !== drive || disposed) return
      garage.endRemark()
      trip.audio?.close()
      trip.audio = null
      trip.soundError = true
      publish()
    }
    trip.soundError = false
    if (trip.audio) {
      garage.stop()
      meows.stop()
      trip.audio.close()
      trip.audio = null
    } else {
      try {
        const context = trip.intro ? garage.prepareGreeting(trip.intro.line) : garage.unlock()
        if (!context) return failed()
        trip.audio = trip.createAudio(trip.lanes, failed, context)
        syncDriveSound()
      } catch {
        return failed()
      }
    }
    publish()
  }
  function pauseDrive() {
    if (!drive) return
    drive.paused = !drive.paused
    publish()
    resume()
  }
  function park() {
    if (!drive) return
    if (drive.intro || reduced.matches) return finishPark()
    fingers.clear()
    highlight(null)
    drive.paused = false
    garage.endRemark()
    for (const key of doors) roadDoors.set(key, false)
    drive.remark = null
    drive.intro = createParking(
      drive,
      parked.view === 'exterior'
        ? parked.camera
        : { azimuth: cameras.exterior[0], elevation: cameras.exterior[1], zoom: 1 },
      assembly.positions,
    )
    drive.intro.rackTilt = assembly.rackTilt
    drive.intro.frame = parked.frame
    if (drive.audio) garage.prepareGreeting(drive.intro.line)
    canvas.focus({ preventScroll: true })
    publish()
    resume()
  }
  function finishPark() {
    fingers.clear()
    highlight(null)
    garage.stop()
    drive.audio?.close()
    drive = null
    view = parked.view
    spinning = parked.spinning && !reduced.matches
    Object.assign(camera, parked.camera)
    meows.stop()
    hybrid.setDriving(false)
    publish()
    resume()
  }
  function stopCrashSound() {
    crashAudio?.dispose()
    crashAudio = null
  }
  function startCrashTest(change) {
    roadDoors.closeImmediately(doors)
    garage.stop()
    meows.stop()
    free.remark = null
    free.looking = free.brakeOnly = free.monitor = false
    free.forward = free.right = 0
    lastTime = null
    delete free.parking
    if (change === 'ready') free.test = createLabPreview(++testNumber, free.test?.mph, free.test)
    else {
      const { side, shot, mph, variant } = change
      const previous = free.test
      free.test = createCrashTest(++testNumber, side, mph, variant)
      free.test.impactMph = free.test.program ? previous.impactMph : free.test.mph
      free.test.shot = shot
    }
    syncDriveSound()
    crashAudio?.update(free.test)
    publish()
    requestDraw()
  }
  function changeLab(change) {
    if (!free || free.labChange) return
    free.labChange = change
    requestDraw()
  }
  function stageCrashTest() {
    if (free && !free.test && !free.parking) changeLab('stage')
  }
  function leaveCrashTest() {
    if (free?.test || free?.parking?.lab) changeLab('leave')
  }
  function chooseCrashTest(side, mph, variant) {
    if (free?.test?.phase !== 'ready') return
    if ([-1, 0, 1].includes(side) || programSettings(side, variant, mph))
      changeLab({ side, mph, variant, shot: 'auto' })
  }
  function replayCrashTest() {
    const test = free?.test
    if (test?.phase === 'result')
      changeLab({ side: test.program ?? test.side, mph: test.mph, variant: test.variant, shot: test.shot })
  }
  function labMenu() {
    if (free?.test && free.test.phase !== 'ready') changeLab('ready')
  }
  function isDummyCamera({ test }) {
    return test.shot === 'dummy'
  }
  function setLabShot(shot) {
    const test = free?.test
    if (!test) return
    test.shot = shot
    delete test.inspect
    delete test.rearLook
    publish()
    requestDraw()
  }
  function toggleTestCamera() {
    if (!free?.test || free.test.phase === 'ready') return
    setLabShot(isDummyCamera(free) ? 'auto' : 'dummy')
  }
  function pauseLab() {
    const test = free?.test
    if (!test || test.phase === 'ready' || test.phase === 'result') return
    test.paused = !test.paused
    lastTime = null
    crashAudio?.update(test)
    publish()
    requestDraw()
  }
  function scrubLab(time, step = 0) {
    const test = free?.test
    if (!test || test.phase === 'ready') return
    seekCrashTest(test, time ?? test.elapsed + step / 60)
    lastTime = null
    crashAudio?.update(test)
    publish()
    requestDraw()
  }
  function resetFreeDrive(location, staged = false) {
    if (free?.parking && !free.parking.lab) return
    roadDoors.closeImmediately(doors)
    stopCrashSound()
    garage.stop()
    const audio = free?.audio
    free = {
      ...createFreeDrive(),
      ...location,
      staged,
      bikes: carrier.active,
      lastTravel: 0,
      preset: free?.preset ?? (view === 'cabin' ? 'cabin' : 'chase'),
      reduced: reduced.matches,
      audio,
      conditions: { rain: 0 },
      mph: 0,
      forward: 0,
      right: 0,
      load: 0,
    }
    free.look = freeLookAt(free.preset)
    free.zoom = 1
    publish()
    resume()
  }
  function toggleFreeSound() {
    if (!free) return
    stopCrashSound()
    if (free.audio) {
      garage.stop()
      meows.stop()
      free.audio.close()
      free.audio = null
    } else {
      let player
      function failSound() {
        player?.close()
        if (!disposed && free && free.audio === player) {
          stopCrashSound()
          garage.stop()
          free.audio = null
          publish()
        }
      }
      try {
        const context = garage.unlock()
        if (!context) return
        player = createDriveAudio([], failSound, context)
        free.audio = player
        syncDriveSound()
      } catch {
        failSound()
      }
    }
    publish()
  }
  function startFreeDrive() {
    if (disposed || free || drive || cinema || exploded || covered) return
    finishMounts()
    savedView = { view, spinning, camera: { ...camera }, frame: garageFrame() }
    spinning = false
    if (view !== 'cabin') view = 'exterior'
    fingers.clear()
    highlight(null)
    markers.ignition.hidden = true
    feedback.cancel()
    meows.stop()
    hybrid.setDriving(true)
    prepareMode(scene.preparePractice())
    resetFreeDrive()
    if (effects) toggleFreeSound()
  }
  function setFreeView(preset) {
    if (!free || free.test || free.parking) return
    free.preset = preset ?? nextFreeView(free.preset)
    view = free.preset === 'chase' ? 'exterior' : 'cabin'
    resetFreeLook()
  }
  function resetFreeLook() {
    if (!free || free.test || free.parking) return
    free.look = freeLookAt(free.preset)
    free.zoom = 1
    free.monitor = false
    free.focus = 0
    publish()
    requestDraw()
  }
  function panLab(dx, dy, magnification = 1, rear = false) {
    const test = free?.test
    if (!test || !Number.isFinite(magnification) || magnification <= 0) return
    const split = test.shot === 'dummy'
    const horizontal = split && canvas.clientWidth >= 1.38 * canvas.clientHeight
    const width = canvas.clientWidth / (horizontal ? 2 : 1)
    const height = canvas.clientHeight / (split && !horizontal ? 2 : 1)
    const key = rear && split ? 'rearLook' : 'inspect'
    const first = !test[key]
    const orbit = (test[key] ??= { yaw: 0, pitch: 0, zoom: 1 })
    const reach = Math.max(1, width, 0.64 * height) * Math.max(1, orbit.zoom)
    orbit.yaw -= (dx * (split ? 3.1 : 1.55 * Math.PI)) / reach
    orbit.pitch = clamp(
      orbit.pitch + (1.65 * dy) / Math.max(1, height),
      split ? -0.95 : -0.26,
      0.95,
    )
    orbit.zoom = clamp(orbit.zoom * magnification, 0.72, 2.6)
    if (first) publish()
    requestDraw()
  }
  function freeZoom(factor, rear) {
    if (free?.test) return panLab(0, 0, factor, rear)
    if (!free || free.parking || !Number.isFinite(factor) || factor <= 0) return
    free.monitor = false
    free.focus = 0
    const zoom = (free.zoom ?? 1) * factor
    free.zoom = free.preset === 'cabin' ? clamp(zoom, 0.83, 2.75) : clamp(zoom, 0.64, 2.05)
    publish()
    requestDraw()
  }
  function freeLook(dx, dy, rear) {
    if (free?.test) return panLab(dx, dy, 1, rear)
    if (!free || free.parking) return
    if (free.monitor) {
      free.monitor = false
      free.focus = 0
      publish()
    }
    const zoom = Math.max(1, free.zoom)
    panFreeCamera(
      free.look,
      free.preset,
      dx / zoom,
      dy / zoom,
      canvas.clientWidth,
      canvas.clientHeight,
    )
    requestDraw()
  }
  function tapFreeCabin(event) {
    if (!free || free.test || free.parking || free.preset !== 'cabin') return
    if (tabletAt(event)) return toggleFreeMonitor()
    // The gesture layer sits above the physical GPS/Home key.
    if (!free.reverse && switchAt(event.clientX, event.clientY,
      event.pointerType === 'touch', scene.locateControls(true)) === 'navigation') {
      free.navigation = !free.navigation
      free.monitor = false
      free.gpsTime = 0
      publish()
      requestDraw()
    } else if (!free.monitor) tapCabinDoor(event)
  }
  function toggleFreeMonitor() {
    if (!free || free.test || free.parking) return
    if (free.preset !== 'cabin' && free.reverse) return
    free.monitor = !free.monitor
    if (free.monitor && !free.reverse) {
      free.navigation = true
      free.gpsTime = 0
    }
    publish()
    requestDraw()
  }
  function endFreeDrive() {
    if (!free) return
    if (pendingMode) return finishFreePark()
    if (free.test || free.parking?.lab) return leaveCrashTest()
    if (free.reduced || free.parking) return finishFreePark()
    const park = parkFreeDoors()
    park.camera =
      savedView.view === 'exterior'
        ? savedView.camera
        : { azimuth: cameras.exterior[0], elevation: cameras.exterior[1], zoom: 1 }
    park.frame = savedView.frame
    publish()
    requestDraw()
  }
  function finishFreePark() {
    stopCrashSound()
    garage.stop()
    free.audio?.close()
    free = null
    meows.stop()
    hybrid.setDriving(false)
    restoreView()
  }
  function freeInput(forward, right, brakeOnly = false) {
    if (!free || free.test || free.parking) return
    free.brakeOnly = brakeOnly
    free.forward = forward
    free.right = right
  }
  function inspectSystem(mode, group = exploded.group) {
    if (spreadMotion) spreadMotion.entry = null
    const angles = {
      all: exploded.equipment.trailer ? [1.28, 0.38] : [1.01, 0.34],
      trailer: [2.02, 0.41],
      towLink: [1.96, 0.42],
      towFrame: [2.18, 0.58],
      towBox: [2.31, 0.46],
      towDoor: [2.65, 0.14],
      towCargo: exploded.equipment.camper ? [1.96, 0.44] : [2.60, 0.36],
      towGalley: [2.75, 0.38],
      lampLeft: [1.23, 0.62],
      rearLampLeft: [2.51, 0.24],
      chassis: [-2.34, 0.49],
      frame: [2.36, 0.57],
      roofSkin: [1.05, 0.52],
      leftTrim: [1.06, 0.38],
      rightTrim: [-1.06, 0.38],
      frontBumper: [0.86, 0.57],
      rearBumper: [2.33, 0.46],
      hitch: [-2.5, 0.25],
      wiring: [1.2, 0.86],
      cabinWiring: [1.12, 0.61],
      engineWiring: [0.18, 1.16],
      forwardCamera: [1.04, 0.26],
      backupCamera: [2.12, 0.3],
      frontRadar: [1.05, 0.35],
      leftRadar: [1.64, 0.39],
      underCover: [0.36, -0.92],
      frontLeft: [-0.66, 0.32],
      frontRight: [0.66, 0.32],
      rearLeft: [-0.66, 0.32],
      rearRight: [0.66, 0.32],
      liftgate: [2.18, 0.27],
      frontWheel: [0.26, 0.16],
      rearWheel: [0.26, 0.16],
      frontBrake: [0.97, 0.75],
      rearBrake: [2.17, 0.75],
      sport: [1.02, 0.39],
      sportFront: [0.51, 0.45],
      sportSides: [0.93, 0.48],
      sportRear: [2.77, 0.33],
      trail: exploded.equipment.carrier ? [2.21, 0.35] : [0.94, 0.37],
      trailGrille: [0.48, 0.28],
      trailGuard: [0.59, 0.32],
      trailTent: [1.18, 0.39],
      trailDitch: [0.52, 0.24],
      trailRoof: [1.01, 0.41],
      trailGear: [1.13, 0.59],
      trailPanel: [2.43, 0.19],
      trailCarrier: [2.21, 0.28],
      bikes: [2.26, 0.33],
      rack: [2.01, 0.21],
      inner: [Math.PI - 0.42, 0.27],
      outer: [-0.42, 0.27],
      engine: [-0.69, 0.38],
      engineCore: [0.65, 0.19],
      transaxle: [0.5, 0.4],
      MG1: [0.59, 0.3],
      MG2: [0.59, 0.3],
      powerSplit: [0.71, 0.33],
      hybrid: [-0.87, 0.48],
      battery: [0.44, 0.41],
      rear: [0.73, 0.39],
      inverter: [0.58, 0.56],
      underside: [0.93, -0.47],
      suspension: [1.02, 0.69],
      exhaust: [0.92, -0.45],
      floor: [1, -0.35],
    }
    ;[camera.azimuth, camera.elevation] = angles[mode]
    camera.zoom = 1
    exploded.group = group
    exploded.mode = mode
    exploded.part = null
    publish()
    requestDraw()
  }
  function separate(amount, animate, gesture = true) {
    const audible = effects && !covered && inView && !document.hidden
    if (audible && gesture) garage.unlock()
    if (animate || spreadMotion) garage.stopInspection()
    exploded.target = amount
    const distance = Math.abs(exploded.amount - amount)
    spreadMotion =
      animate && distance && !reduced.matches
        ? { elapsed: 0, cue: audible, from: exploded.amount, duration: 0.32 + 1.6 * distance }
        : null
    if (!spreadMotion) {
      if (audible && distance) garage.inspection(exploded.amount, amount, 0)
      exploded.amount = amount
    }
    publish()
    requestDraw()
  }
  function beginInspection() {
    if (exploded) return
    hybrid.setInspecting(true)
    // Forward navigation can reopen the inspection during another mode.
    if (drive) finishPark()
    if (free) finishFreePark()
    if (cinema) setCinematic(false)
    prepareMode(scene.prepareInspection())
    feedback.cancel()
    meows.stop()
    garage.stop()
    finishMounts()
    fingers.clear()
    highlight(null)
    savedView = { view, spinning, camera: { ...camera } }
    spinning = false
    view = 'exterior'
    const equipment = { ...trail.config, tent: roof.tent }
    equipment.trailer = !!(equipment.camper || equipment.trailer)
    equipment.platform = equipment.roof || equipment.tent
    exploded = {
      loading: 'parts',
      amount: 0, target: 1, bikes: carrier.active, equipment, sport: equipment.sport,
      trail: equipment.wheels || equipment.platform || equipment.carrier || frontLights.some(id => equipment[id]),
    }
    lastTime = null
    inspectSystem('all', 'all')
    separate(1, true, false)
    // Keep the same side of the parked build in view. Ease up from a low
    // orbit as the parts clear the body, yielding immediately to manual input.
    if (spreadMotion && savedView.view === 'exterior' && ready) {
      spreadMotion.entry = savedView.camera
      Object.assign(camera, savedView.camera)
    }
  }
  function endInspection() {
    hybrid.setInspecting(false)
    if (!exploded) return
    garage.stopInspection()
    scene.releaseInspection()
    restoreView()
  }
  function restoreView() {
    pendingMode = null
    fingers.clear()
    view = savedView.view
    spinning = savedView.spinning && !reduced.matches
    Object.assign(camera, savedView.camera)
    savedView = spreadMotion = exploded = null
    lastTime = null
    publish()
    requestDraw()
  }
  function setCinematic(active) {
    if (drive || free || exploded) return
    if (!!cinema === active) return
    fingers.clear()
    highlight(null)
    if (active) {
      if (carrier.boarding) garage.stop()
      finishMounts()
      cinema = { view, spinning, camera: { ...camera } }
      if (view !== 'exterior') camera.azimuth = cameras.exterior[0]
      view = 'exterior'
      camera.elevation = 0.105
      camera.zoom = 1
      spinning = !reduced.matches
    } else {
      view = cinema.view
      spinning = cinema.spinning && !reduced.matches
      Object.assign(camera, cinema.camera)
      cinema = null
    }
    lastTime = null
    publish()
    requestDraw()
  }
  function spin(value) {
    if (spinning === value) return
    if (value) {
      door.cancelLook()
      trail.cancelLook()
      carrier.cancelLook()
      roof.cancelLook()
    }
    if (value && view !== 'exterior') focus('exterior')
    spinning = value
    lastTime = null
    publish()
    if (spinning) requestDraw()
  }
  function adjust(horizontal, vertical, zoomFactor = 1) {
    if (horizontal || vertical) door.cancelLook()
    if (exploded) {
      if (spreadMotion) spreadMotion.entry = null
      camera.azimuth += horizontal
      camera.elevation = clamp(camera.elevation + vertical, -1.54, 1.54)
      camera.zoom = clamp(camera.zoom * zoomFactor, 0.65, 8)
      requestDraw()
      return
    }
    if (drive?.intro || drive?.tabletView) return
    if (!drive && !free) {
      inputPending = true
      continuous = true
    }
    trackingMirror = false
    trail.cancelLook()
    carrier.cancelLook()
    roof.cancelLook(true)
    if (!drive) spin(false)
    const magnification = drive?.preset === 'cabin' ? Math.max(1, camera.zoom) : 1
    const previous = camera.azimuth
    camera.azimuth += horizontal / magnification
    if (
      drive?.preset === 'cabin' &&
      drive.mirror == null &&
      carrier.passenger &&
      previous > -1.05 &&
      camera.azimuth <= -1.05
    )
      noticeCamera(drive, 'side')
    if (view !== 'exterior' && view !== 'cabin') {
      const a = cameras[view][0]
      camera.azimuth = clamp(camera.azimuth, a - 0.64, a + 0.64)
    }
    camera.elevation = clamp(
      camera.elevation + vertical / magnification,
      ...(angles[view] || [-0.09, 0.54]),
    )
    if (view === 'cabin') constrainCabin(camera, drive?.preset, !drive && !!cabinCamera)
    else if (drive) camera.elevation = clamp(camera.elevation, 0.05, 0.85)
    const zoom = clamp(
      camera.zoom * zoomFactor,
      drive ? 0.83 : minZoom,
      drive?.mirror != null ? 9 : drive?.preset === 'cabin' ? 2.75 : drive ? 1.45 : maxZoom(view),
    )
    if (zoom !== camera.zoom) {
      // Only the disabled states of the two zoom buttons depend on this.
      const edge = (camera.zoom <= minZoom) !== (zoom <= minZoom) ||
        (camera.zoom >= maxZoom(view)) !== (zoom >= maxZoom(view))
      camera.zoom = zoom
      if (edge) publish()
    }
    requestDraw()
  }
  function focus(name, { raised = false, restore } = {}) {
    door.clear()
    trail.cancelLook()
    carrier.cancelLook()
    roof.cancelLook()
    spin(false)
    cats.select(null)
    if (name !== 'cabin') markers.ignition.hidden = true
    highlight(null)
    if (isHeadlamp(name)) exteriorCamera = { ...camera }
    cabinCamera = undefined
    view = name
    camera.azimuth = cameras[name][0]
    camera.elevation = raised ? 0.21 : cameras[name][1]
    camera.zoom = 1
    if (restore) Object.assign(camera, restore)
    publish()
    requestDraw()
  }
  function showDetails() {
    const original = { view, spinning, camera: { ...camera }, cabinCamera }
    view = 'exterior'
    door.cancelLook()
    trail.cancelLook()
    carrier.cancelLook()
    roof.cancelLook()
    Object.assign(camera, { azimuth: 0.72, elevation: 0.14, zoom: 1 })
    spinning = !reduced.matches
    publish()
    requestDraw()
    return () => {
      if (disposed || drive || free || exploded || cinema) return
      view = original.view
      spinning = original.spinning && !reduced.matches
      Object.assign(camera, original.camera)
      cabinCamera = original.cabinCamera
      publish()
      requestDraw()
    }
  }
  function confirmDoors(open, group = false, key) {
    if (!open && key === 'hood') return
    if (effects) garage.unlock()
    feedback.request(open, group)
  }
  function group(keys, open, confirm = true) {
    finishBuild()
    if (confirm) confirmDoors(open, true)
    else feedback.cancel()
    if (keys.some((key) => carrier.controlsDoor(key))) carrier.finish()
    for (const key of keys) assembly.set(key, open)
    focus('exterior', { raised: open })
  }
  // Record the requested configuration immediately, even if the next frame
  // never runs (for example, a visitor follows a Service Log link mid-fit).
  function rememberEquipment() {
    const current = captureBuild(trail, carrier, roof, library.current.paint)
    if (!sameBuild(current, library.current)) library = buildStore.save({ current })
  }
  // Paint is independent of the mount clocks. Dragging a channel previews
  // the current finish without restarting or finishing an installation.
  let paintTimer
  function savePaint() {
    if (!paintTimer) return
    clearTimeout(paintTimer)
    paintTimer = null
    library = buildStore.save({ current: library.current })
    if (!disposed) publish()
  }
  window.addEventListener('pagehide', savePaint, { signal: events.signal })
  function setPaint(value, dragging = false) {
    const paint = normalizePaint(value)
    if (paint === library.current.paint) return
    scene.setPaint(paint)
    const current = { ...library.current, paint }
    clearTimeout(paintTimer)
    if (dragging) {
      library = { ...library, current }
      paintTimer = setTimeout(savePaint, 180)
    } else {
      paintTimer = null
      library = buildStore.save({ current })
    }
    publish()
    requestDraw()
  }
  function previewPaint() {
    // A close-up of the trailer door or roof gear hides the body paint.
    // Let an installation keep its camera until the user takes over.
    if (!installing() && (view !== 'exterior' || door.focus || door.sideFocus || roof.closeUp || carrier.closeUp ||
      (towable(library.current.hitch) && Math.cos(camera.azimuth) < -0.4))) {
      focus('exterior')
    }
  }
  function loadBuild(build, instant = library.instant) {
    if (drive || free || exploded || cinema) return
    if (sequence.active && !instant && sameBuild(build, library.current)) return
    garage.stop()
    door.clear()
    feedback.cancel()
    assembly.closeImmediately(allPanels)
    spin(false)
    if (instant || view !== 'exterior') focus('exterior')
    if (!instant && effects) garage.unlock()
    // Save the destination once. A reload, Save build or route change in
    // the middle of fitting should never capture just the first few parts.
    if (!sameBuild(build, library.current)) {
      clearTimeout(paintTimer)
      paintTimer = null
      library = buildStore.save({ current: build })
      scene.setPaint(build.paint)
    }
    sequence.start(build, instant)
    if (instant && towable(build.hitch)) Object.assign(camera, { azimuth: 2.18, elevation: 0.18 })
    lastTime = null
    publish()
    requestDraw()
  }
  function reset() {
    loadBuild(library.current, true)
  }
  // The parts tray already reflects the destination. Apply a manual edit
  // to that setup and discard any unplayed steps before they can override it.
  function finishBuild() {
    if (!sequence.active) return
    garage.stop()
    // A skip can jump straight from a wheel change to a loaded hitch.
    if (captureBuild(trail, carrier, roof).hitch !== library.current.hitch)
      assembly.closeImmediately(['hatch'])
    sequence.finish()
  }
  function finishMounts() {
    door.clear()
    finishBuild()
    skipInstall(trail, carrier, roof)
    carrier.finish()
    roof.finish()
  }
  const bikePanels = ['hatch', ...passengerDoors]
  function skipFitting() {
    if (!installing()) return
    if (carrier.boarding || trail.moving === 'carrier') assembly.closeImmediately(bikePanels)
    if (sequence.active) finishBuild()
    else garage.stop()
    skipInstall(trail, carrier, roof)
    rememberEquipment()
    focus('exterior')
    if (towable(library.current.hitch)) camera.azimuth = 2.18
  }
  function setInstant(instant) {
    library = buildStore.save({ instant, current: library.current })
    if (instant && installing()) skipFitting()
    else publish()
  }
  function manageBuild(change) {
    // Include new saves made in another tab while keeping this car as the source.
    const result = editSaved({ ...buildStore.open(), current: library.current }, change)
    if (result.error) return result.error
    library = buildStore.save({ ...result, current: library.current })
    publish()
  }
  function finishOtherMount(id) {
    if (trail.busy && trail.moving !== id) installReplacement(trail.finish())
  }
  function changeHitch(hitch) {
    loadBuild({ ...library.current, hitch, stowedBikes: false })
  }
  function toggleTrailer(kind) {
    changeHitch(library.current.hitch === kind ? 'none' : kind)
  }
  function useTrailer(test = false, side = false) {
    if (drive || free || exploded || cinema || !towable(library.current.hitch)) return
    const camper = library.current.hitch === 'camper'
    if (side && !camper) return
    if (installing()) skipFitting()
    if (view !== 'exterior') focus('exterior')
    spin(false)
    roof.cancelLook()
    if (test) door.testBrakes()
    else {
      if (effects) garage.unlock()
      door.toggle(reduced.matches, effects ? garage : null, camper, side)
    }
    lastTime = null
    publish()
    requestDraw()
  }
  function toggleTrail(id, next = null) {
    if (drive || free || exploded || cinema) return
    if (id === 'carrier' && towable(library.current.hitch)) return changeHitch('spare')
    door.clear()
    finishBuild()
    finishOtherMount(id)
    feedback.cancel()
    if (carrier.boarding) garage.stop()
    if (effects) garage.unlock()
    if (view !== 'exterior') leaveInspection()
    spin(false)
    const { instant } = library
    if (instant) assembly.closeImmediately(allPanels)
    else for (const key of allPanels) assembly.set(key, false)
    const swap =
      (id === 'carrier' && carrier.active) ||
      (id === 'roof' && (roof.active || roof.tent))
    if (!instant && swap) {
      scene.renderStill()
      dissolveView(440)
    }
    carrier.finish()
    roof.finish()
    trail.toggle(id, instant, next)
    if (instant && (id === 'grille' || id === 'guard'))
      Object.assign(camera, { azimuth: id === 'grille' ? 0.2 : 0.45, elevation: 0.135, zoom: 1 })
    rememberEquipment()
    lastTime = null
    publish()
    requestDraw()
  }
  function toggleTrailLights() {
    finishBuild()
    const gear = trail.config
    if (!gear.roof && !roof.tent && trail.replacement !== 'tent' && !frontLights.some(id => gear[id])) return
    trail.toggleLights()
    rememberEquipment()
    if (effects && garage.unlock()) garage.trail('power')
    publish()
    requestDraw()
  }
  function installReplacement(item) {
    if (item === 'bike') toggleRack()
    else if (item) toggleRoof(item, undefined, true)
  }
  function swapTrail(item) {
    finishBuild()
    const mount = item === 'bike' ? 'carrier' : 'roof'
    finishOtherMount(mount)
    if (!trail.config[mount]) {
      // The panel already shows the incoming payload. Settle its queued
      // handoff before applying a second tap (open, remove or switch).
      if (trail.moving === mount) skipFitting()
      return false
    }
    toggleTrail(mount, item)
    return trail.busy
  }
  function toggleRoof(item = 'box', side, fromPlatform = false) {
    const keepPower = fromPlatform || !!trail.config.roof
    if (drive || cinema || swapTrail(item)) return
    door.clear()
    if (view !== 'exterior') leaveInspection()
    spin(false)
    carrier.cancelLook()
    // The shortcut applies to mounting, not to opening an installed tent or box.
    const { instant } = library
    if (item === 'remove') roof.removeTent(instant)
    else if (item === 'lid') roof.toggleLid(reduced.matches, side)
    else if (item === 'tent') trail.toggleTent(roof.tent ? reduced.matches : instant, keepPower)
    else roof.toggle(instant)
    rememberEquipment()
    lastTime = null
    publish()
    requestDraw()
  }
  function toggleRack() {
    if (towable(library.current.hitch)) return changeHitch('bikes')
    feedback.cancel()
    roof.cancelLook()
    if (drive || cinema || swapTrail('bike')) return
    if (carrier.boarding) garage.stop()
    if (effects) garage.unlock()
    const { instant } = library
    if (instant) assembly.closeImmediately(bikePanels)
    else for (const key of bikePanels) assembly.set(key, false)
    if (view !== 'exterior') leaveInspection()
    spin(false)
    carrier.toggle(instant)
    rememberEquipment()
    lastTime = null
    publish()
    requestDraw()
  }
  function leaveInspection() {
    // Keep the moving liftgate and lower hinge in sight on the way back up.
    if (view === 'hatch' && assembly.rackTilt > 0)
      return focus('exterior', { restore: { azimuth: rackAngle, elevation: 0.16, zoom: 1 } })
    focus('exterior')
  }
  function inspect(key) {
    finishBuild()
    if (key === 'exterior' && isHeadlamp(view))
      return focus('exterior', { restore: exteriorCamera })
    if (!panels[key]) return focus(key)
    if (carrier.controlsDoor(key)) carrier.finish()
    const close = view === key && assembly.targets[key]
    if (close || !assembly.targets[key]) confirmDoors(!close, false, key)
    assembly.set(key, !close)
    if (close) leaveInspection()
    else focus(key)
  }
  function inspectConsole() {
    if (view !== 'cabin') return
    if (cabinCamera) return focus('cabin', { restore: cabinCamera })
    cabinCamera = { ...camera }
    camera.azimuth = 0
    camera.elevation = -1.002
    camera.zoom = Math.min(
      maxZoom(view),
      Math.max(2.05, (3.29 * canvas.clientHeight) / canvas.clientWidth),
    )
    highlight(null)
    publish()
    requestDraw()
  }
  function tap(x, y, touch) {
    if (isHeadlamp(view)) return inspect('exterior')
    if (view === 'cabin') {
      const target = switchAt(x, y, touch)
      if (target === 'ignition') return hybrid.togglePower()
      if (target === 'console' || cabinCamera) return inspectConsole()
    }
    const rect = canvas.getBoundingClientRect()
    const u = (2 * (x - rect.left)) / rect.width - 1
    const v = 1 - (2 * (y - rect.top)) / rect.height
    if (view === 'hatch' && assembly.positions.hatch > 0.74) {
      const index = scene.kennelAt(u, v)
      if (cats.selected != null || index >= 0) {
        cats.select(cats.selected == null ? index : null)
        camera.zoom = 1
        publish()
        requestDraw()
        return
      }
    }
    // Use the seated sightline, but move the same hinges as an exterior tap.
    // Keeping the current camera lets the user follow the door and close it.
    const key = view === 'cabin'
      ? scene.cabinDoorAt(u, v)
      : scene.panelAt(u, v, { touch: touch && view === 'exterior' })
    if (!key) return
    if (key === 'camperDoor') return useTrailer(false, true)
    if (key === 'trailerDoor') return useTrailer()
    if (key === 'plate') return editPlate()
    finishBuild()
    if (isHeadlamp(key)) {
      if (view === 'exterior') inspect(key)
      return
    }
    if (carrier.controlsDoor(key)) carrier.finish()
    toggleParkedPanel(key)
  }
  function toggleParkedPanel(key) {
    const open = !assembly.targets[key]
    confirmDoors(open, false, key)
    assembly.set(key, open)
    if (key === view && !open) return leaveInspection()
    publish()
    requestDraw()
  }

  function on(type, handler, options = {}) {
    const settings = { ...options, signal: events.signal }
    canvas.addEventListener(type, handler, settings)
    // Keep pan and pinch gestures that start on the enlarged touch target.
    if (
      type.startsWith('pointer') ||
      type === 'lostpointercapture' ||
      type === 'wheel' ||
      type === 'touchmove'
    )
      markers.navigation.addEventListener(type, handler, settings)
  }
  function separation() {
    const [a, b] = fingers.values()
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
  }
  let keyTap = false
  markers.navigation.addEventListener(
    'click',
    (e) => {
      if (!e.detail || keyTap) toggleNavigation()
      keyTap = false
    },
    { signal: events.signal },
  )
  // Keep a gesture that began on the model in the orbit controller,
  // including vertical drags at the top of a mobile browser's scroll range.
  on(
    'touchmove',
    (event) => {
      if (event.cancelable) event.preventDefault()
    },
    { passive: false },
  )
  on('pointerdown', (e) => {
    if (pendingMode || contextLost || free || drive?.intro || e.button !== 0 || fingers.size >= 2) return
    cancelAnimationFrame(hoverFrame)
    hoverFrame = hoverEvent = null
    dragWidth = canvas.clientWidth || 1
    dragHeight = canvas.clientHeight || 1
    if (!cinema && !drive && e.pointerType === 'mouse') spin(false)
    e.currentTarget.setPointerCapture(e.pointerId)
    keyTap = false
    for (const pointer of fingers.values()) pointer.tappable = false
    fingers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      tappable: fingers.size === 0,
    })
  })
  function hover() {
    hoverFrame = null
    const e = hoverEvent
    hoverEvent = null
    if (fingers.size || contextLost || covered || disposed || document.hidden) return
    if (drive?.preset === 'cabin') {
      canvas.style.cursor =
        drive.mirror != null || drive.tabletView
          ? 'zoom-out'
          : tabletAt(e) || mirrorAt(e) != null ? 'zoom-in' : ''
    } else if (!drive && view === 'cabin') highlight(switchAt(e.clientX, e.clientY, false))
  }
  on('pointermove', (e) => {
    const pointer = fingers.get(e.pointerId)
    if (!pointer) {
      if (!fingers.size && e.pointerType === 'mouse' && (drive?.preset === 'cabin' || (!drive && view === 'cabin'))) {
        hoverEvent = e
        hoverFrame ??= requestAnimationFrame(hover)
      }
      return
    }
    if (pointer.tappable) {
      const threshold = e.pointerType === 'touch' ? 3 : 6
      if (Math.hypot(pointer.startX - e.clientX, pointer.startY - e.clientY) < threshold) return
      pointer.tappable = false
      highlight(null)
    }
    const distance = fingers.size === 2 ? separation() : 0
    const dx = e.clientX - pointer.x
    const dy = e.clientY - pointer.y
    pointer.x = e.clientX
    pointer.y = e.clientY
    continuous = true
    if (distance) adjust(0, 0, separation() / distance)
    else if (view === 'cabin')
      adjust((dx * Math.PI * 1.12) / dragWidth, (dy * 1.7) / dragHeight)
    else adjust((-dx * Math.PI * 1.5) / dragWidth, dy / dragHeight)
  })
  on('pointerup', (e) => {
    const pointer = fingers.get(e.pointerId)
    fingers.delete(e.pointerId)
    if (
      !pointer?.tappable ||
      Math.hypot(pointer.startX - e.clientX, pointer.startY - e.clientY) >= 6
    )
      return
    const workshop = canvas.closest('[data-workshop]')?.dataset.workshop
    if (workshop === 'details') return
    const inspectRoof = (roof.tent || roof.active) && view === 'exterior' && !cinema && !drive
    if (workshop === 'gear' || exploded || inspectRoof) {
      const rect = canvas.getBoundingClientRect()
      const x = (2 * (e.clientX - rect.left)) / rect.width - 1
      const y = 1 - (2 * (e.clientY - rect.top)) / rect.height
      if (workshop === 'gear') {
        // Use the parked hinges without changing tabs or finishing the build.
        const key = scene.panelAt(x, y, { hingesOnly: true })
        if (!installing() && (key === 'camperDoor' || key === 'trailerDoor'))
          return useTrailer(false, key === 'camperDoor')
        if (canToggleAccessoryPanel(key, trail, carrier)) toggleParkedPanel(key)
        return
      }
      if (exploded) {
        spreadMotion = null
        garage.stopInspection()
        exploded.part = scene.pickPart(x, y)
        publish()
        requestDraw()
        return
      }
      const side = scene.roofAt(x, y, roof.tent)
      if (side) return toggleRoof(roof.tent ? 'tent' : 'lid', side)
    }
    if (drive?.preset === 'cabin') {
      if (drive.intro) return
      if (e.currentTarget === markers.navigation) {
        keyTap = true
        return
      }
      if (drive.mirror != null) return setDriveView('cabin')
      if (drive.tabletView || tabletAt(e)) return focusTablet()
      const side = mirrorAt(e)
      if (side != null) lookInMirror(side)
      else tapCabinDoor(e)
    } else if (!cinema && !drive) {
      spin(false)
      tap(e.clientX, e.clientY, e.pointerType !== 'mouse')
    }
  })
  on('pointerleave', () => {
    cancelAnimationFrame(hoverFrame)
    hoverFrame = hoverEvent = null
    highlight(null)
  })
  for (const event of ['pointercancel', 'lostpointercapture']) {
    on(event, (e) => fingers.delete(e.pointerId))
  }
  on(
    'wheel',
    (e) => {
      if (pendingMode || contextLost) return
      if (e.ctrlKey || e.metaKey || (!exploded && document.activeElement !== canvas && !e.shiftKey))
        return
      e.preventDefault()
      const delta =
        e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1)
      adjust(0, 0, Math.exp(-clamp(delta, -160, 160) * 0.0018))
    },
    { passive: false },
  )
  const shortcuts = {
    ArrowLeft: () => adjust(((view === 'cabin' ? 1 : -1) * Math.PI) / 12, 0),
    ArrowRight: () => adjust(((view === 'cabin' ? -1 : 1) * Math.PI) / 12, 0),
    ArrowUp: () => adjust(0, 0.08),
    ArrowDown: () => adjust(0, -0.08),
    '+': () => adjust(0, 0, 1.2),
    '=': () => adjust(0, 0, 1.2),
    '-': () => adjust(0, 0, 1 / 1.2),
    l: () => {
      if (isHeadlamp(view)) inspect('exterior')
      else if (view === 'exterior') inspect(Math.sin(camera.azimuth) < 0 ? 'lampRight' : 'lampLeft')
    },
    c: inspectConsole,
    Home: reset,
  }
  on('keydown', (e) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
    if (pendingMode || contextLost || free || e.ctrlKey || e.metaKey || e.altKey) return
    if (drive?.intro) return
    if (
      drive?.preset === 'cabin' &&
      drive.mirror == null &&
      (key === 'g' || (key === 'Enter' && drive.navigation))
    ) {
      e.preventDefault()
      if (!e.repeat) key === 'g' ? toggleNavigation() : focusTablet()
      return
    }
    if (drive?.preset === 'cabin' && ['l', 'r', 'm'].includes(key)) {
      e.preventDefault()
      if (!e.repeat) lookInMirror(key === 'l' ? 1 : key === 'r' ? -1 : 0)
      return
    }
    if (drive && (key === 'l' || key === 'c' || key === 'Home')) {
      if (key === 'Home') {
        e.preventDefault()
        setDriveView('chase')
      }
      return
    }
    if (exploded && (key === 'l' || key === 'c' || key === 'Home')) {
      if (key === 'Home') {
        e.preventDefault()
        inspectSystem(exploded.mode)
      }
      return
    }
    if (cinema && (key === 'l' || key === 'c' || key === 'Home')) return
    if (!Object.hasOwn(shortcuts, key)) return
    if ((key === 'l' || key === 'c') && e.repeat) return
    e.preventDefault()
    shortcuts[key]()
  })
  on('webglcontextlost', (event) => {
    event.preventDefault()
    contextLost = true
    cancelAnimationFrame(frame)
    frame = null
    clearTimeout(idleTimer)
    fingers.clear()
    syncDriveSound()
    scene.releaseContext()
  })
  on('webglcontextrestored', () => {
    try {
      scene.restoreContext()
      contextLost = false
      resume()
    } catch (error) {
      fail(error)
    }
  })
  function resume() {
    lastTime = null
    orbitUntil = 0
    inputPending = false
    syncDriveSound()
    requestDraw()
  }
  // A tray resize and a full-screen transition can deliver several records
  // together. Only the last one describes the current canvas.
  const visibility = new IntersectionObserver((entries) => {
    inView = entries.at(-1).isIntersecting
    resume()
  })
  visibility.observe(canvas)
  reduced.addEventListener(
    'change',
    () => {
      if (drive) drive.reduced = reduced.matches
      if (free) free.reduced = reduced.matches
      if (reduced.matches) {
        if (drive?.intro) skipIntro()
        if (installing()) skipFitting()
        if (drive && !drive.paused) pauseDrive()
        welcome.current = null
        spin(false)
        requestDraw()
      }
    },
    { signal: events.signal },
  )
  document.addEventListener('visibilitychange', resume, { signal: events.signal })
  const resize = new ResizeObserver(() => {
    dragWidth = canvas.clientWidth || 1
    dragHeight = canvas.clientHeight || 1
    if (drive?.tabletView && canvas.clientWidth && canvas.clientHeight)
      Object.assign(camera, scene.tabletFocus(canvas.clientWidth / canvas.clientHeight))
    if (drive?.mirror != null && canvas.clientWidth && canvas.clientHeight)
      camera.zoom = mirrorFraming(drive.mirror).zoom
    requestDraw()
  })
  resize.observe(canvas)
  if (initialInspection) {
    welcome.current = null
    beginInspection()
  }
  requestDraw()
  return {
    setCovered(value) {
      covered = value
      resume()
    },
    requestDraw,
    setGraphics(next) {
      scene.setGraphics(next)
      publish()
      requestDraw()
    },
    setPlate: scene.setPlate,
    warmViews: scene.warmViews,
    prepareTour: scene.prepareTour,
    tourStudio: scene.tourStudio,
    setCinematic,
    prepareEntrance() {
      const line = reduced.matches ? null : nextJoke()
      if (effects) {
        if (line) garage.prepareGreeting(line)
        else garage.unlock()
      }
      return line
    },
    toggleEffects,
    skipIntro,
    startDrive,
    setDriveView,
    pauseDrive,
    toggleDriveSound,
    freeInput,
    freeLooking(active) {
      if (free) free.looking = active
    },
    stageCrashTest,
    labMonitor(slot) {
      if (!free) return
      free.balcony = slot
      requestDraw()
    },
    chooseCrashTest,
    labMenu,
    pauseLab,
    scrubLab,
    resetLabCamera: () => setLabShot(free?.test?.shot === 'dummy' ? 'dummy' : 'auto'),
    leaveCrashTest,
    replayCrashTest,
    toggleTestCamera,
    freeLook,
    freeZoom,
    resetFreeLook,
    setFreeView,
    toggleFreeMonitor,
    tapFreeCabin,
    startFreeDrive,
    resetFreeDrive,
    endFreeDrive,
    toggleFreeSound,
    toggleRack,
    toggleRoof,
    toggleTrail,
    toggleTrailLights,
    toggleTrailer: () => toggleTrailer('trailer'),
    toggleCamper: () => toggleTrailer('camper'),
    toggleCamperDoor: () => useTrailer(false, true),
    toggleTrailerDoor: () => useTrailer(),
    testBrakes: () => useTrailer(true),
    loadBuild,
    showDetails,
    previewPaint,
    setPaint,
    savePaint,
    manageBuild,
    skipFitting,
    setInstant,
    prepareInspection: garage.unlock,
    beginInspection,
    endInspection,
    separate,
    inspectSystem,
    park,
    reset,
    group,
    inspect,
    renderStill: scene.renderStill,
    stopSpin: () => spin(false),
    toggle: () => spin(!spinning),
    hybrid,
    zoomIn: shortcuts['+'],
    zoomOut: shortcuts['-'],
    dispose() {
      disposed = true
      savePaint()
      events.abort()
      resize.disconnect()
      visibility.disconnect()
      cancelAnimationFrame(frame)
      cancelAnimationFrame(hoverFrame)
      clearTimeout(idleTimer)
      drive?.audio?.close()
      stopCrashSound()
      free?.audio?.close()
      meows.dispose()
      garage.dispose()
      hybrid.dispose()
      scene.dispose()
    },
  }
}

function ViewSelector({ controls, view, opened, close }) {
  const { t } = useLanguage()
  const [menu, setMenu] = useState(false)
  const box = useRef(null)
  const trigger = useRef(null)
  const allDoors = doors.every((key) => opened[key])
  const isDoor = doors.includes(view)
  useEffect(() => {
    if (!menu) return
    const outside = (e) => {
      if (!box.current.contains(e.target)) setMenu(false)
    }
    const escape = (e) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      setMenu(false)
      trigger.current.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [menu])
  function select(key) {
    controls.current.inspect(key)
    close()
  }
  return (
    <div
      className="view-selector garage-popover"
      id="garage-views"
      role="group"
      aria-label={t('Explore Pearl')}
    >
      {Object.entries(views).map(([key, label]) => (
        <button
          key={key}
          aria-pressed={view === key || (key === 'exterior' && isHeadlamp(view))}
          onClick={() => select(key)}
        >
          {t(label)}
        </button>
      ))}
      <div ref={box} className="door-picker">
        <button
          ref={trigger}
          aria-expanded={menu}
          aria-controls={menu ? 'door-menu' : undefined}
          aria-pressed={isDoor}
          onClick={() => setMenu(!menu)}
        >
          {t('Doors')}
          <ChevronDown size={14} />
        </button>
        {menu && (
          <div className="door-menu" role="group" aria-label={t('Inspect a door')} id="door-menu">
            {doors.map((key) => (
              <button key={key} aria-pressed={!!opened[key]} onClick={() => select(key)}>
                {t(panels[key].label)}
                <small>{t(view === key ? 'Close' : opened[key] ? 'View' : 'Open')}</small>
              </button>
            ))}
            <button
              onClick={() => {
                controls.current.group(doors, !allDoors)
                close()
              }}
            >
              {t(allDoors ? 'Close four doors' : 'Open four doors')}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// Pick once per page load so the intro stays consistent during navigation.
function chooseIntro() {
  const lines = [
    'I asked for a car wash. I got a website.',
    'My owner calls this a stock RAV4. Cute.',
    'I run on gas, electricity and compliments.',
    'I came with AWD. The website was extra.',
    'I’m a hybrid. He’s the one who needs a charge.',
    'I carry two bikes. Nobody logs my miles on Strava.',
    'I got a spoiler. The ending’s still Costco.',
    'Yes, the black trim was a whole thing.',
    'My good side? Give me 360 degrees.',
    'My owner tracks oil changes in Git.',
  ]
  const key = 'pearl-last-quote'
  let previous
  try {
    previous = sessionStorage.getItem(key)
  } catch {
    // Storage is optional in private browsing.
  }
  const choices = lines.filter((line) => line !== previous)
  const line = choices[Math.floor(Math.random() * choices.length)]
  try {
    sessionStorage.setItem(key, line)
  } catch {
    // The line still stays the same for this page.
  }
  return line
}
const openingLine = chooseIntro()

function pearlSays(view, consoleView) {
  if (consoleView) return 'Two cupholders. Three iced coffees.'
  if (isHeadlamp(view)) return 'A little close for an eye exam.'
  if (view === 'hood') return 'My gas engine works part-time.'
  if (view === 'hatch') return 'Four cats. Zero volunteers to drive.'
  if (doors.includes(view)) return 'There goes the air conditioning.'
  if (view === 'cabin') return 'Did you move my seat again?'
  return openingLine
}

function Guidance({ view, consoleView, catFocused }) {
  const { t } = useLanguage()
  if (consoleView) return t('Center console · Tap to return to the cabin')
  if (isHeadlamp(view))
    return (
      <>
        <span className="orbit-mouse">{t('Bi-LED headlight · Drag to inspect · Click to return')}</span>
        <span className="orbit-touch">{t('Bi-LED headlight · Swipe to inspect · Tap to return')}</span>
      </>
    )
  if (view === 'hood')
    return <span className="orange-cables">{t('Orange cables carry high-voltage power')}</span>
  if (view === 'hatch')
    return t(catFocused ? 'Tap to see all four cats' : 'Tap a carrier for a closer look')
  if (doors.includes(view)) return t('{name} door · Tap the door to close', { name: t(panels[view].label) })
  if (view === 'cabin')
    return (
      <>
        <span className="orbit-mouse">{t('Click a door, ignition or shifter · Drag to look around')}</span>
        <span className="orbit-touch">{t('Tap a door, ignition or shifter · Swipe to look around')}</span>
      </>
    )
  return (
    <>
      <span className="orbit-mouse">{t('Drag to rotate · Click a plate, light or panel')}</span>
      <span className="orbit-touch">{t('Swipe to rotate · Tap a plate, light or panel')}</span>
    </>
  )
}

function LampIcon() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 4c6.3.4 10 3.1 10 8s-3.7 7.6-10 8c-2.7-4.7-2.7-11.3 0-16Z M2 6h5 M1 10h5 M1 14h5 M2 18h5" />
    </svg>
  )
}

// The WebGL canvas is transparent. Recreate the studio behind its pixels,
// including the heading offset and the inset around detail views.
function studioPng(canvas) {
  const image = document.createElement('canvas')
  image.width = canvas.width
  image.height = canvas.height
  const context = image.getContext('2d', { alpha: false })
  const stage = canvas.parentElement
  const css = getComputedStyle(stage)
  const scale = image.height / stage.getBoundingClientRect().height
  const top = -stage.offsetTop * scale
  const height = image.height + parseFloat(css.marginBottom) * scale
  const background = context.createLinearGradient(0, top, 0, top + height)
  background.addColorStop(0, css.getPropertyValue('--studio-top'))
  background.addColorStop(0.42, css.getPropertyValue('--studio-mid'))
  background.addColorStop(1, css.getPropertyValue('--studio-base'))
  context.fillStyle = background
  context.fillRect(0, 0, image.width, image.height)
  context.drawImage(canvas, 0, 0)
  return new Promise((resolve, reject) => {
    image.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('PNG encoding failed'))),
      'image/png',
    )
  })
}

function CameraButton({ controls, onCapture }) {
  const { t } = useLanguage()
  const [status, setStatus] = useState('idle')
  useEffect(() => {
    if (status !== 'error') return
    const timer = setTimeout(() => setStatus('idle'), 5000)
    return () => clearTimeout(timer)
  }, [status])
  async function download() {
    if (!controls.current || status === 'saving') return
    onCapture()
    setStatus('saving')
    try {
      const blob = await studioPng(controls.current.renderStill())
      const link = document.createElement('a')
      link.download = 'pearl-' + Date.now() + '.png'
      link.href = URL.createObjectURL(blob)
      document.body.append(link)
      try {
        link.click()
      } finally {
        link.remove()
        setTimeout(() => URL.revokeObjectURL(link.href), 10000)
      }
      setStatus('idle')
    } catch {
      setStatus('error')
    }
  }
  return (
    <>
      <button
        type="button"
        className="camera-button"
        aria-label={t('Download current view as PNG')}
        title={t('Download current view as PNG')}
        aria-busy={status === 'saving'}
        onClick={download}
      >
        <Camera size={18} aria-hidden="true" />
      </button>
      {status === 'error' && (
        <span className="camera-error" role="alert">
          {t('Couldn’t save the image. Try again.')}
        </span>
      )}
    </>
  )
}

function GraphicsControls({ value, onChange }) {
  const { t } = useLanguage()
  const active = value.preset === 'Auto' ? value.recommended : value.preset
  return (
    <div className="graphics-settings" role="group" aria-label={t('Graphics settings')}>
      <div className="graphics-label">
        <strong>{t('Graphics')} · {t(active)}</strong>
        <span>{t('Recommended')} · {t(value.recommended)}</span>
      </div>
      <div className="graphics-presets" role="group" aria-label={t('Graphics quality')}>
        {graphicsPresets.map(preset => (
          <button key={preset} type="button" aria-pressed={value.preset === preset}
            title={preset === 'Auto'
              ? t('Use the recommended quality for this device')
              : t('{preset} quality', { preset: t(preset) })}
            onClick={() => onChange({ ...value, preset })}>
            {t(preset)}
          </button>
        ))}
      </div>
      <div className="graphics-options">
        <label title={t('Reduce resolution during motion and sharpen after you stop')}>
          <input type="checkbox" checked={value.adaptive}
            onChange={e => onChange({ ...value, adaptive: e.target.checked })} />
          {t('Adaptive resolution')}
        </label>
        <label title={t('Show FPS, frame time, resolution and rendering counts')}>
          <input type="checkbox" checked={value.stats}
            onChange={e => onChange({ ...value, stats: e.target.checked })} />
          {t('Frame stats')}
        </label>
      </div>
    </div>
  )
}

function ViewerProgress({ stage, inspection, direct }) {
  const { t } = useLanguage()
  const loading = !!stage
  const delayed = inspection && !direct
  const [visible, setVisible] = useState(loading && !delayed)
  useEffect(() => {
    if (loading) {
      if (visible) return
      if (delayed) {
        // One deadline across all milestones. A fast inspection never flashes.
        const timer = setTimeout(() => setVisible(true), 250)
        return () => clearTimeout(timer)
      }
      setVisible(true)
      return
    }
    if (!visible) return
    // The last tick fades independently. The viewer is already interactive.
    const timer = setTimeout(() => setVisible(false), 160)
    return () => clearTimeout(timer)
  }, [loading, delayed, visible])
  if (!visible) return null
  const { percent, detail, recent } = stage
    ? loadingProgress(stage, inspection, direct)
    : { percent: 100, detail: 'Ready', recent: [] }
  const title = t(inspection ? 'Preparing exploded view' : 'Loading 3D view')
  return (
    <div className="viewer-progress" data-complete={!stage}>
      <div className="progress-heading">
        <strong>{title}</strong>
        <span aria-hidden="true">{percent}%</span>
      </div>
      <div className="progress-track" role="progressbar" aria-label={title}
        aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ transform: 'scaleX(' + percent / 100 + ')' }} />
      </div>
      <div role="log" aria-label={t('Component loading log')} aria-relevant="additions">
        {recent.map((item) => (
          <span key={item} aria-hidden="true"><Check size={13} />{t(item)}</span>
        ))}
        <span key={detail} className="progress-current">{t(detail)}</span>
      </div>
    </div>
  )
}

export function PearlViewer({
  animation,
  intro,
  onLoaded,
  covered,
  renderDetails,
  inspecting,
  enterInspection,
  exitInspection,
}) {
  const { t } = useLanguage()
  const [drawer, setDrawer] = useState(null)
  const expanded = drawer === 'controls'
  const dock = useRef(null)
  const viewButton = useRef(null)
  const gearButton = useRef(null)
  const infoButton = useRef(null)
  const stage = useRef(null)
  const cinemaButton = useRef(null)
  const explodeButton = useRef(null)
  const driveButton = useRef(null)
  const drivePicker = useRef(null)
  const tour = animation.language
  const narration = useRef(null)
  const [driveLoad, setDriveLoad] = useState('idle')
  const [loadStage, setLoadStage] = useState('viewer')
  const driveFailed = () => setDriveLoad('error')
  const [plate, setPlate] = useState(savedPlate)
  const [editingPlate, setEditingPlate] = useState(false)
  function editPlate() {
    controls.current?.stopSpin()
    setEditingPlate(true)
  }
  function savePlate(next) {
    controls.current?.setPlate(next)
    setPlate(next)
    persist('plate', next)
    setEditingPlate(false)
  }
  const inspectionRef = useRef(inspecting)
  const welcome = useRef(intro ? 'waiting' : null)
  function dismissHint(event) {
    if (welcome.current !== null && !event.target.closest('.camera-button')) {
      welcome.current = null
      controls.current?.requestDraw()
    }
  }
  const coveredRef = useRef(covered || editingPlate)
  const controlsButton = useRef(null)
  const canvas = useRef(null)
  const dashboard = useRef(null)
  const controls = useRef(null)
  useEffect(() => {
    if (!intro && welcome.current === 'waiting') {
      welcome.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? null : 0
      controls.current?.requestDraw()
    }
  }, [intro])
  const [
    {
      ready,
      graphics,
      spinning,
      cinematic,
      driveView,
      manual,
      entering,
      caption,
      remark,
      parking,
      effects,
      drivePaused,
      navigation,
      rackOn,
      library,
      installing,
      catFocused,
      boxOpen,
      tentOpen,
      trailerOpen,
      camperOpen,
      testingBrakes,
      exploded,
      rackCaption: captionKey,
      rackProgress,
      driveMph,
      driveStation,
      conditions,
      gas,
      brake,
      action,
      driveSound,
      driveSoundError,
      consoleView,
      view,
      opened,
      zoom,
      unavailable,
      drl,
      highBeams,
      mode,
      sound,
      audioError,
    },
    setState,
  ] = useState({})
  const rackCaption = rackProgress ? rackProgress + ' · ' + t(captionKey) : captionKey && t(captionKey)
  // Direct links must render the first garage frame before the tour can
  // borrow its WebGL context. Covering the viewer earlier stops that frame.
  const suspended = covered || editingPlate || (!!tour && ready)
  const parked = ready && !suspended && !inspecting && !exploded && !cinematic && !driveView &&
    !manual && !installing && !drawer && graphics.recommended !== 'Low' && graphics.preset !== 'Low'
  useEffect(() => {
    if (!parked) return
    let idle, timer, stop
    function cancel() {
      clearTimeout(timer)
      if (idle != null) window.cancelIdleCallback(idle)
      stop?.()
      stop = null
    }
    function warm() {
      if (!document.hidden) stop = controls.current?.warmViews()
    }
    function schedule() {
      cancel()
      if (document.hidden) return
      timer = setTimeout(() => {
        if (window.requestIdleCallback) idle = window.requestIdleCallback(warm, { timeout: 500 })
        else warm()
      }, 250)
    }
    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => {
      document.removeEventListener('visibilitychange', schedule)
      cancel()
    }
  }, [parked, graphics?.preset])
  useEffect(() => {
    if (suspended) welcome.current = null
    coveredRef.current = suspended
    controls.current?.setCovered(suspended)
  }, [suspended])
  useEffect(() => {
    if (!tour) narration.current = null
  }, [tour])
  useEffect(() => {
    if (ready || unavailable) onLoaded()
  }, [ready, unavailable, onLoaded])
  const allOpen = ready && allPanels.every((key) => opened[key])
  const details = drawer === 'details'
  const workshop = drawer === 'gear' || details
  const detailsLibrary = details && (library ?? buildStore.open())
  useEffect(() => {
    if (ready && details) return controls.current?.showDetails()
  }, [ready, details])
  const activeView = views[view] ?? (doors.includes(view) ? 'Doors' : 'Exterior')
  function toggleDrawer(name) {
    if (name === 'gear' && drawer !== 'gear') {
      if (view !== 'exterior') controls.current.inspect('exterior')
      controls.current.stopSpin()
    }
    setDrawer((open) => (open === name ? null : name))
  }
  const closeDrawer = useCallback(() => {
    setDrawer(null)
    const trigger =
      { views: viewButton, gear: gearButton, details: infoButton, drive: driveButton, controls: controlsButton }[
        drawer
      ] ?? controlsButton
    if (drawer === 'gear' || drawer === 'details')
      requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
    else trigger.current?.focus({ preventScroll: true })
  }, [drawer])
  useEffect(() => {
    if (!drawer) return
    if (suspended || cinematic || driveView || manual || inspecting) {
      setDrawer(null)
      return
    }
    // Both panels stay open while the preview has pointer or keyboard focus.
    if (workshop) return
    const outside = (event) => {
      const container = drawer === 'drive' ? drivePicker : dock
      if (!container.current?.contains(event.target)) setDrawer(null)
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside)
    }
  }, [drawer, workshop, suspended, cinematic, driveView, !!manual, inspecting])
  useEffect(() => {
    let closed = false
    let cancelBuild, scene
    function disconnect() {
      closed = true
      cancelBuild?.()
      if (controls.current) controls.current.dispose()
      else scene?.dispose()
      controls.current = null
      scene = null
    }
    function fail(error) {
      if (closed) return
      if (import.meta.env.DEV && error) console.error(error)
      disconnect()
      setState({ unavailable: true })
    }
    import('./scene')
      .then(({ buildScene }) => {
        if (closed) return
        setLoadStage('studio')
        cancelBuild = runStartup(buildScene(canvas.current, !!tour || inspectionRef.current), setLoadStage, connect, fail)
      })
      .catch(fail)
    function connect(viewer) {
      cancelBuild = null
      scene = viewer
      setLoadStage('render')
      scene.setPlate(plate)
      const markers = Object.fromEntries(
        [...dashboard.current.children].map((el) => [el.dataset.control, el]),
      )
      controls.current = connectViewer(
        canvas.current,
        scene,
        markers,
        setState,
        fail,
        welcome,
        driveFailed,
        editPlate,
        inspectionRef.current,
        exitInspection,
      )
      controls.current.setCovered(coveredRef.current)
    }
    return disconnect
  }, [])

  // Both the URL and native browser navigation drive this same transition.
  // Keep the original viewer mounted so the camera and accessories survive.
  useEffect(() => {
    inspectionRef.current = inspecting
    if (!controls.current) return
    if (inspecting) {
      welcome.current = null
      setEditingPlate(false)
      setDrawer(null)
      controls.current?.beginInspection()
    } else {
      controls.current?.endInspection()
    }
  }, [ready, inspecting])

  async function startDrive() {
    if (driveLoad === 'loading' || !controls.current) return
    closeDrawer()
    const controller = controls.current
    setDriveLoad('loading')
    try {
      const line = controller.prepareEntrance()
      const { createHighway } = await import('./drive/world')
      if (controls.current !== controller) return
      controller.startDrive(createHighway, line ?? undefined)
      setDriveLoad('idle')
    } catch {
      if (controls.current === controller) driveFailed()
    }
  }
  function enterCinema() {
    controls.current?.setCinematic(true)
    // The same stage fills the viewport even if native fullscreen is unavailable.
    if (document.fullscreenEnabled) stage.current.requestFullscreen?.().catch(() => {})
  }

  const progress = !unavailable && !tour && (
    <ViewerProgress
      key={inspecting ? 'inspection' : 'garage'}
      stage={exploded?.loading || (!ready && loadStage)}
      inspection={!!exploded}
      direct={inspecting && !ready}
    />
  )
  return (
    <section
      className="pearl-viewer"
      aria-label={t('Interactive 3D view')}
      data-expanded={expanded}
      data-workshop={workshop ? drawer : undefined}
      data-cinematic={!!cinematic || !!tour}
      data-animation={!!tour}
      data-exploded={!!exploded}
      data-free={!!manual}
      data-driving={!!driveView}
      onPointerDownCapture={dismissHint}
      onClickCapture={dismissHint}
      onWheelCapture={dismissHint}
      onKeyDownCapture={dismissHint}
      onKeyDown={(e) => {
        if (drawer && e.key === 'Escape' && !e.target.closest('.door-picker:has(.door-menu)')) {
          e.preventDefault()
          closeDrawer()
        }
      }}
    >
      <div className="vehicle-heading">
        <div className="vehicle-copy">
          <h1>Pearl</h1>
          <p className="vehicle-model">2022 Toyota RAV4 Hybrid SE AWD</p>
          <p className="pearl-quote">
            <q>{t(pearlSays(view, consoleView))}</q>
          </p>
          {intro && progress}
        </div>
        <button
          type="button"
          className="vehicle-info icon-btn"
          ref={infoButton}
          aria-label={t('Vehicle details')}
          aria-expanded={details}
          aria-controls={details ? 'vehicle-details' : undefined}
          onClick={() => toggleDrawer('details')}
        >
          <Info size={19} />
        </button>
      </div>
      {/* Scenic Drive and Free drive are temporarily hidden. Keep their controls for re-enabling.
      {ready && !cinematic && (
        <DriveButton
          trigger={driveButton}
          root={drivePicker}
          open={drawer === 'drive'}
          toggle={() => toggleDrawer('drive')}
          mode={mode}
          cabin={view === 'cabin'}
          sound={sound}
          audioError={audioError}
          startFree={() => {
            closeDrawer()
            controls.current.startFreeDrive()
          }}
          load={driveLoad}
          start={startDrive}
        />
      )}
      */}
      {ready && !cinematic && !inspecting && (
        <div className="drive-entry">
          <button
            type="button"
            className="animation-entry"
            aria-haspopup="dialog"
            disabled={installing}
            onClick={() => {
              setDrawer(null)
              controls.current.setCovered(true)
              narration.current = prepareNarration(animation.preferredLanguage)
              animation.changeTour(animation.preferredLanguage)
            }}
          >
            <CirclePlay size={18} aria-hidden="true" /> {t('Animation')}
          </button>
        </div>
      )}
      {ready && (
        <button
          type="button"
          ref={cinemaButton}
          className="icon-btn cinema-entry"
          title={t('Cinematic mode')}
          aria-label={t('Cinematic mode')}
          onClick={enterCinema}
        >
          <Maximize size={18} />
        </button>
      )}
      <div
        ref={stage}
        className="orbit-stage"
        data-mode={mode}
        data-drl={drl}
        data-high-beams={highBeams}
        data-view={tour ? 'exterior' : view}
      >
        {!intro && progress}
        {!unavailable && (
          <canvas
            ref={canvas}
            aria-busy={!ready || !!exploded?.loading}
            tabIndex={ready ? 0 : -1}
            role="application"
            data-return-label={t('Return to cabin')}
            data-console-label={t('Inspect center console')}
            aria-label={t('Pearl, a 2022 Toyota RAV4 Hybrid SE in 3D')}
            aria-describedby={
              workshop
                ? 'workshop-help'
                : manual
                  ? 'free-drive-help'
                  : exploded
                    ? 'part-help'
                    : driveView
                      ? 'drive-help'
                      : cinematic
                        ? 'cinema-help'
                        : ready
                          ? 'orbit-help'
                          : undefined
            }
          />
        )}
        <div className="cabin-switches" ref={dashboard}>
          <button
            type="button"
            hidden
            data-control="navigation"
            aria-pressed={!!navigation}
            aria-label={t('Infotainment GPS')}
            title={
              navigation
                ? t('Return to the infotainment menu (G)')
                : t('Show live GPS on the infotainment screen (G)')
            }
          />
          <span
            aria-hidden="true"
            data-control="ignition"
            data-label={t('Start or stop hybrid')}
            data-on={mode !== 'off'}
          >
            <Power />
          </span>
        </div>
        {manual && (
          <FreeDriveControls stage={stage} trigger={driveButton} controls={controls} {...manual} />
        )}
        {exploded && (
          <ExplodedControls
            state={exploded}
            stage={stage}
            controls={controls}
            trigger={explodeButton}
            onDone={exitInspection}
          />
        )}
        {cinematic && (
          <CinemaControls
            stage={stage}
            controls={controls}
            trigger={cinemaButton}
            spinning={spinning}
          />
        )}
        {tour && (
          <Animation controls={controls} primed={narration.current} ready={ready} unavailable={unavailable}
            stage={loadStage} {...animation} />
        )}
        {driveView && (
          <DriveControls
            companion={rackOn}
            stage={stage}
            controls={controls}
            trigger={driveButton}
            preset={driveView}
            paused={drivePaused}
            entering={entering}
            greeting={caption}
            remark={remark}
            parking={parking}
            mph={driveMph}
            driveStation={driveStation}
            localTime={conditions.localTime}
            weather={conditions.weather}
            night={conditions.night >= 0.5}
            twilight={conditions.twilight > 0.4}
            morning={conditions.morning}
            gas={gas}
            brake={brake}
            action={action}
            sound={driveSound}
            soundError={driveSoundError}
          />
        )}
        {unavailable && (
          <div className="orbit-photo">
            <Photo name="pearl" alt={t('Pearl, a white RAV4 Hybrid with black trim')} />
          </div>
        )}
      </div>
      {details && (
        <WorkshopPanel details close={closeDrawer} library={detailsLibrary}
          spinning={spinning} controls={ready ? controls.current : null}>
          {renderDetails(detailsLibrary)}
        </WorkshopPanel>
      )}
      {!ready ? (
        !tour && <div className="viewer-loading">
          {unavailable && <p role="status">{t('3D view unavailable · Showing Pearl’s photo')}</p>}
        </div>
      ) : (
        <>
          {drawer === 'gear' && (
            <BuildPanel
              library={library}
              boxOpen={boxOpen}
              tentOpen={tentOpen}
              trailerOpen={trailerOpen}
              camperOpen={camperOpen}
              testingBrakes={testingBrakes}
              installing={installing}
              caption={rackCaption}
              controls={controls.current}
              close={closeDrawer}
            />
          )}
          <div
            className="orbit-dock"
            ref={dock}
            data-drawer={drawer === 'drive' ? '' : (drawer ?? '')}
          >
            <p id="orbit-help" className="orbit-status" aria-live="polite">
              <span className="orbit-guide">
                {view === 'exterior' && <Rotate3D size={17} aria-hidden="true" />}
                {view === 'exterior' && rackCaption ? (
                  rackCaption
                ) : (
                  <Guidance view={view} consoleView={consoleView} catFocused={catFocused} />
                )}
              </span>
              {installing && (
                <button className="skip-fitting" type="button" onClick={() => controls.current.skipFitting()}
                  aria-label={t('Skip installation')}>
                  <SkipForward size={14} aria-hidden="true" /> {t('Skip')}
                </button>
              )}
              <span className="orbit-keyboard">
                {view === 'exterior' && t('L inspects a headlight.') + ' '}
                {isHeadlamp(view) && t('L returns to the exterior.') + ' '}
                {view === 'cabin' && t('Tap a visible door panel to open or close it. C toggles the center console close-up.') + ' '}
                {t('Arrow keys rotate and tilt. Plus and minus zoom. Home resets the view.')}
              </span>
            </p>
            <div className="orbit-media" role="group" aria-label={t('View tools and accessories')}>
              <button
                type="button"
                className="spin-button"
                data-spinning={spinning}
                onClick={() => {
                  setDrawer(null)
                  controls.current?.toggle()
                }}
                aria-label={t(spinning ? 'Pause 360° auto-spin' : 'Start 360° auto-spin')}
                title={t(spinning ? 'Pause 360° auto-spin' : 'Start 360° auto-spin')}
              >
                <RotateCw size={18} aria-hidden="true" />
              </button>
              <CameraButton controls={controls} onCapture={() => setDrawer(null)} />
              <button
                type="button"
                className="garage-gear"
                ref={gearButton}
                aria-label={t('Accessories and builds')}
                aria-expanded={drawer === 'gear'}
                aria-controls={drawer === 'gear' ? 'garage-gear' : undefined}
                title={t('Accessories, presets and saved builds')}
                data-equipped={library.current.paint !== ORIGINAL_PAINT || !!library.current.spoiler || library.current.roof !== 'none' ||
                  library.current.hitch !== 'none' || frontLights.some(id => library.current[id]) ||
                  library.current.sport || library.current.wheels}
                onClick={() => toggleDrawer('gear')}
              >
                <Luggage size={18} aria-hidden="true" />
                <span className="gear-long">{t('Accessories')}</span>
                <span className="gear-short">{t('Build')}</span>
                <ChevronDown size={14} aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              className="garage-views"
              ref={viewButton}
              aria-label={t('Views, {view}', { view: t(activeView) })}
              aria-expanded={drawer === 'views'}
              aria-controls={drawer === 'views' ? 'garage-views' : undefined}
              onClick={() => toggleDrawer('views')}
            >
              {t(activeView)} <ChevronDown size={15} aria-hidden="true" />
            </button>
            {drawer === 'views' && (
              <ViewSelector controls={controls} view={view} opened={opened} close={closeDrawer} />
            )}
            <div className="orbit-actions">
              <button
                type="button"
                ref={explodeButton}
                className="explode-button"
                data-pulse={!intro && !suspended && !expanded}
                aria-label={t('Exploded view')}
                title={t('Exploded view')}
                onClick={() => {
                  if (effects) controls.current.prepareInspection()
                  enterInspection()
                }}
              >
                <Layers3 size={18} aria-hidden="true" /> <span>{t('Explode')}</span>
              </button>
              <button
                type="button"
                className="expand-controls"
                aria-label={t('Controls')}
                ref={controlsButton}
                aria-expanded={expanded}
                aria-controls="viewer-controls"
                onClick={() => toggleDrawer('controls')}
              >
                <SlidersHorizontal size={17} /> {t('Controls')}
              </button>
            </div>
            <div id="viewer-controls" className="viewer-controls garage-popover" hidden={!expanded}>
              <div className="controls-inner">
                <div className="control-row">
                  <div
                    className="hybrid-tools"
                    role="group"
                    aria-label={t('Simulated vehicle controls')}
                  >
                    <button
                      type="button"
                      className="beam-switch"
                      aria-label={t('High beams')}
                      aria-pressed={highBeams}
                      disabled={mode === 'off'}
                      title={
                        t(mode === 'off' ? 'Turn on Hybrid to use high beams' : 'Toggle high beams')
                      }
                      onClick={() => controls.current?.hybrid.toggleHighBeams()}
                    >
                      <LampIcon />
                      {t('High beams')}
                    </button>
                    <button
                      type="button"
                      className="engine-switch"
                      aria-label={t('Hybrid power')}
                      aria-pressed={mode !== 'off'}
                      title={t('Switch hybrid power and cabin displays on or off')}
                      onClick={() => controls.current?.hybrid.togglePower()}
                    >
                      <Power size={17} /> {t('Hybrid')}
                    </button>
                    <button
                      type="button"
                      className="sound-switch"
                      aria-label={t('Hybrid sound')}
                      aria-pressed={sound}
                      title={t(sound ? 'Mute' : 'Play hybrid sound')}
                      onClick={() => controls.current?.hybrid.toggleSound()}
                    >
                      {sound ? <Volume2 size={18} /> : <VolumeX size={18} />} {t('Sound')}
                    </button>
                  </div>
                  <div className="orbit-tools" role="group" aria-label={t('3D view controls')}>
                    <button
                      className="panel-master"
                      title={
                        t(allOpen ? 'Close doors, hood and liftgate' : 'Open doors, hood and liftgate')
                      }
                      onClick={() => controls.current.group(allPanels, !allOpen)}
                    >
                      {t(allOpen ? 'Close all' : 'Open all')}
                    </button>
                    <div className="orbit-zoom">
                      <button
                        className="icon-btn"
                        aria-label={t('Zoom out')}
                        title={t('Zoom out')}
                        disabled={zoom <= minZoom}
                        onClick={() => controls.current?.zoomOut()}
                      >
                        <Minus size={18} />
                      </button>
                      <button
                        className="icon-btn"
                        aria-label={t('Zoom in')}
                        title={t('Zoom in')}
                        disabled={zoom >= maxZoom(view)}
                        onClick={() => controls.current?.zoomIn()}
                      >
                        <Plus size={18} />
                      </button>
                    </div>
                    <button
                      className="secondary"
                      title={t('Reset view')}
                      aria-label={t('Reset view')}
                      onClick={() => controls.current?.reset()}
                    >
                      <RotateCcw size={17} />
                      <span>{t('Reset')}</span>
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  className="effects-switch"
                  aria-pressed={effects}
                  aria-label={t('Garage sounds')}
                  title={t('Doors, driver, accessory installs, trailer and exploded view sounds')}
                  onClick={() => controls.current.toggleEffects()}
                >
                  {effects ? <Volume2 size={16} /> : <VolumeX size={16} />} {t('Garage sounds')}
                </button>
                <button
                  type="button"
                  className="effects-switch"
                  onClick={() => {
                    closeDrawer()
                    editPlate()
                  }}
                  aria-haspopup="dialog"
                >
                  <RectangleEllipsis size={17} aria-hidden="true" /> {t('Edit plate')}
                </button>
                {expanded && (
                  <GraphicsControls value={graphics} onChange={controls.current.setGraphics} />
                )}
                <p className="orbit-instructions">
                  <span className="orbit-mouse">
                    {t('Click the car, then scroll to zoom. Drag up or down to tilt.')}
                  </span>
                  <span className="orbit-touch">{t('Pinch to zoom · Drag up or down to tilt')}</span>
                </p>
              </div>
            </div>
          </div>
        </>
      )}
      {editingPlate && (
        <PlateEditor value={plate} close={() => setEditingPlate(false)} save={savePlate} />
      )}
    </section>
  )
}
