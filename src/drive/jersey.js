import * as T from 'three'
import { hardware } from './interchange.js'
import { createCars } from './cars.js'

// Keep all lettering and prices in the same texture. Four columns contain
// fuel brands, followed by the bank, welcome sign, glass and masonry.
const fuels = [
  ['HUDSON', 0xd9232c, 0xffcb29],
  ['JET', 0x1551aa, 0x55deef],
  ['GARDEN', 0x007960, 0xb3e932],
  ['BEACON', 0xeb5624, 0x182750],
]
function atlas(random) {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  const c = canvas.getContext('2d')
  const fill = (color, x, y, w, h) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const label = (text, x, y, size, width, color = '#ffffff') => {
    c.font = 'bold ' + size + 'px sans-serif'
    c.textAlign = 'center'
    c.fillStyle = color
    c.fillText(text, x, y, width)
  }
  for (let i = 0; i < 8; i++) {
    c.save()
    c.translate(512 * (i % 4), i < 4 ? 0 : 512)
    if (i < 4) {
      const [name, brand, stripe] = fuels[i]
      const hex = (n) => '#' + n.toString(16).padStart(6, '0')
      fill(hex(brand), 0, 0, 512, 512)
      fill(hex(stripe), 0, 115, 512, 13)
      label(name, 256, 92, 96, 442)
      for (let row = 0; row < 3; row++) {
        const y = 128 * (row + 1)
        fill('#15232b', 0, y, 512, 124)
        label(['REGULAR', 'PLUS', 'DIESEL'][row], 99, y + 76, 38, 163)
        label(
          (2.85 + 0.31 * row + 0.06 * i).toFixed(2),
          333,
          y + 103,
          116,
          223,
          row === 2 ? '#89ff97' : '#ff5032',
        )
        label('9/10', 472, y + 53, 25, 56, '#f1f2dd')
      }
    } else if (i === 4) {
      fill('#101c29', 0, 0, 512, 512)
      for (let j = 0; j < 4; j++) {
        c.save()
        c.translate(256, 256)
        c.rotate((j * Math.PI) / 2)
        c.fillStyle = ['#0b71db', '#0077db', '#075fc4', '#0085ed'][j]
        c.beginPath()
        c.moveTo(-94, -225)
        c.lineTo(102, -225)
        c.lineTo(219, -108)
        c.lineTo(-94, -108)
        c.closePath()
        c.fill()
        c.restore()
      }
    } else if (i === 5) {
      fill('#111d2b', 0, 0, 512, 512)
      label('CHASE', 256, 99, 98, 480)
      fill('#086553', 0, 128, 512, 256)
      c.lineWidth = 7
      c.strokeStyle = '#f9f9f1'
      c.strokeRect(10, 138, 492, 236)
      label('WELCOME TO', 256, 202, 44, 425)
      label('Jersey City', 256, 309, 96, 460)
      label('FOOD MART', 256, 478, 80, 476)
    } else {
      const brick = i === 7
      fill(brick ? '#955b47' : '#305374', 0, 0, 512, 512)
      if (brick) {
        for (let y = 0; y < 512; y += 8) {
          fill('#f0d5b332', 0, y, 512, 1)
          for (let x = y % 16 ? 0 : 12; x < 512; x += 24) fill('#31160745', x, y, 1, 8)
        }
      }
      const step = brick ? 128 : 64
      const w = brick ? 69 : 60
      const h = brick ? 84 : 114
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 512; col += step) {
          const x = col + (step - w) / 2
          const y = row * 128 + 60 - h / 2
          const reflection = c.createLinearGradient(x, y, x + 6, y + h)
          reflection.addColorStop(0, random() < 0.35 ? '#c2d5de' : '#7695ab')
          reflection.addColorStop(1, random() < 0.6 ? '#20364c' : '#435261')
          fill('#19293b', x - 2, y - 2, w + 4, h + 4)
          fill(reflection, x, y, w, h)
          if (random() < 0.45) fill('#ede0c495', x, y, w, 6 + random() * 28)
          fill('#182c39', x, y + 46, w, 4)
          fill('#243341', x + w / 2, y, 3, h)
          if (brick) fill('#cebba3', x - 7, y + h, w + 14, 8)
        }
      }
    }
    c.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// Panel axes are chosen per face so drivers read signs approaching the lot
