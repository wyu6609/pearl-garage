import * as T from 'three'
import { hardware } from './interchange.js'
import { avenueZ, heading, tourZ, turnAt, turns } from './tour.js'

const shops = [
  ['HUDSON BREAD', '#8d3728'],
  ['GROVE COFFEE', '#246255'],
  ['BOOKS & VINYL', '#253c56'],
  ['PALISADE PIZZA', '#b3332e'],
  ['JERSEY CITY CYCLES', '#1a606b'],
  ['CORNER MARKET', '#38683e'],
  ['ROSE FLORIST', '#984053'],
  ['DELI & BAGELS', '#314963'],
]
const iron = 0x29323a,
  limestone = 0xe1ceae,
  stone = 0xa79b89

// One sheet holds four brick bonds with sash windows and all shop fascia.
function atlas(random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')
  const rect = (color, x, y, w, h) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const colors = ['#96513b', '#b47a5c', '#794338', '#c99b72']
  colors.forEach((brick, i) => {
    c.save()
    c.translate((i % 2) * 512, Math.floor(i / 2) * 256)
    rect(brick, 0, 0, 512, 256)
    for (let y = 0; y < 256; y += 8) {
      rect('#f8d7b735', 0, y, 512, 1)
      for (let x = y % 16 ? 12 : 0; x < 512; x += 24) {
        rect('#31171044', x, y, 1, 8)
        if (random() < 0.36) rect('#2816121b', x + 1, y + 1, Math.min(23, 511 - x), 7)
      }
    }
    for (let n = 0; n < 4; n++) {
      const x = n * 128 + 30
      rect('#462e26', x - 7, 39, 82, 176)
      rect('#efe2c5', x - 5, 37, 78, 170)
      const pane = c.createLinearGradient(0, 42, 0, 202)
      pane.addColorStop(0, '#99b5c5')
      pane.addColorStop(0.65, '#385063')
      pane.addColorStop(1, '#1c3441')
      rect(pane, x, 42, 68, 160)
      rect('#f1e2c8ad', x, 42, 68, random() * 58)
      rect('#2a3032', x, 117, 68, 7)
      rect('#ded3ba', x + 32, 42, 4, 160)
      rect('#ecdcc1', x - 12, 28, 92, 13)
      rect('#c6af91', x - 12, 207, 92, 11)
    }
    c.restore()
  })
  shops.forEach(([name, color], i) => {
    const x = (i % 2) * 512,
      y = 512 + Math.floor(i / 2) * 128
    rect(color, x, y, 512, 128)
    c.strokeStyle = '#edc38a'
    c.lineWidth = 3
    c.strokeRect(x + 8, y + 8, 496, 112)
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    c.font = i % 2 ? '900 55px sans-serif' : 'bold 59px Georgia, serif'
    c.fillStyle = '#fff2d7'
    c.fillText(name, x + 256, y + 67, 462)
  })
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function tiles(map, trees = false) {
  const xyz = [],
    uv = [],
    ids = []
  function face(a, b, c, d, id) {
    const first = xyz.length / 3
    xyz.push(...a, ...b, ...c, ...d)
    const cols = trees ? 4 : 2
    const h = trees ? 1 / 3 : id < 4 ? 1 / 4 : 1 / 8
    const u = (id % cols) / cols,
      v = trees
        ? 1 - Math.floor(id / 4) / 3
        : id < 4
          ? 1 - Math.floor(id / 2) / 4
          : 0.5 - Math.floor((id - 4) / 2) / 8
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ])
      uv.push(u + (x ? 0.996 : 0.004) / cols, v - h * (y ? 0.009 : 0.991))
    ids.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  function build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(ids)
    return new T.Mesh(
      g,
      new T.MeshBasicMaterial({
        map,
        toneMapped: false,
        side: T.DoubleSide,
        alphaTest: trees ? 0.46 : 0,
      }),
    )
  }
  return { face, build }
}

