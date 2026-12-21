import { PerspectiveCamera } from 'three'
import { makeLabObservers } from './labObservers.js'
import { measureLab } from './labReport.js'
import { makeCrashStructure } from './crashStructure.js'
import { makeTestOccupants } from './testOccupants.js'
import { raiseLabBench } from './labBench.js'
import { makeCrashDummy } from './crashDummy.js'
import { makeCrashFacility } from './crashFacility.js'
import { makeCrashDeformation } from './crashDeformation.js'
import { makeSideTracks } from './sideTracks.js'
import { makeSideCrush } from './sideCrush.js'
import { makeImpactCar } from './impactCar.js'
import { frameCrashCamera } from './labCamera.js'
import { frontalBody } from '../crashTest.js'
import { labPaint } from './labPaint.js'
import { makeLabInstruments } from './labInstruments.js'
import { makeLabLoom } from './labLoom.js'
import { prepareLabWindows } from './labWindows.js'
import { applyLabTargets } from './labTargets.js'
import { makeLabFluid, leakMph } from './labFluid.js'
import { labGlass } from './labGlass.js'
import { labWheels } from './labWheels.js'
import { makeDummyRelease } from './dummyRelease.js'
import { tearShell } from './tearShell.js'
import { axis, steeringAngle } from './steering.js'
import { makeStructuralRig } from './structuralRig.js'
import { makeRestraintRig } from './restraintRig.js'
import { makePreventionRig } from './preventionRig.js'
import { makeNightRig } from './nightRig.js'

export { frameCrashCamera }

const stations = {
  rollover: makeStructuralRig,
  roof: makeStructuralRig,
  restraint: makeRestraintRig,
  front: makePreventionRig,
  rear: makePreventionRig,
  night: makeNightRig,
}

function smooth(time, start, duration) {
  const u = Math.min(1, Math.max(0, (time - start) / duration))
  return u * u * (3 - 2 * u)
}

// Preserve the striker's soft shadow and the opacity of the lab decals.
function opacityControl(group) {
  const materials = new Map()
  group.traverse(({ material: m }) => {
    if (m)
      materials.set(m, { transparent: m.transparent, depthWrite: m.depthWrite, opacity: m.opacity })
  })
  let previous = 1
  return (opacity) => {
    if (opacity === previous) return
    previous = opacity
    group.visible = opacity > 0
    for (const [material, home] of materials) {
      const fade = opacity < 1
      const transparent = home.transparent || fade
      if (material.transparent !== transparent) {
        material.transparent = transparent
        material.needsUpdate = true
      }
      material.depthWrite = !fade && home.depthWrite
      material.opacity = opacity * home.opacity
    }
  }
}

