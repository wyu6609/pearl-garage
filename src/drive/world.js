import * as T from 'three'
import { makeBoarding } from '../model/boarding.js'
import { arrivalCamera } from './arrivalCamera.js'
import { roadMix } from './entrance.js'
import { cabinCamera, frameParkingShift, pedalCamera } from '../model/driverCamera'
import { frameMirror, mirrorSize, mirrorTarget, mirrorWindow } from '../model/mirrorCapture.js'
import { mirrorCenter, mirrorSpan } from '../model/sightlines.js'
import { makeHorizon } from './horizon'
import { atmosphere } from './atmosphere.js'
import { makeRain } from './rain.js'
import { makeRoad } from './road'
import { makeWoodland } from './woodland'
import { makeCity } from './city.js'
import { makeStreetLife } from './streetLife.js'
import { makeSuburb } from './suburb.js'
import { makeWaterfront } from './waterfront.js'
import { makeHollandTunnel } from './holland.js'
import { makeJerseyCity } from './jersey.js'
import {
  routeLength,
  approachLength,
  harborStart,
  libertyAt,
  downtownAt,
  narrowsAt,
  narrowsEnd,
  bridgeAt,
  coneyAt,
  parkwayAt,
  shoreAt,
  portAt,
  meadowsAt,
  palisadesAt,
  centralAt,
  walkAt,
  turnAt,
} from './route.js'
import { makeNarrows } from './narrows.js'
import { makeConeyIsland } from './coney.js'
import { makeParkway } from './parkway.js'
import { makeCentralPark } from './centralPark.js'
import { makeHudsonWalk } from './hudsonWalk.js'
import { makeTurnBlocks } from './turnBlocks.js'
import { makeTurnSignals } from './turnSignals.js'
import { makeShore } from './shore.js'
import { makePort } from './port.js'
import { makeMeadows } from './meadows.js'
import { makePalisades } from './palisades.js'
import { cityAt, suburbsAt, avenueZ, tourStation, tunnelAt, jerseyAt } from './tour.js'
import { makeTraffic } from './traffic'
import { createDriveAudio } from './audio'