function frame(u, side) {
  const s = turnAt + u,
    yaw = heading(s),
    a = Math.cos(yaw) * side,
    b = Math.sin(yaw) * side
  const z = tourZ(s) - avenueZ
  return (x, y, d) => [-u - a * x + b * d, y, z + b * x + a * d]
}

export function makeTurnBlocks(nursery) {
  let seed = 1212
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const group = new T.Group(),
    map = atlas(random),
    sections = []
  group.name = 'Jersey City • Neighborhood blocks'
  let tenant = 0
  function block(start, end) {
    const buildings = hardware(),
      lights = hardware(),
      walls = tiles(map),
      leaves = tiles(nursery, true)
    for (const side of [-1, 1]) {
      // Follow the curb at short intervals. Individual lots stay rigid and
      // turn to face the tangent at their own front door.
      const curbAt = (u) => (side === 1 ? 13.2 : u >= 325 && u <= 675 ? 8.6 : 5.8)
      for (let u = start; u < end; u += 3) {
        const curb = curbAt(u)
        const p = frame(u, side),
          q = frame(Math.min(end, u + 3), side)
        buildings.quad(
          p(0, 0.105, curb),
          p(0, 0.105, 26),
          q(0, 0.105, 26),
          q(0, 0.105, curb),
          0xb7afa1,
        )
        buildings.quad(
          p(0, 0.107, curb),
          p(0, 0.107, 24),
          p(0.042, 0.107, 24),
          p(0.042, 0.107, curb),
          0x8b857d,
        )
      }
      for (let u = start + 8; u < end - 7; ) {
        const p = frame(u, side)
        const shop = random() < 0.42,
          brick = Math.floor(random() * 4),
          floors = 2 + Math.floor(random() * 4)
        const front = (side === 1 ? 22 : 17) + random() * 1.4
        const w = 11.8 + random() * 1.3,
          h = 4.45 + floors * 3.14
        const shade = new T.Color()
        function box(x, y, d, width, height, depth, color) {
          const edge = (sx, sy, sd) =>
            p(x + (sx * width) / 2, y + (sy * height) / 2, d + (sd * depth) / 2)
          const a = edge(-1, -1, -1),
            b = edge(1, -1, -1),
            c = edge(1, 1, -1),
            e = edge(-1, 1, -1)
          const f = edge(-1, -1, 1),
            g = edge(1, -1, 1),
            j = edge(1, 1, 1),
            k = edge(-1, 1, 1)
          buildings.quad(a, b, c, e, color)
          buildings.quad(e, c, j, k, shade.setHex(color).multiplyScalar(1.2).getHex())
          const shadow = shade.setHex(color).multiplyScalar(0.64).getHex()
          buildings.quad(a, e, k, f, shadow)
          buildings.quad(b, c, j, g, shadow)
          buildings.quad(f, g, j, k, shadow)
        }
        function panel(batch, x, y, d, width, height, style) {
          const pt = (a, b) => p(x + (a * width) / 2, y + (b * height) / 2, d)
          const draw = batch.face || batch.quad
          draw(pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1), style)
        }
        box(0, h / 2, front + 6, w, h, 12, [0x98523b, 0xb47a5c, 0x794338, 0xc99b72][brick])
        box(0, h, front + 6, w + 0.34, 0.48, 12.8, iron)
        box(0, h - 0.4, front, w + 0.19, 0.26, 0.71, limestone)
        box(2, h + 1, front + 8, 1.1, 2, 0.95, 0x8c4536)
        box(0, 4.23, front, w + 0.1, 0.27, 0.68, stone)
        for (let i = 0; i < floors; i++) {
          const y = 5.96 + i * 3.14
          panel(walls, 0, y, front - 0.02, w, 3.14, brick)
          for (const dir of [-1, 1]) {
            const q = (x, b) => p(dir * (w / 2 + 0.02), y + b * 1.57, front + 6 + x * 6)
            walls.face(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), brick)
          }
          for (let j = 0; j < 4; j++) {
            if (random() > 0.31) continue
            const x = ((j - 1.5) * w) / 4
            panel(lights, x, y - 0.43, front - 0.045, w * 0.121, 0.9, 0xffcf90)
          }
        }
        if (shop) {
          const id = tenant++ % shops.length
          const hue = parseInt(shops[id][1].slice(1), 16)
          box(0, 1.54, front - 0.08, w - 0.72, 2.76, 0.19, iron)
          for (let i = -2; i <= 2; i++) {
            panel(lights, i * 2.17, 1.6, front - 0.2, 2.02, 2.31, i === 0 ? 0x798989 : 0xebbd85)
            box(i * 2.17, 2.47, front - 0.24, 2.06, 0.1, 0.12, iron)
          }
          panel(walls, 0, 3.53, front - 0.17, w - 0.83, 1.19, 4 + id)
          for (let i = 0; i < 14; i++) {
            const x = (i / 14 - 0.5) * (w - 0.8),
              r = x + (w - 0.8) / 14,
              color = i % 2 ? hue : limestone
            buildings.quad(
              p(x, 3, front - 0.14),
              p(r, 3, front - 0.14),
              p(r, 2.64, front - 1.59),
              p(x, 2.64, front - 1.59),
              color,
            )
            panel(buildings, (x + r) / 2, 2.52, front - 1.59, r - x, 0.25, color)
          }
        } else {
          box(0, 0.38, front, w, 0.75, 0.2, stone)
          box(0, 2.37, front - 0.12, 2.26, 3.03, 0.32, limestone)
          box(0, 2.29, front - 0.34, 1.83, 2.76, 0.15, iron)
          panel(lights, 0, 2.91, front - 0.44, 1.33, 0.72, 0xffc980)
          for (let i = 0; i < 5; i++)
            box(
              0,
              0.52 - 0.091 * i,
              front - 0.65 - i * 0.37,
              2.48,
              0.86 - 0.18 * i,
              i === 0 ? 1.3 : 0.72,
              stone,
            )
          for (const dir of [-1, 1]) {
            box(dir * 1.23, 0.72, front - 1.34, 0.19, 1.41, 2.69, stone)
            panel(buildings, dir * 3.57, 2.42, front - 0.07, 2.23, 2.13, limestone)
            panel(lights, dir * 3.57, 2.42, front - 0.1, 1.97, 1.89, 0xefbc7b)
            box(dir * 3.57, 2.42, front - 0.14, 0.12, 1.91, 0.09, iron)
          }
        }
        const treeD = curbAt(u) + 3.9,
          treeH = 6 + random() * 2.23
        box(4, 0.18, treeD, 2.18, 0.28, 2.1, stone)
        box(4, 0.32, treeD, 1.94, 0.04, 1.85, 0x51472c)
        const tile = 2 + Math.floor(random() * 7)
        for (const dir of [-1, 1]) {
          const tree = (x, y) =>
            p(4 + x * treeH * 0.29, 0.23 + y * treeH, treeD + dir * x * treeH * 0.29)
          leaves.face(tree(-1, 0), tree(1, 0), tree(1, 1), tree(-1, 1), tile)
        }
        u += (14.4 + random() * 1.9) * Math.cos(heading(turnAt + u))
      }
    }
    const section = new T.Group(),
      body = buildings.build(),
      fronts = walls.build(),
      glow = lights.build(),
      trees = leaves.build()
    section.add(body, fronts, glow, trees)
    group.add(section)
    sections.push({ start, end, section, body, fronts, glow, trees })
  }
  for (const [start, end] of [
    [3, 40],
    [60, 187],
    [187, 374],
    [466, 534],
    [626, 813],
    [813, 997],
  ])
    block(start, end)
  // Each signal has two intersecting streets. Work in the same local
  // approach frame as the crosswalks, with the driver heading toward -X.
  for (const { at, z, direction } of turns) {
    const section = new T.Group()
    section.position.set(-at, 0, z)
    section.rotation.y = (-direction * Math.PI) / 4
    section.name = 'Jersey City • Corner shops'
    const b = hardware(),
      panes = hardware(),
      facades = tiles(map),
      foliage = tiles(nursery, true)
    function frontage(x, d, nx, nz, levels, brick, id, escape = false) {
      // The storefront and apartment windows wrap onto both streets.
      const pt = (u, y, v) => [x + u * nz + v * nx, y, d - u * nx + v * nz]
      function box(u, y, v, w, h, depth, color, mesh = b) {
        mesh.box(...pt(u, y, v), nx ? depth : w, h, nx ? w : depth, color)
      }
      function panel(u, y, v, w, h, tile, mesh = facades) {
        const q = (a, c) => pt(u + (a * w) / 2, y + (c * h) / 2, v)
        const draw = mesh.face || mesh.quad
        draw(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), tile)
      }
      for (let i = 0; i < levels; i++) {
        const y = 6.12 + 3.2 * i
        panel(0, y, 0.042, 15, 3.2, brick)
        if (random() < 0.7)
          panel(
            (Math.floor(random() * 4) - 1.5) * 3.75,
            y - 0.44,
            0.075,
            1.84,
            0.86,
            0xffda99,
            panes,
          )
        if (escape) {
          const side = i % 2 ? 1 : -1
          box(0, y - 0.98, 0.73, 6.25, 0.16, 1.49, iron)
          box(0, y - 0.07, 1.43, 6.21, 0.075, 0.1, iron)
          for (let j = -7; j <= 7; j++) panel(j * 0.437, y - 0.51, 1.43, 0.045, 0.9, iron, b)
          if (i < levels - 1) {
            const line = (u, v) => pt(u, v, 1.48)
            b.quad(
              line(-2.3 * side, y - 0.88),
              line(-2.3 * side, y - 0.63),
              line(2.3 * side, y + 2.48),
              line(2.3 * side, y + 2.23),
              iron,
            )
          }
        }
      }
      const hue = parseInt(shops[id][1].slice(1), 16)
      box(0, 2.21, 0.09, 14.92, 4.42, 0.18, iron)
      for (let j = -3; j <= 3; j++) {
        panel(j * 2, 1.56, 0.23, 1.86, 2.23, j === 0 ? 0x6a96a1 : 0xffdc98, panes)
        panel(j * 2, 2.19, 0.26, 1.88, 0.065, iron, b)
      }
      for (const sign of [-1, 1]) {
        box(sign * 7.15, 2.16, 0.22, 0.51, 4.33, 0.53, limestone)
        box(sign * 7.15, 0.41, 0.25, 0.64, 0.82, 0.59, stone)
        box(sign * 4.92, 0.57, 0.46, 2.36, 0.46, 0.55, 0x96543e)
        box(sign * 4.92, 0.9, 0.46, 2.53, 0.32, 0.58, 0x426338)
      }
      box(0, 0.19, 0.38, 2.21, 0.28, 0.8, stone)
      panel(0, 3.66, 0.23, 13.71, 1.34, 4 + id)
      for (let k = 0; k < 16; k++) {
        const a = -6.8 + 0.85 * k,
          c = a + 0.85,
          color = k % 2 ? hue : limestone
        b.quad(pt(a, 2.99, 0.2), pt(c, 2.99, 0.2), pt(c, 2.61, 1.72), pt(a, 2.61, 1.72), color)
        panel(a + 0.425, 2.51, 1.72, 0.85, 0.23, color, b)
      }
    }
    function building(x, d, nx, nz, wrap, id) {
      const levels = 3 + Math.floor(random() * 4)
      const brick = Math.floor(random() * 4)
      const h = 4.54 + 3.2 * levels
      b.box(x, h / 2, d, 15, h, 15, [0x98523b, 0xb47a5c, 0x794338, 0xc99b72][brick])
      b.box(x, h, d, 15.52, 0.52, 15.52, iron)
      b.box(x, h - 0.43, d, 15.31, 0.25, 15.31, limestone)
      b.box(x, 4.45, d, 15.51, 0.28, 15.51, limestone)
      b.box(x + 3, h + 1, d - 2, 1.19, 2.1, 0.83, 0x8c4536)
      b.box(x - 2, h + 0.7, d + 1, 3.6, 1.2, 2.7, stone)
      frontage(x + 7.5 * nx, d + 7.5 * nz, nx, nz, levels, brick, id, wrap || random() < 0.22)
      if (wrap) {
        const side = -Math.sign(d)
        frontage(x, d + 7.5 * side, 0, side, levels, brick, id)
      }
    }
    function tree(x, d) {
      const tile = 2 + Math.floor(random() * 7),
        h = 5.1 + random() * 1.4
      b.box(x, 0.18, d, 1.57, 0.24, 1.57, stone)
      b.box(x, 0.31, d, 1.38, 0.04, 1.38, 0x4c4538)
      for (const side of [-1, 1]) {
        const q = (a, v) => [x + a * h * 0.27, 0.23 + v * h, d + side * a * h * 0.27]
        foliage.face(q(-1, 0), q(1, 0), q(1, 1), q(-1, 1), tile)
      }
    }
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const along = sx < 0 ? 90 : 61,
          across = sz === -direction ? 90 : 61
        b.box((sx * (along + 8)) / 2, 0.012, sz * 17.3, along - 8, 0.16, 18.6, 0xb5b0a6)
        b.box(sx * 17.3, 0.012, (sz * (across + 26.6)) / 2, 18.6, 0.16, across - 26.6, 0xb5b0a6)
        building(sx * 19, sz * 19, -sx, 0, true, tenant++ % shops.length)
        for (let i = 1; i < 5; i++) {
          const u = 19 + 15.79 * i
          if (u < along) building(sx * u, sz * 19, 0, -sz, false, tenant++ % shops.length)
          if (u < across) building(sx * 19, sz * u, -sx, 0, false, tenant++ % shops.length)
          const t = u - 7.9
          if (t < along) tree(sx * t, sz * 9.88)
          if (t < across) tree(sx * 9.88, sz * t)
        }
        // Pedestrian lighting and a hydrant flank each corner.
        b.box(sx * 9.18, 2.46, sz * 13, 0.12, 4.8, 0.12, iron)
        panes.box(sx * 9.18, 4.97, sz * 13, 0.42, 0.61, 0.42, 0xffd18b)
        b.box(sx * 9.18, 5.33, sz * 13, 0.67, 0.15, 0.67, iron)
        b.box(sx * 14.8, 0.51, sz * 8.95, 0.32, 0.94, 0.32, 0xb63724)
        b.box(sx * 14.8, 0.72, sz * 8.95, 0.58, 0.21, 0.24, 0xe39f29)
      }
    // Terminate the non-driving branches with two rows of
    // apartments. The two drivable arms continue into the curved blocks.
    for (let j = -2; j <= 2; j++) {
      const a = j * 15.62
      building(-99.5, a, 1, 0, false, tenant++ % shops.length)
      building(a, -direction * 99.5, 0, direction, false, tenant++ % shops.length)
    }
    const body = b.build(),
      fronts = facades.build(),
      glow = panes.build(),
      trees = foliage.build()
    section.add(body, fronts, glow, trees)
    group.add(section)
    sections.push({ start: at, end: at, section, body, fronts, glow, trees })
  }
  const dark = new T.Color(0x495d76),
    warm = new T.Color(0xffc599),
    glass = new T.Color(0x465e7b),
    lit = new T.Color(0xfff1db)
  function update(s, { night = 0, twilight = 0, cloud = 0, rain = 0 } = {}) {
    for (const { start, end, section, body, fronts, glow, trees } of sections) {
      section.visible = s > start - 285 && s < end + 285
      if (!section.visible) continue
      const light = body.material.color
        .setHex(0xffffff)
        .lerp(warm, twilight * 0.62 * (1 - cloud))
        .lerp(dark, night)
        .multiplyScalar(1 - 0.23 * cloud - 0.12 * rain)
      fronts.material.color.copy(light)
      trees.material.color.copy(light)
      glow.material.color.copy(glass).lerp(lit, Math.min(1, night + twilight * 0.67))
    }
  }
  return { group, update }
}
