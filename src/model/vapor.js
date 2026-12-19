import * as THREE from 'three'

const lifetime = 1.35
const interval = 1 / 30
const capacity = 2 * (Math.ceil(lifetime / interval) + 1)

// Precompute the density field once. Each billboard samples a different part
// at a different angle, so the two jets don't look like repeated cutouts.
function wisps() {
  const size = 128
  const pixels = new Uint8Array(size * size)
  const grid = new Float32Array(size * size)
  for (let i = 0; i < grid.length; i++) grid[i] = Math.random()
  const at = (x, y) => grid[(x % size) + (y % size) * size]
  const noise = (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y)
    const u = THREE.MathUtils.smoothstep(x - i, 0, 1)
    const v = THREE.MathUtils.smoothstep(y - j, 0, 1)
    const mix = THREE.MathUtils.lerp
    return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v)
  }
  for (let i = 0; i < pixels.length; i++) {
    const x = (i % size) / 16,
      y = Math.floor(i / size) / 16
    const bend = noise(x, y)
    const n =
      0.54 * noise(x + bend, y * 1.8) + 0.32 * noise(2 * x, 4 * y + bend) + 0.14 * noise(6 * x, 8 * y)
    pixels[i] = 255 * THREE.MathUtils.smoothstep(n, 0.16, 0.82)
  }
  const map = new THREE.DataTexture(pixels, size, size, THREE.RedFormat)
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

export function createVapor(scene) {
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  )
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  const attribute = (name) => {
    const data = new THREE.InstancedBufferAttribute(new Float32Array(4 * capacity), 4)
    geometry.setAttribute(name, data.setUsage(THREE.DynamicDrawUsage))
    return data
  }
  const plume = attribute('plume')
  const swirl = attribute('swirl')
  const material = new THREE.ShaderMaterial({
    uniforms: { mist: { value: null } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec4 plume;
      attribute vec4 swirl;
      varying vec2 st, local;
      varying float opacity;
      void main() {
        vec4 center = modelViewMatrix * vec4(plume.xyz,1.);
        local = position.xy;
        center.xy += position.xy * plume.w;
        gl_Position = projectionMatrix * center;
        vec2 uv = mat2(swirl.x, swirl.y, -swirl.y, swirl.x) * position.xy;
        st = .5 + .19 * uv + vec2(swirl.w, -swirl.w);
        // Looking straight up the pipes, more of the droplets overlap.
        opacity = swirl.z * (1. - .34 * pow(abs(modelViewMatrix[0].z), 4.));
      }
    `,
    fragmentShader: `
      uniform sampler2D mist;
      varying vec2 st, local;
      varying float opacity;
      void main() {
        float n = texture2D(mist, st).r;
        vec3 color = mix(vec3(.29,.35,.42), vec3(.93,.95,1.), n*n);
        float edge = max(0., 1. - dot(local, local));
        gl_FragColor = vec4(color, n * opacity * edge * edge);
        #include <colorspace_fragment>
      }
    `,
  })
  const cloud = new THREE.Mesh(geometry, material)
  cloud.frustumCulled = false
  cloud.renderOrder = 2
  cloud.visible = false
  scene.add(cloud)
  const particles = Array.from({ length: capacity }, () => ({ age: lifetime }))
  let cursor = 0,
    delay = 0,
    time = 0
  // Pass elapsed seconds and engine load (0 to 1). Continue drawing while true.
  function update(dt, running) {
    const emitting = running > 0.001
    if (!emitting && !cloud.visible) return false
    material.uniforms.mist.value ??= wisps()
    time += dt
    for (const p of particles) p.age += dt
    // Preserve emission spacing across frame rates. After shutdown the last
    // droplets still rise and disperse, but the pipes stop emitting.
    if (emitting) {
      delay -= Math.min(dt, lifetime)
      while (delay <= 0) {
        for (const side of [-1, 1]) {
          const p = particles[cursor]
          cursor = (cursor + 1) % capacity
          p.age = -delay
          p.side = side
          p.phase = Math.random() * 2 * Math.PI
          p.flow = running * (0.82 + 0.18 * Math.sin(19 * (time + delay) + side))
        }
        delay += interval
      }
    } else delay = 0
    let count = 0
    for (const { age: t, side, phase, flow } of particles) {
      if (t >= lifetime) continue
      const eddy = Math.sin(phase + 3 * t)
      const travel = 0.78 * (1 - Math.exp(-1.85 * t)) + t * (0.12 + 0.05 * Math.cos(phase))
      const lift = t * (0.21 * t + 0.065 * eddy + 0.035 * Math.cos(time * 6 + side))
      const drift = t * (0.05 * side + 0.09 * Math.sin(time * 3 + t * 5) + 0.08 * Math.cos(phase))
      const radius = 0.061 + 0.39 * t + 0.04 * t * eddy
      const turn = phase + eddy * 0.55
      const alpha =
        (0.615 * flow * THREE.MathUtils.smoothstep(t, 0, 0.075) * (1 - t / lifetime) ** 2) / (1 + 4 * t)
      plume.setXYZW(count, 2.236 + travel, 0.279 + lift, 0.61 * side + drift, radius)
      swirl.setXYZW(count, Math.cos(turn), Math.sin(turn), alpha, 0.21 * Math.sin(phase))
      count++
    }
    geometry.instanceCount = count
    cloud.visible = count > 0
    if (cloud.visible) plume.needsUpdate = swirl.needsUpdate = true
    return cloud.visible
  }
  function dispose() {
    cloud.removeFromParent()
    material.uniforms.mist.value?.dispose()
    material.dispose()
    geometry.dispose()
  }
  return { update, dispose }
}
