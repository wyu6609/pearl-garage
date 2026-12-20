import * as T from 'three'
import {
  junctions,
  harborStart,
  narrowsEnd,
  coneyAt,
  shoreAt,
  portAt,
  meadowsAt,
  palisadesAt,
  approachLength,
  routeLength as loop,
  rampZ,
  exitStart,
  exitEnd,
  entryStart,
  entryEnd,
} from './route.js'
import { cityAt, onRampAt, turnAt, suburbsAt, tourZ } from './tour.js'
import { continuation, loopEnd } from './connector.js'

// Build a small nursery once. Stamps give each crown thousands of individual
// sunlit and shaded leaves without storing or animating them as geometry.
function nursery(random) {
  const canvas = document.createElement('canvas')
  canvas.width = 384 * 4
  canvas.height = 384 * 3
  const ctx = canvas.getContext('2d')
  const leaves = [
    '#102321',
    '#1d3423',
    '#2c4624',
    '#385923',
    '#4d6e25',
    '#6c8731',
    '#829e38',
    '#a3bc46',
    '#cacc59',
  ]
  const brushes = leaves.map((_, light) => {
    const stamp = document.createElement('canvas')
    stamp.width = stamp.height = 64
    const brush = stamp.getContext('2d')
    for (let i = 0; i < 150; i++) {
      const theta = random() * 2 * Math.PI
      const r = random() ** 0.65 * 27
      const x = r * Math.cos(theta)
      const y = r * Math.sin(theta)
      const tint = Math.round(light - (y + x * 0.4) / 19 + random() * 2 - 1)
      brush.fillStyle = leaves[T.MathUtils.clamp(tint, 0, 8)]
      brush.beginPath()
      brush.ellipse(32 + x, 32 + y, 1.2 + random() * 3, 1.5 + random(), theta, 0, 2 * Math.PI)
      brush.fill()
    }
    return stamp
  })
  function foliage(x, y, width, height, light) {
    const stamp = brushes[T.MathUtils.clamp(Math.round(light), 0, 8)]
    ctx.drawImage(stamp, x - width, y - height, width * 2, height * 2)
  }
  function limb(x, y, dx, dy, width) {
    ctx.lineWidth = width
    ctx.strokeStyle = width > 3 ? '#41382c' : '#2d3025'
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(dx, dy)
    ctx.stroke()
    if (width > 3) {
      ctx.lineWidth = width * 0.23
      ctx.strokeStyle = '#73634b'
      ctx.stroke()
    }
  }
  function broadleaf(index) {
    const shrub = index >= 9
    const low = shrub ? 392 : 315 - random() * 73
    const tilt = random() * 65 - 32.5
    const crown = []
    let x = 192
    for (let i = 0; i < 16; i++) {
      const t = i / 16
      const y = 384 - 346 * t
      const next = 192 + tilt * t + random() * 7 - 3.5
      limb(x, y, next, y - 22, (1 - t) * (shrub ? 14 : 12))
      x = next
      if (y > low) continue
      for (const side of [-1, 1]) {
        const spread = 125 * Math.sin(Math.PI * ((y - 34) / (low + 72))) ** 0.67
        const end = T.MathUtils.clamp(x + side * spread * (0.48 + random() * 0.8), 58, 326)
        const h = Math.max(67 + random() * 15, y - (shrub ? 0 : 5) - random() * 51)
        const branch = x * 0.6 + end * 0.4
        const fork = y * 0.54 + h * 0.46 - random() * 7
        limb(x, y, branch, fork, 3.5)
        limb(branch, fork, end, h, 2)
        limb(branch, fork, branch + side * 14, h - 10, 1.5)
        crown.push([end, h, 31 + random() * 24, 0.4 + random() * 0.5])
        crown.push([branch, Math.max(63, h - 10), 32 + random() * 20, random()])
      }
      crown.push([
        x + random() * 41 - 20,
        Math.max(66, y + random() * 30 - 28),
        35 + random() * 19,
        random() + 0.26,
      ])
    }
    // Rear, central, then near branches. Slightly overlap lobes and light
    // their upper left faces so even dense, distant stands have depth.
    crown.sort((a, b) => a[3] - b[3])
    for (const [cx, cy, r, depth] of crown) {
      const light = 3.4 - cy / 112 - (cx - 192) / 140 + depth + random() * 1.6 - 0.5
      foliage(cx, cy + r * 0.18, r, r * 0.87, light - 2)
      for (let j = 0; j < 21; j++) {
        const theta = random() * Math.PI * 2
        const dx = Math.sin(theta) * random()
        const dy = Math.cos(theta) * random()
        const size = (0.23 + random() * 0.28) * r
        const tone = light - dx - dy * 3 + random() * 2 - 1 + (shrub ? 0.16 : 0)
        foliage(cx + dx * r * 0.79, cy + dy * r * 0.8, size, size * 0.85, tone)
      }
    }
  }
  function conifer() {
    limb(192, 384, 192, 26, 8)
    for (let i = 0; i < 52; i++) {
      const t = 1 - i / 52
      const side = i % 2 ? 1 : -1
      const y = 16 + t * 298
      const spread = 155 * t ** 0.85 * (0.45 + random() * 0.53)
      const tilt = (random() * 0.36 - 0.04) * spread
      limb(192, y, 192 + side * spread, y + tilt, 2.5)
      const light = 3.4 - 2.1 * t - side * 0.74 + random() * 1.3
      for (let j = 0; j <= 9; j++) {
        const u = j / 9
        const x = 192 + spread * side * u
        const h = y + tilt * u + 8 * Math.sin(Math.PI * u)
        const r = 5 + (1 - u * 0.55) * t * 21
        foliage(x, h + random() * r * 0.4, r, r * 0.57, light - 2)
        foliage(x, h - random() * r * 0.5, r, r * 0.78, light + random() + u)
      }
    }
  }
  ctx.lineCap = 'round'
  for (let i = 0; i < 12; i++) {
    ctx.save()
    ctx.translate((i % 4) * 384, Math.floor(i / 4) * 384)
    ctx.beginPath()
    ctx.rect(4, 5, 376, 375)
    ctx.clip()
    if (i < 2) conifer()
    else broadleaf(i)
    ctx.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// Bin the centre lines once at construction. Leave room for tree crowns
// over the verges without letting them grow through a ramp or a flyover.
function roadClearance() {
  // These districts have their own terrain and plants. Leave the short
  // stretch of Belt Parkway between the Narrows and Coney Island wooded.
  const clearings = [
    [harborStart - 90, narrowsEnd + 30],
    [coneyAt - 60, approachLength + 65],
    [shoreAt, shoreAt + 2450],
    [portAt, portAt + 2300],
    [meadowsAt, meadowsAt + 2450],
    [palisadesAt, palisadesAt + 3400],
  ]
  const bins = Array.from({ length: loop }, () => [])
  for (const j of junctions) {
    for (let s = exitStart; s <= entryEnd; s += 3) {
      if (s > exitEnd && s < entryStart) continue
      bins[j.at + s].push(rampZ(s))
    }
    for (const dir of [-1, 1]) {
      const end = j.loop ? (dir > 0 ? loopEnd : 350) : 100
      for (let t = 0; t <= end; t += 3) {
        const { s, z } = continuation(j, dir, t)
        bins[Math.round(j.at + s)].push(z)
      }
    }
  }
  return (x, z, width) => {
    const d = T.MathUtils.euclideanModulo(-x, loop)
    const clearance = width * 0.5 + 4
    for (const [from, to] of clearings) {
      if (d + clearance >= from && d - clearance <= to) return false
    }
    for (const j of junctions) {
      const gap = Math.abs(d - j.at)
      if (gap < clearance + 5) return false
      if (z < 0 && j.loop && gap < 67 + clearance) return false
    }
    if (z > 0) return true
    const s = d - approachLength
    // The return bend reaches z=-20, inside the usual avenue setback.
    if (s >= turnAt - clearance && s <= suburbsAt + clearance) return false
    if (s >= cityAt - clearance && s <= onRampAt + clearance && z < -23 + clearance) return false
    if (Math.abs(z - tourZ(s)) < 1.4 * clearance + 5 && s > 160 && s < cityAt + onRampAt - 160)
      return false
    for (let i = Math.floor(d - clearance); i <= d + clearance; i++) {
      for (const center of bins[(i + loop) % loop]) {
        if (Math.abs(z - center) < clearance) return false
      }
    }
    return true
  }
}

export function makeWoodland() {
  const group = new T.Group()
  const clear = roadClearance()
  let seed = 183
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const offset = { value: 0 }
  const sites = [],
    colors = [],
    cells = []
  const palette = [
    [0.75, 1, 0.92],
    [1.08, 1.07, 0.81],
    [0.88, 0.98, 1.22],
    [1.36, 1.1, 0.73],
  ]
  // A mix of low scrub, tall growth and stands set back from the road.
  for (const [gap, depth, range, h, variation, shrub] of [
    [2.8, 0, 4.5, 1.1, 2.35, true],
    [3.6, 5, 9, 2.7, 3.6, true],
    [5, 16, 14, 4.1, 4.9, true],
    [6.3, 3, 12, 7, 8],
    [6, 14, 15, 10, 9],
    [8, 31, 18, 11, 12],
  ]) {
    for (const side of [-1, 1]) {
      let meadow = -loop / 2
      for (let x = -loop / 2; x < loop / 2; x += gap * (0.6 + random() * 0.8)) {
        if (x < meadow) continue
        if (random() < (shrub ? 0.045 : 0.063)) {
          meadow = x + 10 + random() * (shrub ? 20 : 38)
          continue
        }
        const z = side * ((side === 1 ? 24 : 14) + depth + range * random())
        const pine = !shrub && random() < 0.29
        const tile = shrub
          ? 9 + Math.floor(3 * random())
          : pine
            ? Math.floor(2 * random())
            : 2 + Math.floor(7 * random())
        const height = (h + variation * random()) * (pine ? 1.18 : 1)
        const width = height * (pine ? 0.52 : shrub ? 1.6 : 0.83) * (0.78 + random() * 0.52)
        if (!clear(x, z, width)) continue
        const tone = pine
          ? [0.55, 0.78, 0.96]
          : random() < 0.083
            ? [2.6, 0.39 + random() * 0.78, 0.43]
            : palette[Math.floor(random() * palette.length)]
        const light = (0.65 + random() * 0.62) * (shrub && depth > 0 ? 0.65 : 1)
        colors.push(tone[0] * light, tone[1] * light, tone[2] * light)
        sites.push(x, z, width, height)
        cells.push(tile % 4, 2 - Math.floor(tile / 4))
      }
    }
  }

  // All tree positions are static GPU attributes. Wrap in distant fog and
  // pivot around the vertical axis so the trunks stay rooted at any angle.
  function layer(shadow) {
    const geometry = new T.InstancedBufferGeometry()
    geometry.setAttribute(
      'position',
      new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3),
    )
    geometry.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    const attribute = (values, size) =>
      new T.InstancedBufferAttribute(new Float32Array(values), size)
    geometry.setAttribute('site', attribute(sites, 4))
    geometry.instanceCount = sites.length / 4
    if (!shadow) {
      geometry.setAttribute('cell', attribute(cells, 2))
      geometry.setAttribute('color', attribute(colors, 3))
    }
    const material = new T.MeshBasicMaterial(
      shadow
        ? { color: 0x101c18, opacity: 0.51, transparent: true, depthWrite: false }
        : { map: nursery(random), vertexColors: true, alphaTest: 0.44 },
    )
    material.toneMapped = false
    material.customProgramCacheKey = () => (shadow ? 'tree-shade' : 'tree-leaves')
    material.onBeforeCompile = (shader) => {
      shader.uniforms.travel = offset
      shader.vertexShader =
        'uniform float travel; attribute vec4 site; attribute vec2 cell; varying vec2 vGround;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          const float loopLength = ${loop}.;
          vec2 anchor = vec2(mod(site.x + travel + loopLength * .5, loopLength) - loopLength * .5, site.y);
          if(abs(anchor.x)>274.){ gl_Position=vec4(2.,2.,2.,1.);return; }
          vec3 transformed;
          ${
            shadow
              ? `
            vGround = uv - .5;
            transformed = vec3(anchor.x + (vGround.x + .12) * site.z * 1.6, -.052,
                               anchor.y - vGround.y * site.z * 1.35);
          `
              : `
            vec2 eye = normalize(cameraPosition.xz - anchor);
            vec2 p = anchor + position.x * site.z * vec2(eye.y, -eye.x);
            transformed = vec3(p.x, (position.y - .016) * site.w - .06, p.y);
            vMapUv = (cell + uv) / vec2(4., 3.);
          `
          }
        `,
        )
      if (shadow)
        shader.fragmentShader =
          'varying vec2 vGround;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
          diffuseColor.a *= 1. - smoothstep(.01, .24, dot(vGround, vGround));
          #include <opaque_fragment>
        `,
          )
    }
    const mesh = new T.Mesh(geometry, material)
    mesh.name = shadow ? 'Woodland shadows' : 'Highway woodland'
    mesh.frustumCulled = false
    group.add(mesh)
    return material
  }
  const leaves = layer(false)
  const shadows = layer(true)
  const dark = new T.Color(0x31425a)
  const gold = new T.Color(0xf19860)
  return {
    group,
    nursery: leaves.map,
    update(distance, { night, cloud, twilight, rain }) {
      offset.value = distance % loop
      leaves.color
        .setHex(0xffffff)
        .lerp(dark, night)
        .lerp(gold, 0.38 * twilight * (1 - cloud))
        .multiplyScalar(1 - 0.39 * cloud - 0.19 * rain)
      shadows.opacity = 0.51 * (1 - 0.64 * cloud) * (1 - 0.6 * night)
    },
  }
}
