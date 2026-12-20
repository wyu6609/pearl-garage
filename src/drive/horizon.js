import * as THREE from 'three'

// Eight texels per degree. Store only the upper hemisphere and a small
// margin below the horizon. The lower hemisphere clamps to the haze color.
const width = 2880
const height = 768
const horizon = 720
const sunX = (180 + (Math.atan2(0.6, 0.8) * 180) / Math.PI) * 8
const sunY = horizon - 14 * 8
const haze = '#c0d6e1'
const smooth = (t) => t * t * (3 - 2 * t)
const clamp = (t) => Math.min(1, Math.max(0, t))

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
    const y = Math.floor(i / w)
    const fade = clamp(y / 45) * clamp((h - y) / 18)
    const density = smooth(clamp((field[i] - 0.55) * 5))
    const shade = clamp((field[i - w] || 0) - 0.61) * 150
    pixels.data[4 * i] = 255 - shade
    pixels.data[4 * i + 1] = 251 - 0.75 * shade
    pixels.data[4 * i + 2] = 241 - 0.4 * shade
    pixels.data[4 * i + 3] = density * fade * 196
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
  fog.addColorStop(1, haze)
  ctx.fillStyle = fog
  ctx.fill()
}

export function makeHorizon() {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })
  const sky = ctx.createLinearGradient(0, horizon, 0, 0)
  sky.addColorStop(0, haze)
  sky.addColorStop(0.13, '#93c4e1')
  sky.addColorStop(0.35, '#66a3d0')
  sky.addColorStop(0.67, '#417daf')
  sky.addColorStop(1, '#31699e')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, height)

  let seed = 5643
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  cirrus(ctx, random)
  ridge(ctx, random, 65, '#89adc4')
  ridge(ctx, random, 48, '#7595ad')
  ridge(ctx, random, 30, '#598296')
  ridge(ctx, random, 15, '#476c77')

  const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 480)
  glow.addColorStop(0, '#ffffff')
  glow.addColorStop(0.006, '#fffff4')
  glow.addColorStop(0.012, '#fff8d8ee')
  glow.addColorStop(0.044, '#fff2cca6')
  glow.addColorStop(0.16, '#ffeac564')
  glow.addColorStop(0.48, '#ffe4bf28')
  glow.addColorStop(1, '#ffe4bf00')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)

  const edge = ctx.createLinearGradient(0, horizon - 11, 0, horizon)
  edge.addColorStop(0, haze + '00')
  edge.addColorStop(1, haze)
  ctx.fillStyle = edge
  ctx.fillRect(0, horizon - 11, width, height - horizon + 11)

  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.repeat.y = width / (2 * height)
  map.offset.y = 1 - map.repeat.y
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(450, 72, 32),
    new THREE.MeshBasicMaterial({
      map,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    }),
  )
  dome.rotation.y = Math.PI
  dome.renderOrder = -10
  return dome
}
