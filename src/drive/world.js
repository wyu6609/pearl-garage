import * as T from 'three'
import { makeBoarding } from '../model/boarding.js'
import { arrivalCamera } from './arrivalCamera.js'
import { roadMix } from './entrance.js'
import { cabinCamera, pedalCamera } from '../model/driverCamera'
import { mirrorCenter, mirrorSpan } from '../model/sightlines.js'
import { makeHorizon } from './horizon'
import { atmosphere } from './atmosphere.js'
import { makeRain } from './rain.js'
import { makeRoad } from './road'
import { makeWoodland } from './woodland'
import { makeCity } from './city.js'
import { makeSuburb } from './suburb.js'
import { cityAt, suburbsAt, avenueZ, tourStation } from './tour.js'
import { makeTraffic } from './traffic'
import { createDriveAudio } from './audio'

const up = new T.Vector3(0, 1, 0)
function driveCamera(camera, cabin, a, e, zoom, drive, rack = false) {
  const aspect = camera.aspect
  let verticalOffset = 0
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
    if (drive.preset === 'front' && !drive.tour)
      a += 0.345 * (drive.offset / 3.66) * Math.max(0, Math.cos(a)) ** 2
    // Move portrait cameras toward the lane center to keep traffic in sight.
    a -= 0.32 * T.MathUtils.smoothstep(1.5 - aspect, 0, 0.8) * Math.sin(2 * a)
    const side = Math.abs(Math.sin(a))
    const radius = 7.16 + side * 0.63 + (rack ? 1.24 : 0)
    const center = rack ? 0.42 : 0
    const pitch = Math.max(0.058 + side ** 4 * 0.19, e)
    camera.position.set(
      center - radius * Math.cos(a) * Math.cos(pitch),
      1 + radius * Math.sin(pitch),
      radius * Math.sin(a) * Math.cos(pitch),
    )
    // Lift the chase view gently above the queue so the crossings stay
    // visible over the roofs. Keep manual side views and Park unchanged.
    const age = drive.intersection?.age ?? -1
    const lookAhead =
      drive.preset === 'chase' && !drive.reduced
        ? T.MathUtils.smoothstep(age, 2, 9) *
          (1 - T.MathUtils.smoothstep(age, 26, 33)) *
          T.MathUtils.smoothstep(-Math.cos(a), 0.6, 1) *
          (drive.intro?.parking ? roadMix(drive.intro.time, true) : 1)
        : 0
    camera.position.y += 1.26 * lookAhead
    camera.lookAt(center - 2.1 * lookAhead, 0.965 + 0.36 * lookAhead, 0)
    camera.fov = T.MathUtils.radToDeg(
      2 * Math.atan(Math.max(0.363, (0.29 + side * 0.155) / aspect)),
    )
    if (drive.intro) verticalOffset = arrivalCamera(camera, drive, rack, a, pitch, radius)
    if (drive.tour && drive.yaw) {
      camera.position.applyAxisAngle(up, drive.yaw)
      camera.rotateOnWorldAxis(up, drive.yaw)
    }
  }
  camera.updateProjectionMatrix()
  if (verticalOffset) {
    // Offset the optical center without tilting the camera or resizing WebGL.
    camera.projectionMatrix.elements[9] = verticalOffset
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }
}

