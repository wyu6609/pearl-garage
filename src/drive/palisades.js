import * as T from 'three'
import { hardware } from './interchange.js'

const length = 3400
const smooth = T.MathUtils.smoothstep
const entrance = (s) => smooth(Math.min(s, length - s), 0, 255)
const bank = (s) => 23 + 4 * Math.sin(s / 66) + 6 * Math.sin(s / 127) + (1 - entrance(s)) * 174
const opposite = (s) => 227 + 10 * Math.cos(s / 179) + 7 * Math.cos(s / 38)

// Steel lattice portals, two stacked roadways and four suspension cables.
// Build along local X, then turn the entire span across the Hudson so
// the two towers separate in the chase view on the approach.
function georgeWashington() {
  const frame = hardware()
  const lamps = hardware()
  const { box, quad } = frame
  const steel = 0x899da7
  const shadow = 0x344857
  const trim = 0xc4d1d6
  const brace = (x, y, z, dx, dy, dz, width, color) => {
    const a = new T.Vector3(x, y, z),
      b = new T.Vector3(x + dx, y + dy, z + dz)
    const line = b.clone().sub(a).normalize()
    const cross = new T.Vector3(0, 0, 1)
    if (Math.abs(line.z) > 0.8) cross.set(1, 0, 0)
    for (let i = 0; i < 2; i++) {
      cross
        .cross(line)
        .normalize()
        .multiplyScalar(width / 2)
      const point = (p, f) => p.clone().addScaledVector(cross, f).toArray()
      quad(point(a, 1), point(b, 1), point(b, -1), point(a, -1), color)
    }
  }
  for (const x of [64, 238]) {
    box(x, 1, 0, 10.5, 2, 27, 0x6b6863)
    for (const side of [-1, 1]) {
      const z = 10 * side
      box(x, 3, z, 8.1, 5.1, 7.4, 0xa5a29c)
      box(x, 5.7, z, 8.5, 0.41, 7.8, 0xc3c0b8)
      for (const dx of [-2.6, 2.6]) {
        for (const dz of [-2.3, 2.3]) {
          box(x + dx, 34.5, z + dz, 1.04, 58, 1.03, steel)
          box(x + dx + 0.3, 34.5, z + dz + 0.47, 0.38, 58, 0.2, trim)
          for (let j = 0; j < 10; j++) {
            const y = 6 + 5.6 * j
            brace(x + dx, y, z + dz, 0, 5.6, -2 * dz, 0.43, shadow)
            brace(x + dx, y, z + dz, -2 * dx, 5.6, 0, 0.39, steel)
          }
        }
      }
      for (let y = 6; y <= 63; y += 5.6) box(x, y, z, 6.18, 0.55, 5.8, trim)
      box(x, 63.1, z, 6.6, 1.1, 6.25, steel)
      lamps.box(x, 64, z, 0.62, 0.69, 0.62, 0xff3015)
    }
    // The open centre stays visible through both levels of lattice.
    for (const y of [7, 31, 44, 57]) {
      for (const side of [-1, 1]) {
        const end = x + side * 2.55
        for (let j = 0; j < 4; j++) {
          const z = -8 + j * 4
          brace(end, y, z, 0, 4.8, 4, 0.45, steel)
          brace(end, y, z + 4, 0, 4.8, -4, 0.45, trim)
        }
        for (const h of [y, y + 4.8]) box(end, h, 0, 0.88, 0.78, 16.5, steel)
        // Curved steel haunches below the horizontal trusses.
        for (let j = 0; j < 9; j++) {
          const z = 4.5 * Math.sin((j * Math.PI) / 18),
            a = side * 7.8
          brace(end, y - 4.5 + z, a, 0, 4.5 - z, -side * (1 + j * 0.63), 0.38, steel)
        }
      }
    }
  }
  for (const y of [16, 20]) {
    box(151, y, 0, 302, 0.82, 14.6, shadow)
    box(151, y + 0.37, 0, 302, 0.26, 15.2, trim)
  }
  for (const side of [-1, 1]) {
    const z = side * 7.14
    for (let i = 0; i < 60; i++) {
      const x = (i * 302) / 60
      brace(x, 16, z, 302 / 60, 4, 0, 0.48, trim)
      brace(x, 20, z, 302 / 60, -4, 0, 0.42, steel)
      lamps.box(x, 20.95, z, 0.45, 0.56, 0.43, 0xffdf9f)
    }
    for (const rail of [8.2, 10.5]) {
      const height = (x) => {
        const a = Math.min(x, 302 - x)
        return a < 64 ? 20 + 43 * (a / 64) ** 1.8 : 25 + 38 * ((151 - a) / 87) ** 2
      }
      for (const [start, end, n] of [
        [0, 64, 12],
        [64, 238, 32],
        [238, 302, 12],
      ]) {
        const step = (end - start) / n
        for (let i = 0; i < n; i++) {
          const x = start + step * i,
            h = height(x)
          brace(x, h, side * rail, step, height(x + step) - h, 0, 0.58, trim)
          if (h > 20) brace(x, h, side * rail, 0, 20 - h, side * (7 - rail), 0.16, steel)
          if (rail < 10) lamps.box(x, h + 0.2, side * rail, 0.41, 0.43, 0.41, 0xfff0c4)
        }
      }
    }
  }
  for (const x of [0, 302]) {
    box(x, 10, 0, 11, 20, 23, 0x89898a)
    for (const y of [2, 18, 20]) box(x, y, 0, 12, 0.74, 24, 0xc2bcb2)
  }
  const group = new T.Group()
  const structure = frame.build(),
    lights = lamps.build()
  group.name = 'George Washington Bridge'
  group.add(structure, lights)
  group.position.set(-1800, 0, -24)
  group.rotation.y = 0.892
  return { group, structure, lights }
}

