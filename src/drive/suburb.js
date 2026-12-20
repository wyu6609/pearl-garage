import * as T from 'three'
import { hardware } from './interchange.js'

// Share the woodland atlas, including its shrubs. Rotate each crown about its
// trunk for the current camera so the rear-view mirrors see the same trees.
function garden(sites, map) {
  const geometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1))
  geometry.setAttribute('site', new T.InstancedBufferAttribute(new Float32Array(sites), 4))
  geometry.instanceCount = sites.length / 4
  const material = new T.MeshBasicMaterial({ map, alphaTest: 0.44, toneMapped: false })
  material.customProgramCacheKey = () => 'garden'
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec4 site;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        float tile = abs(site.w);
        vec2 eye = normalize(cameraPosition.xz - (modelMatrix * vec4(site.x, 0., site.y, 1.)).xz);
        float width = site.z * (tile >= 9. ? 1.52 : tile < 2. ? 0.57 : 0.87);
        vec2 p = site.xy + position.x * width * vec2(eye.y, -eye.x);
        vec3 transformed = vec3(p.x, 0.12 + (position.y + 0.485) * site.z, p.y);
        vMapUv = (vec2(mod(tile, 4.), 2. - floor(tile / 4.)) + uv) / vec2(4., 3.);
      `,
      )
  }
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  return mesh
}

const siding = [0xd9d7c8, 0x8aa5ad, 0xaa6752, 0xdabf8d, 0x7d927b, 0xc7bdab, 0xa7b1b5]
const shingles = [0x454444, 0x4c555c, 0x695246, 0x484d49]
const shutters = [0x2b3a3b, 0x344e59, 0x663635, 0x2e463d]
const white = 0xf4ebd6
const iron = 0x354046

export function makeSuburb(nursery) {
  const group = new T.Group()
  const lots = []
  let seed = 121
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const pick = (palette) => palette[Math.floor(random() * palette.length)]

  // Work in metres along the road and back from the curb. Each block
  // shares a pair of batches for the buildings and their lit windows.
  function block(start, end, index) {
    const building = hardware()
    const lights = hardware()
    const sites = []
    for (const side of [-1, 1]) {
      const curb = side === 1 ? 12.8 : -5.5
      const z = (d) => curb + side * d
      const point = (s, y, d) => [-s, y, z(d)]
      const box = (s, y, d, w, h, depth, color) => building.box(-s, y, z(d), w, h, depth, color)
      const panel = (s, y, d, w, h, color, batch = building) =>
        batch.quad(
          point(s - w / 2, y - h / 2, d),
          point(s + w / 2, y - h / 2, d),
          point(s + w / 2, y + h / 2, d),
          point(s - w / 2, y + h / 2, d),
          color,
        )
      const flat = (s, y, d, w, depth, color) =>
        building.quad(
          point(s - w / 2, y, d - depth / 2),
          point(s + w / 2, y, d - depth / 2),
          point(s + w / 2, y, d + depth / 2),
          point(s - w / 2, y, d + depth / 2),
          color,
        )
      function tree(s, d, h, shrub = false) {
        const tile = shrub
          ? 9 + Math.floor(random() * 3)
          : d > 25 && random() < 0.27
            ? 1
            : 2 + Math.floor(random() * 7)
        sites.push(-s, z(d), h, tile)
        if (d < 23) {
          const r = Math.min(0.33 * h, d - 0.1)
          flat(s, 0.159, d, r * 2, r * 1.65, 0x547040)
        }
      }

      function gable(s, d, w, depth, eave, rise, wall, roof) {
        for (const sign of [-1, 1]) {
          const a = s + (sign * w) / 2
          const edge = a + sign * 0.28
          const b = d + depth + 0.28
          building.quad(
            point(s, eave + rise, d),
            point(a, eave, d),
            point(s, eave, d),
            point(s, eave, d),
            wall,
          )
          building.quad(
            point(s, eave + rise, d - 0.32),
            point(edge, eave - 0.1, d - 0.32),
            point(edge, eave - 0.1, b),
            point(s, eave + rise, b),
            sign === 1 ? roof : 0x3e4041,
          )
          building.quad(
            point(s, eave + rise, d - 0.32),
            point(edge, eave - 0.1, d - 0.32),
            point(edge, eave - 0.26, d - 0.32),
            point(s, eave + rise - 0.16, d - 0.32),
            white,
          )
        }
      }

      function home(s, n) {
        const wall = pick(siding),
          roof = pick(shingles),
          accent = pick(shutters)
        const sign = n % 2 ? -1 : 1
        const front = 11.6 + random() * 3
        const high = random() < 0.74
        const eave = high ? 6.28 : 3.64
        const center = s - sign * 2.1
        const garage = s + sign * 5.66
        const width = 9.5 + random() * 1.4
        flat(center, 0.164, front + 4.9, width + 2.25, 12.6, 0x48643b)
        box(center, eave / 2, front + 5, width, eave, 10, wall)
        box(center, 0.33, front + 5, width + 0.14, 0.66, 10.16, 0x89867a)
        box(center, eave - 0.14, front + 5, width + 0.15, 0.18, 10.19, white)
        gable(center, front, width, 10, eave, 2.1 + random() * 1.25, wall, roof)
        box(center + 2.84, eave + 0.69, front + 6, 0.92, 3.32, 0.81, 0x935847)
        box(center + 2.84, eave + 2.35, front + 6, 1.05, 0.18, 0.96, 0x564944)
        panel(center, eave + 0.87, front - 0.02, 0.96, 0.86, white)
        panel(center, eave + 0.87, front - 0.04, 0.76, 0.68, accent)
        // Double-hung windows, trim, shutters and an occasional lit room.
        for (const y of high ? [1.97, 4.78] : [1.97]) {
          for (const dx of [-3.12, 0, 3.12]) {
            if (!dx && y < 3) continue
            const x = center + dx
            panel(x, y, front - 0.03, 2.27, 1.48, accent)
            panel(x, y, front - 0.05, 1.56, 1.68, white)
            panel(x, y, front - 0.08, 1.32, 1.47, random() < 0.6 ? 0xffcf86 : 0x526877, lights)
            panel(x, y, front - 0.1, 1.47, 0.075, white)
            panel(x, y, front - 0.12, 0.067, 1.5, white)
          }
        }
        for (const dir of [-1, 1])
          for (const dz of [3, 7])
            box(
              center + dir * (width / 2 + 0.02),
              high ? 4.7 : 2,
              front + dz,
              0.07,
              1.45,
              1.1,
              0x485965,
            )
        // Recessed porch, contrasting door, front steps and paths.
        const porch = n % 3 ? 5.6 : width
        box(center, 0.49, front - 1, porch, 0.54, 2.06, 0xb6ac9e)
        box(center, 3.17, front - 1.06, porch + 0.44, 0.23, 2.45, roof)
        box(center, 3, front - 2.14, porch + 0.22, 0.14, 0.21, white)
        for (const dx of [-1, 1])
          box(center + dx * (porch / 2 - 0.23), 1.87, front - 1.87, 0.2, 2.4, 0.2, white)
        panel(center, 1.86, front - 0.09, 1.35, 2.28, white)
        panel(center, 1.8, front - 0.13, 1.1, 2.11, accent)
        panel(center, 2.36, front - 0.15, 0.7, 0.64, 0xffbb66, lights)
        for (let i = 0; i < 3; i++)
          box(center, 0.54 - i * 0.17, front - 2.21 - i * 0.35, 1.85, 0.23, 0.38, 0xbdb3a1)
        flat(center, 0.173, front / 2, 1.38, front - 4, 0xb5b1a4)
        flat(garage, 0.176, (front + 2) / 2, 4.49, front + 2, 0x767679)
        box(garage, 1.74, front + 5.7, 4.96, 3.48, 8.4, wall)
        gable(garage, front + 1.5, 4.96, 8.4, 3.48, 1.24, wall, roof)
        panel(garage, 1.62, front + 1.44, 4.06, 2.85, white)
        for (let i = -1; i <= 1; i++)
          panel(garage + i * 1.14, 2.43, front + 1.4, 0.93, 0.4, 0x404c54)
        for (let i = 0; i < 5; i++)
          tree(center - sign * (1.6 + i * 0.9), front - 2.7, 0.86 + random() * 0.8, true)
        tree(s - sign * 8.2, 6.65, 7.4 + random() * 4.7)
        if (n % 3 !== 0) tree(s + sign * 1.8, 5.9, 6.1 + random() * 2.8)
        // Mailbox with raised flag and a low painted front fence.
        box(s, 0.65, 0.88, 0.1, 1.1, 0.1, 0x82684b)
        box(s, 1.21, 0.88, 0.28, 0.29, 0.47, iron)
        box(s + 0.16, 1.42, 0.88, 0.05, 0.27, 0.12, 0xca3321)
        if (n % 3 === 1) {
          for (const y of [0.42, 0.85]) box(s - sign * 6.8, y, 4, 6.6, 0.09, 0.08, white)
          for (let i = 0; i < 18; i++)
            box(s - sign * (3.58 + i * 0.38), 0.64, 3.96, 0.12, 1, 0.08, white)
        }
      }

      const mid = (start + end) / 2
      const span = end - start
      const depth = 65 - Math.abs(curb)
      flat(mid, 0.15, depth / 2, span, depth, 0x7e974e)
      box(mid, 0.08, 0.12, span, 0.16, 0.24, 0xb5b5aa)
      flat(mid, 0.17, 2.64, span, 1.72, 0xcac3b2)
      for (let s = start + 1; s < end - 0.1; s += 2) flat(s, 0.171, 2.64, 0.024, 1.72, 0x87857f)
      for (let s = start + 5; s <= end - 5; s += 7) {
        tree(s, 26 + random() * 4, 10 + random() * 6)
        tree(s, 34 + random() * 9, 12 + random() * 8)
      }
      for (let i = 0; i < 4; i++) {
        const s = start + ((i + 0.5) * span) / 4
        if (side === -1 && index === 1 && i === 3) {
          // A pocket park with a fenced play court, backboard and bleachers.
          flat(s, 0.17, 14, 18, 16, 0x556e76)
          flat(s, 0.18, 14, 0.12, 16, white)
          for (const sign of [-1, 1]) {
            const post = s + 8 * sign
            box(post, 1.93, 14, 0.14, 3.72, 0.14, iron)
            box(post, 3.64, 14, 0.12, 1.06, 1.82, white)
            box(post - sign * 0.29, 3.17, 14, 0.53, 0.08, 0.53, 0xd04820)
            flat(post - sign * 1.85, 0.19, 14, 5.44, 4, 0xb5684b)
            tree(post, 5.54, 9)
          }
          for (let k = 0; k < 4; k++)
            box(s, 0.47 + 0.32 * k, 22.5 + k * 0.59, 8, 0.14, 0.51, 0xad8f64)
        } else home(s, index * 4 + i + (side === 1 ? 1 : 0))
        const post = s - 10.6
        if (i % 2 === 0) {
          box(post, 2.69, 0.94, 0.13, 5.22, 0.13, iron)
          box(post, 5.39, 0.94, 0.55, 0.14, 0.55, iron)
          lights.box(-post, 5.69, z(0.94), 0.37, 0.56, 0.37, 0xffdc9e)
          box(post, 6.03, 0.94, 0.61, 0.12, 0.61, iron)
          box(post, 6.17, 0.94, 0.29, 0.19, 0.29, iron)
        } else {
          box(post, 0.57, 0.94, 0.24, 0.81, 0.24, 0xd14128)
          box(post, 0.75, 0.94, 0.51, 0.14, 0.19, 0xb83b23)
          box(post, 0.95, 0.94, 0.32, 0.15, 0.32, 0xeba438)
        }
      }

      if (index === 0 || index === 2) {
        const s = end + 6
        flat(s, 0, depth / 2, 12, depth, 0x55585c)
        for (const x of [-0.12, 0.12]) flat(s + x, 0.011, depth / 2 + 2, 0.1, depth - 4, 0xe6b94f)
        for (let i = 0; i < 12; i++) flat(s + i - 5.5, 0.012, 2.64, 0.48, 1.72, 0xe4e0d6)
        for (const x of [-5.58, 5.58]) {
          box(s + x, 0.08, depth / 2, 0.84, 0.16, depth, 0xbdb5a6)
          for (let j = 0; j < 6; j++) tree(s + x, 8 + j * 7, 6.4)
        }
      }
    }
    const section = new T.Group()
    const homes = building.build()
    const glow = lights.build()
    const leaves = garden(sites, nursery)
    section.add(homes, glow, leaves)
    group.add(section)
    lots.push({ section, homes, glow, leaves, start, end })
  }

  block(0, 94, 0)
  block(106, 200, 1)
  block(200, 294, 2)
  block(306, 400, 3)

  const dark = new T.Color(0x51637e)
  const dusk = new T.Color(0xffc599)
  const glass = new T.Color(0x496181)
  const lit = new T.Color(0xfff3d2)
  return {
    group,
    update(s, { night = 0, twilight = 0, cloud = 0, rain = 0 } = {}) {
      for (const { section, homes, glow, leaves, start, end } of lots) {
        section.visible = s >= start - 240 && s <= end + 252
        if (!section.visible) continue
        homes.material.color
          .setHex(0xffffff)
          .lerp(dark, night)
          .lerp(dusk, twilight * 0.55 * (1 - cloud))
          .multiplyScalar(1 - 0.36 * cloud - 0.15 * rain)
        leaves.material.color.copy(homes.material.color)
        glow.material.color.copy(glass).lerp(lit, Math.min(1, night + twilight * 0.65))
      }
    },
  }
}