// as well as alongside it. A single indexed mesh serves each lighting group.
function panels(map) {
  const points = [],
    uv = [],
    index = []
  function add(x, y, z, w, h, dx, dz, tile, top = 0, height = 1) {
    const start = points.length / 3
    const u = tile % 4
    const v = 2 - Math.floor(tile / 4) - top
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      points.push(x + (a - 0.5) * w * dx, y + (b - 0.5) * h, z + (a - 0.5) * w * dz)
      uv.push((u + (a ? 0.995 : 0.005)) / 4, (v - (b ? 0.005 : height - 0.005)) / 2)
    }
    index.push(start, start + 1, start + 2, start, start + 2, start + 3)
  }
  function build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(index)
    return new T.Mesh(g, new T.MeshBasicMaterial({ map, toneMapped: false }))
  }
  return { add, build }
}

export function makeJerseyCity() {
  const group = new T.Group()
  group.name = 'Jersey City'
  let seed = 137
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const map = atlas(rand)
  const lots = hardware(),
    lighting = hardware(),
    walls = panels(map),
    signs = panels(map)
  const parked = []
  const steel = 0x54606b,
    white = 0xf4f0e4,
    glass = 0x385368
  for (const side of [-1, 1]) {
    const depth = (d) => (side > 0 ? 12.9 : -5.5) + side * d
    const box = (s, y, d, w, h, l, color, batch = lots) =>
      batch.box(-s, y, depth(d), w, h, l, color)
    const frontage = (s, y, d, w, h, ...uv) => signs.add(-s, y, depth(d), w, h, -side, 0, ...uv)
    const approach = (s, y, d, w, h, ...uv) => signs.add(-s, y, depth(d), w, h, 0, -1, ...uv)
    function tower(s, d, w, l, floors, brick) {
      const h = floors * 3.6
      box(s, h / 2, d + l / 2, w, h, l, brick ? 0x894c37 : glass)
      box(s, h, d + l / 2, w + 0.6, 0.48, l + 0.6, steel)
      box(s, h + 1.3, d + l / 2, w * 0.47, 2.5, l * 0.54, 0x686d72)
      for (const [dx, dz, size] of [
        [-side, 0, w],
        [0, -1, l],
        [0, 1, l],
      ]) {
        const n = Math.ceil(size / 15)
        for (let j = 0; j < n; j++) {
          const u = ((j + 0.5) / n - 0.5) * size
          const x = -s + dx * u - dz * (w / 2 + 0.03)
          const z = dx ? depth(d - 0.03) : depth(d + l / 2) + dz * u
          for (let f = 0; f < floors; f += 4) {
            const count = Math.min(4, floors - f)
            walls.add(
              x,
              (f + count / 2) * 3.6,
              z,
              size / n,
              count * 3.6,
              dx,
              dz,
              brick ? 7 : 6,
              0,
              count / 4,
            )
            if (rand() < 0.56) {
              const y = (f + 0.52) * 3.6
              const pane = size / n / (brick ? 4 : 8)
              const shift = pane * 0.5
              const q = rand() < 0.4 ? 0xffc374 : 0xffedc9
              const width = pane * (brick ? 0.47 : 0.82)
              lighting.box(
                x - dz * 0.035 + dx * shift,
                y,
                z + dx * 0.035 + dz * shift,
                dx ? width : 0.04,
                1.9,
                dz ? width : 0.04,
                q,
              )
            }
          }
        }
      }
    }
    // Wide curb cuts lead to each forecourt. The storefront sits behind
    // two parallel fuel islands under a striped, illuminated steel canopy.
    function station(s, id) {
      const [, color, accent] = fuels[id]
      box(s, 0.09, 17.8, 59, 0.15, 34, 0x888a87)
      box(s, 0.171, 11, 27, 0.01, 13, 0x666769)
      box(s, 2.3, 29, 24, 4.4, 10, 0xc2b7a7)
      box(s, 4.3, 29, 24.5, 0.95, 10.4, color)
      frontage(s, 4.29, 23.75, 5.4, 1.07, 5, 0.75, 0.25)
      for (let j = -5; j <= 5; j++) {
        box(s + 2 * j, 1.88, 23.92, 1.86, 3, 0.18, glass)
        for (const y of [1.1, 2.4, 3.2])
          box(s + 2 * j, y, 23.81, 1.73, 0.14, 0.05, y === 3.2 ? white : accent, lighting)
        box(s + 2.8 * j, 0.179, 20.75, 0.09, 0.01, 5, white)
      }
      box(s, 5.4, 11, 29, 1.1, 13.5, color)
      box(s, 5.81, 11, 29.09, 0.19, 13.57, accent, lighting)
      box(s, 4.91, 11, 29.1, 0.11, 13.6, white, lighting)
      frontage(s, 5.35, 4.2, 4.8, 0.87, id, 0, 0.25)
      approach(s - 14.55, 5.35, 11, 4.8, 0.87, id, 0, 0.25)
      for (const x of [s - 9, s, s + 9]) {
        box(x, 0.25, 11, 1.57, 0.21, 10.6, 0xb1b1aa)
        box(x, 2.52, 11, 0.71, 4.85, 0.76, white)
        for (const z of [7.55, 14.45]) {
          box(x, 1.36, z, 1.1, 2, 0.86, color)
          box(x, 1.69, z, 1.22, 1.01, 0.89, 0x252c37)
          box(x, 1.88, z, 1.25, 0.32, 0.53, 0xc7ecf1, lighting)
          box(x, 2.35, z, 1.36, 0.21, 1.09, white)
          box(x - 2.5, 4.82, z, 1.25, 0.1, 0.71, white, lighting)
          for (const shift of [-1, 1])
            box(x + 0.55 * shift, 0.87, z - 1.13, 0.15, 1.12, 0.15, 0xe7ad21)
        }
      }
      for (const [pos, dist] of [
        [s - 6.7, 7.8],
        [s + 6.7, 14],
        [s + 12.6, 20.5],
      ]) {
        parked.push([-pos, 0.17, depth(dist)])
        box(pos, 0.189, dist, 2, 0.01, 4.5, 0x4e5052)
      }
      const p = s - 19
      box(p, 1.8, 3.1, 0.34, 3.6, 0.48, steel)
      box(p, 5.7, 3.1, 0.4, 4.45, 3.14, white)
      approach(p - 0.22, 5.7, 3.1, 3, 4.31, id)
      signs.add(-p - 0.22, 5.7, depth(3.1), 3, 4.31, 0, 1, id)
    }

    box(210, 0.018, 31, 412, 0.081, 62, 0x777977)
    box(210, 0.054, 1.72, 412, 0.1, 3.4, 0xbab6ac)
    for (let i = 0; i < 11; i++)
      tower(22 + i * 37.4, 40, 25 + 10 * rand(), 19, 7 + Math.floor(11 * rand()), i % 3 === 0)
    if (side < 0) {
      box(14, 3.2, 3.61, 0.16, 2.77, 5.46, steel)
      approach(13.91, 3.2, 3.61, 5.4, 2.72, 5, 0.25, 0.5)
      for (const d of [1.52, 5.6]) box(14, 1, d, 0.13, 2, 0.12, steel)
      station(56, 0)
      station(129, 2)
      tower(189, 9, 43, 23, 5, true)
      tower(340, 8, 34, 19, 7, false)
      tower(389, 6, 38, 27, 4, true)
    } else {
      station(76, 1)
      station(286, 3)
      for (const s of [137, 181, 226, 356, 394]) tower(s, 8, 32, 24, s === 181 ? 14 : 6, s !== 181)
    }
    for (let s = 28; s < 410; s += 21) {
      box(s, 3.5, 0.75, 0.13, 7, 0.13, steel)
      box(s, 6.96, 1.2, 0.24, 0.15, 1.2, steel)
      box(s, 6.87, 1.59, 0.28, 0.06, 0.61, white, lighting)
    }
    if (side > 0) continue
    // The tower, street branch and roadside pylon share a lockup.
    const bank = (s, y, d, size, across) => {
      const face = across ? approach : frontage
      face(s, y, d, 4.05 * size, size, 5, 0, 0.25)
      face(s + (across ? 0 : -2.5 * size), y, d + (across ? 2.5 * size : 0), size, size, 4)
    }
    tower(271, 13, 42, 24, 21, false)
    for (let i = -2; i <= 2; i++) box(271 + i * 9, 38, 12.65, 0.5, 76, 0.67, 0xbcc9d2)
    box(271, 74, 25, 42.8, 6.4, 25, 0x101d2d)
    bank(249.55, 74, 23.7, 4, true)
    bank(273, 74, 12.44, 4, false)
    box(266, 3.74, 15, 56, 7.3, 19.5, glass)
    box(266, 6.85, 15, 56.8, 2.25, 20, 0x111d2b)
    bank(237.54, 6.85, 13, 1.94, true)
    bank(268, 6.85, 4.95, 1.94, false)
    for (let j = -13; j <= 13; j++) {
      box(266 + j * 2, 2.94, 5.17, 0.12, 5.63, 0.15, 0xabb7bf)
      box(266 + j * 2, 5.1, 5.12, 1.78, 0.15, 0.13, 0xcbe8ff, lighting)
    }
    // Glazed vestibule and brushed-aluminium sunshade facing the portal.
    for (let j = 0; j < 9; j++) {
      const d = 6.6 + j * 2.1
      box(237.92, 2.85, d, 0.22, 5.52, 0.14, 0xbfc9ce)
      box(237.98, 4.74, d + 1.05, 0.12, 0.15, 1.91, 0xe8eff2, lighting)
    }
    box(237.34, 3.73, 11.85, 2.5, 0.25, 7.1, 0xa4afb8)
    for (const d of [10.8, 12.9]) {
      box(237.85, 1.87, d, 0.31, 3.39, 1.98, 0x1b354b)
      box(237.68, 1.69, d - 0.64, 0.09, 0.82, 0.08, white)
    }
    box(229, 2.27, 3, 0.33, 4.5, 3.9, 0x102c4a)
    approach(228.81, 3, 3, 2.9, 2.9, 4)
  }

  // Repeat the same parked model with instanced body and wheel geometry.
  const car = createCars()(3, 0xe5ecf0)
  const matrix = new T.Matrix4()
  for (const part of car.children) {
    part.updateMatrix()
    const mesh = new T.InstancedMesh(part.geometry, part.material, parked.length)
    parked.forEach(([x, y, z], i) => {
      matrix.makeRotationY(i % 3 ? Math.PI / 2 : -Math.PI / 2)
      matrix.setPosition(x, y, z).multiply(part.matrix)
      mesh.setMatrixAt(i, matrix)
      if (part === car.children[0])
        mesh.setColorAt(i, new T.Color([0xffffff, 0x888d96, 0x335081, 0xaa5747][i % 4]))
    })
    group.add(mesh)
  }
  const buildings = lots.build(),
    facade = walls.build(),
    lamps = lighting.build()
  group.add(buildings, facade, lamps, signs.build())
  const nightTint = new T.Color(0x506182)
  const sunset = new T.Color(0xffc493)
  const lit = new T.Color(0xffefcf)
  return {
    group,
    update({ night = 0, twilight = 0, cloud = 0, rain = 0 } = {}) {
      buildings.material.color
        .setHex(0xffffff)
        .lerp(nightTint, night)
        .lerp(sunset, twilight * 0.56 * (1 - cloud))
        .multiplyScalar(1 - 0.32 * cloud - 0.14 * rain)
      facade.material.color.copy(buildings.material.color)
      lamps.material.color.setHex(0x93a7b6).lerp(lit, Math.min(1, night + 0.7 * twilight))
    },
  }
}
