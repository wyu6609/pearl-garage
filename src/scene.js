import { splitCabin } from './model/labCamera.js'
import { makeCrashStage } from './model/crashStage.js'
import * as THREE from 'three'
import { panelPose, introRackTilt, seatedAt, startAt, roadMix } from './drive/entrance.js'
import { engineMix } from './drive/trip.js'
import { isHeadlamp } from './inspection'
import { makeCrashDamage } from './model/crashDamage.js'
import { makePracticeCourse } from './model/practiceCourse.js'
import { makeRearCamera } from './model/rearCamera.js'
import { parkingCamera } from './model/parkingCamera.js'
import { followPearl, freeCockpit, makeTracks } from './model/freeCamera.js'
import { frameCamera, rig } from './model/articulation'
import { cabinDoorAt } from './model/cabinDoors.js'
import { addDriver } from './model/driver'
import { addTripCargo } from './model/tripCargo.js'
import { makePassenger } from './model/passenger.js'
import { walkOffTime } from './model/passengerWalk.js'
import { ridePanels, aboardAt } from './ride.js'
import { makeRoofKit } from './model/roofBox.js'
import { boxModel, roofDuration } from './roofKit.js'
import { makeTrailPackage } from './model/trailPackage.js'
import { guardLift } from './model/guardLift.js'
import { makeTrailer } from './model/trailer.js'
import { limitSportMotion, sportTravel } from './model/sportPackage.js'
import { makeBikeRack } from './model/bikeRack'
import { rackAngle, rackDuration, ease } from './rack'
import { makeExploded } from './model/exploded.js'
import { makePearl } from './model/body'
import { makeBodyPaint } from './model/bodyPaint.js'
import { switches } from './model/dashboard'
import { createVapor } from './model/vapor'
import { runningLights } from './model/runningLights'
import { createMirrors } from './model/reflections'
import { mirrorFocus, tabletFocus } from './model/sightlines'
import { makeWheels } from './pearlWheels'
import { repaintPlate } from './model/plate'

// A neutral cyclorama with broad strip lights. Reflections travel across the
// paint and glazing as the camera moves. The small HDR map is generated once.
function studioMap() {
  const w = 512,
    h = w / 2
  const data = new Float32Array(w * h * 4)
  const soft = (x, a, b) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  for (let j = 0; j < h; j++) {
    const y = Math.sin(Math.PI * ((j + 0.5) / h - 0.5))
    const sky = soft(y, -0.04, 0.66)
    const wall = 0.16 + 0.18 * sky + 0.42 * soft(-y, 0.18, 0.98)
    for (let i = 0; i < w; i++) {
      const theta = 2 * Math.PI * ((i + 0.5) / w - 0.5)
      const x = Math.cos(theta),
        z = Math.sin(theta)
      const panel = (distance, start, end) => 1 - soft(Math.abs(distance), start, end)
      const side =
        panel(y - 0.36 + 0.12 * x, 0.06, 0.235) * (0.2 + 2.95 * panel(x + 0.12, 0.42, 0.81))
      const back = panel(y - 0.64 + 0.15 * z, 0.12, 0.29) * panel(z - 0.12, 0.32, 0.82) * 2.4
      const top = soft(y, 0.73, 0.97) * 1.45
      const rim = panel(y - 0.047, 0.021, 0.062) * (0.2 + 0.5 * panel(z, 0.4, 0.95))
      const floor = panel(y + 0.29, 0.09, 0.24) * panel(x, 0.36, 0.76) * 0.52
      const n = (j * w + i) * 4
      const strip = panel(y - 0.19 - 0.09 * z, 0.009, 0.066) * (1.75 + 1.6 * panel(x, 0.56, 0.91))
      const long = panel(y - 0.58 + 0.15 * x, 0.04, 0.21) * panel(x - 0.38, 0.39, 0.78) * 1.44
      const screen = panel(y - 0.875 + 0.055 * z, 0.031, 0.08) * panel(x - 0.19, 0.2, 0.77) * 1.63
      const power =
        wall + side * 0.61 + back * 0.87 + top * 0.55 + rim + floor + strip + long + screen
      data[n] = power * (1.01 - 0.045 * sky)
      data[n + 1] = power
      data[n + 2] = power * (0.995 + 0.04 * sky)
      data[n + 3] = 1
    }
  }
  const map = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType)
  map.mapping = THREE.EquirectangularReflectionMapping
  map.needsUpdate = true
  return map
}