// Each tree reuses a tile from the woodland atlas. The crown swivels
// around a fixed trunk on the clifftop, also when seen in the mirrors.
function foliage(nursery, sites) {
  const plane = new T.PlaneGeometry()
  const g = new T.InstancedBufferGeometry().copy(plane)
  plane.dispose()
  g.setAttribute('root', new T.InstancedBufferAttribute(new Float32Array(sites), 4))
  g.instanceCount = sites.length / 4
  const material = new T.MeshBasicMaterial({ map: nursery, alphaTest: 0.45, toneMapped: false })
  material.customProgramCacheKey = () => 'palisades-grove'
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec4 root;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `float tile=floor(root.w/100.);
       float h=mod(root.w,100.);
       vec2 eye=cameraPosition.xz-(modelMatrix*vec4(root.xyz,1.)).xz;
       if(abs(eye.x)>560.) {gl_Position=vec4(2.,2.,2.,1.);return;}
       float w=h*(tile>8.?1.5:(tile<2.?.6:.9));
       vec2 turn=normalize(vec2(eye.y,-eye.x));
       vec3 transformed=root.xyz+vec3(turn.x*w*position.x,h*(position.y+.475),turn.y*w*position.x);
       vMapUv=(vec2(mod(tile,4.),2.-floor(tile/4.))+uv)/vec2(4.,3.);`,
      )
  }
  const mesh = new T.Mesh(g, material)
  mesh.frustumCulled = false
  return mesh
}

function river(random) {
  const points = [],
    uv = [],
    indices = []
  const rows = 420
  for (let i = 0; i <= rows; i++) {
    const s = (length * i) / rows
    for (const z of [bank(s) - 0.13, opposite(s) + 1]) {
      points.push(-s, 0.022, -z)
      uv.push(s / 29, z / 163)
    }
    const j = i * 2
    if (i < rows) indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
  }
  // Short, overlapping bands of light ripple parallel to the bank.
  const data = new Uint8Array(256 * 256 * 4)
  for (let i = 0; i < 256 * 256; i++) {
    const a = random(),
      y = i >> 8
    const factor = 0.72 + 0.77 * a ** 4 + 0.12 * Math.sin(0.21 * y)
    data.set([factor * 41, factor * 103, factor * 136, 255], i * 4)
  }
  const map = new T.DataTexture(data, 256, 256)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  return new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({ map, toneMapped: false, side: T.DoubleSide }),
  )
}

