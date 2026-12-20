import * as THREE from 'three'

// Eight texels per degree. Store only the upper hemisphere and a small
// margin below the horizon. The lower hemisphere clamps to the haze color.
const width = 2880
const height = 768
const horizon = 720
const smooth = (t) => t * t * (3 - 2 * t)

// Generate a repeatable strip of clouds. The first and last columns of
// each noise octave meet behind the car, even when looking straight back.
function cirrus(ctx, random) {
  const strip = document.createElement('canvas')
  const w = (strip.width = 896)
  const h = (strip.height = 128)
  const field = new Float32Array(w * h)
  for (let octave = 0; octave < 7; octave++) {
    const columns = 8 << octave
    const rows = 5 << octave
    const weight = 0.4 * 0.66 ** octave
    const noise = new Float32Array(columns * (rows + 1))
    for (let i = 0; i < noise.length; i++) noise[i] = random()
    for (let y = 0; y < h; y++) {
      const v = rows * (1 - Math.log1p(((h - y) * 8) / h) / Math.log(9))
      const row = Math.floor(v) * columns
      const fy = smooth(v - Math.floor(v))
      const skew = (v * 0.03 * columns) / rows
      for (let x = 0; x < w; x++) {
        const u = x * (columns / w) + skew
        const start = Math.floor(u)
        const a = row + (start % columns)
        const b = row + ((start + 1) % columns)
        const fx = smooth(u - start)
        const top = noise[a] + (noise[b] - noise[a]) * fx
        const bottom = noise[a + columns] + (noise[b + columns] - noise[a + columns]) * fx
        field[y * w + x] += weight * (top + (bottom - top) * fy)
      }
    }
  }
  const brush = strip.getContext('2d')
  const pixels = brush.createImageData(w, h)
  for (let i = 0; i < field.length; i++) {
    pixels.data[4 * i] = field[i] * 255
    pixels.data[4 * i + 3] = 255
  }
  brush.putImageData(pixels, 0, 0)
  ctx.drawImage(strip, 0, horizon - 440, width, 440)
}

// Soft, successively darker foothills. The highway follows a low pass
// along the X axis, so the skyline drops away at both vanishing points.
function ridge(ctx, random, base, color) {
  const profile = new Float32Array(width)
  for (let n = 8; n < width; n *= 2) {
    const knots = Float32Array.from({ length: n }, random)
    const amplitude = 28 * (8 / n) ** 0.65
    for (let x = 0; x < width; x++) {
      const t = (x / width) * n
      const i = Math.floor(t)
      const r = knots[i] + (knots[(i + 1) % n] - knots[i]) * smooth(t - i)
      profile[x] += (r - 0.5) * amplitude
    }
  }
  ctx.beginPath()
  ctx.moveTo(0, height)
  for (let x = 0; x <= width; x++) {
    const t = (x / width) * 2 * Math.PI
    const rise = Math.abs(Math.sin(t)) * (1.6 + 0.46 * Math.sin(4 * t + base))
    const altitude = (base + profile[x % width]) * (0.28 + 0.72 * smooth(Math.min(1, rise)))
    ctx.lineTo(x, horizon - altitude)
  }
  ctx.lineTo(width, height)
  const fog = ctx.createLinearGradient(0, horizon - base * 1.24, 0, horizon + 1)
  fog.addColorStop(0, color)
  fog.addColorStop(1, '#000000')
  ctx.fillStyle = fog
  ctx.fill()
}