// Half-meter floor grid in world space. Filter the lines in screen pixels
// and let them disappear near the horizon before they become subpixel noise.
function studioGrid(pixelRatio) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      pixelRatio: { value: pixelRatio },
      strength: { value: 1 },
      phase: { value: new THREE.Vector2() },
      travel: { value: 0 },
      speed: { value: 0 },
    },
    vertexShader: `
      varying vec2 tile;
      void main() {
        tile = position.xy * 2.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float pixelRatio, strength, travel, speed;
      uniform vec2 phase;
      varying vec2 tile;
      void main() {
        vec2 uv = tile * mix(1.,6.,travel) + phase;
        vec2 pixel = max(fwidth(uv), vec2(.00001)) * pixelRatio;
        vec2 dist = abs(fract(uv + .5) - .5) / pixel;
        vec2 line = (1. - smoothstep(vec2(.04), vec2(.91), dist))
                  * (1. - smoothstep(vec2(.065), vec2(.2), pixel));
        float fade = 1. - smoothstep(6., 21., length(tile));
        // Fade only the grid at the controls, never the tires or paint.
        fade *= smoothstep(0., 42. * pixelRatio, gl_FragCoord.y);
        float ink = .128 * max(line.x, line.y);
        if (travel > 0.) {
          // A 4 m grid remains readable when fine lines approach the horizon.
          vec2 spacing = abs(fract(uv / 8. + .5) - .5)*8./pixel;
          vec2 major = (1.-smoothstep(vec2(.28),vec2(1.24),spacing)) *
                        (1.-smoothstep(vec2(.7),vec2(1.4),pixel));
          float crosshair = 1.-smoothstep(1.4,2.4,length(spacing));
          ink = ink*(1.-.65*smoothstep(7.,18.,speed)) +
                .19*max(major.x,major.y) + .22*crosshair;
        }
        gl_FragColor = vec4(.21, .25, .29, strength * fade * ink);
      }`,
  })
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), material)
  grid.rotation.x = -Math.PI / 2
  grid.renderOrder = -1
  grid.layers.set(1) // Exclude from mirror captures and panel picking.
  return grid
}

// A few soft contact shadows keep the wheels planted without a shadow pass.
function groundShadow(carrier = false, foot = false, trailer = false) {
  const surface = document.createElement('canvas')
  surface.width = 512
  surface.height = 256
  const ctx = surface.getContext('2d')
  ctx.scale(512 / 7, 256 / 3.5)
  ctx.translate(3.5, 1.75)
  function spot(x, z, w, h, alpha) {
    ctx.save()
    ctx.translate(x, z)
    ctx.scale(w, h)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, 'rgba(10,11,13,' + alpha + ')')
    g.addColorStop(0.57, 'rgba(15,15,17,' + alpha * 0.72 + ')')
    g.addColorStop(1, 'rgba(21,21,23,0)')
    ctx.fillStyle = g
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  if (trailer) {
    spot(0, 0, 1.96, 1.21, 0.66)
    spot(-1.65, 0, 0.99, 0.4, 0.22)
    for (const z of [-0.884, 0.884]) {
      spot(0.16, z, 0.46, 0.26, 0.88)
      spot(0.16, z, 0.29, 0.19, 0.98)
    }
  } else if (foot) {
    spot(0, 0, 2.85, 1.42, 0.39)
    spot(0, 0, 1.85, 0.78, 0.63)
  } else if (carrier) {
    spot(-0.21, 0, 0.54, 0.31, 0.47)
    spot(0.04, 0, 0.57, 1.14, 0.31)
    for (const z of [-0.5, 0.5]) spot(0.065, z, 0.45, 0.44, 0.27)
  } else {
    spot(0, 0, 2.78, 1.33, 0.66)
    for (const s of [-1, 1]) {
      spot(s * 0.95, 0, 1.69, 1.13, 0.85)
      for (const z of [-0.805, 0.805]) {
        spot(1.345 * s, z, 0.56, 0.369, 0.87)
        spot(1.345 * s, z, 0.31, 0.214, 0.99)
      }
    }
  }
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 3.5),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(surface),
      transparent: true,
      depthWrite: false,
    }),
  )
  // Soften the cut at the very bottom of a wide, shallow viewport.
  plane.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'diffuseColor.a *= smoothstep(0., 29., gl_FragCoord.y);\n#include <opaque_fragment>',
    )
  }
  plane.rotation.x = -Math.PI / 2
  return plane
}