export function makeCrashStage(scene, body, wheels, parts, shadow, companion = false) {
  const hall = makeCrashFacility()
  const observers = makeLabObservers(companion)
  observers.root.position.set(5.7, 2.85, -8.55)
  const balcony = new PerspectiveCamera(20.4, 1.85, 0.04, 6.2)
  balcony.name = 'Observation camera'
  balcony.position.set(5.7, 4.36, -5.65)
  balcony.lookAt(5.7, 4.26, -8.55)
  balcony.layers.enable(1)
  hall.root.add(observers.root, balcony)
  const setBarrier = opacityControl(hall.barrier)
  const setInstruments = opacityControl(hall.instruments)
  const restoreBench = raiseLabBench(parts)
  const dummy = makeCrashDummy()
  const occupants = makeTestOccupants()
  const instruments = makeLabInstruments()
  const loom = makeLabLoom()
  scene.add(hall.root)
  body.add(dummy.root, occupants.root, instruments.root, loom.root)
  const axles = labWheels(wheels, shadow)
  const steering = body.getObjectByName('steering-wheel')
  const context = { scene, body, wheels, shadow, parts, hall, dummy, occupants }
  const seated = { impactTime: -1, mph: 0, side: 0, crush: 0, steering: 0 }
  let removeTargets, windows, fluid
  let restorePaint, station, shell, release
  let mode, speed, glass, deformation, structure, striker, tracks, fadeStriker

  function clear() {
    shell?.dispose()
    shell = null
    removeTargets?.()
    windows?.dispose()
    fluid?.dispose()
    removeTargets = windows = fluid = null
    release?.dispose()
    release = null
    if (station) {
      station.dispose()
      station = null
      hall.root.visible = true
      wheels.userData.roll(0, 0)
      steering?.quaternion.identity()
    }
    axles.reset()
    body.rotation.set(0, 0, 0)
    body.position.set(0, 0, 0)
    body.parent.rotation.y = 0
    restorePaint?.()
    restorePaint = null
    glass?.dispose()
    deformation?.dispose()
    structure?.dispose()
    striker?.dispose()
    tracks?.dispose()
    glass = deformation = structure = striker = tracks = fadeStriker = null
  }

  // Prepare only the selected impact zone. A replay can reuse its batches,
  // but choosing another test restores the original panels first.
  function prepare(next, test) {
    const { mph } = test
    if (mode === next && speed === mph) return
    speed = mph
    clear()
    mode = next
    const impact = typeof mode === 'number'
    if (mode?.program) {
      station = stations[mode.program](context, mode)
      scene.add(station.root)
      if (mode.program === 'restraint') return
    } else if (impact) prepareImpact(test)

    // Apply the test finish to the active rig, including any released panels.
    // The shell split then inherits the prepared glass, paint and equipment.
    windows = prepareLabWindows(parts, test)
    removeTargets = applyLabTargets({ ...context, debris: deformation?.root })
    if (impact && mph > 130) shell = tearShell(context, mode, release?.mount)
  }

  function prepareImpact(test) {
    const { mph } = test
    if (mode) {
      striker = makeImpactCar()
      fadeStriker = opacityControl(striker.root)
      tracks = makeSideTracks(wheels, mode, mph)
      scene.add(striker.root, tracks.root)
      deformation = makeSideCrush(parts, mode, mph)
    } else {
      structure = makeCrashStructure(mph)
      body.add(structure.root)
      deformation = makeCrashDeformation(parts, mph)
    }
    scene.add(deformation.root)
    glass = labGlass(parts, mode, mph)
    if (mph >= 28) restorePaint = labPaint(parts)
    if (mph === 150) release = makeDummyRelease(context, test)
    if (mph >= leakMph) {
      fluid = makeLabFluid(test)
      scene.add(fluid.root)
    }
  }

  function update(camera, test, reduced) {
    const side = test.side || 0
    prepare(test.program ? test : test.phase === 'ready' ? 'ready' : side, test)
    windows?.update(test, reduced)
    instruments.update(test, reduced)
    loom.update(test, reduced)
    const rail = (-side * Math.PI) / 2
    hall.root.rotation.y = rail
    hall.update(test)
    if (station) {
      const { distance, lateral = 0, pitch = 0, heave = 0, steer = 0 } = test.motion
      hall.root.visible = test.program !== 'night'
      hall.root.position.set(-test.x, 0, -lateral)
      setBarrier(0)
      setInstruments(0)
      body.parent.rotation.y = test.yaw
      body.rotation.set(test.roll, 0, pitch)
      body.position.set(0, heave, -0.46 * Math.sin(test.roll))
      wheels.userData.roll(distance, steer)
      seated.steering = steeringAngle({ free: true, steer })
      steering?.quaternion.setFromAxisAngle(axis, seated.steering)
      dummy.update(seated)
      occupants.update(seated)
      station.update(test, reduced)
      if (hall.root.visible) observers.update(test, reduced)
      frameCrashCamera(camera, test, reduced)
      return
    }
    if (side) {
      // Keep the simulation origin on Pearl. The floor, striker and debris
      // move relative to the same lateral displacement in world metres.
      hall.root.position.set(test.hitX, 0, side * (test.shift - 11.65))
      body.parent.rotation.y = test.yaw
      body.rotation.set(test.roll, 0, 0)
      body.position.set(0, -0.025 * Math.abs(test.roll), -0.46 * Math.sin(test.roll))
      axles.update(test)
      striker.root.position.set(test.hitX, 0, test.strikerZ)
      striker.root.rotation.y = rail
      tracks.update(test)
      striker.update(test)
      fadeStriker(
        test.inspect || (!reduced && test.shot === 'auto')
          ? 1 - smooth(test.elapsed, test.finish - 1.3, 0.8)
          : 1,
      )
    } else {
      hall.root.position.set(-test.x, 0, 0)
      const { pitch, x, y, lift } = frontalBody(test)
      body.rotation.set(0, 0, pitch)
      body.position.set(x, y, 0)
      axles.update(test, lift)
      structure?.update(test)
    }
    observers.update(test, reduced)
    // Use the same rigs as the scene, once per test, before the first launch.
    if (test.phase !== 'ready' && !test.report) test.report = measureLab(test, dummy, occupants)
    dummy.update(test)
    occupants.update(test)
    deformation?.update(test)
    glass?.update(test)
    shell?.update(test)
    release?.update(test)
    fluid?.update(test, reduced)
    setBarrier(frameCrashCamera(camera, test, reduced))
    setInstruments(
      smooth(side ? side * (test.hitX - camera.position.x) : camera.position.z, -2.5, 2.5),
    )
  }

  // Render directly into the inset without another context, frame copy or
  // simulation tick. The lens is fixed to the hall as the lane moves.
  function monitor(renderer, slot, width, height) {
    if (!slot) return
    const w = slot.offsetWidth,
      h = slot.offsetHeight
    if (!w || !h) return
    const x = slot.offsetLeft,
      y = height - slot.offsetTop - h
    balcony.aspect = w / h
    balcony.updateProjectionMatrix()
    renderer.setScissorTest(true)
    try {
      renderer.setViewport(x, y, w, h)
      renderer.setScissor(x, y, w, h)
      renderer.render(scene, balcony)
    } finally {
      renderer.setScissorTest(false)
      renderer.setViewport(0, 0, width, height)
      renderer.setScissor(0, 0, width, height)
    }
  }
  function dispose() {
    clear()
    instruments.dispose()
    loom.dispose()
    observers.dispose()
    restoreBench()
    dummy.root.removeFromParent()
    dummy.dispose()
    occupants.dispose()
    hall.root.removeFromParent()
    hall.dispose()
  }
  return { update, dispose, monitor }
}
