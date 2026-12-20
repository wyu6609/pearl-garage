import * as T from 'three'

import { makeBoulevard } from './boulevard.js'
import { hardware, interchanges } from './interchange.js'
import { harborStart, harborEnd, narrowsEnd, bridgeAt, routeLength } from './route.js'

// Pearl faces -X in the centre lane. All distances, including the dash
// spacing and shoulder widths, are in meters.
const span = 1080
const period = 36.576
const leftEdge = 19.46
const rightEdge = -8.46
const width = leftEdge - rightEdge

function surface(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  draw(ctx, w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  return map
}

function pavement(ctx, w, h) {
  const data = ctx.createImageData(w, h)
  for (let j = 0; j < h; j++) {
    const z = rightEdge + (width * j) / h
    const lane = Math.min(...[-3.66, 0, 3.66, 9, 12.66, 16.32].map((x) => Math.abs(x - z)))
    const ruts = Math.exp(-(((lane - 0.78) / 0.36) ** 2))
    const edge = Math.min(leftEdge - z, Math.abs(z - 6.33))
    const gray =
      87 - 13 * ruts + 6 * Math.min(1, lane / 2) - 41 * Math.exp(-edge * 2.1) + 3 * Math.random()
    for (let i = 0; i < w; i++) {
      const k = 4 * (j * w + i)
      const shade = gray + 41 * (Math.random() - 0.5) + 2 * Math.sin((i * Math.PI * 8) / w + z * 2)
      data.data[k] = shade
      data.data[k + 1] = shade + 2
      data.data[k + 2] = shade + 5
      data.data[k + 3] = 255
    }
  }
  ctx.putImageData(data, 0, 0)
  ctx.scale(w / period, h / width)
  ctx.translate(0, -rightEdge)
  for (const z of [18.15]) {
    ctx.fillStyle = '#efece1'
    ctx.fillRect(0, z - 0.075, period, 0.15)
    const side = z < 0 ? -1 : 1
    ctx.fillStyle = '#272a2c66'
    for (let x = 0; x < period; x += period / 108)
      ctx.fillRect(x, z + side * 0.27, 0.11, side * 0.32)
  }
  ctx.fillStyle = '#f5c14d'
  for (const z of [5.49, 7.17]) ctx.fillRect(0, z - 0.07, period, 0.14)
  for (const z of [-1.83, 1.83, 10.83, 14.49]) {
    for (let x = 0; x < period - 0.1; x += period / 3) {
      ctx.fillStyle = '#eaeae4'
      ctx.fillRect(x, z - 0.075, 3.048, 0.15)
      ctx.fillStyle = '#424449'
      ctx.fillRect(x + 5.95, z - 0.09, 0.3, 0.18)
      ctx.fillStyle = '#fffce5'
      ctx.fillRect(x + 6.04, z - 0.063, 0.13, 0.126)
    }
  }
  // Longitudinal seams and shoulder wear.
  ctx.fillStyle = '#1f252b46'
  for (const z of [-3.2, 1.64, 4.97, 9.92, 14.78]) ctx.fillRect(0, z, period, 0.028)
  for (let i = 0; i < 21000; i++)
    ctx.fillRect(
      Math.random() * period,
      Math.random() * width + rightEdge,
      0.01 + Math.random() * 0.1,
      0.018,
    )
}

function verge(ctx, w, h) {
  ctx.fillStyle = '#82904e'
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 36000; i++) {
    ctx.fillStyle = ['#5a733e4d', '#52603540', '#e3c86d3b', '#abb9604a'][i % 4]
    ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 15, Math.random() * 5)
  }
}

// Bake the pools beneath the actual median lights into a one-dimensional
// strip. The gaps at overpasses and the route seam are part of the strip.
// The same lookup also gives a moving reflection on wet pavement.
function poolTexture(poles) {
  const width = 4096
  const pixels = new Uint8Array(width)
  for (const pole of poles) {
    const center = (pole * width) / routeLength - 0.5
    for (let i = Math.floor(center) - 12; i <= Math.ceil(center) + 12; i++) {
      const x = T.MathUtils.euclideanModulo(i, width)
      const dx = ((i - center) * routeLength) / width
      pixels[x] = Math.max(pixels[x], 255 * Math.exp((-dx * dx) / 120))
    }
  }
  const strip = new T.DataTexture(pixels, width, 1, T.RedFormat)
  strip.magFilter = strip.minFilter = T.LinearFilter
  strip.wrapS = T.RepeatWrapping
  strip.needsUpdate = true
  return strip
}

