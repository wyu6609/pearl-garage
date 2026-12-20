import * as T from 'three'
import { hardware } from './interchange.js'

// The street receives its own doors, cornices and stoops in relief.
// Batch the recessed windows into an atlas. Alpha records which homes
// turn on a lamp at dusk, avoiding a draw call per building.
function streetAtlas(random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')
  const rect = (paint, ...args) => {
    c.fillStyle = paint
    c.fillRect(...args)
  }
  const label = (words, height, y, width, color) => {
    c.fillStyle = color
    c.font = 'bold ' + height + 'px sans-serif'
    c.textAlign = 'center'
    c.fillText(words, width / 2, y, width - 26)
  }
  const greens = ['Ocean Pkwy', 'Prospect Park', 'Grand Army Plaza', 'Brooklyn Heights']
  for (let index = 0; index < 16; index++) {
    const size = 256
    c.save()
    c.translate((index % 4) * size, Math.floor(index / 4) * size)
    if (index >= 12) {
      rect('#f0f2de', 0, 0, 256, 256)
      rect('#125744', 4, 4, 248, 248)
      label(greens[index - 12], 81, 156, 256, '#ffffff')
      c.restore()
      continue
    }
    const brown = index >= 6
    rect('#dddddd', 0, 0, 256, 256)
    for (let y = 0; y < 256; y += 6) {
      rect('#ababab', 0, y, 256, 1)
      for (let x = y % 12 ? 7 : 0; x < 256; x += 15) rect('#bdbdbd', x, y, 1, 6)
    }
    const n = brown ? 3 : 5
    const step = 256 / n
    const style = index % 3
    for (let row = 0; row < (brown ? 3 : 4); row++) {
      const h = 256 / (brown ? 3 : 4)
      const y = row * h
      for (let k = 0; k < n; k++) {
        const w = step * (brown ? 0.51 : 0.61)
        const x = (k + 0.5) * step - w / 2
        const head = y + h * 0.17
        const sill = head + h * 0.65
        rect('#696259', x - 2, head - 1, w + 4, h * 0.67)
        rect(style === 1 ? '#d7c7b0' : '#f9e6cc', x - 3, head - 5, w + 6, 5)
        rect('#cbbdab', x - 3, sill, w + 6, 3)
        rect('#1d2629', x, head, w, h * 0.65)
        const light = random() < 0.36
        if (light) c.clearRect(x + 2, head + 2, w - 4, h * 0.65 - 4)
        c.globalAlpha = light ? 0.43 : 1
        rect(random() < 0.5 ? '#7797a5' : '#4e646c', x + 2, head + 2, w - 4, h * 0.65 - 4)
        c.globalAlpha = 1
        rect('#abc0c1', x + 2, head + 2, w - 4, h * 0.16 * random())
        rect('#243035', x, y + h * 0.46, w, 2)
        if (!brown || style !== 1) rect('#222c30', x + w / 2 - 1, head, 2, h * 0.65)
      }
    }
    c.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const material = new T.MeshBasicMaterial({
    map,
    side: T.DoubleSide,
    vertexColors: true,
    toneMapped: false,
  })
  const light = { value: 0 }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.litRooms = light
    shader.fragmentShader =
      'uniform float litRooms;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      diffuseColor.rgb+=vec3(.99,.68,.33)*(1.0-sampledDiffuseColor.a)*litRooms;`,
      )
  }
  return { material, light }
}

function panels(material) {
  const p = [],
    rgb = [],
    uv = [],
    faces = []
  const color = new T.Color()
  function face(a, b, c, d, number, tint = 0xffffff) {
    const n = p.length / 3
    const u = (number % 4) / 4,
      v = 1 - Math.floor(number / 4) / 4
    color.setHex(tint)
    for (const point of [a, b, c, d]) {
      p.push(...point)
      rgb.push(color.r, color.g, color.b)
    }
    uv.push(u + 0.001, v - 0.249, u + 0.249, v - 0.249, u + 0.249, v - 0.001, u + 0.001, v - 0.001)
    faces.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  function build() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setIndex(faces)
    return new T.Mesh(geo, material)
  }
  return { face, build }
}

