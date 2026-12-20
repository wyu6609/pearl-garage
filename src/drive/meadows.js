import * as T from 'three'
import { hardware } from './interchange.js'

const length = 2450
const stadiumAt = 1320
const crossings = [530, 1960]
const tau = 2 * Math.PI
const smooth = T.MathUtils.smoothstep

function paint(width, height, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d'))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 2
  return map
}

// Textured quads share a draw call across the entire marsh.
function panels(map) {
  const points = [],
    uv = [],
    indices = []
  function add(a, b, c, d, u = 0, v = 0, w = 1, h = 1) {
    const n = points.length / 3
    points.push(...a, ...b, ...c, ...d)
    uv.push(u, v, u + w, v, u + w, v + h, u, v + h)
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  function build() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setIndex(indices)
    return new T.Mesh(
      geo,
      new T.MeshBasicMaterial({ map, side: T.DoubleSide, alphaTest: 0.42, toneMapped: false }),
    )
  }
  return { add, build }
}

function stadium(random) {
  const group = new T.Group()
  group.name = 'Meadowlands sports complex'
  group.position.set(-stadiumAt, 0, -140)
  const building = hardware(),
    lit = hardware()
  const angle = tau / 96
  // Each tier flares out slightly. Projecting silver louvers catch the light
  // above open concourse slots and a continuous blue fascia.
  const point = (a, y, r = 0) => [
    (115 + r + y * 0.17) * Math.cos(a),
    y,
    (80 + r + y * 0.17) * Math.sin(a),
  ]
  for (let i = 0; i < 96; i++) {
    const a = i * angle,
      b = a + angle
    const band = (target, y, h, r, color) =>
      target.quad(point(a, y, r), point(b, y, r), point(b, y + h, r), point(a, y + h, r), color)
    band(building, 0, 40, 0, 0x28384a)
    const [x, , z] = point(a, 19, 0)
    building.box(x, 19, z, 2, 38, 2, 0x85909a)
    band(building, 1, 6, 0.2, i % 3 === 0 ? 0x728e9b : 0x516c83)
    for (const y of [8, 15, 21, 27, 33, 39]) {
      band(building, y, 4, 1.25, 0x647380)
      for (let j = 0; j < 3; j++) {
        band(building, y + j * 1.32, 0.85, 1.6, i < 18 ? 0xbec8ca : 0x9faeb3)
      }
      if (y !== 39 && i % 6 !== 0) band(lit, y + 4.3, 0.75, 0.4, y === 21 ? 0x258fff : 0xffdd98)
    }
    band(building, 42, 1.45, 1.9, 0xdbdfe2)
    band(lit, 40.3, 1.5, 2, 0x3289f7)
    building.quad(
      point(a, 43.4, 2),
      point(b, 43.4, 2),
      point(b, 43.4, -10),
      point(a, 43.4, -10),
      0x707b81,
    )
    if (i % 6 === 0) {
      const [sx, , sz] = point(a, 43, -6)
      building.box(sx, 46, sz, 0.64, 6, 0.64, 0xb3bec3)
      const corners = (u, y) => point(a + u, y, -6)
      lit.quad(
        corners(-0.049, 48),
        corners(0.049, 48),
        corners(0.049, 51),
        corners(-0.049, 51),
        0xfff6d7,
      )
      const [tx, , tz] = point(a, 5, 4)
      building.box(tx, 4, tz, 10, 8, 10, 0x46647c)
      building.box(tx, 8, tz, 14, 1, 14, 0xcbd1d7)
    }
  }
  const signs = panels(
    paint(1024, 128, (c) => {
      c.fillStyle = '#112b44'
      c.fillRect(0, 0, 1024, 128)
      c.fillStyle = '#fff'
      c.font = 'bold 94px sans-serif'
      c.textAlign = 'center'
      c.fillText('MetLife STADIUM', 512, 97, 972)
    }),
  )
  for (const center of [0, Math.PI / 2, Math.PI]) {
    for (let k = 0; k < 18; k++) {
      const a = center + (k - 9) * 0.047,
        b = a + 0.047
      signs.add(
        point(b, 27, 3),
        point(a, 27, 3),
        point(a, 37, 3),
        point(b, 37, 3),
        (17 - k) / 18,
        0,
        1 / 18,
        1,
      )
    }
  }
  // Parking decks, buses, rows of cars and light standards.
  building.box(0, 0.04, 0, 396, 0.16, 226, 0x565a60)
  const paintwork = [0xdbdcd9, 0x394352, 0x2d5586, 0xa4362b, 0x8e9290, 0x232830]
  for (const side of [-1, 1]) {
    for (let row = 0; row < 4; row++) {
      const x = side * (146 + row * 13)
      for (let j = 0; j < 31; j++) {
        if (random() < 0.21) continue
        const z = 110 - 3.5 * j
        const color = paintwork[Math.floor(random() * paintwork.length)]
        building.box(x, 0.75, z, 4.6, 1.02, 1.94, color)
        building.box(x, 1.47, z, 2.76, 0.52, 1.81, 0x44505c)
        building.box(x, 1.75, z, 2.48, 0.09, 1.81, color)
      }
    }
    for (let j = 0; j < 5; j++) {
      const x = side * (118 + 14 * j)
      building.box(x, 1.85, -45, 3, 3.4, 15, 0xd2d7d6)
      building.box(x, 2.4, -45, 3.08, 1, 15.1, 0x263950)
    }
  }
  for (let x = -188; x < 190; x += 47) {
    building.box(x, 7.5, 109, 0.32, 15, 0.32, 0x888f90)
    lit.box(x, 15, 109, 4.5, 0.35, 1.7, 0xffe6ae)
  }
  const walls = building.build(),
    lamps = lit.build(),
    letters = signs.build()
  group.add(walls, lamps, letters)
  return { group, walls, lamps, letters }
}

