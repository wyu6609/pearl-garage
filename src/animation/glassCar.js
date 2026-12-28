import * as T from 'three'
import { wheelSections } from '../model/mechanics.js'

// These systems already have a second, articulated version in the tour.
const replaced = new Set(['suspension', 'strut', 'chassis', 'sparePan', 'brakes'])
const integrated = new Set(['ev', 'awd', 'regen', 'chassis'])
const rad = Math.PI / 180

// Leave the center of each panel clear. Stronger grazing angles pick out
// the hood, roof, wheel arches and the edges of the mechanical assemblies.
function glassMaterial(weight, brightness = 1) {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { weight: { value: weight }, brightness: { value: brightness } },
    vertexShader: `
      varying float edge;
      varying float light;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        edge = 1.0 - abs(dot(n, normalize(-p.xyz)));
        light = 0.5 + 0.5 * dot(n, vec3(-0.36, 0.80, 0.48));
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform float weight, brightness;
      varying float edge;
      varying float light;
      void main() {
        vec3 tint = mix(vec3(0.008, 0.034, 0.071), vec3(0.24, 0.51, 0.69), light * light);
        gl_FragColor = vec4(tint * brightness, weight * (0.104 + 0.40 * edge * edge));
        #include <colorspace_fragment>
      }`,
  })
}

// Keep a detail large enough to read while retaining the whole car.
// Pixel offsets are in the same CSS coordinate space as the moving labels.
export function tourLayout(view, w, h) {
  if (view === 'car' || integrated.has(view)) return null
  if (w >= 480 && w / h >= 1.4) {
    const x = Math.round(w * .46)
    return { x, y: 0, width: w - x, height: h }
  }
  const y = Math.round(h * .42)
  return { x: 0, y, width: w, height: h - y - Math.min(35, Math.round(h * .07)) }
}

// Query once per context. MAX_SAMPLES can exceed the limits of either
// attachment, and some mobile GPUs round every nonzero request up to 4x.
export function glassSampling(renderer, requested) {
  const max = renderer.capabilities?.maxSamples ?? 0
  if (!requested || max < 2) return () => 0
  const gl = renderer.getContext?.()
  let counts = [Math.min(requested, max)]
  if (gl?.getInternalformatParameter) {
    const supported = format =>
      gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) ?? []
    const depth = supported(gl.DEPTH_COMPONENT24)
    counts = Array.from(supported(gl.SRGB8_ALPHA8))
      .filter(n => n >= 2 && n <= Math.min(4, max) && depth.includes(n))
      .sort((a,b) => b - a)
  }
  return pixels => {
    // Limit transient colour + depth to 16M samples across wide displays.
    const limit = 16000000 / pixels
    const best = counts.find(n => n <= requested && n <= limit)
    const smallest = counts.at(-1)
    return best ?? (smallest <= limit ? smallest : 0)
  }
}

