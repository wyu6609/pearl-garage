import * as T from 'three'
import { hardware } from './interchange.js'
import { makePeople } from './cityPeople.js'

// A single facade atlas serves the entire avenue. Draw window mullions,
// brick courses and shop interiors here instead of modelling every pane.
function storefronts(random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const c = canvas.getContext('2d')
  const rect = (color, ...args) => {
    c.fillStyle = color
    c.fillRect(...args)
  }
  const label = (name, y, size) => {
    c.fillStyle = '#fff7d8'
    c.font = 'bold ' + size + 'px sans-serif'
    c.textAlign = 'center'
    c.fillText(name, 256, y, 465)
  }
  const masonry = [
    '#995746',
    '#b69273',
    '#644a45',
    '#a7a9a9',
    '#834336',
    '#d1b996',
    '#688599',
    '#48647e',
  ]
  const shops = [
    'DELI & GROCERY',
    'BAGELS',
    'PIZZA',
    'CITY NEWS',
    'PHARMACY',
    'BROADWAY',
    'COFFEE',
    'MARKET',
  ]
  const awning = [
    '#146156',
    '#1e3a52',
    '#bb352d',
    '#3c4f65',
    '#157463',
    '#812d30',
    '#49312b',
    '#aa7632',
  ]
  for (let tile = 0; tile < 16; tile++) {
    c.save()
    c.translate((tile % 4) * 512, Math.floor(tile / 4) * 512)
    if (tile < 8) {
      rect(masonry[tile], 0, 0, 512, 512)
      if (tile < 6) {
        for (let y = 0; y < 512; y += 8) {
          rect('#e1c4a52b', 0, y, 512, 1)
          for (let x = (y % 16) * 2; x < 512; x += 32) rect('#4d2d221e', x, y, 1, 8)
        }
      }
      for (let i = 0; i < 4; i++) {
        const y = i * 128
        rect('#241e213b', 0, y, 512, 6)
        const columns = tile >= 6 ? 8 : tile % 2 ? 5 : 4
        for (let k = 0; k < columns; k++) {
          const w = 512 / columns,
            pane = tile >= 6 ? w - 4 : 61
          const x = (k + 0.5) * w - pane / 2
          const top = y + (tile >= 6 ? 4 : 19)
          const h = tile >= 6 ? 116 : 80
          rect('#232e39', x - 4, top - 4, pane + 8, h + 8)
          const glass = c.createLinearGradient(0, top, 0, top + h)
          glass.addColorStop(0, tile >= 6 ? '#7595ad' : '#394859')
          glass.addColorStop(1, random() < 0.6 ? '#1d2733' : '#475d71')
          rect(glass, x, top, pane, h)
          if (random() < 0.26) rect('#fdd597', x, top + 4, pane, h - 4)
          if (random() < 0.4) rect('#b8b4a9be', x, top, pane, 6 + random() * 29)
          rect('#283341', x, top + h * 0.51, pane, 4)
          rect('#24303b', x + pane * 0.5, top, 2, h)
          if (tile < 6) {
            rect('#e3d7be', x - 7, top + h + 4, pane + 14, 6)
            rect('#2c24204a', x - 7, top + h + 10, pane + 14, 5)
          }
        }
      }
    } else if (tile < 12) {
      // Four horizontal signs in each panel, including numbered street blades.
      for (let row = 0; row < 4; row++) {
        const id = (tile - 8) * 4 + row
        const y = row * 128
        rect(awning[id] ?? '#0b644b', 0, y, 512, 128)
        rect('#ffffff90', 6, y + 7, 500, 3)
        rect('#ffffff90', 6, y + 118, 500, 3)
        label(shops[id] ?? 'W ' + (34 + id - 8) + ' St', y + 88, 75)
      }
    } else {
      rect('#323637', 0, 0, 512, 512)
      for (let i = 0; i < 6; i++) {
        const x = i * 85
        rect('#293640', x + 6, 9, 76, 461)
        rect('#8f999a', x + 4, 4, 4, 490)
        rect('#fcd397', x + 9, 27, 67, 18)
        for (let j = 0; j < 4; j++) {
          for (let b = 0; b < 6; b++)
            rect(
              ['#ce5b3c', '#e3ad57', '#617c78', '#a89872'][Math.floor(random() * 4)],
              x + 10 + b * 11,
              160 + j * 67,
              9,
              28 + random() * 23,
            )
          rect('#aa9874', x + 7, 210 + j * 67, 73, 6)
        }
        rect('#8499ae55', x + 8, 9, 71, 440)
        rect('#161c25', x, 96, 85, 7)
      }
      rect('#363b40', 182, 104, 137, 408)
      rect('#17212d', 194, 112, 114, 345)
      rect('#c2c2bf', 247, 112, 6, 388)
    }
    c.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function frontage(material) {
  const vertices = [],
    uv = [],
    indices = []
  function panel(x, y, z, dx, h, dz, tile, shade, row = 0, rows = 1) {
    const i = vertices.length / 3
    vertices.push(x, y, z, x + dx, y, z + dz, x + dx, y + h, z + dz, x, y + h, z)
    const u = (tile % 4) * 0.25,
      v = 1 - (Math.floor(tile / 4) + row / rows) * 0.25
    const top = v - 0.001,
      bottom = v - 0.25 / rows + 0.001
    uv.push(u + 0.001, bottom, u + 0.249, bottom, u + 0.249, top, u + 0.001, top)
    for (let k = 0; k < 4; k++) colors.push(shade, shade, shade)
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  const colors = []
  function build() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.setIndex(indices)
    return new T.Mesh(geo, material)
  }
  return { panel, build }
}

const steel = 0x37383d
function tank({ box, quad }, x, y, z) {
  for (const dx of [-1, 1])
    for (const dz of [-1, 1]) box(x + dx, y + 1, z + dz, 0.17, 2, 0.17, steel)
  const edge = (i, h) => [
    x + 1.58 * Math.cos((Math.PI * i) / 6),
    y + h,
    z + 1.58 * Math.sin((Math.PI * i) / 6),
  ]
  for (let i = 0; i < 12; i++) {
    const top = [x, y + 6.7, z]
    quad(edge(i, 2), edge(i + 1, 2), edge(i + 1, 5.7), edge(i, 5.7), i < 6 ? 0x906749 : 0x6b4932)
    quad(edge(i, 5.7), edge(i + 1, 5.7), top, top, 0x494b4e)
  }
  box(x, y + 2, z, 3.25, 0.23, 3.25, steel)
}

function escape({ box, quad }, x, y, z, side) {
  box(x, y, z, 4.15, 0.12, 1.16, steel)
  box(x, y + 0.93, z - side * 0.55, 4.1, 0.07, 0.07, steel)
  for (let i = -2; i <= 2; i += 0.5) box(x + i, y + 0.48, z - side * 0.55, 0.05, 0.94, 0.05, steel)
  for (const dz of [-0.24, 0.24]) {
    const d = z + dz
    quad([x - 1.8, y, d], [x - 1.6, y, d], [x + 1.8, y + 3.25, d], [x + 1.6, y + 3.25, d], steel)
  }
  for (let i = 1; i < 10; i++) box(x - 1.7 + i * 0.34, y + i * 0.325, z, 0.38, 0.06, 0.55, steel)
}

// Pushcarts occupy the furniture strip between the curb and walking lanes.
function cart({ box, quad }, x, z) {
  for (const dx of [-0.68, 0.68]) {
    box(x + dx, 0.36, z, 0.37, 0.42, 0.87, 0x262b32)
    box(x + dx, 0.36, z, 0.2, 0.19, 0.9, 0x91969b)
  }
  box(x, 0.84, z, 2.12, 0.8, 0.8, 0xa7acb1)
  box(x, 0.83, z, 2.08, 0.48, 0.83, 0xe5a922)
  box(x, 1.25, z, 2.25, 0.1, 0.98, 0xd4d4cc)
  box(x + 0.42, 1.5, z, 0.93, 0.42, 0.65, 0x5a737f)
  box(x + 0.42, 1.73, z, 0.98, 0.06, 0.72, 0xd4cfbb)
  for (const [i, color] of [0xcc3523, 0xffdb49, 0xc44320].entries()) {
    box(x - 0.22 - i * 0.16, 1.45, z, 0.1, 0.31, 0.11, color)
    box(x - 0.22 - i * 0.16, 1.64, z, 0.06, 0.08, 0.06, 0xe7e1d8)
  }
  box(x, 1.98, z, 0.064, 1.58, 0.064, steel)
  const peak = [x, 2.86, z]
  function rim(i, y) {
    const angle = (Math.PI * i) / 6
    return [x + 1.41 * Math.cos(angle), y, z + 1.14 * Math.sin(angle)]
  }
  for (let i = 0; i < 12; i++) {
    const color = i % 2 ? 0xffcd29 : 0x174584
    quad(rim(i, 2.38), rim(i + 1, 2.38), peak, peak, color)
    quad(rim(i, 2.38), rim(i + 1, 2.38), rim(i + 1, 2.2), rim(i, 2.2), color)
  }
}

function block(start, end, id, material, random) {
  const chunk = new T.Group()
  const walls = frontage(material)
  const batch = hardware(),
    lamps = hardware()
  const { box, quad } = batch
  const len = end - start,
    mid = -(start + end) / 2
  const lenses = id === 2 ? { green: hardware(), amber: hardware(), red: hardware() } : null
  const street = id < 4
  if (street) {
    for (const [z, depth] of [
      [-35.25, 59.5],
      [38.9, 52.2],
    ]) {
      box(-end - 7, -0.035, z, 14, 0.07, depth, 0x585a5c)
      for (const dx of [-0.12, 0.12]) box(-end - 7 + dx, 0.009, z, 0.085, 0.012, depth, 0xeeb84a)
      for (const dx of [-5, 5]) box(-end - 7 + dx, 0.009, z, 0.14, 0.012, depth, 0xebe7da)
    }
    // Leave both zebra crossings clear of the mast and its base.
    const pole = -end - 16.4
    for (const [side, edge] of [
      [-1, -5.5],
      [1, 12.8],
    ]) {
      const z = edge + side * 0.57
      box(pole, 3.1, z, 0.18, 6.2, 0.18, 0x535861)
      box(pole, 6, z - side * 5.05, 0.15, 0.17, 10.2, 0x686e72)
      box(pole, 4.7, z, 0.13, 0.57, 2.3, 0x175040)
      walls.panel(pole + 0.08, 4.44, z + 1.1, 0, 0.52, -2.2, 10, 1, id, 4)
      for (const dz of [2.5, 8.6]) {
        const lane = z - side * dz
        box(pole, 5.36, lane, 0.45, 1.26, 0.56, 0xc58515)
        box(pole + 0.23, 5.36, lane, 0.08, 1.13, 0.43, 0x272824)
        for (const dy of [-0.37, 0, 0.37]) {
          box(pole + 0.35, 5.54 + dy, lane, 0.26, 0.04, 0.35, 0x392e18)
          const color = dy < 0 ? 'green' : dy === 0 ? 'amber' : 'red'
          const tint = dy < 0 ? 0x31ff94 : dy === 0 ? 0xffba03 : 0xff2020
          lamps.box(
            pole + 0.28,
            5.36 + dy,
            lane,
            0.04,
            0.3,
            0.3,
            !lenses && dy < 0 ? tint : 0x281e16,
          )
          if (lenses) {
            for (const face of [-1, 1]) {
              const at = pole + face * 0.319
              lenses[color].box(at, 5.36 + dy, lane, 0.043, 0.31, 0.31, tint)
              lenses[color].box(
                at + face * 0.024,
                5.36 + dy,
                lane,
                0.015,
                0.155,
                0.155,
                dy < 0 ? 0x98ffd4 : dy === 0 ? 0xffe186 : 0xff8380,
              )
            }
            box(pole - 0.23, 5.36 + dy, lane, 0.08, 0.37, 0.43, 0x272824)
          }
        }
      }
    }
  }
  for (const side of [-1, 1]) {
    const edge = side < 0 ? -5.5 : 12.8
    const z = edge + side * 4.8
    const stall = start + (side < 0 ? 16 : 38)
    if (len > 60) cart(batch, -stall, edge + side * 0.67)
    box(mid, 0.055, edge + side * 2.4, len, 0.19, 4.8, 0xb0aaa0)
    box(mid, 0.086, edge + side * 0.12, len, 0.17, 0.235, 0xd9d6cb)
    box(mid, 0.154, z - side * 0.32, len, 0.01, 0.64, 0x756d65)
    for (let x = start + 2.8; x < end; x += 2.8)
      box(-x, 0.152, edge + side * 2.4, 0.028, 0.007, 4.75, 0x827d74)
    for (let x = start + 8; x < end; x += 22) {
      const p = edge + side * 0.65
      box(-x, 3.64, p, 0.13, 7.28, 0.13, 0x545d62)
      box(-x, 0.61, p, 0.32, 1.01, 0.32, 0x42494a)
      box(-x, 7.22, p - side * 0.95, 0.11, 0.13, 2, 0x616a70)
      box(-x, 7.21, p - side * 2, 0.46, 0.21, 1, 0x565c64)
      lamps.box(-x, 7.09, p - side * 2, 0.4, 0.05, 0.86, 0xffedc1)
      box(-x - 1, 0.57, p, 0.55, 0.89, 0.56, 0x30473f)
      box(-x - 1, 1.04, p, 0.62, 0.11, 0.61, 0x1d2928)
    }
    for (const dx of [3.5, len - 4]) {
      box(-start - dx, 0.51, edge + side * 0.58, 0.31, 0.7, 0.31, 0xb63624)
      box(-start - dx, 0.67, edge + side * 0.58, 0.53, 0.17, 0.23, 0x383637)
      box(-start - dx, 0.88, edge + side * 0.58, 0.36, 0.13, 0.36, 0x353638)
    }
    const n = Math.round(len / 14.25)
    for (let b = 0; b < n; b++) {
      const w = len / n,
        x = -start - w * (b + 0.5)
      const glass = random() < (id === 4 ? 0.05 : 0.23)
      const tile = glass ? 6 + Math.floor(random() * 2) : Math.floor(random() * 6)
      const floors = glass
        ? 4 + Math.floor(random() * 3)
        : 1 + Math.floor(random() * (id === 4 ? 1.3 : 2.4))
      const h = 4.4 + 13 * floors
      const depth = 16 + random() * 4
      box(x, h / 2, z + side * (depth / 2 + 0.04), w - 0.09, h, depth, glass ? 0x697d88 : 0x826e61)
      for (let f = 0; f < floors; f++) {
        const y = 4.4 + 13 * f
        walls.panel(x + (side * w) / 2, y, z, -side * w, 13, 0, tile, side < 0 ? 1 : 0.8)
        for (const dx of [-1, 1]) {
          if ((dx === -1 && b < n - 1) || (dx === 1 && b > 0)) continue
          walls.panel(x + (dx * w) / 2, y, z, 0, 13, side * depth, tile, 0.7)
        }
      }
      box(x, h, z + (side * depth) / 2, w + 0.13, 0.5, depth + 0.61, 0x958e84)
      box(x, h + 1.2, z + side * 9, w * 0.45, 2.1, 5.1, 0x777776)
      if (!glass && random() < 0.49) tank(batch, x + 2, h, z + side * 4)
      if (!glass && b % 2 === 0) {
        for (let k = 1; k < Math.min(floors * 4, 7); k++)
          escape(batch, x, 4.4 + k * 3.25, z - side * 0.59, side)
      }
      for (let k = 0; k <= floors; k++) box(x, 4.41 + 13 * k, z, w, 0.28, 0.43, 0xb4aba0)
      const shop = (id * 3 + b + (side < 0 ? 2 : 0)) % 8
      for (const dx of [-1, 1])
        walls.panel(
          x + (dx * w) / 4 + (side * w) / 4,
          0.14,
          z,
          (-side * w) / 2,
          3.1,
          0,
          12 + (shop % 4),
          1,
        )
      box(x, 3.72, z - side * 0.48, w - 0.16, 1.14, 1.13, 0x383734)
      for (const dx of [-1, 1])
        walls.panel(
          x + (dx * w) / 4 + side * (w / 4 - 0.09),
          3.2,
          z - side * 1.06,
          -side * (w / 2 - 0.18),
          1.08,
          0,
          8 + Math.floor(shop / 4),
          1,
          shop % 4,
          4,
        )
      box(x, 3.12, z - side * 0.62, w - 0.13, 0.08, 1.34, 0x292a26)
      lamps.box(x, 3.06, z - side * 0.96, w - 0.35, 0.045, 0.19, 0xffd28b)
      for (const dx of [-1, 0, 1])
        box(x + dx * (w / 2 - 0.12), 1.6, z - side * 0.12, 0.24, 3.03, 0.4, 0x494744)
    }
    // Setback towers frame the mouths of the cross streets. Vary the crown
    // and silhouette so the avenue reads differently in the mirrors.
    const towers = Math.floor(len / 20)
    for (let k = 0; k < towers; k++) {
      const x = -start - ((k + 0.5) * len) / towers
      const p = edge + side * (36 + random() * 5)
      const levels = id === 4 ? 2 : 3 + Math.floor(random() * 5)
      const h = 13 * levels
      box(x, h / 2, p, 19.8, h, 21, 0x64737b)
      for (let f = 0; f < levels; f++) {
        walls.panel(x - 10, 13 * f, p - side * 10.55, 20, 13, 0, 6 + (k % 2), 0.8)
        for (const dx of [-10, 10])
          walls.panel(x + dx, 13 * f, p - 10.5, 0, 13, 21, 7 - (k % 2), 0.75)
      }
      for (let j = 0; j < 3; j++) box(x, h + 2.5 + j * 5, p, 16 - 4 * j, 5, 16 - 4 * j, 0x99938d)
      if (k % 2 === 0) {
        box(x, h + 18, p, 3.2, 7, 3.2, 0xb1b2af)
        box(x, h + 26, p, 0.5, 12, 0.5, 0x888989)
        lamps.box(x, h + 32, p, 0.42, 0.7, 0.42, 0xff4935)
      }
    }
  }
  const solid = batch.build(),
    glow = lamps.build()
  chunk.add(solid, glow, walls.build())
  const bulbs = {}
  if (lenses) {
    for (const [name, lights] of Object.entries(lenses)) {
      bulbs[name] = lights.build()
      chunk.add(bulbs[name])
    }
  }
  return { chunk, solid, start, end, bulbs }
}

export function makeCity() {
  let seed = 395
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const group = new T.Group()
  const material = new T.MeshBasicMaterial({
    map: storefronts(random),
    vertexColors: true,
    side: T.DoubleSide,
    toneMapped: false,
  })
  const dusk = { value: 0 }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.dusk = dusk
    shader.fragmentShader =
      'uniform float dusk;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      vec3 texel=sampledDiffuseColor.rgb;
      float windowLight=smoothstep(0.78,0.95,texel.r)*smoothstep(0.36,0.56,texel.g);
      diffuseColor.rgb=mix(diffuseColor.rgb,texel*vec3(1.,.79,.58),windowLight*dusk);`,
      )
  }
  const people = makePeople()
  group.add(people.group)
  const blocks = [
    [0, 43],
    [57, 143],
    [157, 243],
    [257, 343],
    [357, 400],
  ].map(([start, end], id) => {
    const item = block(start, end, id, material, random)
    group.add(item.chunk)
    return item
  })
  const dark = new T.Color(0x52637c),
    gold = new T.Color(0xffca9d)
  function update(s, conditions, elapsed, signal) {
    const { night = 0, twilight = 0, cloud = 0, rain = 0 } = conditions
    dusk.value = night
    material.color
      .setHex(0xffffff)
      .lerp(gold, twilight * (1 - cloud))
      .lerp(dark, night)
      .multiplyScalar(1 - 0.32 * cloud - 0.12 * rain)
    for (const { chunk, start, end, solid } of blocks) {
      chunk.visible = s > start - 245 && s < end + 255
      solid.material.color.copy(material.color)
    }
    for (const [name, lights] of Object.entries(blocks[2].bulbs)) {
      lights.visible = name === (signal?.color ?? 'green')
    }
    people.update(s, conditions, elapsed, signal)
  }
  return { group, update }
}
