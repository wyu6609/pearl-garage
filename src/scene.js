import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { makePearl } from './model/body'

// A few soft contact shadows keep the wheels planted without a shadow pass.
function groundShadow() {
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
    g.addColorStop(0, 'rgba(9,12,17,' + alpha + ')')
    g.addColorStop(0.57, 'rgba(11,13,19,' + alpha * 0.72 + ')')
    g.addColorStop(1, 'rgba(17,20,27,0)')
    ctx.fillStyle = g
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  spot(0, 0, 3.1, 1.35, 0.48)
  for (const s of [-1, 1]) {
    spot(s * 0.95, 0, 1.78, 1.16, 0.63)
    for (const z of [-0.805, 0.805]) {
      spot(1.345 * s, z, 0.49, 0.34, 0.58)
      spot(1.345 * s, z, 0.25, 0.17, 0.95)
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
  plane.rotation.x = -Math.PI / 2
  return plane
}

export function createScene(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
  if (!gl) throw new Error('WebGL 2 unavailable')
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 0.92
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(23, 1, 0.075, 60)
  let lighting
  const dispose = () => {
    const geometries = new Set(),
      materials = new Set()
    scene.traverse((obj) => {
      if (obj.isMesh) {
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
    renderer.forceContextLoss()
  }
  try {
    const environment = new RoomEnvironment()
    const pmrem = new THREE.PMREMGenerator(renderer)
    lighting = pmrem.fromScene(environment, 0.07, 0.1, 100, { size: 128 })
    scene.environment = lighting.texture
    scene.environmentIntensity = 0.83
    environment.dispose()
    pmrem.dispose()
    scene.add(makePearl(), groundShadow())
    const key = new THREE.DirectionalLight(0xfffbfa, 1.18)
    key.position.set(-3, 6, 4)
    const rim = new THREE.DirectionalLight(0xe4efff, 1.36)
    rim.position.set(2, 4, -4)
    scene.add(key, rim, new THREE.HemisphereLight(0xf3f7ff, 0x736e69, 0.41))
    renderer.setPixelRatio(Math.min(2, Math.max(1.35, window.devicePixelRatio || 1)))
  } catch (error) {
    dispose()
    throw error
  }
  let width, height
  function draw(a, e, zoom) {
    if (width !== canvas.clientWidth || height !== canvas.clientHeight) {
      width = canvas.clientWidth
      height = canvas.clientHeight
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
    }
    const span = Math.max(5.75 / camera.aspect, 2.65 + Math.max(0, Math.sin(e) - 0.15) * 3.9)
    const radius = span / (2 * Math.tan((camera.fov * Math.PI) / 360) * zoom)
    const heightAtCenter = 0.85
    const ground = radius * Math.cos(e)
    camera.position.set(
      -ground * Math.cos(a),
      heightAtCenter + radius * Math.sin(e),
      ground * Math.sin(a),
    )
    camera.lookAt(0, heightAtCenter, 0)
    renderer.render(scene, camera)
  }
  return { draw, dispose }
}