// Red stores cloud density, green stores the ridge silhouettes and blue
// stores starlight. The same texture serves all weather and camera views.
function skyMask() {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })
  let seed = 5643
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  cirrus(ctx, random)
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 3200; i++) {
    const x = random() * width
    const y = Math.asin(random()) * (2 / Math.PI)
    const intensity = random() ** 4
    const radius = 0.34 + intensity * 0.7
    ctx.fillStyle = 'rgba(0,0,255,' + (0.2 + 0.8 * intensity) + ')'
    ctx.beginPath()
    ctx.arc(x, horizon * (1 - y), radius, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalCompositeOperation = 'source-over'
  ridge(ctx, random, 65, '#005000')
  ridge(ctx, random, 48, '#008000')
  ridge(ctx, random, 30, '#00bd00')
  ridge(ctx, random, 15, '#00ff00')
  const map = new THREE.CanvasTexture(canvas)
  map.wrapS = THREE.RepeatWrapping
  return map
}

export function makeHorizon() {
  const mask = skyMask()
  const uniforms = {
    mask: { value: mask },
    haze: { value: new THREE.Color(0xc0d6e1).convertLinearToSRGB() },
    night: { value: 0 },
    twilight: { value: 0 },
    cloud: { value: 0 },
    cloudShift: { value: 0 },
    ridgeStrength: { value: 1 },
    rain: { value: 0 },
    mist: { value: 0 },
    sun: { value: new THREE.Vector2(0.53, 16) },
  }
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 sky;
      void main() {
        sky = vec2(uv.x, (uv.y - 0.5) * 180.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D mask;
      uniform vec3 haze;
      uniform vec2 sun;
      uniform float night, twilight, cloud, cloudShift, rain, mist, ridgeStrength;
      varying vec2 sky;

      // Azimuth wraps behind Pearl. Elevation is in degrees.
      float angularDistance(vec2 light) {
        float x = fract(sky.x - light.x + 0.5) - 0.5;
        return length(vec2(x * 360.0 * cos(radians(light.y)), sky.y - light.y));
      }
      void main() {
        float h = max(sky.y, 0.0);
        vec3 data = texture2D(mask, vec2(sky.x, (sky.y + 6.0) / 96.0)).rgb;
        float cover = max(cloud, rain);
        float high = 1.0 - exp(-0.036 * h);
        float low = 1.0 - exp(-0.13 * h);
        vec3 blue = mix(vec3(.42,.76,1.), vec3(.10,.34,.66), high);
        vec3 midnight = mix(vec3(.11,.19,.32), vec3(.009,.019,.074), low);
        vec3 skyColor = mix(blue, midnight, night);
        vec3 sunset = mix(vec3(1.,.59,.32), vec3(.58,.45,.63), smoothstep(1.,14.,h));
        sunset = mix(sunset, vec3(.1,.2,.41), smoothstep(9.,36.,h));
        skyColor = mix(skyColor, sunset, twilight);
        vec3 gray = mix(vec3(.68,.72,.76), vec3(.33,.4,.5), high);
        gray *= 1.0 - .29 * rain;
        gray = mix(gray, vec3(.036,.06,.12), night);
        float ceiling = smoothstep(.32,1.,cover);
        skyColor = mix(skyColor, gray, ceiling);
        skyColor = mix(haze, skyColor, 1.0 - exp(-.3 * h));

        float solar = angularDistance(sun);
        float lunar = angularDistance(vec2(.496, 6.7));
        float day = (1.0 - night) * (1.0 - cover);
        float clearNight = night * (1.0 - twilight) * (1.0 - cover);
        skyColor += day * (vec3(.31,.16,.045) * exp(-solar * .15)
          + vec3(.35,.19,.07) * exp(-solar * .88));
        skyColor += clearNight * vec3(.32,.41,.57) * exp(-lunar * .25);
        skyColor += clearNight * vec3(.82,.93,1.) * data.b * smoothstep(1.,6.,h);
        skyColor = mix(skyColor, vec3(1.,.99,.90), day * (1.0 - smoothstep(.66,.78,solar)));
        skyColor = mix(skyColor, vec3(.91,.96,1.), clearNight * (1.0 - smoothstep(.62,.74,lunar)));

        // Slide only the cloud channel, leaving the hills and stars fixed.
        // Sample above the ridges to preserve the shape of low clouds.
        float density = texture2D(mask,vec2(sky.x + cloudShift, (.78*h + 19.)/96.)).r;
        float layers = smoothstep(.67 - .39*cover,.81 - .25*cover,density);
        float veil = smoothstep(0.,5.,h) * (1.0 - smoothstep(35.,55.,h));
        vec3 vapor = mix(vec3(1.,.99,.96), vec3(.21,.28,.38), night);
        vapor = mix(vapor,vec3(1.,.73,.55),twilight);
        vapor *= 1.0 - .16 * smoothstep(.6,.85,density) * cover;
        vapor = mix(vapor, gray * (2.16 - 1.72 * density), ceiling);
        skyColor = mix(skyColor, vapor, layers * veil * (.87 - .47 * clearNight));
        vec3 hills = mix(vec3(.21,.36,.42),vec3(.013,.025,.048),night);
        skyColor = mix(skyColor, mix(haze, hills, data.g), smoothstep(0.,.12,data.g) * ridgeStrength);
        skyColor = mix(haze,skyColor,smoothstep(0.,1.3,h)*(1.0 - mist*.94));
        gl_FragColor = sRGBTransferEOTF(vec4(skyColor,1.0));
        #include <colorspace_fragment>
      }`,
  })
  material.addEventListener('dispose', () => mask.dispose())
  const dome = new THREE.Mesh(new THREE.SphereGeometry(450, 72, 32), material)
  dome.rotation.y = Math.PI
  // Draw after the opaque road and traffic so only visible sky pixels
  // need the atmospheric shader, also when rendering a small mirror.
  dome.renderOrder = 20
  dome.userData.update = (
    { night, twilight, cloud, cloudShift = 0, rain, mist, hour },
    fogColor,
  ) => {
    uniforms.haze.value.copy(fogColor).convertLinearToSRGB()
    uniforms.night.value = night
    uniforms.twilight.value = twilight
    uniforms.cloud.value = cloud
    uniforms.cloudShift.value = cloudShift
    uniforms.rain.value = rain
    uniforms.mist.value = mist
    // Compress the sun's apparent arc into the narrow strip of sky above
    // the chase camera. Local time still controls daylight and twilight.
    const arc = THREE.MathUtils.clamp((hour - 6) / 12, 0, 1)
    uniforms.sun.value.set(0.476 + arc * 0.031, 4.4 + 2.4 * Math.sin(Math.PI * arc))
  }
  return dome
}