const up = new T.Vector3(0, 1, 0)
const smooth = T.MathUtils.smoothstep
const windowAt = (s, lo, hi, fade) => smooth(s, lo - fade, lo) * (1 - smooth(s, hi, hi + fade))
function driveCamera(camera, cabin, a, e, zoom, drive, rack = false, roof = false, trailer = false) {
  const aspect = camera.aspect
  let verticalOffset = 0
  camera.far = 600
  camera.near = cabin ? 0.024 : 0.1
  camera.zoom = zoom
  if (cabin) {
    if (drive.preset === 'pedals') pedalCamera(camera, a, e, zoom)
    else cabinCamera(camera, a, e, zoom, true, drive.preset === 'driver', rack)
    if (drive.preset === 'cabin' && drive.intro?.parking) {
      frameParkingShift(camera, smooth(drive.intro.clock, 0.15, 2.4))
    }
    camera.position.applyAxisAngle(up, drive.yaw)
    camera.rotateOnWorldAxis(up, drive.yaw)
  } else {
    // Nudge the front camera toward the lane center while overtaking so
    // the slower car stays visible rather than clipping through the lens.
    if (drive.preset === 'front' && (!drive.tour || drive.tour.passing))
      a += 0.345 * (drive.offset / 3.66) * Math.max(0, Math.cos(a)) ** 2
    // Move portrait cameras toward the lane center to keep traffic in sight.
    a -= 0.32 * T.MathUtils.smoothstep(1.5 - aspect, 0, 0.8) * Math.sin(2 * a)
    // Gently follow the skyline in chase view, keeping Pearl in frame.
    // A manual orbit, reduced motion or the garage transition takes priority.
    const lap = drive.distance % routeLength
    const aim =
      drive.preset === 'chase' && !drive.reduced
        ? smooth(-Math.cos(a), 0.75, 0.97) *
          (1 - smooth(e, 0.21, 0.38)) *
          (drive.intro?.parking ? roadMix(drive.intro.time, true) : 1)
        : 0
    const station = drive.tour ? tourStation(drive.distance) : -900
    const local = station - jerseyAt
    const park = station - centralAt
    const walk = station - walkAt
    const street = station - turnAt
    const cityView = Math.max(
      windowAt(park, 100, 1100, 80),
      windowAt(walk, 65, 865, 85),
      windowAt(local, 65, 240, 63),
    )
    const jerseyView = Math.max(
      windowAt(lap, shoreAt + 220, shoreAt + 1900, 160),
      windowAt(lap, portAt + 220, portAt + 1850, 160),
      windowAt(lap, meadowsAt + 410, meadowsAt + 2010, 180),
      windowAt(lap, palisadesAt + 415, palisadesAt + 2600, 250),
    )
    const turnView = Math.max(windowAt(street, 377, 435, 35), windowAt(street, 537, 595, 35))
    const vista =
      aim *
      Math.max(
        windowAt(lap, harborStart, narrowsEnd, 175),
        0.96 * windowAt(lap, coneyAt, parkwayAt - 50, 130),
        0.75 * windowAt(lap, parkwayAt + 1170, parkwayAt + 1540, 140),
        windowAt(lap, bridgeAt - 380, downtownAt + 34, 175),
        0.75 * cityView,
        0.9 * jerseyView,
        0.37 * turnView,
      )
    a +=
      aim *
      (0.57 * windowAt(lap, libertyAt - 165, libertyAt - 69, 140) -
        0.14 * windowAt(lap, downtownAt - 240, downtownAt - 60, 135) -
        0.2 * windowAt(local, 178, 247, 72) -
        0.48 * windowAt(lap, coneyAt + 208, coneyAt + 278, 70) -
        0.37 * windowAt(lap, coneyAt + 400, coneyAt + 485, 90) -
        0.37 * windowAt(lap, parkwayAt + 1350, parkwayAt + 1460, 97) -
        0.4 * windowAt(park, 188, 256, 78) -
        0.28 * windowAt(park, 565, 618, 52) -
        0.38 * windowAt(park, 958, 1030, 65) -
        0.42 * windowAt(walk, 115, 187, 68) -
        0.4 * windowAt(walk, 714, 807, 86) -
        0.33 * windowAt(lap, shoreAt + 617, shoreAt + 750, 110) +
        0.59 * windowAt(lap, shoreAt + 1280, shoreAt + 1440, 170) -
        0.29 * windowAt(lap, portAt + 325, portAt + 739, 180) -
        0.38 * windowAt(lap, meadowsAt + 1030, meadowsAt + 1250, 180) -
        0.41 * windowAt(lap, palisadesAt + 1450, palisadesAt + 1720, 150) +
        0.2 * turnView)
    const side = Math.abs(Math.sin(a))
    // Look over the trailer roof in chase. A flatter side angle keeps
    // Pearl and the hitch visible as the player orbits the rig.
    const radius = trailer
      ? 12.8 + 1.55 * vista
      : 7.16 + side * 0.63 + 1.55 * vista + (rack ? 1.24 : 0)
    const center = trailer ? 2 : rack ? 0.42 : 0
    const pitch = Math.max(trailer ? 0.35 - 0.12 * side ** 2 : 0.058 + side ** 4 * 0.19, e)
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
    camera.position.y += 1.26 * lookAhead + 0.8 * vista + 1.15 * aim * turnView
    const bore = drive.tour
      ? windowAt(tourStation(drive.distance), tunnelAt - 12, jerseyAt + 12, 24)
      : 0
    if (bore) {
      const p = camera.position
      p.z = T.MathUtils.lerp(p.z, T.MathUtils.clamp(p.z, -4.85, 4.6), bore)
      p.y = T.MathUtils.lerp(p.y, Math.min(p.y, 4.18 - 0.055 * p.z ** 2), bore)
    }
    camera.lookAt(
      center - 2.1 * lookAhead,
      0.965 + 0.36 * lookAhead + 1.56 * vista + 0.65 * turnView * aim,
      0,
    )
    let halfSpan = Math.max(0.363 + 0.14 * vista, (0.29 + side * 0.155 + 0.12 * vista) / aspect)
    if (trailer) {
      // Leave room for the swinging tail on phones. Inside the tunnel the
      // walls shorten an orbit, so widen the lens instead of moving outside.
      halfSpan = Math.max(
        0.425 + 0.14 * smooth(pitch, 0.35, 0.85) + 0.16 * vista + 0.12 * lookAhead,
        (0.4 + 0.06 * side + 0.03 * lookAhead) / aspect,
      )
      if (bore) {
        const ground = Math.hypot(camera.position.x - center, camera.position.z)
        const wall = (1 - smooth(ground, 7, 12)) * smooth(bore, 0, 0.7)
        const fit = Math.max(6.3, 8.9 / aspect) / ground
        halfSpan = T.MathUtils.lerp(halfSpan, Math.max(halfSpan, fit), wall)
      }
    }
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(halfSpan))
    if (drive.intro) verticalOffset = arrivalCamera(camera, drive, rack, a, pitch, radius, roof, trailer)
    if (drive.tour && !drive.tour.passing && drive.yaw) {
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
  const waterfront = makeWaterfront()
  const tunnel = makeHollandTunnel()
  const jersey = makeJerseyCity()
  world.add(city.group, suburbs.group, waterfront.group, tunnel, jersey.group)
  const signals = makeTurnSignals()
  const streetLife = makeStreetLife()
  world.add(streetLife.group)
  const scenic = [
    [makeNarrows(), narrowsAt, 910, false, 525],
    [makeConeyIsland(), coneyAt, 800],
    [makeParkway(trees.nursery), parkwayAt, 2450],
    [makeCentralPark(trees.nursery), centralAt, 1200, true],
    [makeHudsonWalk(trees.nursery), walkAt, 1160, true],
    [makeTurnBlocks(trees.nursery), turnAt, 1000, true],
    [makeShore(trees.nursery), shoreAt, 2450],
    [makePort(trees.nursery), portAt, 2300],
    [makeMeadows(trees.nursery), meadowsAt, 2450],
    [makePalisades(trees.nursery), palisadesAt, 3400],
  ]
  world.add(signals.group, ...scenic.map(([scene]) => scene.group))
  function scenery(lap, s, drive) {
    for (const [scene, start, length, street, reach = 350] of scenic) {
      const local = (street ? s : lap) - start
      scene.group.visible = local > -reach && local < length + reach
      if (!scene.group.visible) continue
      scene.group.position.set(local, 0, (street ? avenueZ : 0) - drive.offset)
      scene.update(local, drive.conditions, drive.elapsed, drive.reduced)
    }
    signals.group.visible = s > turnAt + 210 && s < turnAt + 790
    if (signals.group.visible) {
      signals.group.position.set(s - turnAt, 0, avenueZ - drive.offset)
      signals.update(s - turnAt, drive)
    }
  }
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
    const seated = drive.preset === 'cabin' && !drive.intro
    const viewportWidth = camera.userData.viewportHeight * camera.aspect
    for (const mirror of mirrors) {
      const { side, origin, glass, lastTime } = mirror
      glass.center.copy(origin).applyAxisAngle(up, drive.yaw)
      if (!frustum.intersectsSphere(glass)) continue
      const close =
        seated && (drive.mirror === side || (drive.mirror == null && camera.zoom > 1.65))
      const crop = mirrorWindow(side, seated)
      const [width, height] = mirrorSize(side, close, viewportWidth)
      // A zoom or camera change must refresh immediately even while paused.
      const age = drive.elapsed - lastTime
      if (
        mirror.crop === crop &&
        mirror.target?.width === width &&
        age >= 0 &&
        age < 1 / (close ? 18 : 12) &&
        (!drive.paused || age === 0)
      )
        continue
      rear.position.copy(glass.center)
      rear.rotation.set(0, drive.yaw - Math.PI / 2, 0)
      if (!mirror.target) {
        mirror.target = mirrorTarget(width, height)
        textures[side] = mirror.target.texture
      } else mirror.target.setSize(width, height)
      mirror.crop = crop
      frameMirror(rear, crop)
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
    const lap = distance % routeLength
    const cover = drive.cover ?? 0
    const conditions = cover
      ? {
          ...drive.conditions,
          night: T.MathUtils.lerp(drive.conditions.night, 0.71, cover),
          rain: drive.conditions.rain * (1 - cover),
          mist: drive.conditions.mist * (1 - cover),
          twilight: drive.conditions.twilight * (1 - cover),
        }
      : drive.conditions
    lighting.update(conditions)
    // Lower the foothills into the haze as the route reaches open water.
    sky.material.uniforms.ridgeStrength.value =
      1 -
      Math.max(
        windowAt(lap, harborStart, turnAt + approachLength + 660, 290),
        windowAt(lap, shoreAt, meadowsAt + 2300, 310),
        0.6 * windowAt(lap, palisadesAt + 450, palisadesAt + 2650, 320),
      )
    // Distant towers should stay visible beyond the short woodland haze.
    const harbor = Math.max(
      windowAt(lap, harborStart, narrowsEnd, 290),
      windowAt(lap, bridgeAt - 365, downtownAt + 90, 290),
    )
    const open = Math.max(
      windowAt(lap, coneyAt, bridgeAt - 365, 180),
      windowAt(lap, shoreAt, palisadesAt + 3050, 225),
    )
    world.fog.density = T.MathUtils.lerp(
      world.fog.density,
      0.0037 + 0.0036 * conditions.mist + 0.002 * conditions.rain,
      open,
    )
    world.fog.density = T.MathUtils.lerp(
      world.fog.density,
      0.0027 + 0.0016 * conditions.rain + 0.0036 * conditions.mist,
      harbor,
    )
    const s = tourStation(distance)
    if (drive.tour) {
      const skyline = Math.max(
        windowAt(s, jerseyAt + 20, turnAt - 75, 65),
        windowAt(s, centralAt, tunnelAt - 105, 65),
      )
      world.fog.density = T.MathUtils.lerp(
        world.fog.density,
        0.0047 + 0.004 * conditions.mist + 0.002 * conditions.rain,
        skyline,
      )
    }
    traffic.update(drive, camera, conditions)
    rain.update(drive, camera.userData.viewportHeight * camera.aspect < 680)
    // The footwell fills the frame. Continue the trip and audio but skip
    // both highway render passes and the mirror target while it is selected.
    if (drive.preset === 'pedals') {
      camera.updateMatrixWorld()
      renderer.clear()
      return null
    }
    road.update(distance, drive.offset, conditions, drive.yaw, drive.braking)
    scenery(lap, s, drive)
    streetLife.update(lap, s, drive)
    waterfront.update(lap, drive.offset, conditions, drive.elapsed)
    district(city, s - cityAt, drive)
    district(suburbs, s - suburbsAt, drive)
    tunnel.visible = s > tunnelAt - 265 && s < jerseyAt + 265
    if (tunnel.visible) tunnel.position.set(s - tunnelAt, 0, avenueZ - drive.offset)
    jersey.group.visible = s > jerseyAt - 265 && s < walkAt + 265
    if (jersey.group.visible) {
      jersey.group.position.set(s - jerseyAt, 0, avenueZ - drive.offset)
      jersey.update(drive.conditions)
    }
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