function viaduct() {
  const bridge = hardware()
  bridge.box(0, 8.45, 0, 6.8, 0.62, 1320, 0x9d9e9a)
  for (const side of [-1, 1]) {
    bridge.box(side * 2.65, 7.62, 0, 0.54, 1.05, 1320, 0x435c60)
    bridge.box(side * 2.65, 7.12, 0, 0.81, 0.14, 1320, 0x283f43)
    bridge.box(side * 3.3, 8.96, 0, 0.23, 0.5, 1320, 0xcdcac2)
    bridge.box(side * 0.73, 8.82, 0, 0.12, 0.16, 1320, 0x384247)
    for (let j = 0; j < 19; j++) {
      const z = 5.5 + side * (21 + j * 35)
      bridge.box(0, 3.41, z, 2.8, 6.85, 2.22, 0x938d84)
      bridge.box(0, 6.56, z, 6.48, 1.2, 2.56, 0xaba69c)
      bridge.box(0, 0.47, z, 4.1, 0.96, 3.7, 0x716d60)
    }
  }
  const mesh = bridge.build()
  mesh.name = 'Meadowlands commuter rail'
  return mesh
}

function commuterTrain() {
  const body = hardware(),
    lights = hardware()
  const group = new T.Group()
  for (let j = 0; j < 7; j++) {
    const z = (j - 3) * 21
    body.box(0, 10.8, z, 3.04, 3.45, 20.65, 0xd3d5d3)
    body.box(0, 9.25, z, 2.61, 0.85, 19.7, 0x383e49)
    body.box(0, 12.54, z, 2.67, 0.4, 20, 0x81878a)
    body.box(0, 12.84, z, 1.46, 0.38, 7, 0x5e6469)
    for (const side of [-1, 1]) {
      const x = side * 1.56
      for (const [i, c] of [0x225098, 0x96377c, 0xe96830].entries())
        body.box(x, 9.91 + i * 0.18, z, 0.12, 0.18, 20.65, c)
      body.box(x, 11.32, z, 0.1, 1.15, 20.5, 0x263540)
      for (let k = -4; k <= 4; k++)
        lights.box(x * 1.04, 11.32, z + 1.73 * k, 0.08, 0.89, 1.36, 0xffedc7)
      for (const end of [-1, 1]) {
        body.box(x, 10.85, z + end * 8.98, 0.23, 3, 1.38, 0x939da5)
        body.box(x * 1.08, 11.32, z + end * 8.98, 0.06, 0.92, 0.91, 0x2f3c48)
      }
    }
  }
  for (const side of [-1, 1]) {
    body.box(0, 11.4, side * 73.37, 3, 1.6, 0.19, 0x273649)
    for (const x of [-0.9, 0.9]) lights.box(x, 10.36, side * 73.42, 0.34, 0.3, 0.16, 0xfff2b4)
  }
  const cars = body.build(),
    lamps = lights.build()
  group.add(cars, lamps)
  return { group, cars, lamps }
}