export function createGlassCar(renderer, shell, power, chassis, profile = {}) {
  const scene = new T.Scene()
  scene.background = new T.Color(0xffffff)
  const camera = new T.PerspectiveCamera()
  const panels = glassMaterial(1)
  const wheels = glassMaterial(1.8, .48)
  const systems = glassMaterial(1.34, .72)
  // Draw selected assemblies last so even a tiny accelerator is visible
  // through every layer of trim, with its own internal depth intact.
  const selected = new T.MeshMatcapMaterial({
    color: 0xf02e32, transparent: true, toneMapped: false,
  })
  const assemblies = []
  // The offscreen glass pass does not inherit canvas MSAA.
  const samplesFor = glassSampling(renderer, profile.glassSamples)
  const target = new T.WebGLRenderTarget(1, 1, { colorSpace: T.SRGBColorSpace })
  // A single quad reuses the glass pass. It occupies just the locator's
  // rectangle for close-ups, or the whole backdrop for a system shot.
  const coverage = new T.Vector2()
  const backdrop = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    uniforms: { image: { value: target.texture }, coverage: { value: coverage } },
    vertexShader: `
      uniform vec2 coverage;
      varying vec2 tex;
      void main() {
        tex = uv;
        vec2 corner = vec2(-1.0, 1.0);
        gl_Position = vec4(corner + (position.xy - corner) * coverage, -1.0, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D image;
      varying vec2 tex;
      void main() {
        gl_FragColor = texture2D(image, tex);
        #include <colorspace_fragment>
      }`,
  }))
  backdrop.name = 'Glass vehicle'
  backdrop.frustumCulled = false
  backdrop.renderOrder = -2
  let previous

  // Snapshot the installed transforms once, including when resuming cached
  // rigs left on an exploded shot. The garage still owns its mesh buffers.
  function borrow(source, material) {
    const mesh = new T.Mesh(source.geometry, material)
    mesh.name = source.name
    mesh.matrixAutoUpdate = false
    mesh.matrix.copy(source.matrixWorld)
    scene.add(mesh)
    return mesh
  }
  shell.frame(camera, 0, 0, 1, { mode: 'all', amount: 0 })
  shell.root.updateMatrixWorld(true)
  shell.root.traverseVisible(node => {
    if (node.isMesh && !replaced.has(node.name))
      borrow(node, wheelSections.has(node.name) ? wheels : panels)
  })

  function assembly(rig, group, brake = false) {
    const parts = []
    group.traverseVisible(node => {
      if (node.isMesh && !node.isInstancedMesh) parts.push(borrow(node, systems))
    })
    assemblies.push({ rig, group, parts, brake })
  }
  for (const rig of [power, chassis]) {
    rig.update('all', 0)
    rig.root.updateMatrixWorld(true)
    for (const group of rig.root.children) {
      if (group.name === 'Running gear') {
        for (const part of group.children) assembly(rig, part)
      } else if (group.name === 'Four-wheel disc brakes') {
        // The moving pad close-up replaces just the driver's front hub.
        for (const hub of group.children) assembly(rig, hub, hub.position.x < 0 && hub.position.z > 0)
      } else if (group.visible) assembly(rig, group)
    }
  }

  function draw(view, layout, main, orbit, w, h) {
    // At manual zoom, reserve the locator's depth so an enlarged part
    // can't cover it. At normal zoom let the studio grid continue below.
    backdrop.material.depthWrite = !!layout && orbit.zoom > 1
    // Reuse a stationary locator across animation frames. A system-wide
    // shot shares the exact projection of the animated foreground instead.
    const width = layout?.x || w
    const height = layout?.y || (layout && h < 350 ? Math.max(1, h - 42) : h)
    const limit = renderer.capabilities?.maxTextureSize ?? 4096
    const scale = Math.min(renderer.domElement.width / w, limit / width, limit / height,
      Math.sqrt((profile.pixels ?? 2000000) / (width * height)))
    const tw = Math.max(1, Math.floor(width * scale))
    const th = Math.max(1, Math.floor(height * scale))
    const key = layout && [view, w, h, tw, th, orbit.yaw, orbit.pitch].join('/')
    if (key && key === previous) return
    for (const { rig, group, parts, brake } of assemblies) {
      const active = (rig.root.visible && group.visible && group.parent.visible) || (brake && view === 'disc')
      for (const part of parts) {
        part.visible = !active || !!layout
        part.material = active ? selected : systems
        part.renderOrder = active ? 1 : 0
      }
    }
    // Short landscape players place the shot title below the car.
    coverage.set(width / w, height / h)
    if (layout) {
      camera.aspect = width / height
      const rear = view === 'rearDrive' || view === 'rear'
      const yaw = ((rear ? 124 : 56) + orbit.yaw) * rad
      const pitch = T.MathUtils.clamp(24 + orbit.pitch, -80, 80) * rad
      shell.frame(camera, yaw, pitch, 1.02, { mode: 'all', amount: 0 })
    }
    // A change in sample count always coincides with setSize reallocating the buffers.
    target.samples = samplesFor(tw * th)
    target.setSize(tw, th)
    const saved = renderer.getRenderTarget()
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, layout ? camera : main)
      previous = key
    } finally {
      renderer.setRenderTarget(saved)
    }
  }

  function dispose() {
    backdrop.geometry.dispose()
    backdrop.material.dispose()
    target.dispose()
    for (const material of [panels, wheels, systems, selected]) material.dispose()
    scene.clear()
  }
  return { backdrop, draw, dispose }
}