// Both lamp heads on every pole share a single billboard draw, including
// in the rear mirrors. Depth testing lets gantries and bridges hide them.
function lampGlows(poles, phase, power) {
  const material = new T.ShaderMaterial({
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), phase, power },
    transparent: true,
    depthWrite: false,
    fog: true,
    toneMapped: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform float phase;
      varying vec2 disk;
      varying float depth;
      void main() {
        vec4 center = instanceMatrix[3];
        center.x = (fract(phase - center.x + 0.5) - 0.5) * ${routeLength}.0;
        vec4 eye = modelViewMatrix * center;
        disk = uv * 2.0 - 1.0;
        depth = -eye.z;
        eye.xy += disk * (2.6 + 0.009 * depth);
        gl_Position = projectionMatrix * eye;
      }
    `,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform float power;
      varying vec2 disk;
      varying float depth;
      void main() {
        float r2 = dot(disk,disk);
        float halo = 0.23 * exp(-5.0*r2) + 0.48 * exp(-58.0*r2);
        float source = 1.15 * exp(-620.0*r2);
        float visibility = 1.0;
        #ifdef FOG_EXP2
          visibility = exp(-0.6 * fogDensity * fogDensity * depth * depth);
        #endif
        gl_FragColor = vec4(vec3(1.0,0.72,0.38) * halo + vec3(1.0,0.94,0.79) * source, power * visibility);
      }
    `,
  })
  const glows = new T.InstancedMesh(new T.PlaneGeometry(), material, 2 * poles.length)
  const matrix = new T.Matrix4()
  let i = 0
  for (const pole of poles)
    for (const side of [-1, 1]) {
      glows.setMatrixAt(i++, matrix.makeTranslation(pole / routeLength, 9.33, 6.33 + 2.22 * side))
    }
  glows.frustumCulled = false
  return glows
}