export function createScene(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  if (!gl) throw new Error('WebGL 2 unavailable')
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 0.93
  const scene = new THREE.Scene()
  const vehicle = new THREE.Group()
  const camera = new THREE.PerspectiveCamera(17.7, 1, 0.024, 60)
  let stage,
    practice,
    damage,
    updateDriver,
    rack,
    rackShadow,
    roofKit,
    trailKit,
    trailer,
    inspection,
    carParts,
    cargo,
    passenger,
    lighting,
    body,
    paint,
    lights,
    vapor,
    pose,
    updateDashboard,
    mirrors,
    wheels,
    grid,
    highway,
    walker,
    shadow
  const studioRatio = Math.min(2, Math.max(1.35, window.devicePixelRatio || 1))
  // Cap fill rate on high-density phones, then adapt only after sustained slow frames.
  let driveRatio = Math.min(1.5, window.devicePixelRatio || 1),
    slow = 0
  const fill = new THREE.DirectionalLight(0xfffcf8, 0)
  const key = new THREE.DirectionalLight(0xfffcf8, 0.89)
  const rim = new THREE.DirectionalLight(0xf7f9ff, 0.82)
  const ambient = new THREE.HemisphereLight(0xf4f6ff, 0xd5d1cb, 0.51)
  const pick = new THREE.Raycaster()
  const hitSurfaces = []
  const glazing = new Set()
  const point = new THREE.Vector3()
  const targets = Object.entries(switches).map(([name, position]) => ({ name, position }))
  function locateControls(driving = false) {
    for (const target of targets) {
      target.visible = false
      if (driving !== (target.name === 'navigation')) continue
      point
        .set(...target.position)
        .applyMatrix4(body.matrixWorld)
        .project(camera)
      target.visible = Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && Math.abs(point.z) < 1
      target.x = (1 + point.x) * width * 0.5
      target.y = (1 - point.y) * height * 0.5
    }
    return targets
  }
  // Hit-test only the switch deck and the shifter, below the climate panel.
  const consoleDeck = new THREE.Box3(
    new THREE.Vector3(-0.43, 0.665, -0.12),
    new THREE.Vector3(-0.174, 0.761, 0.12),
  )
  const gearLever = new THREE.Box3(
    new THREE.Vector3(-0.37, 0.741, -0.084),
    new THREE.Vector3(-0.268, 0.89, -0.01),
  )
  function consoleAt(x, y) {
    pick.setFromCamera({ x, y }, camera)
    return pick.ray.intersectsBox(consoleDeck) || pick.ray.intersectsBox(gearLever)
  }
  let tablet, rearCamera, parkGrid
  function tabletAt(x, y) {
    pick.setFromCamera({ x, y }, camera)
    return pick.intersectObject(tablet, false).length > 0
  }
  function mirrorAt(x, y) {
    pick.setFromCamera({ x, y }, camera)
    return mirrors.sideAt(pick)
  }
  const plates = []
  const trailers = new Map()
  // Grow very small plates to a comfortable touch target. Check the
  // actual plate center for obstructions before accepting an edge tap.
  function nearbyPlate(x, y, touch) {
    for (const plate of plates) {
      if (plate.worldToLocal(point.copy(camera.position)).z <= 0) continue
      plate.getWorldPosition(point).project(camera)
      if (point.z < -1 || point.z > 1) continue
      const distance = Math.hypot((x - point.x) * width, (y - point.y) * height) / 2
      if (distance > (touch ? 22 : 10)) continue
      pick.setFromCamera(point, camera)
      if (pick.intersectObjects(hitSurfaces, false)[0]?.object === plate) return true
    }
    return false
  }
  function setPlate(plate) {
    repaintPlate(plates[0].material.map, plate)
  }
  function collectSurfaces() {
    hitSurfaces.length = 0
    let cover
    scene.traverseVisible((object) => {
      if (object.isMesh && (object.userData.plate || object.userData.trailerBody || !object.material.map?.isCanvasTexture))
        hitSurfaces.push(object)
      if (object.material?.name === 'pearl-lens-cover') cover = object
    })
    return cover
  }
  function panelAt(x, y, { touch = false, hingesOnly = false } = {}) {
    pick.setFromCamera({ x, y }, camera)
    const cover = collectSurfaces()
    const [hit] = pick.intersectObjects(hitSurfaces, false)
    for (let node = hit?.object; node; node = node.parent) {
      if (node.userData.camperDoor) return 'camperDoor'
      if (node.userData.trailerDoor) return 'trailerDoor'
    }
    // In Accessories the rear plate is part of the liftgate. Its enlarged
    // editor target would otherwise swallow taps near the handle on phones.
    if (!hingesOnly && (hit?.object.userData.plate || nearbyPlate(x, y, touch))) return 'plate'
    if (hit && hit.object === cover) return hit.point.z > 0 ? 'lampLeft' : 'lampRight'
    for (let current = hit?.object; current; current = current.parent) {
      if (current.userData.trailCarrier) return 'hatch'
      if (current.userData.panel) return current.userData.panel
    }
    // Phone-size lamps can be just 10px tall. Give misses a little vertical
    // tolerance, while respecting panel hits and occlusion by the car.
    if (touch && cover) {
      for (const dy of [-8, 8]) {
        pick.setFromCamera({ x, y: y + (2 * dy) / height }, camera)
        if (!pick.intersectObject(cover, false).length) continue
        const [nearby] = pick.intersectObjects(hitSurfaces, false)
        if (nearby?.object === cover) return nearby.point.z > 0 ? 'lampLeft' : 'lampRight'
      }
    }
    return null
  }
  const dispose = () => {
    stage?.dispose()
    trailKit?.dispose()
    damage?.dispose()
    if (practice) {
      scene.remove(practice.root)
      practice.dispose()
    }
    rearCamera?.dispose()
    highway?.dispose()
    mirrors?.dispose()
    vapor?.dispose()
    const geometries = new Set(),
      materials = new Set()
    scene.traverse((obj) => {
      if (obj.isInstancedMesh) obj.dispose()
      if (obj.isSkinnedMesh) obj.skeleton.dispose()
      if (obj.isMesh || obj.isPoints) {
        geometries.add(obj.geometry)
        materials.add(obj.material)
      }
    })
    geometries.forEach((g) => g.dispose())
    materials.forEach((mat) => {
      mat.map?.dispose()
      mat.dispose()
    })
    lighting?.dispose()
    renderer.dispose()
    // React Fast Refresh reuses the canvas for the next viewer. Forcing
    // context loss here would also invalidate that new renderer.
    if (!import.meta.hot || !canvas.isConnected) renderer.forceContextLoss()
  }
  try {
    const environment = studioMap()
    const pmrem = new THREE.PMREMGenerator(renderer)
    lighting = pmrem.fromEquirectangular(environment)
    scene.environment = lighting.texture
    scene.environmentIntensity = 0.81
    environment.dispose()
    pmrem.dispose()
    ;({ body, updateDashboard } = makePearl())
    carParts = body.children.slice()
    cargo = addTripCargo(body)
    tablet = body.getObjectByName('Infotainment')
    pose = rig(body)
    updateDriver = addDriver(body)
    mirrors = createMirrors(body, scene, renderer)
    paint = makeBodyPaint(body, mirrors.invalidate)
    body.traverse((part) => {
      const { material } = part
      if (part.userData.plate) plates.push(part)
      if (material?.userData.exteriorTint) glazing.add(material)
    })
    lights = runningLights(body)
    scene.add(fill)
    wheels = makeWheels()
    shadow = groundShadow()
    vehicle.add(body, wheels, shadow)
    scene.add(vehicle)
    vapor = createVapor(scene, body)
    key.position.set(-4, 4.2, 9)
    rim.position.set(4, 4.55, -9)
    scene.add(key, rim, ambient)
    renderer.setPixelRatio(studioRatio)
    camera.layers.enable(1)
    grid = studioGrid(studioRatio)
    scene.add(grid)
  } catch (error) {
    dispose()
    throw error
  }
  function showWalker(intro, open, rideHeight) {
    if (!walker) {
      walker = highway.makeBoarding()
      walker.root.traverse((part) => part.layers.set(1))
      scene.add(walker.root)
      for (const leg of [walker.left, walker.right]) {
        leg.shadow = groundShadow(false, true)
        leg.shadow.layers.set(1)
        scene.add(leg.shadow)
      }
    }
    walker.root.visible = true
    walker.pose(intro.time, open || 0, intro.speech, !!intro.parking, rideHeight)
    footShadows(walker, 0.083)
  }
  function footShadows(actor, offset) {
    for (const { ankle, shadow: spot } of [actor.left, actor.right]) {
      ankle.localToWorld(point.set(-0.065, -offset, 0))
      spot.visible = point.y < 0.24
      if (!spot.visible) continue
      const lift = ease(point.y, 0, 0.24)
      spot.material.opacity = 0.78 * (1 - lift)
      spot.scale.setScalar(0.099 + 0.038 * lift)
      spot.position.set(point.x, 0.003, point.z)
      spot.rotation.z = Math.atan2(-ankle.matrixWorld.elements[2], ankle.matrixWorld.elements[0])
    }
  }
  // Use the last rendered view to finish the walk only after her whole
  // silhouette is clear, even at minimum zoom on a wide screen.
  const frustum = new THREE.Frustum()
  const projection = new THREE.Matrix4()
  const bounds = new THREE.Sphere(new THREE.Vector3(), 1.06)
  // Project the exit against the upcoming hitch shot, even if the user
  // starts removal from the opposite side of the vehicle.
  function passengerExitAt() {
    const shot = new THREE.PerspectiveCamera(17.7, camera.aspect)
    frameCamera(shot, 'exterior', rackAngle, 0.16, 1, {}, false, 1, 1)
    shot.updateMatrixWorld()
    projection.multiplyMatrices(shot.projectionMatrix, shot.matrixWorldInverse)
    return walkOffTime(frustum.setFromProjectionMatrix(projection).planes[0])
  }
  function passengerInFrame() {
    if (!passenger) return false
    passenger.root.getWorldPosition(bounds.center)
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    return frustum.setFromProjectionMatrix(projection).intersectsSphere(bounds)
  }
  let tracks
  let width, height
  function draw(
    a,
    e,
    zoom,
    {
      drive = null,
      free = null,
      hazards = false,
      rackTime = 0,
      rackTilt = 0,
      rackCloseUp = 0,
      trail = null,
      door = null,
      exploded = null,
      parkBlend = 0,
      roofTime = 0,
      roofKind = 'box',
      boxLid = 0,
      tentDeploy = 0,
      roofCloseUp = 0,
      passengerTime = 0,
      passengerIdle = null,
      cats = null,
      consoleView = false,
      welcome = null,
      highBeams = false,
      dt = 0,
      mode = 'off',
      poweredSeconds = 1,
      engine = 0,
      shake = 0,
      phase = 0,
      view = 'exterior',
      opened = {},
    } = {},
  ) {
    if ((free || (drive && !drive.paused)) && dt > 0) {
      slow = dt > 0.041 ? slow + 1 : Math.max(0, slow - 1)
      if (slow >= 24 && driveRatio > 0.8) {
        driveRatio = Math.max(0.8, driveRatio - 0.25)
        slow = 0
      }
    }
    const ratio =
      drive || free
        ? Math.min(
            driveRatio,
            Math.sqrt(1900000 / Math.max(1, canvas.clientWidth * canvas.clientHeight)),
          )
        : studioRatio
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
    if (width !== canvas.clientWidth || height !== canvas.clientHeight) {
      width = canvas.clientWidth
      height = canvas.clientHeight
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.userData.viewportHeight = height
      camera.updateProjectionMatrix()
    }
    const test = free?.test
    if (test) {
      if (!stage) paint.setTesting(true)
      rackTime = roofTime = passengerTime = rackTilt = 0
      view = 'exterior'
    } else if (stage) {
      stage.dispose()
      stage = null
      paint.setTesting(false)
    }
    // Impact Lab uses the stock test car. Exploded View inspects the
    // installed wheels and equipment with the carrier latched.
    if (test) trail = null
    if (exploded) rackTilt = 0
    if (trail) trailKit ??= makeTrailPackage(body, wheels)
    else if (trailKit) {
      trailKit.dispose()
      trailKit = null
    }
    cargo.setVisible(!test)
    const intro = drive?.intro
    const walking = intro && intro.time < seatedAt
    const road = intro ? roadMix(intro.time, intro.parking) : Number(!!drive)
    if (drive) rackTilt = introRackTilt(intro)
    if (intro) opened = panelPose(intro, opened)
    const travel = trail?.sport ? sportTravel(free?.speed ?? drive?.speed ?? 0) : 0
    const rideHeight = trailKit?.update(trail, rackTilt, rackTime ? rackTilt : 0, travel) ?? 0
    const towing = !!trail?.trailer
    if (!towing || trailer?.camper !== !!trail.camper) {
      trailer?.hide()
      trailer = null
    }
    if (towing && !trailer) {
      const camper = !!trail.camper
      trailer = trailers.get(camper)
      if (!trailer) {
        trailer = makeTrailer(vehicle, groundShadow(false, false, true), plates[0].material, camper)
        trailers.set(camper, trailer)
        plates.push(trailer.plate)
      }
    }
    if (passengerTime && !passenger) {
      passenger = makePassenger(body)
      for (const leg of [passenger.left, passenger.right]) {
        leg.shadow = groundShadow(false, true)
        leg.shadow.layers.set(1)
        scene.add(leg.shadow)
      }
    }
    if (passenger) {
      const boarding = passengerTime > 0 && passengerTime !== aboardAt
      // Keep transient poses out of cached cabin reflections.
      if (passenger.root.layers.isEnabled(1) !== boarding)
        passenger.root.traverse((part) => part.layers.set(boarding ? 1 : 0))
      if (boarding) opened = { ...opened, ...ridePanels(passengerTime) }
      passenger.pose(passengerTime, drive ?? passengerIdle, rideHeight)
      if (!boarding) passenger.left.shadow.visible = passenger.right.shadow.visible = false
    }
    const closeUp = cargo.update(cats)
    if (trail?.hood) opened = { ...opened, hood: Math.max(opened.hood || 0, trail.hood) }
    pose(exploded ? {} : opened)
    if (walking && intro.time >= 0) showWalker(intro, opened.frontLeft, rideHeight)
    else if (walker)
      walker.root.visible = walker.left.shadow.visible = walker.right.shadow.visible = false
    const fitment = trailKit?.fitment ?? null
    const tentMounted = roofTime > 0 && roofKind === 'tent'
    if (inspection && (inspection.trail !== fitment || inspection.tentMounted !== tentMounted)) {
      inspection.dispose()
      inspection = null
    }
    const spare = ease(trail?.carrier ?? 0, 0, 0.24)
    const platform = ease(trail?.roof ?? 0, 0, 0.47)
    if (rackTime && !rack) rack = makeBikeRack(body)
    if ((rackTime || spare) && !rackShadow) {
      rackShadow = groundShadow(true)
      rackShadow.layers.set(1)
      shadow.add(rackShadow)
      // The parent shadow already lies flat on the road.
      rackShadow.rotation.x = 0
      rackShadow.position.set(2.75, 0, 0.002)
    }
    if (rackShadow) {
      rackShadow.visible = rackTime > 0 || spare > 0
      rackShadow.position.x = (spare ? 2.51 : 2.75) + 0.36 * rackTilt
      rackShadow.position.y = spare * rackTilt * 0.71
      rackShadow.scale.x = (spare ? 0.64 : 1) + 0.62 * rackTilt
      rackShadow.material.opacity =
        0.74 * spare + ease(rackTime, 0, 0.7) * (0.42 + 0.58 * ease(rackTime, 1.42, rackDuration))
    }
    rack?.(rackTime, rackTilt)
    if (roofTime && !roofKit) roofKit = makeRoofKit(body)
    roofKit?.(roofTime, roofKind, tentDeploy, boxLid, rideHeight, trail?.lit)
    // The driver looks into the corner. World heading can make many full turns.
    const pilot = free && !test
      ? {
          ...free,
          yaw: free.steer,
          brake: free.brakePressure,
          braking: free.brake,
        }
      : drive
    const shift = updateDriver(
      walking ? null : pilot,
      view === 'cabin' && drive?.preset !== 'driver',
      consoleView,
    )
    if (free) free.selectorTravel = shift?.travel
    for (const glass of glazing) {
      const cabin = view === 'cabin'
      const labSide = test && test.shot !== 'dummy' && glass.name === 'side-glass'
      glass.userData.studio.value = labSide ? 0.48 : cabin || test ? 0 : 1 - road
      const tint = labSide ? 0.54 : test ? 0.08 : cabin ? 0.26 : 1
      glass.opacity = glass.userData.exteriorTint * (glass.transparent ? tint : 1)
    }
    grid.visible = road < 1
    // Keep the half-metre grid near the car after a long trip, with the
    // same phase at rest as the stationary showroom floor.
    grid.position.x = intro ? (drive.distance - (intro.stopDistance ?? 0)) % 0.5 : 0
    const floor = grid.material.uniforms
    const returning = free?.parking?.blend ?? 0
    floor.strength.value = 1 - road - returning
    // Dissolve from the travelled grid to the vehicle-aligned showroom
    // floor. Changing the phase or heading abruptly would look like a skid.
    if (returning && !parkGrid) {
      parkGrid = studioGrid(ratio)
      vehicle.add(parkGrid)
    }
    if (parkGrid) {
      parkGrid.visible = !!returning
      parkGrid.material.uniforms.strength.value = returning
      parkGrid.material.uniforms.pixelRatio.value = ratio
    }
    floor.pixelRatio.value = ratio
    floor.travel.value = Number(!!free)
    floor.speed.value = Math.abs(free?.speed ?? 0)
    floor.phase.value.set(free ? (2 * free.x) % 8 : 0, free ? (-2 * free.z) % 8 : 0)
    grid.scale.setScalar(free ? 6 : 1)
    if (free && !tracks) {
      tracks = makeTracks()
      scene.add(tracks.mesh)
    }
    if (free && !practice) {
      practice = makePracticeCourse()
      scene.add(practice.root)
    }
    // The garage, Drive and inspection all share the original batches.
    // Restore them before any other view can consume this run's meshes.
    if (!test && free?.hits?.length) {
      if (!damage) {
        damage = makeCrashDamage(carParts)
        scene.add(damage.root)
      }
      damage.update(free)
    } else if (damage) {
      damage.dispose()
      damage = null
    }
    practice?.update(test ? null : free)
    tracks?.update(test ? null : free)
    if (tracks) tracks.mesh.material.opacity = 1 - returning
    if (rearCamera && (test || !free?.reverse)) rearCamera.update(null)
    const serviceLift = guardLift(trail?.guard ?? 0)
    vehicle.position.y = serviceLift
    shadow.position.y = (drive ? 0.01 : 0) - serviceLift
    shadow.material.opacity = 1 - serviceLift * 1.2
    vehicle.visible = !exploded
    if (inspection) inspection.root.visible = !!exploded
    if (test) {
      grid.visible = false
      vehicle.rotation.y = 0
      stage ??= makeCrashStage(scene, body, wheels, carParts, shadow, free.bikes)
      stage.update(camera, test, free.reduced)
      vapor.lab(test, free.reduced)
      fill.position.set(-1, 3, 5)
      const dark = test.program === 'night'
      fill.intensity = dark ? 0.19 : 1.25
      if (dark || ['front', 'rear', 'rollover'].includes(test.program)) {
        const angle = Math.atan2(camera.position.z, -camera.position.x) + test.yaw
        const signals = {
          braking: test.motion.braking,
          reverse: test.program === 'rear',
          blink: test.motion.indicator === 'left' && test.elapsed % 0.72 < 0.37 ? 1 : 0,
        }
        lights(true, dark && test.variant === 'high', angle, canvas.height, view, null, signals, dark ? 1 : 0, false)
      } else lights(false, false, 0, canvas.height, view, null, null, 0, false)
      updateDashboard('off', 0, false, null)
      mirrors.setRoad(null)
      const mask = camera.layers.mask
      try {
        // Each cabin camera can exclude its own housing from its feed.
        camera.layers.enable(2)
        camera.layers.enable(3)
        if (test.shot === 'dummy') splitCabin(renderer, scene, camera, test, width, height)
        else {
          renderer.render(scene, camera)
          stage.monitor(renderer, free.balcony, width, height)
        }
      } finally {
        camera.layers.mask = mask
      }
      return false
    }
    vehicle.rotation.y = free?.yaw ?? drive?.yaw ?? 0
    wheels.userData.roll(free?.distance ?? drive?.wheelDistance ?? 0, free?.steer ?? 0, free)
    function frameGarage() {
      frameCamera(
        camera,
        view,
        a,
        e,
        zoom,
        opened,
        consoleView,
        ease(rackTime, 0, 1.4),
        rackCloseUp,
        rackTilt,
        ease(roofTime, 2.61, 4.08),
        roofCloseUp,
        tentDeploy,
        closeUp,
        Math.abs(boxLid),
        trail,
        rideHeight,
        door?.focus ?? 0,
        door?.sideFocus ?? 0,
      )
    }
    if (exploded) {
      grid.visible = false
      // Clear any lingering exhaust before drawing the isolated parts.
      vapor.update(5, 0)
      body.rotation.set(0, 0, 0)
      body.position.set(0, 0, 0)
      if (!inspection) {
        body.getObjectByName('engine-bay').visible = true
        const towParts = towing ? trailer.inspectionRoots(rideHeight) : null
        const platform = tentMounted ? roofKit.inspectionRoots : []
        inspection = makeExploded(carParts, wheels, fitment, towParts, paint.tint, platform)
        scene.add(inspection.root)
      }
      inspection.accessories(body.children)
      // Recompute the parked framing for the full-screen canvas. Both
      // cameras share the same orbit, but inspection uses body coordinates
      // and fits each moving part instead of the parked car envelope.
      if (parkBlend) {
        frameGarage()
        point.copy(camera.position)
        point.y -= rideHeight
      }
      const parkFov = camera.fov
      inspection.frame(camera, a, e, zoom, exploded, rackTime > 0, roofTime > 0, roofKind)
      if (parkBlend) {
        camera.position.lerp(point, parkBlend)
        camera.fov += (parkFov - camera.fov) * parkBlend
        camera.zoom += (1 - camera.zoom) * parkBlend
        camera.updateProjectionMatrix()
      }
      fill.position.copy(camera.position)
      fill.intensity = 0.55
      renderer.render(scene, camera)
      inspection.guide(canvas.parentElement?.querySelector('.assembly-guide'), camera, width, height)
      return false
    }
    if (free) {
      if (view === 'cabin') freeCockpit(camera, free, dt)
      else {
        followPearl(camera, free, rackTime ? 1 : spare * 0.46, roofTime ? 1 : platform, dt, towing)
        if (returning)
          parkingCamera(camera, free, returning, {
            frameCamera,
            opened,
            rackTime,
            trail,
            rideHeight,
            rackTilt,
            rackCloseUp,
            roofTime,
            roofCloseUp,
            tentDeploy,
          })
      }
      mode = engineMix(pilot) < 0.5 ? 'ev' : 'gas'
      poweredSeconds = 1
      engine = shake = 0
      highBeams = false
    } else if (drive) {
      highway.driveCamera(camera, view === 'cabin', a, e, zoom, drive, rackTime > 0 || !!spare, roofTime > 0 || !!platform, towing)
      const powerAt = startAt - 0.32
      if (!intro || intro.time >= powerAt) {
        poweredSeconds = !intro || mode !== 'off' ? 1 : intro.time - powerAt
        mode = engineMix(drive) < 0.5 ? 'ev' : 'gas'
      }
      engine = 0
      shake = 0
      highBeams = false
    } else {
      camera.near = 0.024
      camera.far = 60
      frameGarage()
    }
    // Keep close inspection views and the driver's eyes attached to the lift.
    // Free Drive's cockpit already follows the entire body matrix below.
    if (!free && view !== 'exterior') camera.position.y += rideHeight
    camera.position.y += serviceLift
    fill.position.copy(camera.position)
    fill.position.y += 0.75
    fill.intensity = view === 'exterior' || isHeadlamp(view) ? 0 : view === 'cabin' ? 1.18 : 0.64
    if (serviceLift) {
      fill.position.y -= 1.1
      fill.intensity = 1.8 * serviceLift
    }
    highway?.lightVehicle(scene, key, rim, ambient, fill, drive, road)
    body.userData.updateWipers(
      road * (drive?.conditions.rain ?? 0) * (1 - (drive?.cover ?? 0)),
      drive?.elapsed ?? 0,
      !!drive?.reduced,
    )
    // Only the sprung mass reacts to engine torque. The wheels stay on the ground.
    body.rotation.x = shake * (0.0027 * Math.sin(phase * 4.5) + 0.00041 * Math.sin(phase * 37))
    body.rotation.z = shake * (0.00036 * Math.sin(phase * 56) + 0.00145 * Math.sin(phase * 8))
    body.position.set(0, shake * (0.00062 * Math.sin(phase * 53) + 0.00047 * Math.cos(phase * 31)), 0)
    if (drive && view !== 'cabin' && !drive.reduced) {
      // Let the suspension absorb small road undulations while the hubs stay planted.
      body.position.y = 0.004 * Math.sin(drive.distance * 0.47)
      body.rotation.x = 0.0022 * Math.sin(drive.distance * 0.32)
      body.rotation.z = drive.pitch
    }
    if (free && !free.reduced) {
      body.rotation.x = free.roll
      body.rotation.z = free.pitch
      // Pivot about the chassis, leaving the independent hubs on the ground.
      body.position.x = 0.46 * Math.sin(free.pitch)
      body.position.z = -0.46 * Math.sin(free.roll)
      body.position.y = free.suspension?.heave ?? 0
    }
    if (trail?.sport) limitSportMotion(body, travel)
    body.position.y += rideHeight
    if (passengerTime && passengerTime !== aboardAt) footShadows(passenger, 0.071)
    if (free && view === 'cabin') {
      // The seat and footwell are body-local. Follow turns, roll and pitch
      // in the same frame as the arms, dashboard and physical pedals.
      body.updateWorldMatrix(true, false)
      camera.applyMatrix4(body.matrixWorld)
      camera.updateMatrixWorld()
      fill.position.copy(camera.position)
      fill.position.y += 0.75
    }
    const lightAngle = free
      ? Math.atan2(camera.position.z, -camera.position.x) - free.yaw
      : intro
        ? Math.atan2(camera.position.z, -camera.position.x)
        : a
    const night = road * Math.max(drive?.conditions.night ?? 0, drive?.cover ?? 0)
    const signals = !pilot && door?.testing ? { braking: true } : pilot
    if (towing) {
      trailer.shadow.position.y = 0.003 - serviceLift
      trailer.update(trail.trailer, door?.position ?? 0,
        body.position.y + 2.173 * Math.sin(body.rotation.z), free ?? drive,
        mode !== 'off' || !!door?.testing, signals, hazards, door?.cabinPosition ?? 0)
    }
    lights(
      mode !== 'off',
      highBeams,
      lightAngle,
      canvas.height,
      view,
      welcome,
      signals,
      night,
      hazards,
      door?.testing,
    )
    const waking = updateDashboard(
      mode,
      poweredSeconds,
      highBeams,
      pilot?.mph ?? null,
      drive?.blink,
      pilot?.navigation && pilot.preset === 'cabin' && !intro && !pilot.reverse && !pilot.parking
        ? pilot
        : null,
      free?.gear ?? shift?.gear,
      shift?.travel,
      pilot,
    )
    const dissipating = pilot
      ? vapor.road(dt, free ?? drive, mode === 'gas')
      : vapor.update(dt, view === 'cabin' ? 0 : engine)
    // Capture the upright rack again once the closed gate has latched.
    if (!rackTilt || opened.hatch === 1)
      mirrors.update(
        camera,
        opened,
        view === 'cabin',
        !!pilot && !walking,
        rackTime === rackDuration || spare === 1,
        free?.preset === 'cabin' || (drive?.preset === 'cabin' && !intro),
        passengerTime === aboardAt,
        roofTime === roofDuration || platform === 1,
      )
    const cabinPractice = free?.preset === 'cabin'
    mirrors.setRoad(
      road > 0 ? highway.draw(renderer, camera, view, drive)
        : cabinPractice ? mirrors.practiceView(free) : null,
    )
    if (free?.reverse) {
      rearCamera ??= makeRearCamera(renderer, scene, body, tablet, grid)
      rearCamera.update(free, fitment?.carrierEye)
    }
    // Wheels start rolling before the highway appears and stop after it fades.
    drive?.audio?.update(drive, camera, road)
    free?.audio?.update(pilot, camera, 1)
    renderer.autoClear = !road
    try {
      renderer.render(scene, camera)
    } finally {
      renderer.autoClear = true
    }
    return dissipating || waking
  }
  function roofAt(x, y, tent) {
    const payload = body.getObjectByName(tent ? 'Wedge roof tent' : boxModel)
    if (!payload?.visible) return false
    const targets = []
    for (const root of [payload, body.getObjectByName(tent ? 'Prinsu tent rack' : 'WingBar Edge')]) {
      root?.traverseVisible((item) => {
        if (item.isMesh) targets.push(item)
      })
    }
    pick.setFromCamera({ x, y }, camera)
    const hit = pick.intersectObjects(targets, false)[0]
    if (!hit) return false
    // A trailer door can hide the roof box, even on the first click.
    collectSurfaces()
    const panel = pick.intersectObjects(hitSurfaces, false)[0]
    if (panel && panel.distance < hit.distance && !targets.includes(panel.object)) return false
    // End-on, use the tapped half. Broadside, open toward the viewer.
    return (
      Math.sign(Math.abs(pick.ray.direction.z) < 0.18 ? hit.point.z : -pick.ray.direction.z) || 1
    )
  }
  function prepareDrive(make) {
    highway ??= make(scene.environment)
    return highway.createAudio
  }
  return {
    draw,
    renderStill() {
      // Repaint the last pose without ticking the simulation. The browser
      // can discard the WebGL buffer as soon as this task finishes.
      renderer.render(scene, camera)
      if (gl.isContextLost()) throw new Error('WebGL context lost')
      return canvas
    },
    roofAt,
    kennelAt(x, y) {
      pick.setFromCamera({ x, y }, camera)
      return cargo.pick(pick.ray)
    },
    pickPart: (x, y) => inspection?.pick(camera, x, y),
    passengerInFrame,
    passengerExitAt,
    dispose,
    panelAt,
    cabinDoorAt: (x, y) => cabinDoorAt(body, camera, x, y),
    setPlate,
    setPaint: paint.setPaint,
    mirrorAt,
    mirrorFocus,
    tabletAt,
    tabletFocus,
    consoleAt,
    locateControls,
    prepareDrive,
  }
}