function marsh(nursery, random) {
  const reeds = panels(
    paint(512, 128, (c) => {
      for (let i = 0; i < 1300; i++) {
        const x = 9 + random() * 482
        const y = 26 + random() * 85 + 11 * Math.sin(x * 0.077)
        const bend = 5 + random() * 12
        c.lineWidth = 1 + random() * 2.8
        c.strokeStyle = ['#5e672e', '#83833c', '#b29f53', '#7c7d32', '#676b29'][i % 5]
        c.beginPath()
        c.moveTo(x, 128)
        c.quadraticCurveTo(x, y + 15, x + bend, y)
        c.stroke()
        if (i % 4 === 0) {
          c.strokeStyle = '#dbbd78'
          c.lineWidth = 3
          c.beginPath()
          c.moveTo(x + bend, y)
          c.lineTo(x + bend + 4, y - 12)
          c.stroke()
        }
      }
    }),
  )
  const trees = panels(nursery)
  const ripples = paint(256, 256, (c) => {
    c.fillStyle = '#477681'
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 4200; i++) {
      c.fillStyle = ['#cae6df50', '#2f576753', '#9ab3ad51', '#16475858'][i % 4]
      c.fillRect(random() * 256, random() * 256, 1 + random() * 18, random() * 2)
    }
  })
  ripples.wrapS = ripples.wrapT = T.RepeatWrapping
  const water = panels(ripples)
  const blocks = hardware(),
    lit = hardware()
  function tree(s, z, h) {
    const tile = Math.floor(random() * 9)
    const w = h * (tile < 2 ? 0.29 : 0.43)
    for (const dx of [-w, w]) {
      trees.add(
        [-s - dx, -0.1, z - w],
        [-s + dx, -0.1, z + w],
        [-s + dx, h, z + w],
        [-s - dx, h, z - w],
        (tile % 4) / 4,
        (2 - Math.floor(tile / 4)) / 3,
        0.25,
        1 / 3,
      )
    }
  }
  for (const side of [-1, 1]) {
    const right = side < 0
    const channel = (s) => {
      const near = side * (right ? 20 : 34) + 6 * Math.sin(s / 72) + 2 * Math.cos(s / 18)
      const taper = smooth(
        Math.min(s - 85, length - s - 85, right ? Math.abs(s - stadiumAt) - 207 : length),
        0,
        120,
      )
      const width = 54 + 23 * Math.cos(s / 64) + 15 * Math.sin(s / 51)
      return [near, near + side * width * taper]
    }
    for (let s = 0; s < length; s += 5) {
      const [near, far] = channel(s),
        [next, beyond] = channel(s + 5)
      if (near !== far || next !== beyond) {
        water.add(
          [-s, 0.013, near],
          [-s - 5, 0.013, next],
          [-s - 5, 0.013, beyond],
          [-s, 0.013, far],
          s / 30,
          0,
          5 / 30,
          2,
        )
        for (const [a, b] of [
          [near, next],
          [far, beyond],
        ]) {
          const y = 1.1 + random() * 0.89
          reeds.add([-s + 1, 0, a], [-s - 6, 0, b], [-s - 6, y, b], [-s + 1, y, a])
          if (random() < 0.54)
            reeds.add(
              [-s + 1, 0, a - 1],
              [-s - 1, 0, a + 1],
              [-s - 1, y, a + 1],
              [-s + 1, y, a - 1],
            )
        }
      }
      if (crossings.some((at) => Math.abs(s - at) < 15)) continue
      const wooded = 1 - smooth(Math.min(s, length - s), 0, 125)
      if (random() < wooded) {
        tree(s, side * (right ? 18 : 29), 8 + random() * 7)
        tree(s, side * (right ? 30 : 44), 10 + random() * 9)
      }
      if (right && Math.abs(s - stadiumAt) < 218) continue
      if (random() < 0.28) tree(s, far + side * (6 + random() * 6), 4 + random() * 7)
      if (s % 10 === 0) tree(s, side * (135 + random() * 32), 7 + random() * 10)
      if (!right || s % 30 !== 0 || wooded > 0) continue
      const z = -200 - random() * 29
      const height = 12 + random() ** 2 * 51 + 34 * Math.max(0, Math.cos(s / 130))
      const x = -s,
        w = 15 + random() * 12
      blocks.box(
        x,
        height / 2,
        z,
        w,
        height,
        20,
        [0x8395a4, 0x939995, 0x8a7a71, 0x737e83][Math.floor(random() * 4)],
      )
      blocks.box(x, height + 2, z, w * 0.55, 4, 12, 0x8d9a9f)
      if (height > 74) blocks.box(x, height + 10, z, 0.75, 17, 0.75, 0x9a9391)
      for (let y = 3; y < height - 2; y += 4) {
        blocks.quad(
          [x - w * 0.47, y, z + 10.1],
          [x + w * 0.47, y, z + 10.1],
          [x + w * 0.47, y + 2, z + 10.1],
          [x - w * 0.47, y + 2, z + 10.1],
          0x3a5167,
        )
        const u = x - w * 0.43 + random() * w * 0.6
        lit.quad(
          [u, y, z + 10.25],
          [u + 4, y, z + 10.25],
          [u + 4, y + 1.81, z + 10.25],
          [u, y + 1.81, z + 10.25],
          0xffd994,
        )
      }
    }
  }
  return {
    land: [trees.build(), reeds.build(), blocks.build()],
    water: water.build(),
    windows: lit.build(),
  }
}