// One foliage batch per section, sharing the woodland nursery. Rotate
// toward the actual observing camera, including the three rear views.
function canopy(sites, nursery, shade) {
  const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1))
  g.instanceCount = sites.length / 4
  g.setAttribute('tree', new T.InstancedBufferAttribute(new Float32Array(sites), 4))
  const m = new T.MeshBasicMaterial({ map: nursery, alphaTest: 0.46, toneMapped: false })
  m.color = shade
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec4 tree;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      vec2 eye=normalize(cameraPosition.xz-(modelMatrix*vec4(tree.x,0.,tree.y,1.)).xz);
      vec2 spot=tree.xy+position.x*tree.z*(tree.w>=9.?1.5:.84)*vec2(eye.y,-eye.x);
      vec3 transformed=vec3(spot.x,.1+(position.y+.49)*tree.z,spot.y);
      vMapUv=(vec2(mod(tree.w,4.),2.-floor(tree.w/4.))+uv)/vec2(4.,3.);`,
      )
  }
  const mesh = new T.Mesh(g, m)
  mesh.frustumCulled = false
  return mesh
}

// Prospect Park's granite gateway. The radial joints continue into the
// vault. The principal facade faces back along the incoming avenue.
function memorial() {
  const batch = hardware()
  const { box, quad } = batch
  const stone = 0xcac2ab,
    ledge = 0xede3cf,
    bronze = 0x3e6557
  for (const side of [-1, 1]) {
    const x = side * 8.42
    for (let i = 0; i < 20; i++) box(x, 0.5 + i, 0, 6.2, 0.989, 6.1, i < 2 ? 0x807b72 : stone)
    for (const dx of [-2.2, 2.2]) {
      for (const z of [-3.1, 3.1]) {
        for (const [r, y, h] of [
          [0.74, 2.1, 0.64],
          [0.57, 9.8, 14.8],
          [0.72, 17.34, 0.34],
          [0.82, 17.79, 0.56],
        ]) {
          for (let j = 0; j < 10; j++) {
            const pole = (u, v) => [
              x + dx + r * Math.cos(u * 0.62831853),
              y + v * h,
              z + r * Math.sin(u * 0.62831853),
            ]
            quad(
              pole(j, -0.5),
              pole(j + 1, -0.5),
              pole(j + 1, 0.5),
              pole(j, 0.5),
              j > 5 ? stone : ledge,
            )
          }
        }
      }
    }
    box(x, 1.86, 4, 3.5, 3.7, 2.8, 0x928976)
    box(x, 3.72, 4, 3.88, 0.32, 3.1, ledge)
    for (const dx of [-1, 0, 1]) {
      box(x + dx, 5.35, 4, 0.8, 3.1, 0.7, bronze)
      box(x + dx, 7.08, 4, 0.46, 0.54, 0.52, bronze)
    }
  }
  for (let i = 0; i < 28; i++) {
    const p = (j, r, z) => [
      r * Math.cos((Math.PI * j) / 28),
      10 + r * Math.sin((Math.PI * j) / 28),
      z,
    ]
    quad(p(i, 5.32, 3.04), p(i + 1, 5.32, 3.04), p(i + 1, 5.32, -3.04), p(i, 5.32, -3.04), 0x80786c)
    for (const z of [-3.05, 3.05]) {
      const a = p(i, 5.32, z),
        b = p(i + 1, 5.32, z)
      quad(a, b, [b[0], 18.4, z], [a[0], 18.4, z], stone)
      quad(
        p(i, 5.32, z * 1.035),
        p(i + 1, 5.32, z * 1.035),
        p(i + 1, 6.29, z * 1.035),
        p(i, 6.29, z * 1.035),
        i % 2 ? ledge : 0xdfd2bd,
      )
    }
  }
  for (const [y, w, h, d, color] of [
    [18.55, 23.6, 0.65, 8, ledge],
    [19.8, 22.9, 2, 7, stone],
    [20.97, 24, 0.36, 8.2, ledge],
    [21.41, 23, 0.57, 7.5, stone],
    [21.88, 23.6, 0.44, 8, ledge],
  ])
    box(0, y, 0, w, h, d, color)
  // Bronze chariot, four horses, and two winged figures.
  box(0, 22.44, 0, 12, 0.68, 4.6, 0x324f45)
  for (const x of [-3, -1, 1, 3]) {
    box(x, 24.4, 0, 1.32, 1.4, 3.32, bronze)
    for (const dx of [-0.4, 0.4]) {
      box(x + dx, 23.26, -1.12, 0.33, 1.57, 0.44, bronze)
      box(x + dx, 23.53, 1, 0.3, 1.5, 0.33, bronze)
      box(x + dx, 26, 1, 0.16, 0.8, 0.24, bronze)
    }
    box(x, 25.2, 1, 0.95, 1.6, 1, bronze)
    box(x, 25.8, 1.78, 0.85, 0.79, 1.5, bronze)
  }
  for (const side of [-1, 1]) {
    const x = side * 5
    box(x, 24.48, 0, 0.91, 3.3, 0.92, bronze)
    box(x, 26.35, 0, 0.64, 0.66, 0.7, bronze)
    for (let i = 0; i < 6; i++) {
      const tip = x + side * (2.8 - i * 0.28)
      quad(
        [x, 25.8, 0],
        [x, 24.4, 0],
        [tip, 26.5 - i * 0.5, -0.9],
        [tip, 27 - i * 0.5, -0.8],
        bronze,
      )
    }
  }
  box(0, 26, -0.75, 1.2, 3.5, 1, bronze)
  box(0, 28, -0.75, 0.81, 0.86, 0.8, bronze)
  const arch = batch.build()
  arch.position.set(-1480, 0, -39)
  arch.rotation.y = 1.04
  arch.name = 'Grand Army Plaza'
  return arch
}

function cyclist() {
  const { box, quad, build } = hardware()
  const rubber = 0x22252b,
    frame = 0xc5382a
  for (const x of [-0.52, 0.52]) {
    const p = (j, r) => [
      x + r * Math.cos((j * Math.PI) / 10),
      0.34 + r * Math.sin((j * Math.PI) / 10),
      0,
    ]
    for (let i = 0; i < 20; i++)
      quad(p(i, 0.34), p(i + 1, 0.34), p(i + 1, 0.295), p(i, 0.295), rubber)
    for (let i = 0; i < 10; i++)
      quad(
        p(i * 2, 0.31),
        p(i * 2 + 0.1, 0.31),
        [x + 0.008, 0.34, 0],
        [x - 0.008, 0.34, 0],
        0x959598,
      )
  }
  const bar = (x, y, u, v, r, color, z = 0) =>
    quad([x + r, y, z], [x - r, y, z], [u - r, v, z], [u + r, v, z], color)
  bar(-0.52, 0.34, -0.4, 0.94, 0.038, frame)
  bar(0.52, 0.34, 0.15, 0.93, 0.044, frame)
  bar(0.15, 0.93, 0, 0.32, 0.033, frame)
  bar(-0.44, 0.84, 0, 0.32, 0.036, frame)
  box(-0.11, 0.85, 0, 0.57, 0.05, 0.06, frame)
  box(0.15, 0.92, 0, 0.28, 0.068, 0.21, rubber)
  box(-0.4, 0.99, 0, 0.049, 0.054, 0.56, rubber)
  bar(0.13, 1.08, -0.23, 1.55, 0.19, 0xeb903c)
  box(-0.08, 1.32, 0, 0.26, 0.32, 0.34, 0xeb903c)
  box(-0.28, 1.66, 0, 0.23, 0.26, 0.21, 0xb3754e)
  box(-0.3, 1.78, 0, 0.33, 0.14, 0.27, rubber)
  for (const side of [-1, 1]) {
    bar(-0.17, 1.47, -0.4, 0.99, 0.063, 0xc68962, 0.15 * side)
    bar(0.13, 1.07, -0.18, 0.75, 0.108, rubber, 0.11 * side)
    bar(-0.18, 0.75, 0, 0.35, 0.056, 0xab6e48, 0.11 * side)
  }
  return build()
}

export function makeParkway(nursery) {
  const group = new T.Group()
  group.name = 'Brooklyn parkways'
  let seed = 154
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const pick = (items) => items[Math.floor(random() * items.length)]
  const atlas = streetAtlas(random)
  const tint = atlas.material.color
  const lightColor = new T.Color()
  const stone = [0xbc8564, 0xe0b99e, 0x8b503b, 0xa3674e, 0xc17f57, 0x804f3e]
  const brick = [0xd6a98c, 0xc28168, 0xf2d6a6, 0xf2e3c4, 0xe9b39e]
  const iron = 0x273338
  const pieces = []
  const arch = memorial()
  group.add(arch)
  const sections = [0, 210, 420, 630, 840, 1050, 1240, 1410, 1630, 1835, 2040, 2245, 2450]
  for (let i = 1; i < sections.length; i++) {
    const lo = sections[i - 1],
      hi = sections[i],
      mid = (lo + hi) / 2,
      len = hi - lo
    const batch = hardware(),
      light = hardware(),
      walls = panels(atlas.material)
    const sites = []
    const park = mid >= 1050 && mid < 1630
    const heights = mid > 1630
    for (const side of [-1, 1]) {
      const z = (d) => (side < 0 ? -10 : 21) + side * d
      const pt = (s, y, d) => [-s, y, z(d)]
      const box = (s, y, d, w, h, depth, color) => batch.box(-s, y, z(d), w, h, depth, color)
      const strip = (s, y, d, w, depth, color) =>
        batch.quad(
          pt(s - w / 2, y, d - depth / 2),
          pt(s + w / 2, y, d - depth / 2),
          pt(s + w / 2, y, d + depth / 2),
          pt(s - w / 2, y, d + depth / 2),
          color,
        )
      const sight = (s) => side < 0 && s > 1320 && s < 1540
      function plant(s, d, h, bush = false) {
        const w = 0.44 * h
        if (s < w || s > 2450 - w || d < w) return
        sites.push(-s, z(d), h, bush ? 9 + Math.floor(random() * 3) : 2 + Math.floor(random() * 7))
        if (d < 26) strip(s, 0.139, d, w * 1.28, w, 0x51663e)
      }
      strip(mid, 0.097, 42, len, 84, 0x7f974e)
      box(mid, 0.074, 0.25, len, 0.148, 0.48, 0xb8b2a7)
      strip(mid, 0.134, 2.4, len, 4, 0xc4bcac)
      const bikes = !heights && side > 0
      if (bikes) {
        strip(mid, 0.145, 5.9, len, 3.32, 0x486360)
        for (const d of [4.35, 7.45]) strip(mid, 0.153, d, len, 0.105, 0xe7e4d4)
        for (let s = lo + 2; s < hi - 1; s += 4) strip(s, 0.153, 5.9, 1.45, 0.072, 0xf4d37d)
      }
      for (let s = lo + 12; s < hi - 3; s += 24) {
        if (sight(s)) continue
        box(s, 2.7, 0.96, 0.12, 5.26, 0.12, iron)
        box(s, 5.36, 0.96, 0.44, 0.12, 0.44, iron)
        light.box(-s, 5.69, z(0.96), 0.38, 0.56, 0.38, 0xffd391)
        box(s, 6, 0.96, 0.6, 0.17, 0.6, iron)
        box(s, 6.2, 0.96, 0.28, 0.27, 0.28, iron)
        box(s + 1.4, 0.54, 1.05, 0.54, 0.87, 0.54, 0x244b41)
        if (!heights) {
          for (const dx of [-0.68, 0.68]) box(s + 5 + dx, 0.3, 3.88, 0.12, 0.47, 0.4, iron)
          box(s + 5, 0.55, 3.88, 2, 0.12, 0.5, 0x936741)
          box(s + 5, 0.84, 4.05, 2, 0.38, 0.09, 0xa7714a)
        }
      }
      const forest = park && side === -1
      if (forest) {
        strip(mid, 0.15, 5.37, len, 2.34, 0xb99c7e)
        for (let s = lo + 6; s < hi - 1; s += 5.5) {
          for (let d = 9; d < 80; d += 10) {
            if (sight(s) && d < 48) continue
            plant(s + random() * 3, d, 10 + 9 * random())
          }
        }
        for (let s = lo + 2; s < hi - 4; s += 3.9) {
          if (Math.abs(s - 1480) < 22) continue
          plant(s, 7.64, 1.45 + random(), true)
        }
        if (mid > 1410) {
          for (let j = 0; j < 40; j++) {
            const p = (i, r) =>
              pt(
                1480 + Math.cos((i * Math.PI) / 20) * r,
                0.19,
                29 + Math.sin((i * Math.PI) / 20) * r,
              )
            batch.quad(p(j, 21), p(j + 1, 21), p(j + 1, 0.06), p(j, 0.06), 0xc7bdab)
            batch.quad(p(j, 25), p(j + 1, 25), p(j + 1, 21), p(j, 21), 0x8e908d)
          }
          strip(1480, 0.185, 8, 17, 15, 0xc7bdab)
        }
      } else {
        // A service lane and planted median separate the apartment blocks
        // from Ocean Parkway. As the park ends these give way to stoops.
        const face = heights ? 10.2 : 22.2
        if (!heights) {
          strip(mid, 0.119, 14.5, len, 7, 0x686868)
          strip(mid, 0.129, 19.81, len, 3.6, 0xbdb6a7)
        }
        for (let s = lo + 9; s < hi - 4; s += 11.3) {
          if (!sight(s))
            plant(s, heights ? 5.21 : 9.5, heights ? 7 + 4 * random() : 11 + 6 * random())
          plant(s + random() * 8, 52, 13 + random() * 7)
        }
        for (let k = 0; k < 2; k++) {
          const start = lo + (len * k) / 2,
            end = start + len / 2 - 10
          strip(end + 5, 0.148, 32, 10, 64, 0x63666a)
          for (let j = 0; j < 9; j++) strip(end + j + 1, 0.159, 2.6, 0.52, 3.3, 0xe5ddce)
          const n = heights ? 10 : 4
          const pitch = (end - start) / n
          for (let j = 0; j < n; j++) {
            const s = start + (j + 0.5) * pitch
            const w = pitch - (heights ? 0.035 : 1.92)
            const d = face + (heights ? (j % 3) * 0.12 : random() * 2.3)
            const deep = heights ? 13 : 19
            const h = heights ? pick([10.9, 11.85, 12.65]) : pick([14, 16, 18, 22])
            const paint = pick(heights ? stone : brick)
            const finish = heights ? pick([0xc89975, 0x976049, 0x84604e, 0xe9c4a2]) : 0xf3dfba
            const tile = Math.floor(random() * 6) + (heights ? 6 : 0)
            const l = s - w / 2,
              r = s + w / 2
            box(s, h / 2, d + deep / 2, w, h, deep, paint)
            walls.face(
              pt(l, 1.05, d - 0.02),
              pt(r, 1.05, d - 0.02),
              pt(r, h - 0.42, d - 0.02),
              pt(l, h - 0.42, d - 0.02),
              tile,
              paint,
            )
            if (!heights || j === 0 || j === n - 1) {
              for (const sign of [-1, 1]) {
                const p = s + sign * (w / 2 + 0.01)
                walls.face(
                  pt(p, 1.1, d + 0.14),
                  pt(p, 1.1, d + deep - 0.14),
                  pt(p, h - 0.45, d + deep - 0.14),
                  pt(p, h - 0.45, d + 0.14),
                  tile,
                  paint,
                )
              }
            }
            box(s, h - 0.22, d, w, 0.36, 1.06, finish)
            box(s, h + 0.04, d + deep / 2, w + 0.02, 0.21, deep + 1.44, iron)
            box(s, h + 0.3, d, w, 0.42, 0.69, finish)
            if (random() < 0.35) box(s - 1.3, h + 0.92, d + deep * 0.46, 3.7, 1.8, 3.8, 0x777370)
            const door = s + (heights ? -0.316 * w : 0)
            box(door, heights ? 2.51 : 1.77, d - 0.18, 2.04, heights ? 3.19 : 3.53, 0.38, finish)
            box(
              door,
              heights ? 2.53 : 1.77,
              d - 0.412,
              1.58,
              2.86,
              0.1,
              pick([0x34353b, 0x36544e, 0x693729]),
            )
            light.box(-door, heights ? 3.48 : 2.66, z(d - 0.48), 1.19, 0.54, 0.04, 0xffd18c)
            if (heights) {
              box(s, 0.57, d - 0.11, w, 1.1, 0.41, finish)
              box(door, 4.06, d - 0.39, 2.43, 0.23, 1.04, finish)
              for (let a = 0; a < 6; a++)
                box(
                  door,
                  0.631 - a * 0.092,
                  d - 0.72 - a * 0.35,
                  1.93,
                  1.152 - a * 0.184,
                  0.37,
                  finish,
                )
              for (const dx of [-1, 1]) {
                box(door + dx, 0.56, d - 2.46, 0.16, 1, 0.16, iron)
                box(door + dx, 1.49, d - 0.57, 0.15, 1, 0.15, iron)
                const rail = (u, v) => pt(door + dx, 1.92 - u + v, d - 0.57 - 1.89 * u)
                batch.quad(rail(0, 0), rail(1, 0), rail(1, 0.13), rail(0, 0.13), iron)
              }
              plant(s + 1.4, d - 1.9, 1.57, true)
              box(s + 1.5, 0.61, d - 3.19, w * 0.56, 0.095, 0.11, iron)
            } else {
              box(door, 3.24, d - 1.17, 4, 0.29, 2.4, 0x395354)
              strip(door, 0.14, d - 1.6, 3.38, 4.5, 0xc6beaa)
              for (const dx of [-1, 1]) plant(s + dx * 5.45, d - 1.77, 2.41, true)
            }
          }
        }
      }
      // Ceramic green wayfinding plates face approaching traffic.
      if (side < 0) {
        for (const [s, id] of [
          [45, 12],
          [526, 12],
          [1060, 13],
          [1390, 14],
          [1660, 15],
          [2200, 15],
        ]) {
          if (s < lo || s >= hi) continue
          box(s, 1.9, 2.9, 0.11, 3.8, 0.11, iron)
          box(s, 3.59, 2.9, 0.09, 1.16, 5.24, 0xeceadb)
          walls.face(
            pt(s - 0.056, 3.045, 0.34),
            pt(s - 0.056, 3.045, 5.46),
            pt(s - 0.056, 4.135, 5.46),
            pt(s - 0.056, 4.135, 0.34),
            id,
          )
        }
      }
    }
    const section = new T.Group()
    const brickwork = batch.build(),
      bulbs = light.build()
    brickwork.material.color = tint
    bulbs.material.color = lightColor
    section.add(brickwork, bulbs, walls.build(), canopy(sites, nursery, tint))
    group.add(section)
    pieces.push({ lo, hi, section })
  }
  const bicycles = cyclist()
  bicycles.material.color = tint
  const riders = new T.InstancedMesh(bicycles.geometry, bicycles.material, 28)
  riders.frustumCulled = false
  riders.instanceMatrix.setUsage(T.DynamicDrawUsage)
  group.add(riders)
  const matrix = new T.Matrix4()
  const blue = new T.Color(0x46567a),
    sunset = new T.Color(0xffc499)
  const lamp = new T.Color(0xffeed0),
    cold = new T.Color(0x708492)
  function update(
    s,
    { night = 0, cloud = 0, rain = 0, twilight = 0 } = {},
    time = 0,
    reduced = false,
  ) {
    const warm = Math.min(1, night + twilight * 0.63)
    tint
      .setHex(0xffffff)
      .lerp(sunset, twilight * (1 - cloud))
      .lerp(blue, night)
      .multiplyScalar(1 - 0.28 * cloud - 0.14 * rain)
    lightColor.copy(cold).lerp(lamp, warm)
    atlas.light.value = warm
    for (const { lo, hi, section } of pieces) section.visible = s > lo - 275 && s < hi + 275
    arch.visible = Math.abs(s - 1480) < 320
    arch.material.color.copy(tint).lerp(lamp, night * 0.47)
    let n = 0
    for (let i = 0; i < 28; i++) {
      const dir = i % 2 === 0 ? 1 : -1
      const pos = T.MathUtils.euclideanModulo(58 * i + dir * (reduced ? 0 : 5.2 * time), 1624) + 3
      if (Math.abs(s - pos) > 155) continue
      matrix.makeRotationY(dir < 0 ? Math.PI : 0).setPosition(-pos, 0.16, 26.9 + 0.72 * dir)
      riders.setMatrixAt(n++, matrix)
    }
    riders.count = n
    riders.visible = n > 0
    riders.instanceMatrix.needsUpdate = true
  }
  return { group, update }
}
