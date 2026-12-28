import * as T from 'three'
import { assembleExploded } from '../model/exploded.js'
import { resolution } from '../renderQuality.js'
import { createRigCache } from './rigCache.js'
import { shotAt } from './timeline.js'
import { createLabels } from './labels.js'
import { createGlassCar, tourLayout } from './glassCar.js'

export { createRigCache }

const chassisViews = new Set(['chassis', 'front', 'rear', 'pedal', 'steering', 'hydraulic', 'disc'])
const rad = Math.PI / 180

// Cache the outlines in car coordinates at an open and a seated pose. Using
// live bounds every frame would make the camera pulse with the spinning gears.
function measure(rig, view, cue) {
  const box = new T.Box3()
  const corners = []
  const part = new T.Vector3()
  for (const t of [0, 5]) {
    rig.update(view, cue.start + t, cue.spread(t))
    rig.root.updateMatrixWorld(true)
    rig.root.traverseVisible(mesh => {
      if (!mesh.isMesh || mesh.isInstancedMesh) return
      const geo = mesh.geometry
      if (!geo.boundingBox) geo.computeBoundingBox()
      const { min, max } = geo.boundingBox
      for (let i = 0; i < 8; i++) {
        part.set(i & 1 ? min.x : max.x, i & 2 ? min.y : max.y, i & 4 ? min.z : max.z)
        part.applyMatrix4(mesh.matrixWorld)
        box.expandByPoint(part)
        corners.push(part.clone())
      }
    })
  }
  const center = box.getCenter(new T.Vector3())
  for (const p of corners) p.sub(center)
  return { corners, center, bottom: box.min.y, size: box.getSize(new T.Vector3()).length() }
}

const right = new T.Vector3(), up = new T.Vector3(), back = new T.Vector3()
function frame(camera, bounds, yaw, pitch, zoom) {
  const { corners, center } = bounds
  back.set(-Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch))
  right.crossVectors(camera.up, back).normalize()
  up.crossVectors(back, right)
  const slope = Math.tan(13 * rad)
  let radius = 0
  for (const p of corners) {
    const reach = Math.max(Math.abs(p.dot(right)) / camera.aspect, Math.abs(p.dot(up)))
    radius = Math.max(radius, p.dot(back) + reach / (.89 * slope))
  }
  camera.position.copy(center).addScaledVector(back, radius)
  camera.lookAt(center)
  camera.near = radius * .015
  camera.far = radius * 4
  camera.fov = 26
  camera.zoom = zoom
  camera.updateProjectionMatrix()
}

