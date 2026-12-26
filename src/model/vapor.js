import * as THREE from 'three'
import { rear } from './liftgate.js'

const { lerp, smoothstep } = THREE.MathUtils
// Match the slash-cut rolled lips built in pearlRear.
const span = 0.611
const tip = rear(0.317, span) + 0.068
const height = 0.279
const sides = [-1, 1]

const lifetime = 1.35
const duration = (speed) => lifetime / (1 + Math.abs(speed) * 0.084)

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
      0.54 * noise(x + bend, y * 1.8) +
      0.32 * noise(2 * x, 4 * y + bend) +
      0.14 * noise(6 * x, 8 * y)
    pixels[i] = 255 * THREE.MathUtils.smoothstep(n, 0.16, 0.82)
  }
  const map = new THREE.DataTexture(pixels, size, size, THREE.RedFormat)
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

export function createVapor(scene, body, density = 1) {
  const interval = 1 / (30 * density)
  const movingInterval = interval / 2
  const capacity = 2 * (Math.ceil(lifetime / movingInterval) + 1)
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
    uniforms: { mist: { value: null }, axis: { value: new THREE.Vector3() } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec4 plume;
      attribute vec4 swirl;
      uniform vec3 axis;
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
        opacity = swirl.z * (1. - .34 * pow(abs((mat3(viewMatrix) * axis).z), 4.));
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
  cloud.name = 'Tailpipe vapor'
  cloud.frustumCulled = false
  cloud.renderOrder = 2
  cloud.visible = false
  scene.add(cloud)
  const particles = Array.from({ length: capacity }, () => ({ age: lifetime }))
  const pose = new THREE.Matrix4()
  const previous = new THREE.Matrix4()
  const origin = new THREE.Vector3()
  const prior = new THREE.Vector3()
  let cursor = 0,
    delay = 0,
    time = 0,
    source = null

  function clear() {
    if (source !== null) {
      for (const p of particles) p.age = lifetime
      cursor = delay = time = 0
      source = null
    }
    geometry.instanceCount = 0
    cloud.visible = false
    return false
  }

  function locate(x, z) {
    if (body) {
      body.updateWorldMatrix(true, false)
      pose.copy(body.matrixWorld)
    } else pose.identity()
    material.uniforms.axis.value.setFromMatrixColumn(pose, 0)
    pose.elements[12] += x
    pose.elements[14] += z
  }

  function finish(count) {
    geometry.instanceCount = count
    cloud.visible = count > 0
    if (cloud.visible) {
      material.uniforms.mist.value ??= wisps()
      plume.needsUpdate = swirl.needsUpdate = true
    }
    return cloud.visible
  }

  // A puff starts with the velocity of its tailpipe. As the jet entrains
  // air it loses that momentum and drifts behind the moving vehicle.
  function puff(i, t, now, side, phase, flow, speed, x, y, z, dx, dy, dz) {
    const wind = Math.abs(speed)
    const wake = smoothstep(wind, 0, 23)
    const life = duration(speed)
    const eddy = Math.sin(phase + 3 * t)
    const jet = 0.78 * (1 - Math.exp(-1.85 * t)) + t * (0.12 + 0.05 * Math.cos(phase))
    const carried = speed * 0.095 * (1 - Math.exp(-t / 0.095))
    const lift = t * (0.21 * t + 0.065 * eddy + 0.035 * Math.cos(now * 6 + side) + 0.12 * wake)
    const drift =
      t *
      (0.05 * side +
        0.09 * Math.sin(now * 3 + t * 5) +
        0.08 * Math.cos(phase) +
        0.18 * wake * eddy +
        (speed < 0 ? side * 0.7 : 0))
    const radius = 0.061 + (0.39 + 0.7 * wake) * t + 0.04 * t * eddy
    const turn = phase + eddy * 0.55
    const alpha =
      (0.615 * flow * smoothstep(t, 0, 0.075 - wake * 0.036) * (1 - t / life) ** 2) / (1 + 4 * t)
    plume.setXYZW(
      i,
      x + (jet - carried) * dx - drift * dz,
      y + jet * dy + lift,
      z + (jet - carried) * dz + drift * dx,
      radius,
    )
    swirl.setXYZW(i, Math.cos(turn), Math.sin(turn), alpha / density, 0.21 * Math.sin(phase))
  }

  // Free Drive stores ground coordinates directly. Drive uses station and
  // lane offset. Save each emitted pair in that frame so turning or pitching
  // the chassis never rotates the existing trail around the car.
  function advance(dt, load, car) {
    const speed = car?.speed ?? 0
    const x = car?.x ?? -(car?.distance ?? 0)
    const z = car?.z ?? car?.offset ?? 0
    const mode = car ?? 'park'
    locate(x, z)
    if (mode !== source) {
      clear()
      source = mode
      previous.copy(pose)
    }
    const emitting = load > 0.001
    if (!emitting && !cloud.visible) {
      previous.copy(pose)
      return false
    }
    time += dt
    for (const p of particles) p.age += dt
    if (emitting) {
      delay -= Math.min(dt, lifetime)
      while (delay <= 0) {
        const u = dt > 0 ? 1 + delay / dt : 1
        const from = previous.elements,
          to = pose.elements
        for (const side of sides) {
          const p = particles[cursor]
          cursor = (cursor + 1) % capacity
          p.age = -delay
          p.side = side
          p.phase = Math.random() * 2 * Math.PI
          p.flow = load * (0.82 + 0.18 * Math.sin(19 * (time + delay) + side))
          p.speed = speed
          p.dx = lerp(from[0], to[0], u)
          p.dy = lerp(from[1], to[1], u)
          p.dz = lerp(from[2], to[2], u)
          prior.set(tip, height, side * span).applyMatrix4(previous)
          origin.set(tip, height, side * span).applyMatrix4(pose)
          prior.lerp(origin, u)
          p.x = prior.x
          p.y = prior.y
          p.z = prior.z
        }
        delay += car ? movingInterval : interval
      }
    } else delay = 0
    previous.copy(pose)
    let count = 0
    for (const p of particles) {
      if (p.age >= duration(p.speed ?? 0)) continue
      puff(
        count++,
        p.age,
        time,
        p.side,
        p.phase,
        p.flow,
        p.speed,
        p.x - x,
        p.y,
        p.z - z,
        p.dx,
        p.dy,
        p.dz,
      )
    }
    return finish(count)
  }

  function update(dt, load) {
    if (!load && dt >= lifetime) return clear()
    return advance(dt, load, null)
  }

  function road(dt, car, gas) {
    if (car.reduced) return clear()
    if (car.paused) return cloud.visible
    const demand = car.braking || car.brake ? 0.28 : 0.62 + 0.38 * (car.throttle ?? 0)
    return advance(dt, gas ? demand : 0, car)
  }

  // Rebuild from the run clock, independent of playback direction or
  // render cadence. A side launch accelerates the striker only.
  function lab(test, reduced) {
    const { motion, program, elapsed, phase } = test
    if (
      reduced ||
      phase === 'ready' ||
      phase === 'result' ||
      (!program && phase === 'impact') ||
      program === 'roof' ||
      program === 'restraint' ||
      motion?.hit
    )
      return clear()
    const speed = test.side ? 0 : test.speed
    const wind = Math.abs(speed)
    if (program && wind < (motion.braking ? 17.5 : 10) * 0.44704) return clear()
    if (source !== 'lab') {
      clear()
      source = 'lab'
    }
    locate(0, 0)
    const [dx, dy, dz] = pose.elements
    // Run the emitters in physical time during slow-motion manoeuvres.
    const now =
      motion?.time ?? (program === 'rollover' ? motion.distance / (test.mph * 0.44704) : elapsed)
    const life = duration(speed)
    const load = motion?.braking ? 0.28 : speed ? 0.91 : 0.35
    let count = 0
    for (let frame = Math.floor(now / movingInterval); frame >= 0; frame--) {
      const t = now - frame * movingInterval
      if (t >= life) break
      for (const side of sides) {
        origin.set(tip, height, side * span).applyMatrix4(pose)
        const phase = (frame * 2.39996 + side * 1.51) % (2 * Math.PI)
        const pulse = 0.82 + 0.18 * Math.sin(19 * (now - t) + side)
        puff(
          count++,
          t,
          now,
          side,
          phase,
          load * pulse,
          speed,
          origin.x + speed * t * dx,
          origin.y,
          origin.z + speed * t * dz,
          dx,
          dy,
          dz,
        )
      }
    }
    return finish(count)
  }

  function dispose() {
    cloud.removeFromParent()
    material.uniforms.mist.value?.dispose()
    material.dispose()
    geometry.dispose()
  }
  return { update, road, lab, dispose }
}