// Light the road in world coordinates. The low beams move with Pearl
// during a pass, the street lights move with the road and the wet glints
// depend on the eye position, including when seen in the mirrors.
function roadLighting(group, asphalt, grass, poles) {
  const strip = poolTexture(poles)
  const uniforms = {
    pools: { value: strip },
    phase: { value: 0 },
    lampPower: { value: 0 },
    beamPower: { value: 0 },
    tailPower: { value: 0 },
    rain: { value: 0 },
    median: { value: 6.33 },
    heading: { value: new T.Vector2(1, 0) },
    roadLight: { value: new T.Color() },
  }
  function apply(shader) {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader =
      'varying vec3 roadPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n roadPoint = (modelMatrix * vec4(position, 1.0)).xyz;',
      )
    shader.fragmentShader =
      `
      varying vec3 roadPoint;
      uniform sampler2D pools;
      uniform vec3 roadLight;
      uniform vec2 heading;
      uniform float lampPower, beamPower, tailPower, rain, phase, median;
      float pool(float x) {
        return texture2D(pools, vec2(phase-x/${routeLength}.0,0.5)).r;
      }
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float side = abs(roadPoint.z - median) - 2.22;
      float light = lampPower * pool(roadPoint.x) * exp(-0.014 * side * side);
      vec2 p = roadPoint.xz;
      float ahead = dot(p,vec2(-heading.x,heading.y));
      float across = abs(dot(p,heading.yx));
      float beam = beamPower * smoothstep(2.5,7.5,ahead) * (1.0 - smoothstep(16.0,54.0,ahead));
      float spread = 0.7 + 0.135 * max(ahead,0.0);
      beam *= (1.0-smoothstep(0.65*spread,1.6*spread,abs(across-0.74)));
      beam *= 1.0 - smoothstep(0.0,1.5,roadPoint.y);
      vec3 lit = roadLight + vec3(0.62,0.44,0.22)*light + vec3(0.66,0.79,0.96)*beam;
      #ifdef USE_MAP
        if (rain > 0.0) {
          vec2 delta = p-cameraPosition.xz;
          float distanceToEye = length(delta);
          // Intersect the reflected view ray with the lamp plane.
          vec2 reflected = p + delta * (9.33 / max(0.5, cameraPosition.y));
          float shine = abs(reflected.y - median) - 2.22;
          float grain = smoothstep(0.035,0.16,outgoingLight.g);
          float glint = pool(reflected.x) * exp(-0.19*shine*shine);
          glint *= 1.0 - smoothstep(70.0,220.0,length(reflected-cameraPosition.xz));
          // Mirror the rear LED strips on the wet surface. Intersect
          // the reflected ray at bumper height in Pearl's moving frame.
          vec2 bumper = p + delta * (1.02 / max(0.5, cameraPosition.y));
          float dx = dot(bumper,vec2(heading.x,-heading.y)) - 2.13;
          float dz = abs(dot(bumper,heading.yx)) - 0.70;
          float tail = exp(-1.7*dx*dx-17.0*dz*dz);
          vec2 splash = vec2(ahead+2.5, across-0.71);
          tail += 0.34 * exp(-dot(splash*splash,vec2(3.4,6.7)));
          tail *= smoothstep(2.05,2.5,-ahead);
          float horizon = smoothstep(1.0,14.0,distanceToEye);
          outgoingLight *= lit*(1.0-0.4*rain);
          outgoingLight += rain * grain * (lampPower * glint * vec3(0.47,0.32,0.12)
            + tailPower * tail * vec3(1.0,0.018,0.036)
            + horizon * (roadLight * vec3(0.12,0.16,0.21) + beam * vec3(0.05,0.07,0.10)));
        } else outgoingLight *= lit;
      #else
        outgoingLight *= lit;
      #endif
      #include <opaque_fragment>
    `,
      )
  }
  const signs = []
  let verge
  group.traverse(({ material }) => {
    if (!material || material.transparent) return
    if (material.map === grass) verge = material.color
    else if (material.map && material.map !== asphalt && !material.vertexColors)
      signs.push(material.color)
    else {
      material.onBeforeCompile = apply
      if (material.map === asphalt) material.addEventListener('dispose', () => strip.dispose())
    }
  })
  const lights = lampGlows(poles, uniforms.phase, uniforms.lampPower)
  group.add(lights)
  const nightColor = new T.Color(0.105, 0.155, 0.265)
  const twilightColor = new T.Color(0.83, 0.55, 0.45)
  const turf = new T.Color(0.025, 0.065, 0.135)
  const reflective = new T.Color(0.56, 0.65, 0.76)
  return (
    meters,
    offset,
    { night = 0, twilight = 0, cloud = 0, rain = 0, mist = 0 } = {},
    yaw = 0,
    braking = false,
  ) => {
    const light = uniforms.roadLight.value
    light
      .setRGB(1, 1, 1)
      .lerp(twilightColor, twilight)
      .multiplyScalar(1 - 0.35 * cloud - 0.08 * rain)
      .lerp(nightColor, night)
    uniforms.lampPower.value = Math.min(1, night + twilight * 0.62 + rain * 0.21 + mist * 0.25)
    uniforms.beamPower.value = Math.min(1, night + twilight * 0.62 + rain * 0.35 + mist * 0.4)
    uniforms.tailPower.value = 0.072 + 0.11 * night + (braking ? 0.31 : 0)
    uniforms.rain.value = rain
    uniforms.median.value = 6.33 - offset
    uniforms.phase.value = (meters % routeLength) / routeLength
    uniforms.heading.value.set(Math.cos(yaw), Math.sin(yaw))
    lights.visible = uniforms.lampPower.value > 0.001
    verge.copy(light).lerp(turf, night)
    for (const color of signs) color.copy(light).lerp(reflective, night)
  }
}