// The shell borrows garage buffers and reflects the current vehicle build.
// Only the two independent animation rigs survive between cached visits.
export function* buildTour(studio) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera()
  const { renderer, environment, profile, carParts, wheels, fitment, shadow } = studio
  const cache = studio.rigCache ?? createRigCache()
  const canvas = renderer.domElement
  const size = resolution(profile)
  const outlines = new Map()
  scene.environment = environment
  scene.environmentIntensity = 1
  const key = new T.DirectionalLight(0xfff3df, 1.42)
  const rim = new T.DirectionalLight(0xc7e4ff, 1.74)
  key.position.set(-4, 7, 4)
  rim.position.set(3, 3, -5)
  scene.add(key, rim, new T.HemisphereLight(0xf8fbff, 0xdadce1, .82))
  // The same filtered perspective grid as Park. Shrink its spacing with the
  // isolated component so even a small pedal has a visible reference plane.
  const floor = studio.grid?.clone(false)
  if (floor) {
    floor.material = studio.grid.material.clone()
    floor.visible = true
    floor.material.uniforms.travel.value = 0
    floor.material.uniforms.phase.value.set(0, 0)
    floor.material.uniforms.strength.value = 1.85
    camera.layers.enable(1)
    scene.add(floor)
  }
  const contact = shadow.clone(false)
  contact.material = shadow.material.clone()
  contact.position.set(0, 0, 0)
  scene.add(contact)
  let power, chassis, shell, glass, labels, complete = false, disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    glass?.dispose()
    shell?.dispose()
    cache.release(scene)
    if (!studio.rigCache) cache.dispose()
    contact.material.dispose()
    floor?.material.dispose()
    scene.clear()
    renderer.renderLists.dispose()
  }
  try {
    cache.check()
    yield [22, 'Separating body panels']
    const assembly = assembleExploded(carParts, wheels, fitment, null, null, [], {
      animated: true, prepared: studio.prepared, bodyCache: studio.bodyCache,
    })
    // Forward cancellation to the garage generator, including borrowed buffers.
    try {
      let step = assembly.next()
      while (!step.done) {
        if (step.value === 'hybrid') yield [25, 'Connecting cooling and fuel lines']
        if (step.value === 'chassis') yield [28, 'Assembling subframes']
        if (step.value === 'grouping') yield [31, 'Fitting the body']
        if (step.value === 'equipment') yield [34, 'Mounting wheels']
        step = assembly.next()
      }
      shell = step.value
    } finally {
      assembly.return()
    }
    ;({ power, chassis } = yield* cache.acquire(scene))
    scene.add(shell.root, power.root, chassis.root)
    labels = createLabels(scene)
    glass = createGlassCar(renderer, shell, power, chassis, profile)
    scene.add(glass.backdrop)
    yield [88, 'Lighting the studio']
    cache.check()
    render(0, { yaw: 0, pitch: 0, zoom: 1 }, 0)
    if (!studio.prepared) yield [96, 'Preparing playback']
    cache.check()
    complete = true
    return { render, dispose }
  } finally {
    if (!complete) dispose()
  }

  function render(seconds, orbit, dt, markers, translations) {
    if (disposed || cache.disposed) return
    const { cue, yaw, pitch, spread } = shotAt(seconds)
    const { view } = cue
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    const ratio = size(w, h, dt, false, false, studio.adaptive)
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) {
      renderer.setDrawingBufferSize(w, h, ratio)
    }
    const layout = tourLayout(view, w, h)
    camera.clearViewOffset()
    camera.aspect = layout ? layout.width / layout.height : w / h
    const a = (yaw + orbit.yaw) * rad
    const e = T.MathUtils.clamp(pitch + orbit.pitch, -84, 84) * rad
    const car = view === 'car'
    if (floor) {
      floor.material.uniforms.pixelRatio.value = ratio
      floor.material.uniforms.strength.value = car ? 1.85 : .55
    }
    glass.backdrop.visible = !car
    shell.root.visible = contact.visible = car
    power.root.visible = !chassisViews.has(view) || view === 'rear'
    chassis.root.visible = chassisViews.has(view)
    if (car) {
      shell.frame(camera, a, e, orbit.zoom, { mode: 'all', amount: spread })
      if (floor) {
        floor.scale.setScalar(1)
        floor.position.set(0, -.004 - 1.85 * spread, 0)
      }
      contact.material.opacity = 1 - .87 * spread
      power.root.visible = spread > .01
      if (power.root.visible) power.update('all', seconds)
    } else {
      const rig = chassisViews.has(view) ? chassis : power
      const name = view === 'rearDrive' ? 'rear' : view
      if (layout && !outlines.has(cue)) outlines.set(cue, measure(rig, name, cue))
      rig.update(name, seconds, spread)
      if (view === 'rear') power.update('rear', seconds)
      if (layout) {
        const bounds = outlines.get(cue)
        frame(camera, bounds, a, e, orbit.zoom)
        if (view === 'shaft') {
          // Track along the rotating shaft, ending on the carrier hub.
          const target = back.set(-1.583, .511, -.045 + .246 * spread)
          const distance = Math.max(.98, (2.06 - 1.18 * spread) / camera.aspect)
          camera.position.set(-Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e))
            .multiplyScalar(distance).add(target)
          camera.lookAt(target)
          camera.far = Math.max(camera.far, distance * 4)
        }
        camera.setViewOffset(layout.width, layout.height, -layout.x, -layout.y, w, h)
        if (floor) {
          floor.scale.setScalar(bounds.size / 4.6)
          floor.position.set(bounds.center.x, bounds.bottom - bounds.size * .035, bounds.center.z)
        }
      } else {
        shell.frame(camera, a, e, orbit.zoom, { mode: 'all', amount: 0 })
        if (floor) {
          floor.scale.setScalar(1)
          floor.position.set(0, -.004, 0)
        }
      }
      glass.draw(view, layout, camera, orbit, w, h)
    }
    renderer.render(scene, camera)
    if (markers && !markers.hidden) labels(markers, view, camera, w, h, translations, layout)
  }
}