export function makeMeadows(nursery) {
  const group = new T.Group()
  group.name = 'New Jersey Meadowlands'
  let seed = 427
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const field = stadium(random)
  const { land, water, windows } = marsh(nursery, random)
  group.add(...land, water, windows, field.group)
  const span = viaduct()
  const train = commuterTrain()
  const rail = crossings.map((at, i) => {
    const bridge = i ? span.clone() : span
    const cars = i ? train.group.clone() : train.group
    bridge.position.x = cars.position.x = -at
    group.add(bridge, cars)
    return { at, bridge, cars, start: null }
  })
  const light = new T.Color(),
    nightColor = new T.Color(0x435474),
    golden = new T.Color(0xffb17c)
  const lamp = new T.Color(),
    dayGlass = new T.Color(0x414d61)
  function update(
    s,
    { night = 0, twilight = 0, cloud = 0, rain = 0 } = {},
    time = 0,
    reduced = false,
  ) {
    const t = reduced ? 0 : time
    light
      .setHex(0xffffff)
      .lerp(golden, 0.55 * twilight * (1 - cloud))
      .lerp(nightColor, night)
      .multiplyScalar(1 - 0.33 * cloud - 0.13 * rain)
    const power = Math.max(night, twilight * 0.75)
    lamp.setHex(0xffffff).lerp(dayGlass, 1 - power)
    for (const mesh of land) mesh.material.color.copy(light)
    water.material.color.copy(light)
    water.material.map.offset.x = 0.025 * t
    windows.material.color.copy(lamp)
    field.group.visible = Math.abs(s - stadiumAt) < 810
    field.walls.material.color.copy(light)
    field.lamps.material.color.setScalar(0.86 + power * 1.8)
    field.letters.material.color.setScalar(0.99 + power * 0.35)
    span.material.color.copy(light)
    train.cars.material.color.copy(light)
    train.lamps.material.color.copy(lamp)
    for (const [i, cross] of rail.entries()) {
      const ahead = cross.at - s
      cross.bridge.visible = Math.abs(ahead) < 625
      // Time departures on approach. Once dispatched, each train keeps
      // its own speed even if Pearl parks or slows behind traffic.
      if (ahead > 250 || ahead < -625 || reduced) cross.start = null
      else if (cross.start === null) cross.start = t - Math.min(7, (250 - ahead) / 27)
      const age = cross.start === null ? (250 - ahead) / 27 : t - cross.start
      const z = reduced ? 0 : -141 + age * 19
      cross.cars.visible = cross.bridge.visible && z < 680
      cross.cars.position.z = i ? -z : z
    }
  }
  update(0)
  return { group, update }
}
