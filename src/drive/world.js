import * as T from 'three'
import { cabinCamera, pedalCamera } from '../model/driverCamera'
import { makeHorizon } from './horizon'
import { makeRoad } from './road'
import { makeWoodland } from './woodland'
import { makeTraffic } from './traffic'
import { createDriveAudio } from './audio'

const up = new T.Vector3(0, 1, 0)
function driveCamera(camera, cabin, a, e, zoom, drive) {
  const aspect = camera.aspect
  camera.far = 600
  camera.near = cabin ? 0.024 : 0.1
  camera.zoom = zoom
  if (cabin) {
    if (drive.preset === 'pedals') pedalCamera(camera, a, e, zoom)
    else cabinCamera(camera, a, e, zoom, true, drive.preset === 'driver')
    camera.position.applyAxisAngle(up, drive.yaw)
    camera.rotateOnWorldAxis(up, drive.yaw)
  } else {
    // Nudge the front camera toward the lane center while overtaking so
    // the slower car stays visible rather than clipping through the lens.
    if (drive.preset === 'front') a += 0.345 * (drive.offset / 3.66) * Math.max(0, Math.cos(a)) ** 2
    // Move portrait cameras toward the lane center to keep traffic in sight.
    a -= 0.32 * T.MathUtils.smoothstep(1.5 - aspect, 0, 0.8) * Math.sin(2 * a)
    const side = Math.abs(Math.sin(a))
    const radius = 7.16 + side * 0.63
    const pitch = Math.max(0.058 + side ** 4 * 0.19, e)
    camera.position.set(
      -radius * Math.cos(a) * Math.cos(pitch),
      1 + radius * Math.sin(pitch),
      radius * Math.sin(a) * Math.cos(pitch),
    )
    camera.lookAt(0, 0.965, 0)
    camera.fov = T.MathUtils.radToDeg(
      2 * Math.atan(Math.max(0.363, (0.29 + side * 0.155) / aspect)),
    )
  }
  camera.updateProjectionMatrix()
}

// A separate depth-sharing pass keeps the studio shaders and lighting intact.
// Highway content is loaded only when Drive is requested.
export function createHighway(environment) {
  const world = new T.Scene()
  const road = makeRoad(),
    trees = makeWoodland(),
    traffic = makeTraffic()
  const sun = new T.DirectionalLight(0xfff2da, 2.05)
  sun.position.set(-4, 5, 3)
  world.environment = environment
  world.environmentIntensity = 0.54
  world.fog = new T.FogExp2(0xc0d6e1, 0.0093)
  world.add(
    makeHorizon(),
    road.group,
    trees.group,
    traffic.group,
    sun,
    new T.HemisphereLight(0xe2efff, 0x918679, 1.45),
  )

  const rear = new T.PerspectiveCamera(61, 2, 0.1, 600)
  rear.position.set(2.26, 1.28, 0)
  rear.lookAt(15, 1.28, 0)
  let lastRear = -1,
    target
  function draw(renderer, camera, view, drive) {
    const { distance, elapsed } = drive
    const cabin = view === 'cabin'

    traffic.update(drive, camera)
    // The footwell fills the frame. Continue the trip and audio but skip
    // both highway render passes and the mirror target while it is selected.
    if (drive.preset === 'pedals') {
      camera.updateMatrixWorld()
      renderer.clear()
      drive.audio?.update(drive, camera)
      return null
    }
    road.update(distance, drive.offset)
    trees.group.position.z = -drive.offset
    trees.update(distance)
    if (cabin && (elapsed < lastRear || Math.abs(elapsed - lastRear) > 0.12)) {
      rear.position.set(2.26, 1.28, 0).applyAxisAngle(up, drive.yaw)
      rear.rotation.set(0, drive.yaw - Math.PI / 2, 0)
      target ??= new T.WebGLRenderTarget(256, 128)
      renderer.setRenderTarget(target)
      renderer.render(world, rear)
      renderer.setRenderTarget(null)
      lastRear = elapsed
    }
    renderer.render(world, camera)
    // In the interior cameras the entire highway is behind the cabin.
    // Isolate the near pass so distant pavement never cuts across the driver.
    if (cabin) renderer.clearDepth()
    drive.audio?.update(drive, camera)
    return cabin ? target?.texture : null
  }
  function dispose() {
    target?.dispose()
    const resources = new Set()
    world.traverse((obj) => {
      if (!obj.isMesh) return
      if (obj.isInstancedMesh) resources.add(obj)
      resources.add(obj.geometry)
      resources.add(obj.material)
      if (obj.material.map) resources.add(obj.material.map)
    })
    for (const item of resources) item.dispose()
  }
  return {
    draw,
    driveCamera,
    dispose,
    createAudio: createDriveAudio,
  }
}