// A separate depth-sharing pass keeps the studio shaders and lighting intact.
// Highway content is loaded only when Drive is requested.
export function createHighway(environment) {
  const world = new T.Scene()
  // Multiply the highway pass by its reveal fraction (including alpha).
  // The studio backdrop shows through while Pearl stays fully opaque.
  const fade = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { mixAmount: { value: 1 } },
      depthWrite: false,
      depthTest: false,
      transparent: true,
      blending: T.CustomBlending,
      blendSrc: T.ZeroFactor,
      blendDst: T.SrcAlphaFactor,
      vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader:
        'uniform float mixAmount; void main(){gl_FragColor=vec4(0.,0.,0.,mixAmount);}',
    }),
  )
  fade.frustumCulled = false
  fade.renderOrder = 10000
  fade.visible = false
  world.add(fade)
  const road = makeRoad(),
    trees = makeWoodland(),
    traffic = makeTraffic()
  const city = makeCity()
  const suburbs = makeSuburb(trees.nursery)
  world.add(city.group, suburbs.group)
  function district(scene, s, drive) {
    scene.group.visible = s > -270 && s < 670
    if (!scene.group.visible) return
    scene.group.position.set(s, 0, avenueZ - drive.offset)
    scene.update(s, drive.conditions, drive.elapsed, drive.intersection)
  }
  const sky = makeHorizon()
  const rain = makeRain()
  const lighting = atmosphere(world, sky, road.poles)
  world.environment = environment
  world.add(sky, road.group, trees.group, traffic.group, rain.mesh)
  // Sample the highway at each housing so nearby cars have the correct
  // parallax. A mirror only needs a new texture when it is in view.
  const rear = new T.PerspectiveCamera(
    T.MathUtils.radToDeg(2 * Math.atan(mirrorSpan)),
    2,
    0.08,
    600,
  )
  const clip = new T.Matrix4()
  const frustum = new T.Frustum()
  const textures = {}
  const mirrors = [0, 1, -1].map((side) => ({
    side,
    origin: mirrorCenter(side),
    glass: new T.Sphere(new T.Vector3(), 0.13),
    lastTime: -1,
    target: null,
  }))
  function updateMirrors(renderer, camera, drive) {
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    for (const mirror of mirrors) {
      const { side, origin, glass, lastTime } = mirror
      glass.center.copy(origin).applyAxisAngle(up, drive.yaw)
      if (!frustum.intersectsSphere(glass)) continue
      const age = drive.elapsed - lastTime
      if (age >= 0 && age < 1 / 12 && (!drive.paused || age === 0)) continue
      rear.position.copy(glass.center)
      rear.rotation.set(0, drive.yaw - Math.PI / 2, 0)
      if (!mirror.target) {
        const width = side ? 512 : 768
        mirror.target = new T.WebGLRenderTarget(width, width / 2)
        textures[side] = mirror.target.texture
      }
      renderer.setRenderTarget(mirror.target)
      renderer.render(world, rear)
      mirror.lastTime = drive.elapsed
    }
    renderer.setRenderTarget(null)
  }
  function draw(renderer, camera, view, drive) {
    const { distance } = drive
    const cabin = view === 'cabin'

    fade.visible = !!drive.intro
    if (fade.visible)
      fade.material.uniforms.mixAmount.value = roadMix(drive.intro.time, drive.intro.parking)
    lighting.update(drive.conditions)
    traffic.update(drive, camera, drive.conditions)
    rain.update(drive, camera.userData.viewportHeight * camera.aspect < 680)
    // The footwell fills the frame. Continue the trip and audio but skip
    // both highway render passes and the mirror target while it is selected.
    if (drive.preset === 'pedals') {
      camera.updateMatrixWorld()
      renderer.clear()
      return null
    }
    road.update(distance, drive.offset, drive.conditions, drive.yaw, drive.braking)
    const s = tourStation(distance)
    district(city, s - cityAt, drive)
    district(suburbs, s - suburbsAt, drive)
    trees.group.position.z = -drive.offset
    trees.update(distance, drive.conditions)
    if (cabin) updateMirrors(renderer, camera, drive)
    renderer.render(world, camera)
    // In the interior cameras the entire highway is behind the cabin.
    // Isolate the near pass so distant pavement never cuts across the driver.
    if (cabin || drive.intro) renderer.clearDepth()
    return cabin ? textures : null
  }
  function dispose() {
    for (const mirror of mirrors) mirror.target?.dispose()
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
    lightVehicle: lighting.vehicle,
    makeBoarding,
    dispose,
    createAudio: createDriveAudio,
  }
}