export function makeRoad() {
  const group = new T.Group()
  function ground(map, depth, y, z, tile) {
    const flat = new T.Mesh(
      new T.PlaneGeometry(span, depth),
      new T.MeshBasicMaterial({ map, toneMapped: false }),
    )
    flat.position.set(0, y, z)
    flat.rotation.x = -Math.PI / 2
    map.repeat.set(span / tile, depth === width ? 1 : depth / tile)
    group.add(flat)
    return map
  }
  const grass = ground(surface(512, 512, verge), 940, -0.06, 0, 16)
  const asphalt = ground(surface(2048, 1024, pavement), width, 0, 5.5, period)
  // A sunward contact edge and softer projected silhouette on the asphalt.
  const footprint = surface(256, 128, (ctx) => {
    ctx.filter = 'blur(5px)'
    ctx.fillStyle = '#0a0e17'
    ctx.beginPath()
    ctx.moveTo(16, 50)
    ctx.lineTo(187, 33)
    ctx.lineTo(233, 17)
    ctx.lineTo(241, 83)
    ctx.lineTo(208, 111)
    ctx.lineTo(14, 114)
    ctx.closePath()
    ctx.fill()
  })
  const shade = new T.Mesh(
    new T.PlaneGeometry(6.25, 3.46),
    new T.MeshBasicMaterial({
      map: footprint,
      transparent: true,
      depthWrite: false,
      opacity: 0.49,
      toneMapped: false,
    }),
  )
  shade.rotation.x = -Math.PI / 2
  shade.position.set(0.44, 0.006, -0.37)
  group.add(shade)
  const steady = hardware(),
    posts = hardware()
  for (const z of [19.34]) {
    const dir = Math.sign(z)
    steady.box(0, 0.599, z, span, 0.32, 0.045, 0x898f95)
    for (const y of [0.484, 0.691]) steady.box(0, y, z - dir * 0.04, span, 0.086, 0.076, 0xbac0c3)
    steady.box(0, 0.762, z, span, 0.017, 0.066, 0xe2e2dc)
    for (let i = -146; i <= 146; i++) {
      posts.box(3.81 * i, 0.39, z + 0.1 * dir, 0.145, 0.78, 0.15, 0x6a6c69)
      if (i % 4 === 0) posts.box(3.81 * i, 0.84, z, 0.08, 0.185, 0.076, 0xfff3ce)
    }
  }
  const median = 6.33
  steady.box(0, 0.127, median, span, 0.254, 0.58, 0x938e85)
  steady.box(0, 0.43, median, span, 0.48, 0.34, 0xb5b1a8)
  steady.box(0, 0.682, median, span, 0.055, 0.338, 0xd3cfc2)
  const uprights = posts.build()
  group.add(steady.build(), uprights)
  const poles = []
  const moveJunctions = interchanges(group, surface, poles)
  const moveBoulevard = makeBoulevard(group, surface)
  const illuminate = roadLighting(group, asphalt, grass, poles)
  // Keep the original ground UVs, cutting only the gap between the banks.
  const shore = { value: -1000 }
  const terrain = group.children.find((mesh) => mesh.material?.map === grass)
  terrain.material.onBeforeCompile = (shader) => {
    shader.uniforms.shore = shore
    shader.vertexShader =
      'varying float along;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n along = position.x;',
      )
    shader.fragmentShader =
      'varying float along; uniform float shore;\n' +
      shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>\n float station=shore-along+${harborStart}.0;
        if ((station>${harborStart}.0 && station<${narrowsEnd}.0) ||
            (station>${bridgeAt - 365}.0 && station<${harborEnd}.0)) discard;`,
      )
  }
  return {
    group,
    poles,
    update(meters, offset, conditions, yaw, braking) {
      shore.value = (meters % routeLength) - harborStart
      illuminate(meters, offset, conditions, yaw, braking)
      group.position.z = -offset
      shade.rotation.order = 'YXZ'
      shade.rotation.y = yaw
      shade.position.x = 0.44 * Math.cos(yaw) - 0.37 * Math.sin(yaw)
      shade.position.z = offset - 0.37 * Math.cos(yaw) - 0.44 * Math.sin(yaw)
      asphalt.offset.x = -(meters % period) / period
      grass.offset.x = -(meters % 16) / 16
      uprights.position.x = meters % 15.24
      moveJunctions(meters)
      moveBoulevard(meters)
    },
  }
}