function sailboat(red) {
  const b = hardware()
  const mast = [0, 12, 0]
  const cloth = red ? 0xe5623d : 0xfff8dc
  b.box(0, 0.48, 0, 8.4, 0.9, 3, 0xede1cd)
  b.box(0, 0.3, 0, 8.5, 0.25, 3.12, 0x293e55)
  b.box(0, 6, 0, 0.11, 12, 0.11, 0x393e39)
  for (const side of [-1, 1]) {
    const reach = side === 1 ? 4 : -3
    b.quad(
      mast,
      [reach * 0.68, 4, 0.4],
      [reach, 1.5, 0.02],
      [0.07 * side, 1.8, 0],
      side === 1 ? cloth : 0xf8f1df,
    )
    b.quad(
      [-3, 0.08, side * 1.35],
      [-4, 0.08, side * 1.5],
      [-12, 0.08, side * 3.1],
      [-10, 0.08, side * 2.3],
      0x88bcc5,
    )
  }
  return b.build()
}

export function makePalisades(nursery) {
  const group = new T.Group()
  group.name = 'Palisades overlook'
  const sections = [],
    sites = []
  let seed = 315
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function tree(s, y, z, h, shrub = false) {
    const tile = shrub ? 9 + Math.floor(random() * 3) : Math.floor(random() * 9)
    const half = h * (tile > 8 ? 0.75 : tile < 2 ? 0.3 : 0.45)
    const edge = z > 0 ? Math.max(z, 21.1 + half) : Math.min(z, -10.1 - half)
    sites.push(-s, y, edge, h + 100 * tile)
  }
  const rock = [0x82766d, 0x726c68, 0xa3917d, 0x918780, 0x5e5958, 0x9b8e80]
  const towers = [0x996753, 0xb69e79, 0x7a8691, 0xaa7c5b, 0x929eac]
  const pick = (colors) => colors[Math.floor(random() * colors.length)]
  for (let start = 0; start < length; start += 340) {
    const land = hardware(),
      lights = hardware()
    const end = start + 340
    for (let s = start; s < end; s += 5) {
      const x = -s - 2.5
      const open = entrance(s)
      const h = open * (21 + 11 * Math.sin(s / 112) + 8 * Math.sin(s / 258) + 2 * Math.cos(s / 16))
      const face = 34 + 5 * Math.cos(s / 44) + 4 * Math.sin(s / 108)
      // The vertical basalt columns break into talus and shrub-covered
      // ledges. Each outcrop carries its own uneven crown of trees.
      const top = Math.max(1, h * 0.9) + random() * 3 * open
      const foot = face - random() * 2
      land.box(x, top * 0.5, foot + 9, 5.36, top, 18, pick(rock))
      land.box(x, top - 0.07, foot + 9, 5.37, 0.36, 18, 0x4e6835)
      for (let j = 0; j < 2; j++) {
        const a = x + 2.5 * j - 1.25
        const ledge = top * (0.51 + 0.48 * random())
        const outer = foot - 1.6 * random()
        land.box(a, ledge * 0.5, outer + 1.6, 2.62, ledge, 3.25, pick(rock))
        land.box(a, ledge * 0.4, outer - 0.03, 0.28, ledge * 0.8, 0.12, 0x524c49)
        if (random() < 0.46) tree(s + 3.7 - 2.5 * j, ledge, outer + 1, 2.7, true)
      }
      tree(s + 2, top, foot + 3, 6 + random() * 8)
      tree(s + 3, top, foot + 10, 11 + random() * 11)
      tree(s + 3, 0, 23 + random() * 2, 1.2 + random() * 2.3, true)
      if (random() < 0.28 || open < 0.85) tree(s, 0, 27, 8 + random() * 5)
      const near = bank(s)
      const far = opposite(s)
      land.box(x, 1.22, -far - 24, 5.3, 2.66, 48, 0x706e65)
      tree(s, 2.5, -far - 4, 5 + random() * 8)
      // Frame river views with forested headlands, keeping open sightlines
      // toward the bridge and sailing channels.
      if (s < 1310 || s > 1820) {
        if (open < 0.9 || Math.sin(s / 126) + Math.cos(s / 61) > 0.75) {
          tree(s + 2, 0, -15, 7 + random() * 5)
          tree(s, 0, -21, 11 + random() * 6)
        }
      }
      if (near > 16 && random() < 0.56) tree(s, 0, -13, 0.65 + random() * 0.86, true)
      if (open < 1) tree(s, 0, -near * 0.73, 9 + random() * 8)
      land.box(x, 0.14, -near + 0.28, 5.65, 0.41, 1.6, 0x716e61)
      // The far shore alternates tree-lined parks and clusters of apartments.
      if (s % 25 === 0 && open > 0.4 && Math.abs(s - 1615) > 29 && Math.sin(s / 182) < 0.65) {
        const z = -far - 20
        const height = 14 + random() ** 2 * 54,
          w = 16 + random() * 8
        land.box(x, height / 2 + 2, z, w, height, 22, pick(towers))
        land.box(x, height + 3.4, z, 9, 3, 12, 0x687375)
        for (let i = 5; i < height; i += 4) {
          const pane = (u, v, c, batch) =>
            batch.quad(
              [x + u, i, z + 11.04],
              [x + v, i, z + 11.04],
              [x + v, i + 1.66, z + 11.04],
              [x + u, i + 1.66, z + 11.04],
              c,
            )
          for (let j = 0; j < 5; j++) {
            const u = ((j - 2.45) * w) / 5
            if (random() < 0.27) pane(u, u + w * 0.127, 0xffdc9e, lights)
            else pane(u, u + w * 0.127, 0x414957, land)
          }
        }
      }
    }
    const terrain = land.build(),
      windows = lights.build()
    group.add(terrain, windows)
    sections.push({ start, end, terrain, windows })
  }
  const leaves = foliage(nursery, sites)
  const water = river(random)
  const gwb = georgeWashington()
  const boats = Array.from({ length: 8 }, (_, i) => sailboat(i % 3 === 1))
  group.add(leaves, water, gwb.group, ...boats)
  const tint = new T.Color(),
    nightTint = new T.Color(0x435474),
    sunset = new T.Color(0xffb17c)
  const lit = new T.Color(0xfff1b2),
    dark = new T.Color(0x485767)
  function update(
    s,
    { night = 0, twilight = 0, cloud = 0, rain = 0 } = {},
    elapsed = 0,
    reduced = false,
  ) {
    const t = reduced ? 0 : elapsed
    tint
      .setHex(0xffffff)
      .lerp(sunset, twilight * 0.57 * (1 - cloud))
      .lerp(nightTint, night)
      .multiplyScalar(1 - 0.33 * cloud - 0.13 * rain)
    const lamp = Math.max(night, 0.68 * twilight)
    for (const { start, end, terrain, windows } of sections) {
      windows.visible = terrain.visible = s > start - 560 && s < end + 560
      if (!terrain.visible) continue
      terrain.material.color.copy(tint)
      windows.material.color.copy(dark).lerp(lit, lamp)
    }
    leaves.material.color.copy(tint)
    water.material.color.copy(tint)
    water.material.map.offset.x = t * 0.012
    gwb.group.visible = s > 1020 && s < 2380
    gwb.structure.material.color.copy(tint).lerp(lit, 0.12 * lamp)
    gwb.lights.material.color.setScalar(0.64 + 1.7 * lamp)
    for (const [i, boat] of boats.entries()) {
      const angle = t * 0.023 + i * 1.57
      const along = 443 + i * 344 + 128 * Math.sin(angle)
      boat.visible = Math.abs(s - along) < 545
      boat.position.set(-along, 0.12, -76 - (i % 4) * 27)
      boat.rotation.y = Math.PI * smooth(Math.cos(angle), -0.2, 0.2)
      boat.rotation.x = 0.06 * Math.cos(0.87 * t + i)
      boat.material.color.copy(tint)
    }
  }
  update(0)
  return { group, update }
}
