import * as T from 'three'
import { hardware } from './interchange.js'

const smooth = T.MathUtils.smoothstep
const trim = 0xf4eedc
const wood = 0x826550
const slate = 0x303e48
const tile = 0xa44231
const edge = (side) => (side < 0 ? 8.47 : 19.47)
const transition = (s) => smooth(Math.min(s - 100, 2350 - s), 0, 126)
const village = (s) => 1 - smooth(Math.min(Math.abs(s - 365), Math.abs(s - 2120)), 153, 215)
const light = (s) => 1 - smooth(Math.abs(s - 790), 51, 109)
const marina = (s) => 1 - smooth(Math.abs(s - 1510), 94, 172)

// Sweep the beach into the woods at either end. The Atlantic side has a
// broader foreshore than the bay. Keep a low bank in front of the docks.
function coast(s, side) {
  const sea = side < 0
  const swell = 4 * Math.sin(s / 67) + 3 * Math.sin(s / 31) + 2 * Math.sin(s / 14)
  const near = sea ? 29 + swell + 33 * light(s) : 38 + swell + 36 * village(s)
  return T.MathUtils.lerp(355, T.MathUtils.lerp(near, 27, sea ? 0 : marina(s)), transition(s))
}

// The surf follows the actual shoreline by measuring its UVs in metres
// from the nearest point on the beach. One repeating ripple map covers
// both bodies of water, with shallower breaking waves on the Atlantic.
function water(random) {
  const positions = [],
    uv = [],
    indices = []
  for (const side of [-1, 1]) {
    for (let s = 100; s <= 2350; s += 5) {
      const i = positions.length / 3
      for (const depth of [0, 590]) {
        positions.push(-s, 0.03, side * (coast(s, side) + depth))
        uv.push(s, side * depth)
      }
      if (s < 2350) indices.push(i, i + 1, i + 2, i + 1, i + 2, i + 3)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  const data = new Uint8Array(256 * 256)
  for (let i = 0; i < data.length; i++) data[i] = random() * 256
  const map = new T.DataTexture(data, 256, 256, T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const mat = new T.MeshBasicMaterial({ map, side: T.DoubleSide, toneMapped: false })
  const clock = { value: 0 }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.tideTime = clock
    shader.fragmentShader =
      'uniform float tideTime;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec2 p = vMapUv * vec2(.005,.027);
      float n = texture2D(map,p+vec2(0.,-.013*tideTime)).r;
      float r = texture2D(map,p*.38+vec2(.003*tideTime,n*.009)).r;
      float d = abs(vMapUv.y);
      float crest = sin(1.2*d + sin(vMapUv.x*.34)*.51 + 1.43*tideTime + .81*r);
      float foam = smoothstep(.83,1.,crest)*(1.-smoothstep(0.,17.,d))*(vMapUv.y<0.?1.:.14);
      vec3 shore = mix(vec3(.072,.361,.368), vec3(.033,.154,.233),smoothstep(0.,48.,d));
      diffuseColor.rgb *= shore*(.5+.48*n+.47*r) + vec3(.46,.56,.56)*(foam+.7*smoothstep(.76,.97,.63*n+.37*r));
    `,
      )
  }
  return { mesh: new T.Mesh(geometry, mat), clock }
}

function lighthouse(a, luminous) {
  const x = -790,
    z = -31
  const pt = (r, h, i) => [
    x + r * Math.cos((i * Math.PI) / 4),
    h,
    z + r * Math.sin((i * Math.PI) / 4),
  ]
  const tower = (base, h, r, y, palette, batch = a) => {
    for (let i = 0; i < 8; i++)
      batch.quad(
        pt(base, h, i),
        pt(r, y, i),
        pt(r, y, i + 1),
        pt(base, h, i + 1),
        palette[i % palette.length],
      )
  }
  const stone = [0xeee8da, 0xfff9ec, 0xece7da, 0xd4d0c2, 0xc3c2bc, 0xb7bbc0, 0xc4c7c8, 0xdbdcd8]
  tower(5.9, 0.05, 5.9, 1.2, [0x978e7d])
  tower(5.9, 1.2, 5.44, 1.68, stone)
  tower(5.44, 1.68, 2.98, 23.9, stone)
  tower(2.98, 23.9, 3.72, 24.6, stone)
  tower(3.72, 24.6, 3.72, 25.04, [slate])
  tower(3.72, 25.04, 0, 25.04, [0x71716b])
  tower(3.63, 26.12, 3.63, 26.24, [slate])
  tower(2.33, 25.04, 2.33, 26.25, [tile, 0x7d2a24])
  tower(2.15, 26.25, 2.15, 28.8, [0xffecb5, 0xffd493], luminous)
  tower(2.54, 28.8, 2.54, 29.1, [0x522928])
  tower(2.54, 29.1, 0.22, 30.88, [tile, 0xbd543d, 0x8a3023, 0xa43323])
  a.box(x, 31.4, z, 0.19, 1.43, 0.19, slate)
  for (let i = 0; i < 8; i++) {
    const [u, , v] = pt(3.63, 0, i),
      [b, , c] = pt(2.15, 0, i)
    a.box(u, 25.62, v, 0.093, 1.16, 0.093, slate)
    a.box(b, 27.48, c, 0.15, 2.56, 0.15, slate)
    if (i % 2 === 0) continue
    for (const y of [4.1, 10.1, 16.1, 22.1]) {
      const win = (h, k) => pt(5.44 - 0.1107 * (h - 1.68) + 0.05, h, i + k)
      a.quad(win(y - 1, 0.35), win(y + 1, 0.35), win(y + 1, 0.65), win(y - 1, 0.65), 0x293b46)
    }
  }
  // The keeper's walk and white picket fence leave an opening by the tower.
  a.box(x, 0.24, -22, 3.2, 0.13, 14, 0xc2b99d)
  for (const dx of [-17, 17]) {
    for (const y of [0.68, 1.05]) a.box(x + dx, y, -17, 30, 0.1, 0.11, trim)
    for (let i = 0; i < 54; i++) a.box(x + dx - 14.84 + i * 0.56, 0.79, -17, 0.14, 1.36, 0.11, trim)
  }
}

function house(a, windows, s, z, style, random) {
  const side = Math.sign(z),
    x = -s
  const wall = [0x92b6c3, 0xd0b6a4, 0xc1d4ca, 0xe9d797, 0x96a6af, 0xf3ede0][style]
  const roof = style === 5 ? tile : style % 2 ? 0x50565c : 0x375965
  const h = style === 5 ? 7.3 : 5.8 + random() * 2
  const face = z - 5 * side
  a.box(x, h * 0.5 + 0.74, z, 11, h, 10, wall)
  a.box(x, 0.5, z, 11.5, 0.94, 10.3, 0x897969)
  a.box(x, h + 0.79, z, 11.54, 0.25, 10.7, trim)
  a.box(x - 2.4, h + 2, z - 1.2, 1.08, 3.99, 1.22, 0xa15e47)
  for (const k of [-1, 1]) {
    const u = x + 5.52 * k
    a.quad([u, h + 0.9, z - 5], [u, h + 4, z], [u, h + 0.9, z + 5], [u, h + 0.9, z + 5], wall)
    const v = z + k * 5.62
    a.quad(
      [x - 5.91, h + 0.87, v],
      [x - 5.91, h + 4.05, z],
      [x + 5.91, h + 4.05, z],
      [x + 5.91, h + 0.87, v],
      roof,
    )
    for (const y of [2.33, h - 0.74]) {
      for (const dx of [-3.72, -1.42, 1.42, 3.72]) {
        if (y < 3 && Math.abs(dx) < 2) continue
        a.box(x + dx, y, face, 1.58, 1.88, 0.22, trim)
        const pane = random() < 0.4 ? windows : a
        pane.box(x + dx, y, face - 0.13 * side, 1.25, 1.53, 0.07, pane === a ? 0x38505c : 0xffdf9c)
      }
      a.box(u, y, z + k * 2.12, 0.2, 1.67, 1.51, slate)
    }
  }
  a.box(x, 2.11, face - side * 0.1, 1.62, 2.65, 0.21, roof)
  a.box(x, 0.88, face - 1.43 * side, 10, 0.32, 3, trim)
  a.box(x, 3.9, face - 1.47 * side, 10.53, 0.22, 3.09, roof)
  for (const dx of [-4.6, -1.61, 1.61, 4.6])
    a.box(x + dx, 2.3, face - 2.81 * side, 0.21, 3.11, 0.21, trim)
  for (let i = 0; i < 4; i++)
    a.box(x, 0.84 - 0.21 * i, face - (3.17 + i * 0.35) * side, 2.86, 0.24, 0.4, wood)
}

function sailboat(a, x, z, size, paint, moored = false) {
  // Bow, raked transom and a tapered keel. Moored boats keep their canvas down.
  const p = (u, h, w = 0) => [
    x + (u * 0.86 - w * 0.51) * size,
    h * size,
    z + (u * 0.51 + w * 0.86) * size,
  ]
  for (const k of [-1, 1]) {
    a.quad(
      p(-4.4, 0.1, 0.8 * k),
      p(2.8, 0.1, 1.14 * k),
      p(3.25, 1.26, 1.48 * k),
      p(-5.1, 1.28, 1.19 * k),
      paint,
    )
    a.quad(p(2.8, 0.1, 1.14 * k), p(4.58, 0.1), p(5.8, 1.39), p(3.25, 1.26, 1.48 * k), paint)
  }
  a.quad(p(-5.1, 1.28, 1.19), p(3.25, 1.26, 1.48), p(3.25, 1.26, -1.48), p(-5.1, 1.28, -1.19), trim)
  a.quad(p(-4.4, 0.1, 0.8), p(-5.1, 1.28, 1.19), p(-5.1, 1.28, -1.19), p(-4.4, 0.1, -0.8), paint)
  a.box(x, 1.54 * size, z, 2.38 * size, 0.67 * size, 1.77 * size, trim)
  a.box(x, 7.31 * size, z, 0.12 * size, 12 * size, 0.12 * size, 0x5a5c58)
  a.quad(p(0, 13.27), p(-1.65, 12.96), p(0, 12.53), p(0, 12.53), tile)
  if (moored) return
  a.quad(p(-0.1, 2.5), p(-0.1, 12.28), p(-4.73, 2.5, 0.52), p(-4.73, 2.5, 0.52), 0xfff7de)
  a.quad(p(0.5, 2.43), p(0.28, 11.42), p(5.12, 2.43, -0.41), p(5.12, 2.43, -0.41), 0xe9ece7)
  a.quad(
    p(-0.12, 3.5, 0.048),
    p(-0.12, 4.14, 0.048),
    p(-3.92, 4.14, 0.49),
    p(-4.21, 3.5, 0.53),
    paint,
  )
}

function slips(a, lights, random) {
  const paints = [0x254464, 0xb94435, 0x37645c, 0xf4ebd9]
  a.box(-1510, 0.51, 29, 176, 0.49, 3.9, wood)
  for (let i = 0; i < 5; i++) {
    const x = -1438 - 36 * i
    a.box(x, 0.5, 51, 2.2, 0.43, 41, 0xac8e6b)
    for (let j = 0; j <= 5; j++) {
      const z = 31 + 8 * j
      for (const k of [-1, 1]) {
        a.box(x + k, 1.16, z, 0.32, 2.39, 0.32, wood)
        lights.box(x + k, 2.44, z, 0.35, 0.22, 0.35, 0xffe6aa)
        if (j < 5 && random() > 0.22)
          sailboat(a, x + k * 8, z + 4, 0.65 + random() * 0.4, paints[(i + j) % 4], true)
      }
    }
  }
  for (let i = 0; i < 6; i++)
    sailboat(a, -1430 - 31 * i, 89 + random() * 22, 0.98 + random() * 0.59, paints[i % 4])
}

// Low windblown shrubs share the highway trees' atlas.
function scrub(nursery, sites) {
  const batch = hardware(),
    uv = []
  for (const [x, y, z, h, tile] of sites) {
    const r = h * (tile >= 9 ? 0.58 : 0.33),
      u = (tile % 4) / 4,
      v = (2 - Math.floor(tile / 4)) / 3
    for (const k of [-1, 1]) {
      batch.quad(
        [x - r, y, z - k * r],
        [x + r, y, z + k * r],
        [x + r, y + h, z + k * r],
        [x - r, y + h, z - k * r],
        0xe2dfb8,
      )
      uv.push(
        u + 0.002,
        v + 0.002,
        u + 0.248,
        v + 0.002,
        u + 0.248,
        v + 0.331,
        u + 0.002,
        v + 0.331,
      )
    }
  }
  const mesh = batch.build()
  mesh.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  mesh.material.map = nursery
  mesh.material.alphaTest = 0.46
  return mesh
}

function dunes(a, sites, start, random) {
  for (const side of [-1, 1]) {
    const sea = side < 0
    const foot = edge(side)
    const profile = (s) => {
      const shore = coast(s, side)
      const open = sea ? light(s) : Math.max(village(s), marina(s))
      const h =
        (1.13 + 0.6 * Math.sin(s / 26) + 0.38 * Math.cos(s / 8)) * (1 - open) * transition(s)
      const crest = Math.min(shore - 4.8, foot + 4 + 1.5 * Math.cos(s / 9))
      return [
        [-s, 0, foot * side],
        [-s, 0.11, (foot + 2) * side],
        [-s, 0.16 + h, crest * side],
        [-s, 0.16 + 0.4 * h, (crest + 2.5) * side],
        [-s, 0.125, (shore - 2) * side],
        [-s, 0.025, shore * side],
      ]
    }
    for (let s = start; s < start + 250; s += 5) {
      const p = profile(s),
        q = profile(s + 5)
      const shades = [0x9a9e67, 0xafb36c, 0xd5c18a, 0xe5d4ac, 0xb7ae8b]
      for (let i = 0; i < 5; i++) {
        const c = transition(s) < 0.12 && i < 4 ? 0x83914f : shades[i]
        a.quad(p[i], p[i + 1], q[i + 1], q[i], c)
      }
      const clear = sea ? light(s) : marina(s)
      if (s > 100 && clear < 0.93 && random() < 0.79) {
        const [x, y, z] = p[2]
        sites.push([x, y - 0.21, z, 0.68 + random() * 1.61, 9 + Math.floor(random() * 3)])
        for (let i = 0; i < 6; i++) {
          const u = x - 0.45 - random() * 2.08,
            h = y + 0.26 + random() * 0.65
          a.quad(
            [u - 0.13, y - 0.32, z],
            [u + 0.13, y - 0.32, z],
            [u + 0.37, h, z - 0.2],
            [u + 0.37, h, z - 0.2],
            i % 2 ? 0xa99f47 : 0xc7b673,
          )
        }
      }
      if (!sea && village(s) > 0.97 && s % 10 === 0)
        sites.push([-s, 0.02, 55 + random() * 3, 5 + random() * 8, Math.floor(random() * 4)])
      if (sea && s % 160 < 71 && light(s) < 0.2) {
        const z = -10.69
        a.box(-s, 0.78, z, 0.16, 1.42, 0.16, wood)
        for (const y of [0.62, 1.18]) a.box(-s - 2.5, y, z, 5, 0.061, 0.056, 0xb29369)
      }
    }
  }
}

export function makeShore(nursery) {
  let seed = 77961
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const group = new T.Group()
  group.name = 'Sandy Hook Shore'
  const sea = water(random),
    blocks = []
  const beacon = hardware()
  for (let start = 100; start < 2350; start += 250) {
    const block = new T.Group()
    const scenery = hardware(),
      windows = hardware(),
      boats = hardware(),
      sites = []
    dunes(scenery, sites, start, random)
    for (let s = start + 12; s < start + 250; s += 25) {
      if (village(s) > 0.99)
        house(scenery, windows, s, 36 + random() * 6, Math.floor(random() * 5), random)
    }
    if (start === 600) {
      lighthouse(scenery, beacon)
      house(scenery, windows, 812, -33, 5, random)
    }
    if (start === 1350) slips(scenery, windows, random)
    for (let i = 0; i < 4; i++) {
      const s = start + 37 + 54 * i
      if (s < 225 || s > 2220) continue
      sailboat(
        boats,
        -s,
        -coast(s, -1) - 41 - random() * 88,
        0.93 + random() * 0.89,
        [0x28566f, 0xcc582e, 0x13776c, 0xe3b750][i],
      )
    }
    const shore = scenery.build(),
      sails = boats.build(),
      foliage = scrub(nursery, sites)
    let glow = windows.build()
    block.add(shore, sails, foliage)
    if (glow.geometry.index.count) block.add(glow)
    else {
      glow.geometry.dispose()
      glow.material.dispose()
      glow = null
    }
    group.add(block)
    blocks.push({ block, shore, sails, foliage, glow, mid: start + 125 })
  }
  const lantern = beacon.build()
  group.add(lantern, sea.mesh)
  const dark = new T.Color(0x415473),
    warm = new T.Color(0xffc483),
    day = new T.Color(0x6a8294),
    lit = new T.Color(0xfff3cb)
  const tint = new T.Color()
  return {
    group,
    update(s, { night = 0, twilight = 0, cloud = 0, rain = 0 } = {}, time = 0, reduced = false) {
      const t = reduced ? 0 : time
      tint
        .setHex(0xffffff)
        .lerp(warm, twilight * 0.56 * (1 - cloud))
        .lerp(dark, night)
        .multiplyScalar(1 - 0.32 * cloud - 0.18 * rain)
      for (const { block, shore, sails, foliage, glow, mid } of blocks) {
        block.visible = Math.abs(s - mid) < 655
        if (!block.visible) continue
        shore.material.color.copy(tint)
        sails.material.color.copy(tint)
        foliage.material.color.copy(tint)
        glow?.material.color.copy(day).lerp(lit, Math.min(1, night + 0.74 * twilight))
        sails.position.x = 10 * Math.sin(t * 0.116 + mid)
        sails.position.y = 0.072 * Math.sin(t * 1.61 + mid)
      }
      lantern.visible = Math.abs(s - 790) < 545
      lantern.material.color.setScalar(0.74 + night * 0.35)
      sea.clock.value = t
      sea.mesh.material.color.copy(tint)
    },
  }
}
