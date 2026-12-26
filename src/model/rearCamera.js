import * as T from 'three'
import { wheelbase } from '../freeDrive.js'

// Vehicle coordinates, in metres. Positive Z is the driver's left.
// Rotate the whole bumper about the instantaneous centre of the rear axle.
const bumper = 2.322
export function rearPath(steer, travel, lateral, out = new T.Vector3(), rear = bumper) {
  const k = Math.tan(steer) / wheelbase
  if (Math.abs(k) < 1e-7) return out.set(rear + travel, 0, lateral)
  const angle = k * travel
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const overhang = rear - wheelbase / 2
  return out.set(
    wheelbase / 2 + s / k + overhang * c - lateral * s,
    0,
    (1 - c) / k + overhang * s + lateral * c,
  )
}

const w = 800,
  h = 480
// Just beyond the glass beneath the liftgate handle. Leave the top of the
// actual bumper in frame. Mirror the image once, on the display.
export function backupLens(eye = null) {
  const lens = new T.PerspectiveCamera(96, w / h, 0.017, 94)
  if (eye) {
    lens.position.copy(eye)
    lens.lookAt(eye.x + 1, eye.y - 0.86, eye.z)
  } else {
    lens.position.set(2.327, 1.084, 0.077)
    lens.lookAt(3.327, -0.112, 0.077)
  }
  lens.layers.enable(1)
  lens.updateMatrixWorld()
  return lens
}

function makeGuides() {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  const point = new T.Vector3()
  let lastSteer, lastPitch, lastRoll, lastRear

  function draw(steer, pitch, roll, projection, rear) {
    // Ignore subpixel suspension settling to avoid continuously uploading
    // a new overlay while the car is stationary.
    if (
      lastRear === rear &&
      Math.abs(steer - lastSteer) < 0.0005 &&
      Math.abs(pitch - lastPitch) < 0.0003 &&
      Math.abs(roll - lastRoll) < 0.0003
    )
      return
    lastRear = rear
    lastSteer = steer
    lastPitch = pitch
    lastRoll = roll
    ctx.clearRect(0, 0, w, h)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    function vertex(t, d, z, start) {
      rearPath(t, d, z, point, rear).applyMatrix4(projection)
      const x = ((1 - point.x) * w) / 2
      const y = ((1 - point.y) * h) / 2
      if (start) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    function bar(t, d, a, b) {
      vertex(t, d, a, true)
      vertex(t, d, b, false)
    }
    function line(color, size) {
      ctx.strokeStyle = 'rgba(5, 15, 24, 0.76)'
      ctx.lineWidth = size + 4
      ctx.stroke()
      ctx.strokeStyle = color
      ctx.lineWidth = size
      ctx.stroke()
      ctx.beginPath()
    }
    // Fixed width references stay in place as the predicted track swings.
    ctx.beginPath()
    for (const sign of [-1, 1]) {
      vertex(0, 0.24, sign * 0.95, true)
      vertex(0, 3, sign * 0.95, false)
    }
    bar(0, 3, -0.95, 0.95)
    bar(0, 1, -0.95, 0.95)
    vertex(0, 0.94, 0, true)
    vertex(0, 1.08, 0, false)
    line('#42eaff', 8)
    if (Math.abs(steer) > 0.006) {
      // Fade the second set of rails out when it coincides with the first.
      ctx.globalAlpha = T.MathUtils.smoothstep(Math.abs(steer), 0.006, 0.055)
      for (const sign of [-1, 1]) {
        for (let i = 0; i <= 36; i++) vertex(steer, 0.25 + (2.75 * i) / 36, sign * 0.95, i === 0)
      }
      for (const dist of [1, 3]) bar(steer, dist, -0.95, 0.95)
      line('#ffdf39', 8)
      ctx.globalAlpha = 1
    }
    bar(0, 0.5, -0.95, 0.95)
    line('#ff3925', 9)
    ctx.fillStyle = 'rgba(10, 14, 18, .78)'
    ctx.fillRect(0, 0, w, 52)
    ctx.fillStyle = '#fff5e7'
    ctx.textAlign = 'center'
    ctx.font = '600 25px sans-serif'
    ctx.fillText('Check surroundings for safety', w / 2, 34)
    texture.needsUpdate = true
  }
  return { texture, draw }
}

export function makeRearCamera(renderer, scene, body, tablet, grid, scale = 1) {
  const home = tablet.material
  const lens = backupLens()
  const mount = lens.matrix.clone()
  const projection = new T.Matrix4()
  const target = new T.WebGLRenderTarget(w * scale, h * scale, { colorSpace: T.SRGBColorSpace })
  const guides = makeGuides()
  const background = new T.Color(0xb0b5ba)
  const monitor = new T.ShaderMaterial({
    name: 'Rear camera',
    toneMapped: false,
    uniforms: { feed: { value: target.texture }, guides: { value: guides.texture } },
    vertexShader: `
      varying vec2 screenUv;
      void main() {
        screenUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D feed, guides;
      varying vec2 screenUv;
      void main() {
        // Mild wide-angle distortion, identical for the ground and its guides.
        vec2 p = screenUv * 2. - 1.;
        vec2 d = p * (.87 + .13 * p * p);
        vec2 q = .5 + .5 * d;
        vec3 image = texture2D(feed, vec2(1. - q.x, q.y)).rgb;
        image *= (1. - .24 * dot(p,p)) * (.68 + .42 * screenUv.y);
        vec4 lines = texture2D(guides, q);
        gl_FragColor = vec4(mix(image, lines.rgb, lines.a), 1.);
        #include <colorspace_fragment>
      }`,
  })

  let lastFrame = -Infinity
  let lastEye = null
  function update(active, eye = null) {
    if (!active) {
      lastFrame = -Infinity
      tablet.material = home
      return
    }
    // Swap the optical mount and the guide origin together. The driver's
    // camera and the stock bumper calibration stay unchanged.
    if (lastEye !== eye) {
      mount.copy(backupLens(eye).matrix)
      lastEye = eye
      lastFrame = -Infinity
    }
    // The in-dash feed stays live when viewed through the windows. Limit
    // its off-screen pass while the driver is looking at the pedals or body.
    if (active.preset !== 'cabin' && active.elapsed - lastFrame < 1 / 12) return
    lastFrame = active.elapsed
    body.updateWorldMatrix(true, false)
    lens.matrix.multiplyMatrices(body.matrixWorld, mount)
    lens.matrix.decompose(lens.position, lens.quaternion, lens.scale)
    lens.updateMatrixWorld()
    // Project the lines on the flat floor, including any suspension motion.
    projection
      .multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse)
      .multiply(body.parent.matrixWorld)
    guides.draw(active.steer, body.rotation.z, body.rotation.x, projection, eye?.x ?? bumper)
    const previous = renderer.getRenderTarget()
    const oldBackground = scene.background
    const floor = grid.material.uniforms
    const ratio = floor.pixelRatio.value
    const strength = floor.strength.value
    const visible = tablet.visible
    try {
      tablet.visible = false
      scene.background = background
      floor.pixelRatio.value = 2.3
      floor.strength.value = 2.15
      renderer.setRenderTarget(target)
      renderer.render(scene, lens)
    } finally {
      renderer.setRenderTarget(previous)
      scene.background = oldBackground
      floor.pixelRatio.value = ratio
      floor.strength.value = strength
      tablet.visible = visible
    }
    tablet.material = monitor
  }

  function dispose() {
    tablet.material = home
    target.dispose()
    guides.texture.dispose()
    monitor.dispose()
  }
  return { update, dispose }
}
